"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import type { Message } from "ai";
import { ArrowDown, ArrowUp, RotateCw, Square } from "lucide-react";
import { compareDishes } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { DishListSkeleton, DishRow, type ScoredItem } from "./dish-row";
import { NoticeBar, type Notice } from "./notice-bar";
import { StepRow } from "./step-row";

export interface Ask {
  label: string;
  /** What is sent. Longer than the label where the label is short for it. */
  text: string;
}

/** Within this many px of where it should be, new content keeps the view there. */
const STICK_PX = 80;
/** Tallest the text box grows before it scrolls inside itself (about 6 lines). */
const COMPOSER_MAX_PX = 168;
/** Rows shown before "Show the others". */
const SHOWN = 5;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The scroll position at the end of the conversation. */
const endTop = (el: HTMLElement) => Math.max(0, el.scrollHeight - el.clientHeight);

/** The scroll position with the latest question at the top, as far as that is possible. */
function questionTop(el: HTMLElement): number {
  const asked = el.querySelectorAll<HTMLElement>("[data-question]");
  const last = asked[asked.length - 1];
  if (!last) return endTop(el);
  const top = last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12;
  return Math.max(0, Math.min(endTop(el), top));
}

/**
 * The conversation: questions, the steps the agent took, what it found, its
 * reply, and the box to ask the next thing. It holds no session, key or cart.
 * `ChatView` wraps it for a signed-in person and /sample wraps it for a visitor.
 */
export function Conversation({
  messages,
  isLoading,
  error,
  onSend,
  onStop,
  onRetry,
  onAdd,
  notice,
  onDismissNotice,
  asks,
  asksLabel = "Things to ask",
  lead,
  placeholder,
  inputLabel,
  nothingFound,
  places,
  showMenuLinks = true,
  isEarlier
}: {
  messages: Message[];
  isLoading: boolean;
  error?: Error;
  /** Returns false when the text was not taken, so the box keeps it. */
  onSend: (text: string) => boolean;
  onStop: () => void;
  onRetry: () => void;
  onAdd: (item: ScoredItem) => void;
  notice: Notice | null;
  onDismissNotice: () => void;
  /** Requests offered above the text box. */
  asks: Ask[];
  asksLabel?: string;
  /** Shown before any message: a greeting, a skeleton, a load error. */
  lead?: ReactNode;
  placeholder: string;
  inputLabel: string;
  /** What to say when a search found nothing. The count is dishes left out for the diet. */
  nothingFound?: (leftOut: number) => ReactNode;
  /** Restaurants a message found, as cards. The sample has none, so it doesn't load them. */
  places?: (m: Message) => ReactNode;
  showMenuLinks?: boolean;
  /** True for a question that was answered with other details than the current ones. */
  isEarlier?: (question: Message) => boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const [input, setInput] = useState("");
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  /**
   * What new content does to the view. "question": keep the latest question at
   * the top, so the first dish of the answer is in sight rather than the last.
   * "end": the reader went to the end, stay there. "free": they are reading
   * something else, leave them alone.
   */
  const follow = useRef<"question" | "end" | "free">("question");

  // A ResizeObserver catches every kind of growth: streamed words, rows
  // arriving, a dish photo finishing after the scroll already ran.
  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content || typeof ResizeObserver === "undefined") return;
    const settle = () => {
      if (follow.current !== "free") el.scrollTop = follow.current === "end" ? endTop(el) : questionTop(el);
      setShowScrollBtn(endTop(el) - el.scrollTop > STICK_PX * 1.5);
    };
    const ro = new ResizeObserver(settle);
    ro.observe(content);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const toEnd = endTop(el) - el.scrollTop;
    follow.current =
      Math.abs(el.scrollTop - questionTop(el)) < STICK_PX ? "question" : toEnd < STICK_PX ? "end" : "free";
    setShowScrollBtn(toEnd > STICK_PX * 1.5);
  };

  // The text box grows with its content.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 3, COMPOSER_MAX_PX)}px`;
  }, [input]);

  // A confirmation clears itself; a problem waits to be read and dismissed.
  useEffect(() => {
    if (notice?.tone !== "success") return;
    const t = window.setTimeout(onDismissNotice, 5000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only for a new notice
  }, [notice]);

  /**
   * Screen-reader announcements. The streamed reply is deliberately not a live
   * region: it would be read out word by word. Instead this says once that a
   * reply has started, and reads the finished one.
   */
  const wasLoading = useRef(false);
  useEffect(() => {
    if (isLoading && !wasLoading.current) {
      setAnnouncement("GlycoCart is working on a reply.");
    } else if (!isLoading && wasLoading.current) {
      // A reply with steps arrives as several assistant messages: the dishes in
      // an earlier one, the text in the last.
      const turn: Message[] = [];
      for (let i = messages.length - 1; i >= 0 && messages[i].role === "assistant"; i--) turn.unshift(messages[i]);
      if (turn.length) {
        const dishes = turn.reduce((n, m) => n + dishesIn(m).length, 0);
        const text = [...turn].reverse().find((m) => m.content)?.content;
        const parts = [text ? plainText(text) : "", dishes ? `${dishes} ${dishes === 1 ? "dish" : "dishes"} listed.` : ""];
        setAnnouncement(parts.filter(Boolean).join(" ") || "Reply finished.");
      }
    }
    wasLoading.current = isLoading;
  }, [isLoading, messages]);

  /**
   * True while the keyboard focus is somewhere in the conversation. A pressed
   * request, "Rank again" or "Try again" can leave the page while it has the
   * focus: at once, or seconds later when the server has answered. The browser
   * then drops focus to the top of the page. React sends no blur for that, so
   * `held` still says true, and the focus goes to the conversation, where the
   * answer will be. Checked after every render, because no single one is it.
   */
  const held = useRef(false);
  useEffect(() => {
    if (held.current && document.activeElement === document.body) scrollRef.current?.focus({ preventScroll: true });
  });

  function send(text: string, fromBox: boolean) {
    if (!text.trim() || !onSend(text.trim())) return;
    follow.current = "question";
    if (fromBox) setInput("");
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(input, true);
  };

  /** Enter sends, Shift and Enter is a new line. Never in the middle of an IME composition. */
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Safari confirms an IME composition with an Enter whose isComposing is
    // false but keyCode is 229.
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    send(input, true);
  };

  const lastMessage = messages[messages.length - 1];
  const waiting = isLoading && lastMessage?.role === "user";
  const errorText = error ? describeChatError(error) : null;
  const fix = errorText ? errorRecovery(errorText) : null;

  let question: Message | null = null;
  const lastQuestion = messages.map((m) => m.role).lastIndexOf("user");

  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col"
      onFocus={() => (held.current = true)}
      // When only the window loses focus, the control keeps it.
      onBlur={(e) => (held.current = document.activeElement === e.target)}
    >
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        role="region"
        aria-label="Conversation"
        tabIndex={0}
        // `relative` keeps the screen-reader words of long lists inside this box.
        // Placed against the page instead, they made it scroll past its end.
        className="focus-ring-inset relative flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 pb-5 pt-3 sm:px-6"
      >
        <div ref={contentRef} className={cn("mx-auto w-full min-w-0 max-w-3xl space-y-3.5", !messages.length && "my-auto")}>
          {!messages.length && lead}

          {messages.map((m, idx) => {
            if (m.role === "user") {
              question = m;
              return (
                <div key={m.id} data-question className="flex justify-end pt-2 first:pt-0">
                  <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-[0.3rem] bg-ink px-4 py-2.5 text-base font-medium text-ground">
                    <span className="sr-only">You: </span>
                    {m.content}
                  </p>
                </div>
              );
            }
            if (m.role !== "assistant") return null;
            const asked = question;
            return (
              <Reply
                key={m.id}
                message={m}
                streaming={isLoading && idx === messages.length - 1}
                settled={!isLoading || idx < messages.length - 1}
                onAdd={onAdd}
                showMenuLinks={showMenuLinks}
                nothingFound={nothingFound}
                places={places}
                earlier={Boolean(asked && isEarlier?.(asked))}
                onRankAgain={
                  asked && idx > lastQuestion && !isLoading ? () => send(String(asked.content), false) : undefined
                }
              />
            );
          })}

          {waiting && <Working />}

          {errorText && (
            <div className="plate p-4 text-sm" role="alert">
              <p className="font-semibold text-rust">That reply didn&apos;t come through.</p>
              <p className="mt-1 break-words text-ink-soft">{errorText}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {fix && (
                  <Link href={fix.href} className="btn-primary">
                    {fix.label}
                  </Link>
                )}
                <button type="button" onClick={onRetry} className={fix ? "btn-ghost" : "btn-primary"}>
                  <RotateCw size={17} aria-hidden /> Try again
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Notices float over the end of the conversation. */}
      <div className="relative z-10 shrink-0">
        <div className="pointer-events-none absolute inset-x-0 bottom-full flex flex-col items-center px-3.5 pb-2 sm:px-6">
          {notice && <NoticeBar notice={notice} onDismiss={onDismissNotice} />}
        </div>
      </div>

      <div className="shrink-0 px-3.5 pb-3 pt-2 sm:px-6">
        <div className="relative mx-auto w-full max-w-3xl">
          {/* Beside the requests, not over the list: floating, it hid whatever
              line of the last dish was under it. */}
          {showScrollBtn && (
            <button
              type="button"
              onClick={() => {
                const el = scrollRef.current;
                if (!el) return;
                follow.current = "end";
                el.scrollTo({ top: endTop(el), behavior: prefersReducedMotion() ? "auto" : "smooth" });
              }}
              className={cn(
                "absolute right-0 z-10 inline-flex size-11 items-center justify-center rounded-[0.625rem] bg-ink text-ground hover:bg-ink-soft",
                asks.length ? "top-1 shadow-[0_0_0_0.5rem_rgb(var(--ground))]" : "bottom-full mb-1"
              )}
              aria-label="Go to the end of the conversation"
            >
              <ArrowDown size={20} aria-hidden />
            </button>
          )}
          {asks.length > 0 && (
            <div
              id="requests"
              tabIndex={-1}
              role="group"
              aria-label={asksLabel}
              className={cn(
                "scrollbar-none -mx-1 mb-1.5 flex gap-2 overflow-x-auto px-1 py-1 lg:flex-wrap",
                showScrollBtn && "pr-14"
              )}
            >
              {/* Keyed by position on purpose: the button that was pressed stays in
                  the page with a new label, so it keeps the keyboard focus. */}
              {asks.map((ask, i) => (
                <button
                  key={i}
                  type="button"
                  aria-disabled={isLoading || undefined}
                  onClick={() => !isLoading && send(ask.text, false)}
                  className={cn(
                    "min-h-11 shrink-0 whitespace-nowrap rounded-[0.625rem] bg-plate px-3.5 text-sm font-semibold transition-colors",
                    isLoading ? "cursor-default text-ink-muted" : "text-ink hover:bg-well"
                  )}
                >
                  {ask.label}
                </button>
              ))}
            </div>
          )}

          {/* The box stays editable while a reply streams: disabling it dropped
              focus, which on a phone also closed the keyboard. 17px text: below
              16px, iOS Safari zooms the page on focus. */}
          <form onSubmit={submit} className="flex items-end gap-2">
            <label htmlFor={inputId} className="sr-only">
              {inputLabel}
            </label>
            <textarea
              id={inputId}
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              enterKeyHint="send"
              autoComplete="off"
              className="field min-h-[3rem] min-w-0 flex-1 resize-none overflow-y-auto !rounded-xl"
              style={{ maxHeight: COMPOSER_MAX_PX }}
            />
            {isLoading ? (
              <button type="button" onClick={onStop} aria-label="Stop the reply" className="btn-primary size-12 shrink-0 !p-0">
                <Square size={15} fill="currentColor" aria-hidden />
              </button>
            ) : (
              <button
                type="submit"
                aria-disabled={!input.trim() || undefined}
                aria-label="Send"
                className={cn("btn-primary size-12 shrink-0 !p-0", !input.trim() && "!bg-well !text-ink-muted")}
              >
                <ArrowUp size={21} strokeWidth={2.4} aria-hidden />
              </button>
            )}
          </form>
        </div>
      </div>

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}

function Reply({
  message: m,
  streaming,
  settled,
  onAdd,
  showMenuLinks,
  nothingFound,
  places,
  earlier,
  onRankAgain
}: {
  message: Message;
  streaming: boolean;
  /** No more of this message is coming. */
  settled: boolean;
  onAdd: (item: ScoredItem) => void;
  showMenuLinks: boolean;
  nothingFound?: (leftOut: number) => ReactNode;
  places?: (m: Message) => ReactNode;
  earlier: boolean;
  onRankAgain?: () => void;
}) {
  const dishes = dishesIn(m);
  const calls = m.toolInvocations ?? [];
  const searches = calls.filter((t) => t.toolName === "search_menu").length;

  return (
    <div className="space-y-3" aria-busy={streaming || undefined}>
      {calls.length > 0 && (
        <div>
          {calls.map((t: any) => (
            <StepRow
              key={t.toolCallId}
              toolName={t.toolName}
              args={t.args}
              result={t.state === "result" ? t.result : undefined}
              state={t.state}
              stopped={settled}
            />
          ))}
        </div>
      )}

      {places?.(m)}

      {dishes.length > 0 && (
        <DishList
          dishes={dishes}
          dietCheck={dietCheckIn(m)}
          // Two searches in one step are merged and ranked together, so a
          // dish's place in "the search" would no longer mean anything.
          showPlace={searches === 1}
          showMenuLinks={showMenuLinks}
          onAdd={onAdd}
          earlier={earlier}
          onRankAgain={onRankAgain}
        />
      )}

      {/* The list's shape is known before it arrives. Only while streaming: a
          stopped or reopened turn can hold a call that never came back. */}
      {streaming && dishes.length === 0 && waitsForDishes(m) && <DishListSkeleton />}

      {dishes.length === 0 && foundNothing(m) && nothingFound?.(leftOutIn(m))}

      {m.content && (
        <p className="max-w-[60ch] whitespace-pre-wrap break-words text-base text-ink">
          <span className="sr-only">GlycoCart: </span>
          {plainText(m.content)}
        </p>
      )}
    </div>
  );
}

/** The ranked dishes on one plate, with the weaker ones behind a button that says how many and why. */
function DishList({
  dishes,
  dietCheck,
  showPlace,
  showMenuLinks,
  onAdd,
  earlier,
  onRankAgain
}: {
  dishes: ScoredItem[];
  /** What the diet check can't see, for a diet that is judged by the name. */
  dietCheck?: string;
  showPlace: boolean;
  showMenuLinks: boolean;
  onAdd: (item: ScoredItem) => void;
  earlier: boolean;
  onRankAgain?: () => void;
}) {
  const [all, setAll] = useState(false);
  const clean = dishes.filter((d) => d.glycemic && !d.avoid_matches?.length);
  // `dishes` is already in order, so the first few are the best ones. When every
  // dish is unscored or on the avoid list there is nothing better to lead with.
  const first = (clean.length ? clean : dishes).slice(0, SHOWN);
  const rest = dishes.filter((d) => !first.includes(d));
  const avoided = rest.filter((d) => d.avoid_matches?.length).length;
  const unscored = rest.filter((d) => !d.glycemic && !d.avoid_matches?.length).length;
  const why = [avoided && `${avoided} on the avoid list`, unscored && `${unscored} not scored`].filter(Boolean).join(", ");
  const shown = all ? [...first, ...rest] : first;

  return (
    <div className="plate px-2.5 sm:px-4">
      {earlier && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-well py-2 text-sm text-turmeric">
          <p className="font-semibold">Ranked for the earlier details.</p>
          {onRankAgain && (
            <button type="button" onClick={onRankAgain} className="btn-ghost !text-ink underline underline-offset-4">
              Rank again
            </button>
          )}
        </div>
      )}
      {dietCheck && <p className="border-b border-well px-0.5 py-2.5 text-sm text-ink-soft">{dietCheck}</p>}
      <ol className="rows" aria-label="Dishes, best fit first">
        {shown.map((item, i) => (
          <li key={`${item.id ?? item.name}-${i}`}>
            <DishRow
              item={item}
              rank={item.glycemic ? i + 1 : undefined}
              showPlace={showPlace}
              showMenuLink={showMenuLinks}
              onAdd={onAdd}
            />
          </li>
        ))}
      </ol>
      {rest.length > 0 && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="focus-ring-inset flex min-h-12 w-full items-center border-t border-well px-1 py-2.5 text-left text-sm"
        >
          <span>
            <span className="font-semibold">{all ? "Show fewer" : `Show the other ${rest.length}`}</span>
            {!all && why && <span className="text-ink-muted"> ({why})</span>}
          </span>
        </button>
      )}
    </div>
  );
}

/** Before the first step or word: where the reply will appear, in words. */
function Working() {
  return (
    <p className="flex min-h-11 items-center gap-2.5 text-sm text-ink-soft">
      <svg viewBox="0 0 16 16" className="size-4 motion-safe:animate-spin" fill="none" strokeWidth="2.6" aria-hidden>
        <circle cx="8" cy="8" r="6" stroke="rgb(var(--well))" />
        <path d="M8 2a6 6 0 0 1 6 6" stroke="rgb(var(--line-up))" strokeLinecap="round" />
      </svg>
      Working on it
    </p>
  );
}

/** A reopened chat while its transcript loads: one question, one answer. */
export function ConversationSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading chat">
      <div className="flex justify-end" aria-hidden>
        <div className="skeleton h-11 w-3/5 rounded-2xl rounded-br-[0.3rem]" />
      </div>
      <DishListSkeleton />
      <div className="skeleton h-14 w-4/5 rounded-xl" aria-hidden />
    </div>
  );
}

/**
 * useChat surfaces a non-OK response as an Error whose message is the raw
 * response body, so a JSON `{ "error": "..." }` used to be shown verbatim,
 * braces and all. Pull out the sentence the server wrote.
 */
function describeChatError(err: Error): string {
  const raw = (err.message ?? "").trim();
  if (raw.startsWith("{")) {
    try {
      const j = JSON.parse(raw);
      if (typeof j?.error === "string") return j.error;
      if (typeof j?.error?.message === "string") return j.error.message;
      if (typeof j?.message === "string") return j.message;
    } catch {
      // Not JSON after all; show it as written.
    }
  }
  return raw || "Something went wrong. Try again.";
}

/** Where the person can actually fix the error, when it isn't a passing one. */
function errorRecovery(text: string): { href: string; label: string } | null {
  if (/sign in again|session expired/i.test(text)) return { href: "/", label: "Sign in" };
  if (/api key|settings|openrouter|nvidia/i.test(text)) return { href: "/settings", label: "Open Settings" };
  return null;
}

export const resultsOf = (msg: Message): any[] => (msg.toolInvocations ?? []).filter((t) => t.state === "result");

/** True while a call that returns dishes is still running for this message. */
function waitsForDishes(msg: Message): boolean {
  return (msg.toolInvocations ?? []).some(
    (t) => t.state !== "result" && (t.toolName === "search_menu" || t.toolName === "get_restaurant_menu")
  );
}

/**
 * Dishes from this message's results, best fit first.
 *
 * Dishes that can't be scored are included, last. Filtering them out would hide
 * real dishes, which is the opposite of being honest about what can and can't
 * be estimated. Dishes the stated diet rules out are not listed.
 */
function dishesIn(msg: Message): ScoredItem[] {
  const out: ScoredItem[] = [];
  for (const t of resultsOf(msg)) {
    if (t.toolName === "search_menu" && Array.isArray(t.result?.items)) out.push(...t.result.items);
    if (t.toolName === "get_restaurant_menu" && Array.isArray(t.result?.categories)) {
      for (const cat of t.result.categories) if (Array.isArray(cat?.items)) out.push(...cat.items);
    }
  }
  return out.filter((i) => i && !i.diet_conflict).sort(compareDishes);
}

/** The caveat the tools sent with the dishes, if the diet has one. Chats saved before it existed have none. */
function dietCheckIn(msg: Message): string | undefined {
  return resultsOf(msg)
    .map((t) => t.result?.diet_check)
    .find((c) => typeof c === "string");
}

/** How many search_menu results this message dropped for the person's diet. */
function leftOutIn(msg: Message): number {
  return resultsOf(msg)
    .filter((t) => t.toolName === "search_menu")
    .reduce((n, t) => n + (Number(t.result?.diet_excluded) || 0), 0);
}

/** A search ran, worked, and returned nothing: worth saying so. */
function foundNothing(msg: Message): boolean {
  return resultsOf(msg).some(
    (t) => t.toolName === "search_menu" && t.result?.success !== false && Array.isArray(t.result?.items) && !t.result.items.length
  );
}

/**
 * The reply is shown as plain text, so stray markdown would appear as literal
 * asterisks and hashes. The prompt asks the model for none; it still does it
 * now and then, and a prompt does not enforce anything.
 */
function plainText(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|\s)\*(\S(?:.*?\S)?)\*(?=\s|$)/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "\u2022 ");
}

"use client";

import { useChat } from "ai/react";
import { useEffect, useRef, useState } from "react";
import { PanelLeft, RotateCw, SquarePen } from "lucide-react";
import { ChatSidebar } from "./chat-sidebar";
import { Conversation, ConversationSkeleton, type Ask } from "./conversation";
import { Places } from "./places";
import { useAddToCart } from "./use-add-to-cart";
import {
  loadAiSettings,
  CHANGED,
  keyLooksValid,
  type AiSettings,
  type Provider,
  DEFAULTS
} from "@/lib/ai-settings";
import { listWords } from "@/lib/fit-words";
import Link from "next/link";

/** The part of the person's profile the screen shows. The rest stays on the server. */
export interface ProfileView {
  displayName: string;
  conditionLabel: string;
  dailyCalTarget: number;
  blocklist: string[];
  defaultAddressId?: string;
}

const ASKS: Ask[] = [
  { label: "Best lunch near me", text: "What's the best lunch I can order near me right now?" },
  { label: "A biryani that suits me", text: "Find biryani near me and tell me which one suits me best" },
  { label: "High protein, under 500 kcal", text: "Something high-protein under 500 kcal" },
  { label: "Open restaurants nearby", text: "Show me open restaurants near my home address" },
  { label: "A table for tonight", text: "Find me somewhere good to eat out tonight" }
];

/** With the article, so the copy never reads "a openrouter key". */
const KEY_NAME: Record<Provider, string> = {
  nvidia: "an NVIDIA",
  openrouter: "an OpenRouter"
};

/**
 * The signed-in chat: sessions, the history sidebar and the model key. What is
 * said, listed and typed is drawn by `Conversation`, which /sample uses too.
 */
export function ChatView({ profile }: { profile: ProfileView }) {
  /** Blocks a second send while the session is still being created. */
  const submittingRef = useRef(false);
  /** Ignores a slow session load that a newer tap has superseded. */
  const loadSeq = useRef(0);
  const [errorHidden, setErrorHidden] = useState(false);

  // Model choice lives in Settings; the chat just reads it.
  const [ai, setAi] = useState<AiSettings>(DEFAULTS);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sessionsKey, setSessionsKey] = useState(0);
  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionLoadFailed, setSessionLoadFailed] = useState(false);
  const { add, notice, setNotice, dismiss } = useAddToCart({
    ready: Boolean(profile.defaultAddressId),
    viewCart: { href: "/cart", label: "Open cart" }
  });

  const {
    messages,
    isLoading,
    append,
    error,
    setMessages,
    stop,
    reload
  } = useChat({
    api: "/api/chat",
    // The history list is ordered by last activity; refresh it after a reply.
    onFinish: () => setSessionsKey((k) => k + 1),
    body: {
      provider: ai.provider,
      customModel: ai.model,
      customApiKey: ai.apiKey,
      sessionId
    }
  });

  /** Create the session lazily on first send, so empty chats never persist. */
  async function ensureSession(firstMessage: string): Promise<string | null> {
    if (sessionId) return sessionId;
    const seq = loadSeq.current;
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstMessage })
      });
      if (!res.ok) return null;
      const { session } = await res.json();
      if (seq !== loadSeq.current) return null;
      setSessionId(session.id);
      setSessionsKey((k) => k + 1);
      return session.id;
    } catch {
      return null;
    }
  }

  async function loadSession(id: string) {
    if (isLoading) stop();
    setErrorHidden(true);
    setSidebarOpen(false);
    setSessionId(id);
    setNotice(null);
    setSessionLoadFailed(false);
    setLoadingSession(true);
    // Clear first so the skeleton shows, rather than the previous chat sitting
    // there looking current until the fetch lands.
    setMessages([]);
    const seq = ++loadSeq.current;
    try {
      const res = await fetch(`/api/sessions/${id}`);
      if (!res.ok) throw new Error(String(res.status));
      const { messages: stored } = await res.json();
      if (seq !== loadSeq.current) return;
      setMessages(
        (stored ?? []).map((m: any, i: number) => ({
          id: `${id}-${i}`,
          role: m.role,
          content: m.content ?? "",
          // Without this a reopened chat came back as bare text — every dish,
          // restaurant and dineout card was dropped, which is most of the
          // answer. The tool results were in the database the whole time.
          toolInvocations: restoreInvocations(m.toolInvocations)
        }))
      );
    } catch {
      if (seq !== loadSeq.current) return;
      setMessages([]);
      setSessionLoadFailed(true);
    } finally {
      if (seq === loadSeq.current) setLoadingSession(false);
    }
  }

  function newChat() {
    // A reply still streaming would otherwise land in the fresh chat.
    if (isLoading) stop();
    setErrorHidden(true);
    loadSeq.current++;
    setSidebarOpen(false);
    setSessionId(null);
    setMessages([]);
    setNotice(null);
    setLoadingSession(false);
    setSessionLoadFailed(false);
  }

  const validateApiKey = () => {
    if (keyLooksValid(ai.provider, ai.apiKey)) return true;
    const settings = { href: "/settings", label: "Settings" };
    if (ai.provider === "openrouter" && !ai.apiKey.trim()) {
      setNotice({
        tone: "error",
        text: "OpenRouter needs your own API key. Add one in Settings, or switch to NVIDIA, which is free.",
        action: settings
      });
    } else {
      setNotice({
        tone: "error",
        text: `That API key doesn't look like ${KEY_NAME[ai.provider] ?? "a valid"} key. Fix it in Settings.`,
        action: settings
      });
    }
    return false;
  };

  /** False when nothing was sent, so the text box keeps what was typed. */
  function send(text: string): boolean {
    if (isLoading || submittingRef.current || !validateApiKey()) return false;
    submittingRef.current = true;
    setErrorHidden(false);
    if (notice?.tone === "error") setNotice(null);
    void (async () => {
      try {
        // Pass the id explicitly: setSessionId() won't have re-rendered before
        // append() reads the hook body, so a fresh session would post
        // sessionId=null and the transcript would never be saved.
        const seq = loadSeq.current;
        const id = await ensureSession(text);
        // New chat or a saved chat opened while the session was being created:
        // this message belongs to neither, so drop it rather than misfile it.
        if (seq !== loadSeq.current) return;
        void append({ role: "user", content: text }, { body: { sessionId: id } });
      } finally {
        submittingRef.current = false;
      }
    })();
    return true;
  }

  const retry = () => {
    if (!validateApiKey()) return;
    setErrorHidden(false);
    // `retry` tells the server this question is already saved.
    reload({ body: { sessionId, retry: true } });
  };

  // Settings can change in another tab, or on the Settings screen itself.
  useEffect(() => {
    const sync = () => setAi(loadAiSettings());
    sync();
    window.addEventListener(CHANGED, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGED, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const empty = messages.length === 0 && !loadingSession && !sessionLoadFailed;
  return (
    <div className="flex flex-1 min-h-0">
      <ChatSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeId={sessionId}
        onSelect={loadSession}
        onNew={newChat}
        refreshKey={sessionsKey}
      />

      {/* min-w-0: a flex child defaults to min-width:auto, so one wide tool-call
          line made the entire chat column wider than the phone screen. */}
      <div className="flex flex-col flex-1 min-h-0 min-w-0">
      {/*
        * App bar. One navigation control per side, a wordmark in the middle,
        * nothing else. It replaced a four-row header that carried the profile
        * summary, an avoid-list and a gear that expanded a provider/model/API-key
        * panel over the conversation — all of which belong on Profile and in
        * Settings, not on top of the task the screen exists for.
        */}
        {/* On a wide screen the name is in the navigation row instead. */}
        <h1 className="sr-only">Chat</h1>
        <header className="app-bar px-1 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="app-bar-action md:invisible"
            aria-label="Chat history"
            aria-expanded={sidebarOpen}
          >
            <PanelLeft size={20} aria-hidden />
          </button>
          <span className="select-none text-lg font-semibold">GlycoCart</span>
          <button type="button" onClick={newChat} className="app-bar-action" aria-label="New chat">
            <SquarePen size={20} aria-hidden />
          </button>
        </header>

        <Conversation
          messages={messages}
          isLoading={isLoading}
          // useChat only clears `error` on the next request, so it followed the
          // person into a new or reopened chat.
          error={error && !errorHidden ? error : undefined}
          onSend={send}
          onStop={stop}
          onRetry={retry}
          onAdd={add}
          notice={notice}
          onDismissNotice={dismiss}
          asks={empty ? ASKS : []}
          placeholder="Ask for something to eat"
          inputLabel="Message GlycoCart"
          nothingFound={(leftOut) => <NothingFound leftOut={leftOut} />}
          places={(m) => <Places message={m} />}
          lead={
            loadingSession ? (
              <ConversationSkeleton />
            ) : sessionLoadFailed && sessionId ? (
              <div className="plate p-5 text-sm" role="alert">
                <p className="font-semibold">Couldn&apos;t open that chat.</p>
                <p className="mt-1 text-ink-soft">Check your connection and try again.</p>
                <button type="button" onClick={() => loadSession(sessionId)} className="btn-ghost -ml-3 mt-2">
                  <RotateCw size={17} aria-hidden /> Try again
                </button>
              </div>
            ) : (
              <Greeting profile={profile} />
            )
          }
        />
      </div>
    </div>
  );
}

/** Seen once, before anything is asked: who this is for, and what the figures are. */
function Greeting({ profile }: { profile: ProfileView }) {
  return (
    <div className="py-6">
      <h2 className="display text-3xl sm:text-4xl">Hi {profile.displayName}.</h2>
      <p className="mt-3 max-w-prose text-base text-ink-soft">
        Tell me what you feel like eating. I&apos;ll look near you and rank the dishes against your details.
      </p>
      <p className="mt-4 flex flex-wrap items-center gap-x-3 text-sm">
        <span>
          {profile.conditionLabel}, {profile.dailyCalTarget.toLocaleString("en-IN")} kcal a day
          {profile.blocklist.length > 0 && `, avoiding ${listWords(profile.blocklist.slice(0, 3))}`}
          {profile.blocklist.length > 3 && ` and ${profile.blocklist.length - 3} more`}.
        </span>
        <Link href="/profile" className="btn-ghost -mx-3 !text-ink underline underline-offset-4">
          Your details
        </Link>
      </p>
      <p className="mt-2 max-w-prose text-sm text-ink-muted">
        Results come live from your Swiggy account. Every figure is an estimate, and none of it is medical advice.
      </p>
    </div>
  );
}

function NothingFound({ leftOut }: { leftOut: number }) {
  return (
    <div className="plate p-4 text-sm">
      {leftOut > 0 ? (
        <>
          {/* "No dishes matched" was untrue when every match was left out. */}
          <p className="font-semibold">Your diet leaves out every dish found.</p>
          <p className="mt-1 text-ink-soft">
            {leftOut} {leftOut === 1 ? "dish" : "dishes"} matched. Try the name of a dish you do eat.
          </p>
        </>
      ) : (
        <>
          <p className="font-semibold">No dishes matched that search.</p>
          <p className="mt-1 text-ink-soft">
            Try a wider word, such as &ldquo;lunch&rdquo;, or check that the delivery address in Settings is the one you
            meant.
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Rebuild `toolInvocations` from what was persisted. The chat route stores the
 * SDK's `{ toolCalls, toolResults }`; the UI needs one merged record per call
 * with its result attached.
 */
function restoreInvocations(stored: any): any[] | undefined {
  const calls = stored?.toolCalls;
  if (!Array.isArray(calls) || calls.length === 0) return undefined;
  const results = new Map(
    (stored.toolResults ?? []).map((r: any) => [r?.toolCallId, r?.result])
  );
  // A call saved without a result (a tool that threw) can't be shown as done,
  // and sending it back made the server reject the whole chat. Skip it.
  const restored = calls
    .filter((c: any) => results.has(c?.toolCallId))
    .map((c: any) => ({
      toolCallId: c?.toolCallId,
      toolName: c?.toolName,
      args: c?.args,
      state: "result",
      result: results.get(c?.toolCallId)
    }));
  return restored.length ? restored : undefined;
}

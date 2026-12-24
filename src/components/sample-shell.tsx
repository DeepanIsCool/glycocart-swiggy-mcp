"use client";

import { useChat } from "ai/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { ApiProvider } from "./api-context";
import { BowlMark } from "./bowl-mark";
import { CartView } from "./cart-view";
import { Conversation } from "./conversation";
import { DetailsPanel } from "./details-panel";
import { useAddToCart } from "./use-add-to-cart";
import { listWords } from "@/lib/fit-words";
import { CONDITIONS } from "@/lib/profile";
import { ASKS, nextAsks, type AskId } from "@/lib/sample/asks";
import { EMPTY_CART, type SampleCart } from "@/lib/sample/client";
import { SAMPLE_KITCHENS } from "@/lib/sample/menu";
import { DEFAULT_DETAILS, sameDetails, sampleProfile, type SampleDetails } from "@/lib/sample/person";
import { loadDetails, loadRun, saveDetails, saveRun } from "@/lib/sample/storage";
import { cn } from "@/lib/utils";

/**
 * What stands behind the screen: the person, the cart, and `request`, which the
 * components use where they would use `fetch`. It runs the app's agent loop,
 * tools, ranking and cart rules in this page. That code is loaded once the page
 * is up, so it doesn't hold back the first paint.
 */
function createSample() {
  const sample = {
    details: DEFAULT_DETAILS,
    cart: EMPTY_CART,
    onCart: (_cart: SampleCart) => {},
    request: (async (input, init) => {
      const code = await import("@/lib/sample/fetch").catch(() => {
        throw new Error("The sample's code didn't load. Check your connection and try again.");
      });
      const store = {
        get: () => sample.cart,
        set: (next: SampleCart) => {
          sample.cart = next;
          sample.onCart(next);
        }
      };
      return code.sampleRequest({ profile: sampleProfile(sample.details), store }, input, init);
    }) as typeof fetch
  };
  return sample;
}

export function SampleShell() {
  const [sample] = useState(createSample);
  const api = useMemo(() => ({ fetch: sample.request, sample: true }), [sample]);
  return (
    <ApiProvider value={api}>
      <SampleScreen sample={sample} />
    </ApiProvider>
  );
}

type Tab = "chat" | "cart" | "details";

function SampleScreen({ sample }: { sample: ReturnType<typeof createSample> }) {
  const [details, setDetails] = useState<SampleDetails>(DEFAULT_DETAILS);
  const [cart, setCart] = useState<SampleCart>(EMPTY_CART);
  /** Goes up whenever the cart panel has something new to read. */
  const [cartVersion, setCartVersion] = useState(0);
  /** The details each question was asked with, so an older list can say so. */
  const [askedWith, setAskedWith] = useState<Record<string, SampleDetails>>({});
  const [tab, setTab] = useState<Tab>("chat");
  /** True once what this tab remembered has been read; before that, saving would overwrite it. */
  const [ready, setReady] = useState(false);
  const real = useRef<HTMLDialogElement>(null);
  const cartPanel = useRef<HTMLElement>(null);
  const detailsPanel = useRef<HTMLElement>(null);

  const { messages, isLoading, error, append, setMessages, stop, reload } = useChat({
    api: "/api/chat",
    fetch: sample.request
  });
  const { add, notice, dismiss } = useAddToCart({
    ready: true,
    viewCart: { label: "Open cart", onPress: () => show("cart") }
  });

  function ask(text: string): boolean {
    if (isLoading) return false;
    dismiss();
    const id = `q-${Date.now().toString(36)}`;
    setAskedWith((a) => ({ ...a, [id]: sample.details }));
    void append({ id, role: "user", content: text });
    return true;
  }

  function putCart(next: SampleCart) {
    sample.cart = next;
    setCart(next);
    setCartVersion((v) => v + 1);
  }

  function choose(next: SampleDetails) {
    sample.details = next;
    setDetails(next);
    saveDetails(next);
    // The day's carbs the cart is read against may have changed.
    setCartVersion((v) => v + 1);
  }

  function startOver() {
    if (isLoading) stop();
    setMessages([]);
    setAskedWith({});
    putCart(EMPTY_CART);
    dismiss();
    setTab("chat");
  }

  function show(next: Tab) {
    setTab(next);
    // On a phone the panel was hidden until now; on a wide screen it is already
    // there, and this takes the keyboard to it.
    const panel = next === "cart" ? cartPanel : detailsPanel;
    if (next !== "chat") window.setTimeout(() => panel.current?.focus({ preventScroll: true }), 0);
  }

  // Arriving with ?ask=lunch starts a fresh run with that request. The
  // parameter is then dropped, so a reload shows the run instead of repeating it.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    sample.onCart = (next) => {
      setCart(next);
      setCartVersion((v) => v + 1);
    };
    const saved = loadDetails();
    sample.details = saved;
    setDetails(saved);

    const wanted = new URLSearchParams(window.location.search).get("ask") as AskId | null;
    if (wanted && Object.prototype.hasOwnProperty.call(ASKS, wanted)) {
      window.history.replaceState(null, "", window.location.pathname);
      ask(ASKS[wanted].text);
    } else {
      const run = loadRun();
      setMessages(run.messages);
      setAskedWith(run.askedWith);
      putCart(run.cart);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  useEffect(() => {
    if (ready && !isLoading) saveRun({ messages, askedWith, cart });
  }, [ready, isLoading, messages, askedWith, cart]);

  const dishCount = cart.lines.reduce((n, l) => n + l.quantity, 0);
  const offers = nextAsks(messages as any, {
    kitchenId: cart.kitchen ? SAMPLE_KITCHENS[cart.kitchen].id : null,
    dishIds: cart.lines.map((l) => l.id)
  }).map((id) => ASKS[id]);
  const condition = CONDITIONS.find((c) => c.id === details.condition)!.label;
  const summary = [
    condition,
    details.diet?.toLowerCase(),
    details.avoids.length ? `no ${listWords(details.avoids).replace(" and ", " or ")}` : null
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="app-frame flex flex-col">
      {/* The details come first in the page and hold a dozen controls. */}
      <a
        href="#requests"
        onClick={(e) => {
          e.preventDefault();
          setTab("chat");
          window.setTimeout(() => document.getElementById("requests")?.focus(), 0);
        }}
        className="btn-primary fixed left-3 top-1.5 z-50 -translate-y-24 focus:translate-y-0"
      >
        Skip to the requests
      </a>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 bg-turmeric-pale px-4 py-1.5 text-sm text-ink sm:px-7">
        {/* The button drops to its own line once this has under 9rem: a phone with large text. */}
        <p className="flex-[1_1_9rem] text-balance lg:text-wrap">
          <strong className="font-bold">Sample.</strong>{" "}
          <span className="lg:hidden">Made-up menu, scripted agent.</span>
          <span className="hidden lg:inline">
            The menu, prices and person are made up, and a script stands in for the AI model. The ranking and the cart
            rules are the app&apos;s own code.
          </span>
        </p>
        <button
          type="button"
          onClick={() => real.current?.showModal()}
          className="-mx-2 min-h-11 rounded-lg px-2 font-semibold underline underline-offset-4"
        >
          What is real here
        </button>
      </div>

      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 px-4 sm:px-7">
        <h1>
          <Link href="/" className="-mx-1 flex min-h-11 items-center gap-2 rounded-lg px-1 text-lg font-semibold">
            <BowlMark className="h-7 w-8" />
            GlycoCart<span className="sr-only"> sample run</span>
          </Link>
        </h1>
        <div className="-mx-3 flex flex-wrap">
          <button type="button" onClick={startOver} className="btn-ghost">
            Start over
          </button>
          {/* To the front page's button, which says what signing in lets GlycoCart read. */}
          <Link href="/#sign-in" className="btn-ghost">
            <span>
              Sign in<span className="hidden sm:inline"> with Swiggy</span>
            </span>
          </Link>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)_18.5rem] xl:grid-cols-[20rem_minmax(0,1fr)_23rem]">
        <aside
          ref={detailsPanel}
          tabIndex={-1}
          aria-label="Details"
          className={cn("focus-ring-inset relative min-h-0 overflow-y-auto px-4 pb-6 pt-3 sm:px-7 lg:pr-4", tab !== "details" && "hidden lg:block")}
        >
          <div className="mx-auto max-w-xl lg:max-w-none">
            <DetailsPanel details={details} onChange={choose} />
            <button type="button" onClick={() => show("chat")} className="btn-primary mt-4 lg:hidden">
              Back to the chat
            </button>
          </div>
        </aside>

        <main className={cn("min-h-0 flex-col", tab === "chat" ? "flex" : "hidden lg:flex")}>
          <div className="px-3.5 sm:px-6 lg:hidden">
            <button
              type="button"
              onClick={() => show("details")}
              className="mx-auto flex min-h-11 w-full max-w-3xl items-center justify-between gap-3 rounded-xl bg-well px-3.5 py-1.5 text-left text-sm font-medium"
            >
              <span className="min-w-0">
                <span className="sr-only">This person: </span>
                {summary}
              </span>
              <span className="shrink-0 font-semibold underline underline-offset-4">Change</span>
            </button>
          </div>
          <Conversation
            messages={messages}
            isLoading={isLoading}
            error={error}
            onSend={ask}
            onStop={stop}
            onRetry={() => void reload()}
            onAdd={add}
            notice={notice}
            onDismissNotice={dismiss}
            asks={offers}
            asksLabel="Requests to try"
            placeholder="Search this sample menu"
            inputLabel="Search this sample menu for a dish"
            showMenuLinks={false}
            isEarlier={(q) => Boolean(askedWith[q.id] && !sameDetails(askedWith[q.id], details))}
            lead={
              ready && (
                <div className="py-6">
                  <h2 className="display text-3xl">Ask for something to eat</h2>
                  <p className="mt-3 max-w-prose text-base text-ink-soft">
                    Pick a request below, or type a dish to look for it on the made-up menu.
                  </p>
                </div>
              )
            }
          />
        </main>

        <aside
          ref={cartPanel}
          tabIndex={-1}
          aria-label="Cart"
          className={cn("focus-ring-inset relative min-h-0 overflow-y-auto px-4 pb-6 pt-3 sm:px-7 lg:pl-4", tab !== "cart" && "hidden lg:block")}
        >
          <div className="mx-auto max-w-xl lg:max-w-none">
            <h2 className="mb-2.5 text-lg font-semibold">Cart</h2>
            <CartView version={cartVersion} />
          </div>
        </aside>
      </div>

      <nav aria-label="Sample" className="shrink-0 bg-plate pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto flex max-w-xl">
          {(
            [
              ["chat", "Chat"],
              ["cart", dishCount ? `Cart, ${dishCount}` : "Cart"],
              ["details", "Details"]
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <li key={id} className="flex-1">
              <button
                type="button"
                onClick={() => show(id)}
                aria-current={tab === id ? "page" : undefined}
                className={cn(
                  "focus-ring-inset h-14 w-full border-t-[3px] text-sm font-semibold",
                  tab === id ? "border-leaf text-leaf" : "border-transparent text-ink-muted"
                )}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <WhatIsReal dialog={real} />
    </div>
  );
}

function WhatIsReal({ dialog }: { dialog: React.RefObject<HTMLDialogElement> }) {
  return (
    <dialog
      ref={dialog}
      aria-labelledby="real-heading"
      // A press on the backdrop lands on the dialog itself, outside its content.
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-auto w-[min(46rem,calc(100vw-1.75rem))] rounded-[1.25rem] bg-plate p-0 text-ink backdrop:bg-black/50"
    >
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <h2 id="real-heading" className="display text-2xl sm:text-3xl">
            What is real here
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="app-bar-action -mr-2 -mt-1.5 shrink-0">
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="mt-4 grid gap-x-8 gap-y-5 text-sm sm:grid-cols-3">
          <Column title="The app's own code">
            The loop that hands tools to the model and results back. The tools. The estimates and the ranking. The diet
            and avoid rules. The rule of one kitchen per cart. The reading of the bill.
          </Column>
          <Column title="Made up">
            The person, the three kitchens, their dish lists, the prices and the charges.
          </Column>
          <Column title="Not in the sample">
            The AI model, Swiggy, sign-in, saved chats, groceries, eating out and order history.
          </Column>
        </div>
        <div className="mt-5 max-w-prose space-y-2.5 border-t border-well pt-4 text-sm text-ink-soft">
          <p>
            A script chooses which tool to call and words the reply, and it reads every dish and figure from what the
            tools return. It is a stand-in: the real model decides these things itself.
          </p>
          <p>
            The sample menu returns every match, so it is the app&apos;s diet rule that leaves dishes out. Steps are
            slowed down so they can be read.
          </p>
          <p>It all runs in this page. What you choose and type stays in this tab and is sent nowhere.</p>
        </div>
      </div>
    </dialog>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 text-ink-soft">{children}</p>
    </div>
  );
}

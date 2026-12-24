import type { Message } from "ai";
import { EMPTY_CART, readCart, type SampleCart } from "./client";
import { DEFAULT_DETAILS, readDetails, type SampleDetails } from "./person";

/**
 * What the sample remembers, for this tab only: the chosen details, and the run
 * so far. It is `sessionStorage`, so nothing leaves the browser and closing the
 * tab forgets it. Storage can be blocked or full; then nothing is remembered.
 */

const DETAILS = "glycocart-sample-details";
const RUN = "glycocart-sample-run";

export interface SavedRun {
  messages: Message[];
  /** The details each question was asked with, by message id. */
  askedWith: Record<string, SampleDetails>;
  cart: SampleCart;
}

const NOTHING: SavedRun = { messages: [], askedWith: {}, cart: EMPTY_CART };

function read(key: string): unknown {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or a full quota. The page works the same without it.
  }
}

export const loadDetails = (): SampleDetails => readDetails(read(DETAILS) ?? DEFAULT_DETAILS);
export const saveDetails = (d: SampleDetails) => write(DETAILS, d);

export function loadRun(): SavedRun {
  const v = read(RUN) as Partial<SavedRun> | null;
  if (!v || !Array.isArray(v.messages) || !v.messages.every((m) => typeof m?.id === "string" && typeof m?.role === "string")) {
    return NOTHING;
  }
  const askedWith = Object.fromEntries(Object.entries(v.askedWith ?? {}).map(([id, d]) => [id, readDetails(d)]));
  return { messages: v.messages, askedWith, cart: readCart(v.cart) };
}
export const saveRun = (run: SavedRun) => write(RUN, run);
export function forgetRun() {
  try {
    window.sessionStorage.removeItem(RUN);
  } catch {
    // Nothing to forget.
  }
}

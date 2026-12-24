"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { stepLabel, stepSummary } from "@/lib/tool-words";
import { cn } from "@/lib/utils";

/**
 * One step the agent took: what it did in words, what came back in a few more,
 * and the raw call one press away.
 *
 * The mark on the left has a shape per state as well as a colour: an open ring
 * while it runs, a filled dot when it is done, a bar when it was stopped or
 * refused, a cross when it failed.
 */
export function StepRow({
  toolName,
  args,
  result,
  state,
  stopped = false
}: {
  toolName: string;
  args?: any;
  result?: any;
  state: "call" | "result" | "partial-call";
  /** The turn ended (Stop, or an error) before this call returned. */
  stopped?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const done = state === "result";
  const refused = done && Boolean(result?.conflict);
  // A tool can "complete" and still have failed. Showing it as done made errors
  // invisible unless you opened the raw data.
  const failed = done && !refused && result?.success === false;
  const failure = failed ? (result?.error?.message ?? "Swiggy couldn't complete this request.") : null;
  const summary = done ? stepSummary(toolName, result) : null;
  const mark = failed ? "failed" : refused || (!done && stopped) ? "held" : done ? "done" : "running";

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="-mx-1 flex min-h-11 w-[calc(100%+0.5rem)] items-center gap-2.5 rounded-xl px-1 text-left text-sm text-ink-soft transition-colors hover:bg-ink/[0.05]"
      >
        <StepMark mark={mark} />
        <span className="min-w-0 flex-1 break-words py-1.5 leading-snug">
          {stepLabel(toolName, args, done ? "done" : "running", result)}
          {!done && stopped && ". Stopped"}
          {failed && <span className="sr-only"> (failed)</span>}
        </span>
        {summary && <span className="shrink-0 text-xs text-ink-muted tabular-nums">{summary}</span>}
        <ChevronDown
          size={17}
          aria-hidden
          className={cn("shrink-0 text-ink-muted transition-transform duration-200", open && "rotate-180")}
        />
      </button>

      {failure && <p className="pb-2 pl-7 text-sm text-rust">{failure}</p>}

      {open && (
        <div id={panelId} className="mb-3 ml-7 rounded-xl bg-plate p-3">
          <p className="text-xs text-ink-soft">
            The call the agent made: <span className="font-mono text-[0.9375rem] text-ink break-all">{toolName}</span>
          </p>
          <Raw value={args} label="What it asked for" />
          {done && <Raw value={result} label="What came back" />}
        </div>
      )}
    </div>
  );
}

function Raw({ value, label }: { value: any; label: string }) {
  if (value === undefined || value === null) return null;
  return (
    <>
      <p className="mt-2 text-xs text-ink-soft">{label}</p>
      <pre
        tabIndex={0}
        aria-label={label}
        className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-words font-mono text-[0.9375rem] leading-snug text-ink"
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </>
  );
}

function StepMark({ mark }: { mark: "running" | "done" | "held" | "failed" }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
      {mark === "running" && (
        <>
          <circle cx="8" cy="8" r="6" stroke="rgb(var(--well))" />
          <path
            d="M8 2a6 6 0 0 1 6 6"
            stroke="rgb(var(--line-up))"
            className="origin-center motion-safe:animate-spin"
            style={{ transformBox: "view-box" }}
          />
        </>
      )}
      {mark === "done" && <circle cx="8" cy="8" r="5" fill="rgb(var(--line-up))" />}
      {mark === "held" && <path d="M8 3v10M3 8h5" stroke="rgb(var(--turmeric))" />}
      {mark === "failed" && <path d="M4 4l8 8M12 4l-8 8" stroke="rgb(var(--rust))" />}
    </svg>
  );
}

/**
 * The bowl from the GlycoCart logo, drawn as one line, with its two leaves. The
 * ring, the lettering and the pulse line of the full logo turn to noise at
 * header size, so they are not here. Decorative: the name is always beside it.
 */
export function BowlMark({ className = "h-9 w-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 58"
      className={className}
      fill="none"
      stroke="rgb(var(--leaf))"
      strokeWidth="2.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 21C4 12.5 17 10.8 26.5 11.2c3.6.2 3.4 4 0 4.2C16 16 11.5 20 3 21C12.5 33.5 51.5 34 61 22C60.3 17 54.5 14.2 49.5 14c-3.3-.1-3.2 3.3 0 3.8c3.6.5 6 1.7 7.5 3.7" />
      <path d="M3 21C3.5 36 14 48 28 49C37 49.7 45 48 45 43.2c0-4.2-6.4-4.2-6.4 0c0 4.4 6.9 5.3 11.4 1.3C57 38.5 60.6 31 61 22" />
      <path d="M28 49C21.5 48.6 17.5 50 18 52.2C18.7 55.3 33 55.8 45 53.6" />
      <g stroke="rgb(var(--line-down))">
        <path d="M34 19.5C27.5 13 29 5 36 1.7C40 8.5 39 15 34 19.5Z" />
        <path d="M34 19.5C36 12.5 43 8.8 49.3 9.3C47.5 16 41 19.8 34 19.5Z" />
      </g>
    </svg>
  );
}

/**
 * The mark printed on food packets in India: a green dot in a square for
 * vegetarian, a brown triangle in a square for the rest. The shapes differ as
 * well as the colours. It says nothing about how well a dish fits; that is
 * always a word.
 */
export function VegMark({ veg, className = "" }: { veg: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`size-4 shrink-0 ${className}`}
      role="img"
      aria-label={veg ? "Vegetarian" : "Not vegetarian"}
      style={{ color: veg ? "rgb(var(--leaf))" : "rgb(var(--nonveg))" }}
    >
      <rect x="0.8" y="0.8" width="14.4" height="14.4" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      {veg ? <circle cx="8" cy="8" r="3.5" fill="currentColor" /> : <path d="M8 4l4.4 8H3.6z" fill="currentColor" />}
    </svg>
  );
}

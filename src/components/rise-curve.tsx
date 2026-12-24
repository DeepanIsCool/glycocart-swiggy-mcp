/**
 * The estimated curve after one dish, as a small static SVG. It took a charting
 * library to draw one line before this.
 *
 * It sits inside "How this was estimated" and nowhere else: it is the working
 * behind the fit, not a reading, and the caption says so.
 */

const W = 320;
const H = 140;
const LEFT = 42;
const RIGHT = 10;
const TOP = 12;
const BOTTOM = 30;
/** The usual upper target after a meal, drawn as the dashed line. */
const TARGET = 140;

type Point = { t: number; mgDl: number };

function describe(curve: Point[], peak: number): string {
  const top = curve.reduce((a, b) => (b.mgDl > a.mgDl ? b : a), curve[0]);
  const end = curve[curve.length - 1];
  return (
    `Estimated, not measured. From ${curve[0].mgDl} to about ${peak} mg/dL after ${top.t} minutes, ` +
    `then ${end.mgDl} by ${end.t} minutes. The dashed line is ${TARGET}.`
  );
}

export function RiseCurve({ curve, peak }: { curve: Point[]; peak: number }) {
  if (!curve?.length) return null;
  const low = Math.min(80, Math.floor(Math.min(...curve.map((p) => p.mgDl)) / 20) * 20);
  const high = Math.max(200, Math.ceil(Math.max(...curve.map((p) => p.mgDl)) / 20) * 20);
  const end = curve[curve.length - 1].t;
  const x = (t: number) => LEFT + (t / end) * (W - LEFT - RIGHT);
  const y = (v: number) => TOP + ((high - v) / (high - low)) * (H - TOP - BOTTOM);
  const top = curve.reduce((a, b) => (b.mgDl > a.mgDl ? b : a), curve[0]);
  const line = curve.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.mgDl).toFixed(1)}`).join("");
  // The peak's own label must not sit on the dashed line's.
  const peakY = Math.max(TOP + 5, y(top.mgDl) - 10);

  return (
    <figure className="m-0 max-w-sm">
      <figcaption className="text-xs text-ink-soft">Estimated rise over three hours, mg/dL</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label={describe(curve, peak)}>
        <g fill="rgb(var(--ink-muted))" fontSize="15" className="tabular-nums">
          {[low, TARGET, high].map((v) => (
            <text key={v} x={LEFT - 7} y={y(v) + 5} textAnchor="end">
              {v}
            </text>
          ))}
          <text x={LEFT} y={H - 7}>
            0
          </text>
          <text x={x(60)} y={H - 7} textAnchor="middle">
            1 h
          </text>
          <text x={x(120)} y={H - 7} textAnchor="middle">
            2 h
          </text>
          <text x={W - RIGHT} y={H - 7} textAnchor="end">
            3 h
          </text>
        </g>
        <path d={`M${LEFT} ${y(low)}H${W - RIGHT}`} stroke="rgb(var(--well))" strokeWidth="1.5" />
        <path
          d={`M${LEFT} ${y(TARGET)}H${W - RIGHT}`}
          stroke="rgb(var(--edge))"
          strokeWidth="1.5"
          strokeDasharray="1 6"
          strokeLinecap="round"
        />
        <path
          d={line}
          fill="none"
          stroke="rgb(var(--ink-soft))"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={x(top.t)}
          cy={y(top.mgDl)}
          r="4.5"
          fill="rgb(var(--ink-soft))"
          stroke="rgb(var(--plate))"
          strokeWidth="2"
        />
        <text x={x(top.t)} y={peakY} textAnchor="middle" fontSize="15" fontWeight="600" fill="rgb(var(--ink))">
          about {peak}
        </text>
      </svg>
    </figure>
  );
}

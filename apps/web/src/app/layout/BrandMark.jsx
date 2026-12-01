/**
 * BrandMark.jsx — Shatria queen mark (a chess queen drawn as a neural net).
 *
 * Colours come from the active theme, so one component serves light and dark:
 * body = foreground, links = background, nodes = amber accent.
 * Source of truth: brand/build.mjs.
 */

const NODES = [
  [26, 22, 4], [50, 15, 4], [74, 22, 4], [40, 36, 3.2], [60, 36, 3.2], [50, 62, 3.2], [40, 76, 3.2], [60, 76, 3.2],
];

export default function BrandMark({ className = 'h-9 w-9', title }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : 'true'}
    >
      <g fill="var(--foreground)">
        <path d="M30 50L26 22L40 38L50 15L60 38L74 22L70 50Z" />
        <rect x="31" y="49" width="38" height="7" rx="3.5" />
        <path d="M36 56Q38 72 29 83H71Q62 72 64 56Z" />
        <rect x="23" y="82" width="54" height="9" rx="4.5" />
      </g>
      <path
        d="M26 22L40 36L50 15L60 36L74 22M40 36L50 62L60 36M50 62L40 76M50 62L60 76M40 76L60 76"
        fill="none"
        stroke="var(--background)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {NODES.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="var(--accent)" />
      ))}
    </svg>
  );
}

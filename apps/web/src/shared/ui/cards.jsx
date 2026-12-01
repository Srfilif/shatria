/**
 * cards.jsx — Card-based building blocks over HeroUI Card.
 */

import { Card } from '@heroui/react';

/** Generic content panel with an optional header row. */
export function Panel({ title = '', subtitle = '', actions = null, variant = 'default', children, className = '' }) {
  return (
    <Card className={className} variant={variant}>
      {title || actions ? (
        <Card.Header>
          <div className="flex flex-1 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              {title ? <Card.Title>{title}</Card.Title> : null}
              {subtitle ? <Card.Description>{subtitle}</Card.Description> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        </Card.Header>
      ) : null}
      <Card.Content>{children}</Card.Content>
    </Card>
  );
}

/** Big-number statistic card (dashboard, profile, analysis…). */
export function StatCard({ label, value, sub = '', icon = '' }) {
  return (
    <Card>
      <Card.Content>
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold tracking-wider text-muted uppercase">{label}</p>
          {icon ? (
            <span className="text-xl" aria-hidden="true">
              {icon}
            </span>
          ) : null}
        </div>
        <p className="mt-1 font-mono text-2xl font-bold">{String(value)}</p>
        {sub ? <p className="mt-1 text-xs text-muted">{sub}</p> : null}
      </Card.Content>
    </Card>
  );
}

/** Compact metric tile for live numeric rows (training, lab status…). */
export function MetricCard({ label, value }) {
  return (
    <div className="min-w-28 flex-1 rounded-xl border border-border bg-surface p-3">
      <p className="text-[10px] font-semibold tracking-widest text-muted uppercase">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold">{String(value)}</p>
    </div>
  );
}

/**
 * Level progress ring. Bespoke SVG (HeroUI has no labelled ring): the number
 * in the middle is the level, the arc is the progress to the next one.
 */
export function LevelRing({ progress, level = 1, size = 92 }) {
  const percent = Math.max(0, Math.min(1, progress));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * percent;
  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(percent * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Level ${level}, ${Math.round(percent * 100)} percent to next level`}
      title={`${Math.round(percent * 100)}% to next level`}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="9" className="stroke-border" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-accent"
          strokeDasharray={`${dash.toFixed(2)} ${circumference.toFixed(2)}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="text-center leading-none">
        <div className="text-2xl font-extrabold">{level}</div>
        <div className="text-[9px] font-bold tracking-widest text-muted">LEVEL</div>
      </div>
    </div>
  );
}

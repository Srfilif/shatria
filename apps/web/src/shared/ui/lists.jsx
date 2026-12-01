/**
 * lists.jsx — Recurring row patterns: outcome badges, history rows, missions.
 *
 * Six call sites render "icon + title/sub + right meta" rows and two render
 * mission cards; centralizing them keeps every history list in the product
 * identical and fixes each pattern once.
 */

import { Btn } from './buttons.jsx';
import { Progress, Tag } from './feedback.jsx';
import { useI18n } from '../i18n/LocaleContext.jsx';

const BADGE_TONES = {
  success: 'bg-success/15 text-success',
  danger: 'bg-danger/15 text-danger',
  muted: 'bg-surface-secondary text-muted',
};

/** Small round status badge (✓/✕, W/L/D). */
export function OutcomeBadge({ tone = 'muted', children }) {
  return (
    <span
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${BADGE_TONES[tone] || BADGE_TONES.muted}`}
    >
      {children}
    </span>
  );
}

/**
 * One history row: leading badge/icon, title + sub line, trailing meta.
 * Used by activity feeds, tactics history, game history and reports.
 */
export function HistoryRow({ icon, title, sub = '', meta = null }) {
  return (
    <div className="flex items-center gap-3 border-b border-border py-2 last:border-0">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title}</p>
        {sub ? <p className="text-xs text-muted">{sub}</p> : null}
      </div>
      {meta}
    </div>
  );
}

export function HistoryList({ children }) {
  return <div className="flex flex-col">{children}</div>;
}

/**
 * Daily mission card with progress and claim action.
 * Pure view: claiming stays with the caller through `onClaim`.
 */
export function MissionCard({ mission, onClaim }) {
  const { t } = useI18n();
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border border-border bg-surface p-3 ${
        mission.complete && !mission.claimed ? 'border-success/40' : ''
      }`}
    >
      <div className="text-2xl" aria-hidden="true">
        {mission.icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{t(`missions.${mission.id}.title`)}</p>
        <Progress value={mission.progress / mission.target} label={`${mission.progress}/${mission.target}`} valueText={`+${mission.xp} XP`} />
      </div>
      {mission.claimed ? (
        <Tag tone="success">{t('missions.claimed')}</Tag>
      ) : mission.complete ? (
        <Btn size="sm" onClick={() => onClaim(mission.id)}>
          {t('missions.claim')}
        </Btn>
      ) : (
        <span className="shrink-0 text-xs text-muted">{t('missions.inProgress')}</span>
      )}
    </div>
  );
}

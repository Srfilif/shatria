/**
 * feedback.jsx — Banners, tags, progress, empty and loading states.
 */

import { Alert, Chip, EmptyState as HeroEmptyState, ProgressBar, Spinner } from '@heroui/react';
import { useI18n } from '../i18n/LocaleContext.jsx';

const CHIP_COLORS = {
  success: 'success',
  danger: 'danger',
  warn: 'warning',
  warning: 'warning',
  info: 'accent',
  accent: 'accent',
  theme: 'accent',
  xp: 'warning',
  rating: 'accent',
  muted: 'default',
  default: 'default',
};

export function Tag({ tone = 'default', children }) {
  return (
    <Chip color={CHIP_COLORS[tone] || 'default'} variant="soft" size="sm">
      {children}
    </Chip>
  );
}

export function TagRow({ children, className = '' }) {
  return <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>{children}</div>;
}

const ALERT_STATUS = {
  info: 'default',
  accent: 'accent',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
};

export function Banner({ tone = 'info', title = '', children }) {
  return (
    <Alert status={ALERT_STATUS[tone] || 'default'}>
      <Alert.Content>
        {title ? <Alert.Title>{title}</Alert.Title> : null}
        <Alert.Description>{children}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

const BAR_COLORS = {
  accent: 'accent',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  default: 'default',
};

export function Progress({ value, label = '', valueText = '', tone = 'accent' }) {
  const { t } = useI18n();
  const percent = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <ProgressBar value={percent} minValue={0} maxValue={100} color={BAR_COLORS[tone] || 'accent'} aria-label={label || t('common.progress')}>
      {label || valueText ? (
        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">{label}</span>
          <ProgressBar.Output className="font-mono">{valueText || `${percent}%`}</ProgressBar.Output>
        </div>
      ) : null}
      <ProgressBar.Track>
        <ProgressBar.Fill />
      </ProgressBar.Track>
    </ProgressBar>
  );
}

export function EmptyStateCard({ icon = '🌱', title, text, action = null }) {
  return (
    <HeroEmptyState>
      <div className="py-6 text-center">
        <div className="text-4xl" aria-hidden="true">
          {icon}
        </div>
        <h3 className="mt-2 text-base font-bold">{title}</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{text}</p>
        {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
      </div>
    </HeroEmptyState>
  );
}

export function LoadingState({ label = '' }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3 py-4" role="status">
      <Spinner size="md" />
      <span className="text-sm text-muted">{label || t('common.loading')}</span>
    </div>
  );
}

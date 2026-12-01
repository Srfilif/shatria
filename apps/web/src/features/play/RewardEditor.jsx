/**
 * RewardEditor.jsx — Live reward configuration editor.
 *
 * Changes apply to the agent immediately and persist; the same table the
 * reinforcement-learning loop reads during training and bot play.
 */

import { useState } from 'react';
import { rewardEntries } from '../../ai/rewardSystem.js';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { NumberInput } from '../../shared/ui/fields.jsx';
import { SecondaryButton } from '../../shared/ui/buttons.jsx';

export default function RewardEditor({ lab, log }) {
  const { t } = useI18n();
  const [, setVersion] = useState(0);
  const entries = rewardEntries(lab.agent.rewards);

  return (
    <div>
      <div className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
        {entries.map(entry => (
          <NumberInput
            key={entry.key}
            label={t(`rewards.${entry.key}`)}
            value={entry.value}
            step={1}
            onChange={value => {
              if (!Number.isFinite(value)) return;
              lab.agent.rewards[entry.key] = value;
              lab.saveRewards();
              log(
                t('play.rewardSet', {
                  label: t(`rewards.${entry.key}`),
                  signed: `${value > 0 ? '+' : ''}${value}`,
                }),
                'info',
              );
              setVersion(version => version + 1);
            }}
          />
        ))}
      </div>
      <div className="mt-2">
        <SecondaryButton
          size="sm"
          onClick={() => {
            lab.resetRewards();
            log(t('play.rewardsReset'), 'warn');
            setVersion(version => version + 1);
          }}
        >
          {t('play.rewardsResetButton')}
        </SecondaryButton>
      </div>
    </div>
  );
}

/**
 * SettingsTab.jsx — Identity, daily goal and profile data controls
 * (export, import, reset).
 */

import { useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, DangerButton, FileButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Progress } from '../../shared/ui/feedback.jsx';
import { SelectInput, TextInput } from '../../shared/ui/fields.jsx';
import { Grid2, Stack } from '../../shared/ui/layout.jsx';
import { datedFilename, downloadFile, readFileAsText } from '../../shared/lib/files.js';

const AVATARS = ['♟', '♞', '♝', '♜', '♛', '♚', '🦉', '🦊', '🐼', '🚀', '🧠', '🏆'];

export default function SettingsTab({ onChanged, onReset }) {
  const { profile } = useLab();
  const { toast, confirm } = useFeedback();
  const { t } = useI18n();
  const user = profile.state.user;
  const summary = profile.getSummary();
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatar);

  return (
    <Stack>
      <Grid2>
        <Panel title={t('profile.identity')}>
          <TextInput label={t('profile.name')} value={name} onChange={setName} maxLength={30} />
          <TextInput label={t('profile.avatar')} value={avatar} onChange={setAvatar} maxLength={4} />
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('profile.avatarGroup')}>
            {AVATARS.map(icon => (
              <button
                key={icon}
                type="button"
                onClick={() => setAvatar(icon)}
                aria-pressed={avatar === icon}
                className={`grid h-9 w-9 place-items-center rounded-lg border text-lg transition-colors ${
                  avatar === icon ? 'border-accent bg-accent/10' : 'border-border bg-surface hover:border-accent'
                }`}
              >
                {icon}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <Btn
              onClick={() => {
                profile.updateUser({ name, avatar });
                toast(t('profile.updated'), 'success');
                onChanged();
              }}
            >
              {t('profile.save')}
            </Btn>
          </div>
          <p className="mt-2 text-xs text-muted">{t('profile.localNote')}</p>
        </Panel>

        <Panel title={t('profile.goal')}>
          <SelectInput
            label={t('profile.goalLabel')}
            options={[
              { value: 20, label: t('profile.goal20') },
              { value: 50, label: t('profile.goal50') },
              { value: 100, label: t('profile.goal100') },
              { value: 150, label: t('profile.goal150') },
            ]}
            value={user.dailyGoalXp ?? profile.state.settings.dailyGoalXp}
            onChange={value => {
              profile.updateSettings({ dailyGoalXp: Number(value) });
              toast(t('profile.goalSet', { xp: value }), 'success');
              onChanged();
            }}
          />
          <div className="mt-2">
            <Progress value={summary.dailyProgress} label={t('profile.today')} valueText={`${summary.dailyXp}/${summary.dailyGoalXp} XP`} />
          </div>
          <p className="mt-2 text-sm text-muted">{t('profile.goalNote')}</p>
        </Panel>
      </Grid2>

      <Panel title={t('profile.data')}>
        <p className="max-w-2xl text-sm text-muted">{t('profile.dataText')}</p>
        <ButtonGroup className="mt-3">
          <SecondaryButton
            onClick={() => {
              downloadFile(datedFilename('chess-ai-lab-profile', 'json'), profile.exportJson());
              toast(t('profile.exported'), 'success');
            }}
          >
            {t('profile.export')}
          </SecondaryButton>
          <FileButton
            label={t('profile.import')}
            accept="application/json,.json"
            onFile={async file => {
              try {
                profile.importJson(await readFileAsText(file));
                toast(t('profile.imported'), 'success');
                onChanged();
              } catch (err) {
                toast(err.message, 'error');
              }
            }}
          />
          <DangerButton
            onClick={async () => {
              const ok = await confirm({
                title: t('profile.resetTitle'),
                message: t('profile.resetText'),
                confirmLabel: t('profile.resetConfirm'),
                danger: true,
              });
              if (!ok) return;
              profile.reset();
              toast(t('profile.resetDone'), 'success');
              onReset();
              onChanged();
            }}
          >
            {t('profile.reset')}
          </DangerButton>
        </ButtonGroup>
      </Panel>
    </Stack>
  );
}

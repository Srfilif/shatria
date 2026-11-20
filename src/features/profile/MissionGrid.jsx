/**
 * MissionGrid.jsx — Mission cards with claiming behaviour.
 *
 * One module behind one interface (`missions` in, claimed XP out): both the
 * overview preview and the full missions tab render through it, so claim
 * feedback and toasts can never drift apart.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { MissionCard } from '../../shared/ui/lists.jsx';

export default function MissionGrid({ missions, onChanged }) {
  const { profile } = useLab();
  const { toast } = useFeedback();
  const { t } = useI18n();

  const claim = missionId => {
    const result = profile.claimMission(missionId);
    if (!result.ok) {
      toast(t(`missions.reasons.${result.reasonKey || 'incomplete'}`), 'warn');
      return;
    }
    toast(t('missions.claimedToast', { xp: result.xp, extra: result.achievements.length ? t('missions.claimedExtra') : '' }), 'success');
    onChanged();
  };

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {missions.map(mission => (
        <MissionCard key={mission.id} mission={mission} onClaim={claim} />
      ))}
    </div>
  );
}

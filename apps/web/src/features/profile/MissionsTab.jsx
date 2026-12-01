/**
 * MissionsTab.jsx — Full daily missions list with claiming.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import MissionGrid from './MissionGrid.jsx';

export default function MissionsTab({ onChanged }) {
  const { profile } = useLab();
  const { t } = useI18n();

  return (
    <>
      <p className="mb-3 text-sm text-muted">{t('profile.missionsIntro')}</p>
      <MissionGrid missions={profile.getMissions()} onChanged={onChanged} />
    </>
  );
}

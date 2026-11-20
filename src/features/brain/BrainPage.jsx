/**
 * BrainPage.jsx — Biological neuron vs artificial neuron, with a clear
 * disclaimer: artificial networks are loosely *inspired* by biology, they
 * are NOT a model of the brain.
 */

import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner } from '../../shared/ui/feedback.jsx';
import { DataTable } from '../../shared/ui/data.jsx';
import { Grid2, PageHeader, Stack } from '../../shared/ui/layout.jsx';

const ROW_IDS = ['signal', 'connections', 'learning', 'timing', 'structure', 'scale'];

export default function BrainPage() {
  const { lab } = useLab();
  const { t } = useI18n();

  return (
    <Stack>
      <PageHeader title={t('brain.title')} subtitle={t('brain.subtitle')} />

      <Banner tone="warning" title={t('brain.disclaimerTitle')}>
        {t('brain.disclaimerA')} <b>{t('brain.disclaimerNot')}</b> {t('brain.disclaimerB')}
      </Banner>

      <Grid2>
        <Panel title={t('brain.bioTitle')}>
          <BiologicalSvg />
          <ul className="mt-2 list-inside list-disc text-sm">
            <li>
              <b>{t('brain.bioDendrites')}</b> — {t('brain.bioDendritesText')}
            </li>
            <li>
              <b>{t('brain.bioSoma')}</b> — {t('brain.bioSomaText')}
            </li>
            <li>
              <b>{t('brain.bioAxon')}</b> — {t('brain.bioAxonText')}
            </li>
            <li>
              <b>{t('brain.bioSynapses')}</b> — {t('brain.bioSynapsesText')}
            </li>
          </ul>
        </Panel>

        <Panel title={t('brain.aiTitle')}>
          <ArtificialSvg />
          <ul className="mt-2 list-inside list-disc text-sm">
            <li>
              <b>{t('brain.aiInputs')}</b> — {t('brain.aiInputsText')}
            </li>
            <li>
              <b>{t('brain.aiWeights')}</b> — {t('brain.aiWeightsText')}
            </li>
            <li>
              <b>{t('brain.aiBias')}</b> — {t('brain.aiBiasText')}
            </li>
            <li>
              <b>{t('brain.aiActivation')}</b> — {t('brain.aiActivationText')}
            </li>
            <li>
              <b>{t('brain.aiOutput')}</b> — {t('brain.aiOutputText')}
            </li>
          </ul>
          <p className="mt-2 font-mono text-sm">output = tanh( Σ wᵢ·xᵢ + b )</p>
        </Panel>
      </Grid2>

      <Panel
        title={t('brain.compareTitle')}
        actions={<SecondaryButton size="sm" onClick={() => lab.navigate('network')}>{t('brain.compareCta')}</SecondaryButton>}
      >
        <DataTable
          label={t('brain.compareLabel')}
          columns={[
            { key: 'aspect', label: t('brain.colAspect') },
            { key: 'bio', label: t('brain.colBio') },
            { key: 'ai', label: t('brain.colAi') },
          ]}
          rows={ROW_IDS.map(id => ({
            id,
            cells: [t(`brain.rows.${id}.aspect`), t(`brain.rows.${id}.bio`), t(`brain.rows.${id}.ai`)],
          }))}
        />
      </Panel>
    </Stack>
  );
}

function BiologicalSvg() {
  const { t } = useI18n();
  const dendrites = [
    [60, 30],
    [50, 60],
    [70, 100],
    [55, 130],
    [30, 85],
    [25, 50],
  ];
  return (
    <svg viewBox="0 0 260 160" className="brain-svg" role="img" aria-label={t('brain.bioDiagram')}>
      {dendrites.map(([x2, y2], index) => (
        <line key={index} x1={100} y1={80} x2={x2} y2={y2} stroke="#5fd3ff" strokeWidth={1.5} />
      ))}
      <circle cx={110} cy={80} r={22} fill="#ffb45455" stroke="#ffb454" strokeWidth={2} />
      <line x1={132} y1={80} x2={210} y2={80} stroke="#3ad98b" strokeWidth={3} />
      {[-14, 0, 14].map(dy => (
        <line key={dy} x1={210} y1={80} x2={240} y2={80 + dy} stroke="#3ad98b" strokeWidth={1.5} />
      ))}
      <text x={34} y={20} fill="#8b97a6" fontSize={11}>
        {t('brain.svgDendrites')}
      </text>
      <text x={100} y={84} fill="#e9eef3" fontSize={11} textAnchor="middle">
        {t('brain.svgSoma')}
      </text>
      <text x={160} y={70} fill="#8b97a6" fontSize={11}>
        {t('brain.svgAxon')}
      </text>
      <text x={196} y={118} fill="#8b97a6" fontSize={11}>
        {t('brain.svgSynapses')}
      </text>
    </svg>
  );
}

function ArtificialSvg() {
  const { t } = useI18n();
  const inputs = [30, 65, 100, 135];
  return (
    <svg viewBox="0 0 260 160" className="brain-svg" role="img" aria-label={t('brain.aiDiagram')}>
      {inputs.map(y => (
        <g key={y}>
          <line x1={30} y1={y} x2={130} y2={80} stroke="#5fd3ff" strokeWidth={1.5} />
          <circle cx={30} cy={y} r={9} fill="#5fd3ff55" stroke="#5fd3ff" />
          <text x={30} y={y + 4} fill="#e9eef3" fontSize={10} textAnchor="middle">
            x
          </text>
        </g>
      ))}
      <circle cx={130} cy={80} r={16} fill="#ffb45455" stroke="#ffb454" strokeWidth={2} />
      <text x={130} y={84} fill="#e9eef3" fontSize={10} textAnchor="middle">
        Σw·x+b
      </text>
      <line x1={146} y1={80} x2={210} y2={80} stroke="#3ad98b" strokeWidth={3} />
      <circle cx={222} cy={80} r={10} fill="#3ad98b55" stroke="#3ad98b" />
      <text x={222} y={84} fill="#e9eef3" fontSize={10} textAnchor="middle">
        a
      </text>
      <text x={14} y={20} fill="#8b97a6" fontSize={11}>
        {t('brain.svgInputs')}
      </text>
      <text x={108} y={116} fill="#8b97a6" fontSize={11}>
        {t('brain.svgBias')}
      </text>
      <text x={196} y={60} fill="#8b97a6" fontSize={11}>
        {t('brain.svgOutput')}
      </text>
    </svg>
  );
}

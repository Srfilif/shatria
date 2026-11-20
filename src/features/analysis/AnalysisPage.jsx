/**
 * AnalysisPage.jsx — PGN game analysis with the bundled alpha-beta engine.
 *
 * The engine name is shown explicitly. Stockfish is optional (see
 * stockfishAdapter.js) and is only advertised when the files are present.
 */

import { useEffect, useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { Panel } from '../../shared/ui/cards.jsx';
import { Btn, ButtonGroup, FileButton, SecondaryButton } from '../../shared/ui/buttons.jsx';
import { Banner, Progress } from '../../shared/ui/feedback.jsx';
import { SelectInput, TextAreaInput } from '../../shared/ui/fields.jsx';
import { Grid2, PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { HistoryList, HistoryRow, OutcomeBadge } from '../../shared/ui/lists.jsx';
import { readFileAsText } from '../../shared/lib/files.js';
import { readLocalStorage, writeLocalStorage } from '../../shared/lib/storage.js';
import { analyzeGame, ENGINE_NAME } from '../../analysis/analyzer.js';
import { SAMPLE_PGN } from '../../analysis/samples.js';
import AnalysisReport from './AnalysisReport.jsx';

const DEPTH_KEY = 'chess-platform.analysisDepth';

export default function AnalysisPage() {
  const { lab } = useLab();
  const { toast } = useFeedback();
  const { t, formatDate } = useI18n();

  const [report, setReport] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pgnText, setPgnText] = useState('');
  const [depth, setDepth] = useState(() => Number(readLocalStorage(DEPTH_KEY)) || 2);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (lab.pendingAnalysisPgn) {
      setPgnText(lab.pendingAnalysisPgn);
      lab.pendingAnalysisPgn = null;
    }
  }, [lab]);

  if (report) {
    return (
      <AnalysisReport
        report={report}
        selected={selected}
        onSelect={setSelected}
        onReset={() => {
          setReport(null);
          setSelected(null);
        }}
      />
    );
  }

  const lastPgn = lab.profile.state.games.lastPgn;
  const recentGames = lab.profile.state.games.history.filter(game => game.mode === 'pvb').slice(0, 8);

  const runAnalysis = async text => {
    if (busy) return;
    const pgn = (text ?? pgnText).trim();
    if (!pgn) {
      setError(t('analysis.needPgn'));
      return;
    }
    setBusy(true);
    setError('');
    setProgress({ done: 0, total: 0, san: t('analysis.starting') });
    try {
      const result = await analyzeGame(pgn, {
        depth,
        maxPlies: depth >= 3 ? 80 : 240,
        onProgress: ({ done, total, san }) => setProgress({ done, total, san }),
      });
      setReport(result);
      setSelected(Math.max(0, result.moves.length - 1));
    } catch (err) {
      setError(t('analysis.failed', { error: err.message }));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <Stack>
      <PageHeader
        title={t('analysis.title')}
        subtitle={t('analysis.subtitle')}
        actions={
          <SecondaryButton size="sm" onClick={() => lab.navigate('dashboard')}>
            {t('analysis.back')}
          </SecondaryButton>
        }
      />

      <Grid2>
        <Panel>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <ButtonGroup>
              <FileButton
                label={t('analysis.upload')}
                accept=".pgn,.txt,text/plain"
                size="sm"
                onFile={async file => {
                  try {
                    setPgnText(await readFileAsText(file));
                    toast(t('analysis.loadedFile', { name: file.name }), 'success');
                  } catch {
                    toast(t('analysis.unreadableFile'), 'error');
                  }
                }}
              />
              <SecondaryButton
                size="sm"
                disabled={!lastPgn}
                onClick={() => {
                  if (!lastPgn) {
                    toast(t('analysis.noLastGame'), 'warn');
                    return;
                  }
                  setPgnText(lastPgn);
                  runAnalysis(lastPgn);
                }}
              >
                {t('analysis.lastGame')}
              </SecondaryButton>
              <SecondaryButton size="sm" onClick={() => setPgnText(SAMPLE_PGN)}>
                {t('analysis.sample')}
              </SecondaryButton>
            </ButtonGroup>
            <div className="w-56">
              <SelectInput
                label={t('analysis.depth')}
                options={[
                  { value: 1, label: t('analysis.depth1') },
                  { value: 2, label: t('analysis.depth2') },
                  { value: 3, label: t('analysis.depth3') },
                ]}
                value={Math.min(3, depth)}
                onChange={value => {
                  setDepth(Number(value));
                  writeLocalStorage(DEPTH_KEY, value);
                  toast(t(Number(value) >= 3 ? 'analysis.depthSlow' : 'analysis.depthSet', { depth: value }), 'info');
                }}
              />
            </div>
          </div>

          <TextAreaInput
            label="PGN"
            value={pgnText}
            onChange={setPgnText}
            rows={12}
            mono
            disabled={busy}
            placeholder={t('analysis.placeholder')}
          />

          <div className="mt-3">
            <Btn onClick={() => runAnalysis()} disabled={busy}>
              {busy ? t('analysis.analysing') : t('analysis.run')}
            </Btn>
          </div>

          {progress && (
            <div className="mt-3">
              <Progress
                value={progress.total ? progress.done / progress.total : 0}
                label={
                  progress.total
                    ? t('analysis.progress', { done: progress.done, total: progress.total, san: progress.san })
                    : t('analysis.starting')
                }
              />
              <p className="mt-1 text-xs text-muted">
                {t('analysis.engineLine', { engine: ENGINE_NAME, depth })}
              </p>
            </div>
          )}
          {error && (
            <div className="mt-3">
              <Banner tone="danger">{error}</Banner>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">{t('analysis.localNote')}</p>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title={t('analysis.lastBotGames')}>
            {recentGames.length ? (
              <HistoryList>
                {recentGames.map((game, index) => (
                  <HistoryRow
                    key={index}
                    icon={
                      <OutcomeBadge tone={game.outcome === 'win' ? 'success' : game.outcome === 'loss' ? 'danger' : 'muted'}>
                        {game.outcome === 'win' ? 'W' : game.outcome === 'loss' ? 'L' : 'D'}
                      </OutcomeBadge>
                    }
                    title={game.opponent || t('analysis.botFallback')}
                    sub={t('analysis.gameSub', { moves: game.moves, date: formatDate(game.at) })}
                  />
                ))}
              </HistoryList>
            ) : (
              <p className="text-sm text-muted">{t('analysis.noBotGames')}</p>
            )}
          </Panel>

          <Panel title={t('analysis.featuresTitle')}>
            <ul className="list-inside list-disc text-sm text-muted">
              <li>{t('analysis.feature1')}</li>
              <li>{t('analysis.feature2')}</li>
              <li>{t('analysis.feature3')}</li>
              <li>{t('analysis.feature4')}</li>
              <li>{t('analysis.feature5')}</li>
            </ul>
          </Panel>
        </div>
      </Grid2>
    </Stack>
  );
}

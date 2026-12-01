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
import { PageHeader, Stack } from '../../shared/ui/layout.jsx';
import { datedFilename, downloadFile, readFileAsText } from '../../shared/lib/files.js';
import { readLocalStorage, writeLocalStorage } from '../../shared/lib/storage.js';
import { analyzeGame, ENGINE_NAME } from '../../analysis/analyzer.js';
import { SAMPLE_PGN } from '../../analysis/samples.js';
import AnalysisReport from './AnalysisReport.jsx';
import SavedGames from './SavedGames.jsx';
import useSavedGames from './useSavedGames.js';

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

  const [gameId, setGameId] = useState(null); // saved game being analysed (if any)
  const { games: savedGames, remove, saveAnalysis, share, unshare, copy } = useSavedGames();
  const lastPgn = lab.profile.state.games.lastPgn;

  const runAnalysis = async (text, fromGameId = null) => {
    if (busy) return;
    const pgn = (text ?? pgnText).trim();
    if (!pgn) {
      setError(t('analysis.needPgn'));
      return;
    }
    setBusy(true);
    setError('');
    setGameId(fromGameId);
    setProgress({ done: 0, total: 0, san: t('analysis.starting') });
    try {
      const result = await analyzeGame(pgn, {
        depth,
        maxPlies: depth >= 3 ? 80 : 240,
        onProgress: ({ done, total, san }) => setProgress({ done, total, san }),
      });
      if (fromGameId) {
        // Keep the accuracy of the player's own side on the saved game.
        const own = savedGames.find(game => game.id === fromGameId)?.playerColor === 'b'
          ? result.summary.blackAccuracy
          : result.summary.whiteAccuracy;
        saveAnalysis(fromGameId, {
          accuracy: own ?? result.summary.accuracy,
          avgCpLoss: result.summary.avgCpLoss,
          blunders: result.summary.counts.blunder || 0,
          depth,
        });
      }
      setReport(result);
      setSelected(Math.max(0, result.moves.length - 1));
    } catch (err) {
      setError(t('analysis.failed', { error: err.message }));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  // A game sent from Play or the profile library is analysed right away.
  useEffect(() => {
    const pending = lab.pendingAnalysisPgn;
    if (!pending) return;
    const fromGameId = lab.pendingAnalysisGameId || null;
    lab.pendingAnalysisPgn = null;
    lab.pendingAnalysisGameId = null;
    setPgnText(pending);
    if (fromGameId) runAnalysis(pending, fromGameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
          setGameId(null);
        }}
      />
    );
  }

  const downloadGame = game =>
    downloadFile(datedFilename(`shatria-${game.id}`, 'pgn'), game.pgn, 'application/x-chess-pgn');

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

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel>
          <div className="mb-4 flex flex-col gap-4">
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
            <div className="w-full sm:max-w-sm">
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
            rows={14}
            mono
            disabled={busy}
            placeholder={t('analysis.placeholder')}
          />

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-separator pt-4">
            <Btn onClick={() => runAnalysis()} disabled={busy}>
              {busy ? t('analysis.analysing') : t('analysis.run')}
            </Btn>
            <p className="min-w-0 flex-1 basis-60 text-xs leading-relaxed text-muted">{t('analysis.localNote')}</p>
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
        </Panel>

        <div className="flex flex-col gap-4 lg:sticky lg:top-4">
          <Panel title={t('analysis.savedGames')} subtitle={t('analysis.savedGamesSub')}>
            <SavedGames
              games={savedGames}
              onAnalyze={game => {
                setPgnText(game.pgn);
                runAnalysis(game.pgn, game.id);
              }}
              onDownload={downloadGame}
              onDelete={remove}
              onShare={share}
              onUnshare={unshare}
              onCopyLink={copy}
            />
          </Panel>

          <Panel title={t('analysis.featuresTitle')}>
            <ul className="flex flex-col gap-2.5 text-sm">
              {[1, 2, 3, 4, 5].map(n => (
                <li key={n} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-bold text-accent-soft-foreground"
                  >
                    ✓
                  </span>
                  <span className="text-muted">{t(`analysis.feature${n}`)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </Stack>
  );
}

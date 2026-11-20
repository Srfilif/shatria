/**
 * PuzzleSession.jsx — One puzzle attempt: owns which puzzle runs and whether
 * the session board or the result report shows.
 */

import { useState } from 'react';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';
import { localizePuzzle } from '../../shared/i18n/content.js';
import SessionRun from './SessionRun.jsx';
import ResultView from './ResultView.jsx';

export default function PuzzleSession({ initialPuzzle, theme, onBack }) {
  const { lab } = useLab();
  const { locale } = useI18n();
  const trainer = lab.tacticsTrainer;
  const [puzzle, setPuzzle] = useState(initialPuzzle);
  const [runId, setRunId] = useState(0);
  const [result, setResult] = useState(null);

  const startPuzzle = next => {
    if (!next) return;
    setPuzzle(next);
    setResult(null);
    setRunId(id => id + 1);
  };

  if (result) {
    return (
      <ResultView
        result={{ ...result, puzzle: localizePuzzle(result.puzzle, locale) }}
        onNext={() => {
          lab.tacticsJustSolved = result.solved;
          startPuzzle(trainer.nextPuzzle({ theme, reviewFailed: !result.solved && trainer.failedPuzzleCount() > 0 }));
        }}
        onRetry={() => startPuzzle(result.puzzle)}
        onReviewFailed={() => startPuzzle(trainer.nextPuzzle({ theme, reviewFailed: true }))}
        onBack={onBack}
      />
    );
  }

  // No locale in the key: switching language mid-attempt must not wipe progress.
  return <SessionRun key={`${puzzle.id}-${runId}`} puzzle={localizePuzzle(puzzle, locale)} onDone={setResult} onLeave={onBack} />;
}

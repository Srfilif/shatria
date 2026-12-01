/**
 * platform.test.mjs — Learning platform, content and analysis tests.
 *
 * Run with: npm test  (smoke + platform suites)
 *
 * These tests exercise real modules only: no DOM, no mocks of the chess rules.
 */

import assert from 'node:assert/strict';
import { ChessGame } from '../src/chess/game.js';
import {
  validateFen, parsePgn, buildPgn, moveToSan, moveToUci, findMoveBySan,
  validateUciLine, START_FEN,
} from '../src/chess/notation.js';
import { parseFen, toFen } from '../src/chess/board.js';
import { getLegalMoves, isInCheck } from '../src/chess/rules.js';
import { LEVELS, allCurriculumLessons } from '../src/academy/curriculum.js';
import {
  PUZZLES, THEMES, dailyPuzzle, getPuzzle, TacticsTrainer,
} from '../src/platform/tactics.js';
import {
  levelInfo, achievementViews, missionViews, levelUnlocked, lessonUnlocked,
} from '../src/platform/gamification.js';
import { ProfileStore, createMemoryStorage, dayKey } from '../src/platform/profile.js';
import { diffForImport, localProgressSnapshot } from '../src/platform/progressSync.js';
import { ContentStore, validateLesson, withCustomLessons } from '../src/platform/contentStore.js';
import {
  analyzePosition, analyzeGame, classifyMove, formatEvaluation, ENGINE_NAME,
} from '../src/analysis/analyzer.js';
import { BOT_LEVELS, chooseBotMove, seededRandom } from '../src/ai/botLevels.js';
import { SAMPLE_PGN } from '../src/analysis/samples.js';

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
let passed = 0;
let failed = 0;

// ---------------------------------------------------------------------------
// Notation, FEN / PGN round-trips and the game controller
// ---------------------------------------------------------------------------
console.log('\nnotation & game controller');

test('FEN validation accepts the start position and rejects garbage', () => {
  assert.equal(validateFen(START_FEN).valid, true);
  assert.equal(validateFen('not a fen').valid, false);
  assert.equal(validateFen('8/8/8/8/8/8/8/8 w - - 0 1').valid, false, 'no kings');
  assert.equal(validateFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1').valid, true);
});

test('SAN includes check and mate suffixes', () => {
  const game = new ChessGame();
  assert.equal(game.makeMove(findMoveBySan(game.state, 'e4')).san, 'e4');
  assert.equal(game.makeMove(findMoveBySan(game.state, 'e5')).san, 'e5');
  assert.equal(game.makeMove(findMoveBySan(game.state, 'Bc4')).san, 'Bc4');
  assert.equal(game.makeMove(findMoveBySan(game.state, 'Nc6')).san, 'Nc6');
  assert.equal(game.makeMove(findMoveBySan(game.state, 'Qh5')).san, 'Qh5');
  assert.equal(game.makeMove(findMoveBySan(game.state, 'Nf6')).san, 'Nf6');
  const mate = game.makeMove(findMoveBySan(game.state, 'Qxf7#'));
  assert.equal(mate.san, 'Qxf7#');
  assert.equal(game.status.result, 'checkmate');
  assert.equal(game.status.winner, 'w');
});

test('PGN export and reload preserve moves and result', () => {
  const game = new ChessGame();
  const pgn = `1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;
  const loaded = game.loadPgn(pgn);
  assert.equal(loaded.moves, 7);
  assert.equal(game.history.at(-1).san, 'Qxf7#');

  const exported = game.toPgn({ White: 'Learner', Black: 'Bot' });
  assert.match(exported, /\[White "Learner"\]/);
  assert.match(exported, /1-0/);

  const replay = new ChessGame();
  replay.loadPgn(exported);
  assert.equal(replay.history.length, 7);
  assert.equal(replay.toFen(), game.toFen());
});

test('undo and redo keep the position consistent', () => {
  const game = new ChessGame();
  game.makeMove(findMoveBySan(game.state, 'e4'));
  const afterE4 = game.toFen();
  assert.equal(game.undo(), true);
  assert.equal(game.toFen(), START_FEN);
  assert.equal(game.redo(), true);
  assert.equal(game.toFen(), afterE4);
  assert.equal(game.redo(), false);
});

test('reset preserves listeners (regression for panel rebinding)', () => {
  const game = new ChessGame();
  let moves = 0;
  game.on('move', () => { moves++; });
  game.makeMove(findMoveBySan(game.state, 'd4'));
  game.reset();
  game.makeMove(findMoveBySan(game.state, 'c4'));
  assert.equal(moves, 2);
});

test('special moves are reachable: castling and en passant', () => {
  const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
  const castleGame = new ChessGame(castleFen);
  const castle = findMoveBySan(castleGame.state, 'O-O');
  assert.ok(castle, 'white kingside castling is legal');
  castleGame.makeMove(castle);
  assert.match(castleGame.toFen(), /^r3k2r\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/R4RK1 b kq/);

  const epFen = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2';
  const epGame = new ChessGame(epFen);
  const ep = findMoveBySan(epGame.state, 'exd6');
  assert.ok(ep, 'en passant capture is legal');
  epGame.makeMove(ep);
  assert.equal(epGame.pieceAt(3 * 8 + 3), null, 'captured pawn removed from d5');
});

test('UCI line validation rejects illegal moves and false mate claims', () => {
  assert.equal(validateUciLine('6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1', ['d1d8'], { expectMate: true }).valid, true);
  assert.equal(validateUciLine('6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1', ['a1a2'], { expectMate: true }).valid, false);
  assert.equal(validateUciLine('6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1', ['a1a3']).valid, false);
});

// ---------------------------------------------------------------------------
// Curriculum and puzzle content
// ---------------------------------------------------------------------------
console.log('\nacademy content');

const lessons = allCurriculumLessons(LEVELS);

test('curriculum has 9 levels and 48 lessons with unique ids', () => {
  assert.equal(LEVELS.length, 9);
  assert.equal(lessons.length, 48);
  const ids = new Set(lessons.map(l => l.id));
  assert.equal(ids.size, 48);
});

test('every curriculum board position, solution and answer is valid', () => {
  for (const lesson of lessons) {
    assert.ok(lesson.title && lesson.summary, `lesson ${lesson.id} has a title and summary`);
    assert.ok(lesson.steps.length >= 2, `lesson ${lesson.id} has interactive steps`);
    for (const [index, step] of lesson.steps.entries()) {
      const tag = `${lesson.id} step ${index + 1}`;
      if (step.type === 'read' && step.board?.fen) {
        assert.equal(validateFen(step.board.fen).valid, true, `${tag} FEN`);
      }
      if (step.type === 'multiple-choice') {
        assert.ok(step.answer >= 0 && step.answer < step.options.length, `${tag} answer index`);
      }
      if (step.type === 'square') {
        assert.match(step.answer, /^[a-h][1-8]$/, `${tag} square`);
      }
      if (step.type === 'board-move') {
        const check = validateUciLine(step.fen, step.solution, { expectMate: step.mateIn === 1 });
        assert.equal(check.valid, true, `${tag}: ${check.errors.join('; ')}`);
      }
      if (step.type === 'explore-piece') {
        assert.equal(validateFen(step.fen).valid, true, `${tag} FEN`);
      }
      if (step.type === 'order') {
        assert.ok(step.items.length >= 2, `${tag} order items`);
      }
    }
  }
});

console.log('\ntactics content');

test('puzzle bank is complete and every line is legal', () => {
  assert.equal(PUZZLES.length, 12);
  assert.equal(new Set(PUZZLES.map(p => p.id)).size, 12);
  assert.ok(THEMES.length >= 6);
  for (const puzzle of PUZZLES) {
    assert.equal(validateFen(puzzle.fen).valid, true, `${puzzle.id} FEN`);
    const check = validateUciLine(puzzle.fen, puzzle.solution, { expectMate: puzzle.mateIn === 1 });
    assert.equal(check.valid, true, `${puzzle.id}: ${check.errors.join('; ')}`);
    assert.ok(puzzle.hints.length >= 2, `${puzzle.id} has progressive hints`);
    assert.ok(puzzle.explanation.length > 30, `${puzzle.id} has an explanation`);
  }
});

test('daily puzzle is deterministic per date', () => {
  const a = dailyPuzzle('2026-11-16');
  const b = dailyPuzzle('2026-11-16');
  const c = dailyPuzzle('2026-11-17');
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, c.id);
});

test('trainer chooses failed puzzles for review', () => {
  const storage = createMemoryStorage();
  const now = () => new Date('2026-11-16T10:00:00');
  const profile = new ProfileStore({ storage, now });
  const trainer = new TacticsTrainer(profile);
  const first = trainer.nextPuzzle();
  assert.ok(first);
  profile.recordTactic(first, { solved: false, timeMs: 5000, hintsUsed: 1 });
  assert.equal(trainer.failedPuzzleCount(), 1);
  const review = trainer.nextPuzzle({ reviewFailed: true });
  assert.equal(review.id, first.id);
  assert.equal(trainer.checkPly(first, first.solution[0]), true);
  assert.equal(trainer.checkPly(first, 'a1a2'), false);
});

// ---------------------------------------------------------------------------
// Gamification and profile persistence
// ---------------------------------------------------------------------------
console.log('\ngamification & profile');

test('level curve is monotonic and bounded', () => {
  let previous = 0;
  for (const xp of [0, 50, 100, 250, 500, 1000, 2000, 5000]) {
    const info = levelInfo(xp);
    assert.ok(info.level >= 1 && info.level <= 99);
    assert.ok(info.progress >= 0 && info.progress <= 1);
    assert.ok(info.level >= previous);
    previous = info.level;
  }
  assert.equal(levelInfo(0).level, 1);
});

test('level unlock requires 60% of the previous level', () => {
  const completed = {};
  assert.equal(levelUnlocked(LEVELS, 0, completed), true);
  assert.equal(levelUnlocked(LEVELS, 1, completed), false);
  // Complete 60% of level 0 (only one lesson in level 0).
  completed[LEVELS[0].units[0].lessons[0].id] = { completedAt: 'x' };
  assert.equal(levelUnlocked(LEVELS, 1, completed), true);
  assert.equal(lessonUnlocked(LEVELS[1], 1, completed), false);
});

test('profile persists XP, streak, missions and achievements', () => {
  let now = new Date('2026-11-16T10:00:00');
  const storage = createMemoryStorage();
  const profile = new ProfileStore({ storage, now: () => now });
  const lesson = { id: 'l0-board', title: 'Board', xp: 40 };

  const first = profile.completeLesson(lesson, { score: 1 });
  assert.equal(first.firstTime, true);
  assert.ok(first.xp >= 40);
  assert.equal(profile.currentStreak, 1);
  assert.ok(profile.state.achievements['first-lesson'], 'first lesson achievement awarded');

  const missions = profile.getMissions();
  assert.equal(missions.find(m => m.id === 'daily-lesson').complete, true);
  const claimed = profile.claimMission('daily-lesson');
  assert.equal(claimed.ok, true);
  assert.equal(profile.claimMission('daily-lesson').ok, false, 'cannot claim twice');

  now = new Date('2026-11-17T09:00:00');
  profile.completeLesson({ ...lesson, id: 'l0-next', title: 'Next' }, { score: 1 });
  assert.equal(profile.currentStreak, 2, 'consecutive day extends streak');

  // Persist and reload.
  const reloaded = new ProfileStore({ storage, now: () => now });
  assert.equal(reloaded.state.xp, profile.state.xp);
  assert.equal(reloaded.currentStreak, 2);
});

test('streak expires after a missed day', () => {
  let now = new Date('2026-11-16T10:00:00');
  const profile = new ProfileStore({ storage: createMemoryStorage(), now: () => now });
  profile.completeLesson({ id: 'l-streak', title: 'Streak', xp: 10 });
  assert.equal(profile.currentStreak, 1);
  now = new Date('2026-11-18T10:00:00');
  assert.equal(profile.currentStreak, 0);
});

test('tactics rating moves in the expected direction', () => {
  const profile = new ProfileStore({ storage: createMemoryStorage(), now: () => new Date('2026-11-16T10:00:00') });
  const puzzle = PUZZLES[0];
  const before = profile.state.tactics.rating;
  const solved = profile.recordTactic(puzzle, { solved: true, timeMs: 4000, hintsUsed: 0 });
  assert.ok(solved.ratingAfter > before, 'winning against an equal puzzle raises rating');
  assert.equal(solved.delta, solved.ratingAfter - before);
  const failed = profile.recordTactic(puzzle, { solved: false, timeMs: 9000, hintsUsed: 2 });
  assert.ok(failed.ratingAfter <= solved.ratingAfter);
  assert.equal(profile.state.tactics.streak, 0);
  assert.ok(profile.state.tactics.failed[puzzle.id]);
});

test('every interactive lesson step starts from a playable position with a legal solution', () => {
  // A position that is already drawn (K+B vs K, stalemate…) makes the board refuse every move.
  for (const lesson of allCurriculumLessons(LEVELS)) {
    lesson.steps.forEach((step, index) => {
      if (step.type !== 'board-move' && step.type !== 'explore-piece') return;
      const where = `${lesson.id} step ${index + 1}`;
      const game = new ChessGame(step.fen);
      assert.equal(game.status.over, false, `${where}: the position is already over (${game.status.result})`);
      if (step.solution?.length) {
        const legal = getLegalMoves(game.state).map(m => `${'abcdefgh'[m.from % 8]}${8 - Math.floor(m.from / 8)}${'abcdefgh'[m.to % 8]}${8 - Math.floor(m.to / 8)}`);
        assert.ok(legal.includes(step.solution[0].slice(0, 4)), `${where}: solution ${step.solution[0]} is not legal`);
      }
    });
  }
});

test('game recording updates wins, losses and last PGN', () => {
  const profile = new ProfileStore({ storage: createMemoryStorage(), now: () => new Date('2026-11-16T10:00:00') });
  profile.recordGame({ outcome: 'win', mode: 'pvb', moves: 30, pgn: SAMPLE_PGN, opponent: 'Easy' });
  profile.recordGame({ outcome: 'loss', mode: 'pvb', moves: 20, opponent: 'Easy' });
  profile.recordGame({ outcome: 'draw', mode: 'pvb', moves: 40, opponent: 'Easy' });
  const summary = profile.getSummary();
  assert.equal(summary.gamesPlayed, 3);
  assert.equal(summary.wins, 1);
  assert.equal(summary.losses, 1);
  assert.equal(summary.draws, 1);
  assert.equal(profile.state.games.lastPgn, SAMPLE_PGN);
});

test('saved games keep their PGN, take an analysis summary and can be deleted', () => {
  const storage = createMemoryStorage();
  const profile = new ProfileStore({ storage, now: () => new Date('2026-11-16T10:00:00') });
  const { gameId } = profile.recordGame({ outcome: 'win', moves: 30, pgn: SAMPLE_PGN, opponent: 'Easy', playerColor: 'b' });
  const [game] = profile.state.games.history;
  assert.equal(game.id, gameId);
  assert.equal(game.pgn, SAMPLE_PGN);
  assert.equal(profile.attachAnalysis(gameId, { accuracy: 81.5, blunders: 1 }), true);
  assert.equal(profile.attachAnalysis('missing', { accuracy: 1 }), false);
  assert.equal(new ProfileStore({ storage }).state.games.history[0].analysis.accuracy, 81.5);
  assert.equal(profile.deleteGame(gameId), true);
  assert.equal(profile.state.games.history.length, 0);
  assert.equal(profile.deleteGame(gameId), false);
});

test('account games merge into the local library without touching counters', () => {
  const profile = new ProfileStore({ storage: createMemoryStorage(), now: () => new Date('2026-11-16T10:00:00') });
  const { gameId } = profile.recordGame({ id: 'same-id', outcome: 'win', moves: 10, pgn: SAMPLE_PGN });
  assert.equal(gameId, 'same-id');
  const remote = [
    { id: 'same-id', pgn: SAMPLE_PGN, shareToken: 'tok-123456', accuracy: 90, createdAt: '2026-11-16T10:00:00.000Z', outcome: 'win' },
    { id: 'other-device', pgn: SAMPLE_PGN, accuracy: null, createdAt: '2026-11-15T10:00:00.000Z', outcome: 'loss', moves: 22, opponent: 'Bot', playerColor: 'b' },
    { id: 'no-pgn', pgn: null, createdAt: '2026-11-14T10:00:00.000Z', outcome: 'draw' },
  ];
  assert.equal(profile.mergeRemoteGames(remote), true);
  const history = profile.state.games.history;
  assert.equal(history.length, 2, 'a game without PGN is not library material');
  assert.equal(history[0].shareToken, 'tok-123456');
  assert.equal(history[0].analysis.accuracy, 90);
  assert.equal(history[1].id, 'other-device');
  assert.equal(profile.state.games.played, 1, 'counters were already paid and stay untouched');
  assert.equal(profile.mergeRemoteGames(remote), false, 'merging twice changes nothing');
  assert.equal(profile.setShareToken('same-id', null), true);
  assert.equal(profile.state.games.history[0].shareToken, undefined);
});

test('profile export / import / reset are real data operations', () => {
  const profile = new ProfileStore({ storage: createMemoryStorage(), now: () => new Date('2026-11-16T10:00:00') });
  profile.completeLesson({ id: 'l-export', title: 'Export', xp: 20 });
  const json = profile.exportJson();
  const restored = new ProfileStore({ storage: createMemoryStorage(), now: () => new Date('2026-11-16T10:00:00') });
  const summary = restored.importJson(json);
  assert.equal(summary.lessonsCompleted, 1);
  assert.throws(() => restored.importJson('{bad json'), /not valid JSON/);
  restored.reset();
  assert.equal(restored.getSummary().lessonsCompleted, 0);
});

test('mission and achievement views are derived, not hard-coded', () => {
  const state = {
    lessons: { a: {} }, tactics: { solved: 3, bestStreak: 1 }, games: { played: 0, wins: 0 },
    xp: 100, achievements: {}, daily: { lessons: 1, tactics: 3, xp: 30, exercises: 2, games: 0, missionsClaimed: [] },
  };
  const missions = missionViews(state);
  assert.equal(missions.find(m => m.id === 'daily-tactics').complete, true);
  assert.equal(missions.find(m => m.id === 'daily-game').complete, false);
  const achievements = achievementViews(state);
  assert.equal(achievements.find(a => a.id === 'first-lesson').earned, false);
  assert.equal(achievements.find(a => a.id === 'first-tactic').earned, false);
});

// ---------------------------------------------------------------------------
// Content administration
// ---------------------------------------------------------------------------
console.log('\ncontent administration');

const validLesson = {
  id: 'custom-test-lesson',
  title: 'Custom test lesson',
  summary: 'A lesson created by the tests.',
  objectives: ['Validate a position'],
  xp: 35,
  levelId: 0,
  unitTitle: 'Tests',
  steps: [
    {
      type: 'board-move',
      fen: PUZZLES[0].fen,
      prompt: 'Find mate.',
      solution: PUZZLES[0].solution,
      mateIn: 1,
      explanation: 'The rook mates on the back rank.',
    },
  ],
};

test('lesson validation rejects bad content and accepts a real board exercise', () => {
  assert.equal(validateLesson({ ...validLesson, id: 'BAD ID' }).valid, false);
  assert.equal(validateLesson({ ...validLesson, steps: [] }).valid, false);
  assert.equal(validateLesson({
    ...validLesson,
    steps: [{ type: 'board-move', fen: PUZZLES[0].fen, prompt: 'x', solution: ['a1a3'] }],
  }).valid, false);
  assert.equal(validateLesson(validLesson).valid, true);
});

test('draft -> publish -> version -> restore workflow', () => {
  const store = new ContentStore({ storage: createMemoryStorage() });
  assert.equal(store.saveDraft(validLesson).ok, true);
  assert.equal(store.publish(validLesson.id).ok, true);
  assert.equal(store.publishedLessons().length, 1);

  const edited = { ...validLesson, title: 'Edited title' };
  assert.equal(store.saveDraft(edited).ok, true);
  assert.equal(store.get(validLesson.id).lesson.title, 'Edited title');
  assert.equal(store.versions(validLesson.id).length, 1);
  assert.equal(store.get(validLesson.id).status, 'published', 'editing a published lesson keeps it published');

  assert.equal(store.restoreVersion(validLesson.id, 1).ok, true);
  assert.equal(store.get(validLesson.id).lesson.title, 'Custom test lesson');
  assert.equal(store.get(validLesson.id).status, 'draft', 'restore creates a draft');

  assert.equal(store.unpublish(validLesson.id).ok, true);
  assert.equal(store.publishedLessons().length, 0);

  const exported = store.exportJson();
  const other = new ContentStore({ storage: createMemoryStorage() });
  assert.equal(other.importJson(exported), 1);
  assert.throws(() => other.importJson('{"nope":1}'), /missing items|Invalid content/i);
});

test('published custom lessons merge into the curriculum without mutation', () => {
  const levels = withCustomLessons(LEVELS, [validLesson]);
  assert.equal(levels[0].units.at(-1).lessons[0].id, validLesson.id);
  assert.equal(allCurriculumLessons(levels).length, 49);
  assert.equal(allCurriculumLessons(LEVELS).length, 48, 'built-in curriculum unchanged');
});

// ---------------------------------------------------------------------------
// Analysis and bots
// ---------------------------------------------------------------------------
console.log('\nanalysis & bots');

test('position analysis returns a legal best move', () => {
  const result = analyzePosition(START_FEN, { depth: 1 });
  assert.ok(result.bestMove);
  assert.ok(result.bestSan);
  assert.ok(result.moves.length >= 20);
  const legal = getLegalMoves(parseFen(START_FEN));
  assert.ok(legal.some(m => m.from === result.bestMove.from && m.to === result.bestMove.to));
});

test('PGN analysis produces classifications, accuracy and key moments', async () => {
  const report = await analyzeGame(SAMPLE_PGN, { depth: 1, maxPlies: 40 });
  assert.equal(report.engine, ENGINE_NAME);
  assert.equal(report.moves.length, 7);
  assert.match(report.result, /1-0/);
  for (const move of report.moves) {
    assert.ok(move.classification in {
      forced: 1, precise: 1, excellent: 1, good: 1, inaccuracy: 1, mistake: 1, blunder: 1,
    });
    assert.ok(move.accuracy >= 0 && move.accuracy <= 100);
  }
  assert.ok(report.summary.accuracy > 0);
  assert.ok(Array.isArray(report.summary.recommendations));
  assert.equal(report.positionEvals.length, report.moves.length + 1);
});

test('classification thresholds are stable and readable', () => {
  assert.equal(classifyMove(0, { forced: true }).key, 'forced');
  assert.equal(classifyMove(0).key, 'excellent');
  assert.equal(classifyMove(20).key, 'good');
  assert.equal(classifyMove(70).key, 'inaccuracy');
  assert.equal(classifyMove(180).key, 'mistake');
  assert.equal(classifyMove(900).key, 'blunder');
  assert.equal(formatEvaluation(125), '+1.25');
  assert.equal(formatEvaluation(-40), '-0.40');
});

test('analysis rejects an oversized PGN before doing any work', async () => {
  await assert.rejects(
    () => analyzeGame('1. e4 '.repeat(40_000), { depth: 1 }),
    /PGN too large/,
  );
});

test('sample PGNs are legal', () => {
  const parsed = parsePgn(SAMPLE_PGN);
  assert.equal(parsed.moves.length, 7);
  assert.equal(parsed.result, '1-0');
  const state = parseFen(parsed.finalFen);
  assert.equal(isInCheck(state), true);
  assert.equal(getLegalMoves(state).length, 0);
});

test('named bot levels always return legal moves', () => {
  const state = parseFen(START_FEN);
  const moves = getLegalMoves(state);
  const rng = seededRandom(42);
  for (const level of BOT_LEVELS) {
    const pick = chooseBotMove(level.id, state, moves, { rng });
    assert.ok(pick.move, `${level.id} returned a move`);
    assert.ok(moves.some(m => m.from === pick.move.from && m.to === pick.move.to), `${level.id} move is legal`);
  }
  const strongest = chooseBotMove('level-6', state, moves, { rng: seededRandom(7) });
  assert.equal(strongest.blundered, false);
});

test('built PGN is re-parseable', () => {
  const pgn = buildPgn({ headers: { White: 'A', Black: 'B' }, sans: ['e4', 'e5', 'Bc4', 'Nc6'], result: '*' });
  const parsed = parsePgn(pgn);
  assert.equal(parsed.moves.length, 4);
  assert.equal(parsed.moves[0].uci, 'e2e4');
  assert.equal(parsed.moves[2].san, 'Bc4');
});

test('remote progress merges into the local profile without lowering counters', () => {
  const profile = new ProfileStore({
    storage: createMemoryStorage(),
    now: () => new Date('2026-11-20T10:00:00'),
  });
  profile.completeLesson({ id: 'l0-board', title: 'Board', xp: 40 }, { score: 0.5 });
  profile.recordExercise('l0-board:0', true);
  profile.recordExercise('l0-board:0', false);
  const xpBefore = profile.state.xp;

  const merged = profile.mergeRemoteProgress({
    lessons: [
      { lessonId: 'l0-board', attempts: 1, bestScore: 0.7, completedAt: '2026-11-19T10:00:00.000Z', levelId: 0 },
      { lessonId: 'l1-remote', attempts: 2, bestScore: 1, completedAt: '2026-11-18T10:00:00.000Z', levelId: 1 },
    ],
    exercises: [
      { key: 'l0-board:0', attempts: 5, correct: 3, firstCorrect: true, lastAt: '2026-11-19T11:00:00.000Z' },
      { key: 'l1-remote:0', attempts: 1, correct: 1, firstCorrect: true, lastAt: '2026-11-18T11:00:00.000Z' },
    ],
  });

  assert.equal(merged.lessons, 2);
  assert.equal(merged.exercises, 2);
  assert.equal(profile.state.lessons['l0-board'].attempts, 1, 'local attempts are kept');
  assert.equal(profile.state.lessons['l0-board'].bestScore, 0.7, 'best score moves up');
  assert.equal(
    profile.state.lessons['l0-board'].completedAt,
    '2026-11-19T10:00:00.000Z',
    'the earliest completion date wins',
  );
  assert.equal(profile.state.lessons['l1-remote'].levelId, 1);
  assert.equal(profile.state.exercises['l0-board:0'].attempts, 5);
  assert.equal(profile.state.exercises['l0-board:0'].correct, 3);
  assert.equal(profile.state.xp, xpBefore, 'merging account progress never pays local XP');
});

test('diffForImport sends only progress the account does not already know', () => {
  const profile = new ProfileStore({
    storage: createMemoryStorage(),
    now: () => new Date('2026-11-20T10:00:00'),
  });
  profile.completeLesson({ id: 'local-only', title: 'Local', xp: 10 });
  profile.recordExercise('local-only:0', true);
  const local = localProgressSnapshot(profile.state);

  const empty = diffForImport(local, { lessons: [], exercises: [] });
  assert.equal(empty.lessons.length, 1);
  assert.equal(empty.lessons[0].lessonId, 'local-only');
  assert.equal(empty.exercises.length, 1);
  assert.equal(empty.exercises[0].key, 'local-only:0');

  const ahead = diffForImport(local, {
    lessons: [{ lessonId: 'local-only', attempts: 9, bestScore: 1, completedAt: '2026-11-01T10:00:00.000Z' }],
    exercises: [{
      key: 'local-only:0', attempts: 9, correct: 9, firstCorrect: true,
      lastAt: '2026-11-25T10:00:00.000Z',
    }],
  });
  assert.equal(ahead.lessons.length, 0, 'server attempts/completion are ahead');
  assert.equal(ahead.exercises.length, 0, 'server exercise counters are ahead');
});

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`  ✔ ${name}`);
  } catch (err) {
    failed++;
    process.exitCode = 1;
    console.error(`  ✘ ${name}\n    ${err.stack?.split('\n').slice(0, 4).join('\n    ') || err.message}`);
  }
}

console.log(`\nplatform: ${passed} passed, ${failed} failed`);

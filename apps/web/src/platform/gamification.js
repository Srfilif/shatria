/**
 * gamification.js — Pure rules for levels, missions and achievements.
 *
 * No DOM, no storage: this module is deterministic and testable.
 */

export const ACHIEVEMENTS = [
  { id: 'first-lesson', icon: '🌱', title: 'First steps', description: 'Complete your first lesson.', xp: 20, check: s => Object.keys(s.lessons).length >= 1 },
  { id: 'five-lessons', icon: '📘', title: 'Curious mind', description: 'Complete 5 lessons.', xp: 30, check: s => Object.keys(s.lessons).length >= 5 },
  { id: 'fifteen-lessons', icon: '🎓', title: 'Academy student', description: 'Complete 15 lessons.', xp: 60, check: s => Object.keys(s.lessons).length >= 15 },
  { id: 'thirty-lessons', icon: '🏛️', title: 'Academy scholar', description: 'Complete 30 lessons.', xp: 100, check: s => Object.keys(s.lessons).length >= 30 },

  { id: 'first-tactic', icon: '🎯', title: 'Sharp eye', description: 'Solve your first tactic.', xp: 20, check: s => s.tactics.solved >= 1 },
  { id: 'ten-tactics', icon: '🗡️', title: 'Tactician', description: 'Solve 10 tactics.', xp: 40, check: s => s.tactics.solved >= 10 },
  { id: 'fifty-tactics', icon: '⚔️', title: 'Tactical weapon', description: 'Solve 50 tactics.', xp: 100, check: s => s.tactics.solved >= 50 },

  { id: 'streak-3', icon: '🔥', title: 'Warming up', description: 'Reach a 3-day streak.', xp: 30, check: s => s.streak.best >= 3 },
  { id: 'streak-7', icon: '🔥', title: 'One week strong', description: 'Reach a 7-day streak.', xp: 60, check: s => s.streak.best >= 7 },
  { id: 'streak-30', icon: '🌟', title: 'Unbreakable', description: 'Reach a 30-day streak.', xp: 200, check: s => s.streak.best >= 30 },

  { id: 'first-game', icon: '♟️', title: 'On the board', description: 'Finish your first game.', xp: 20, check: s => s.games.played >= 1 },
  { id: 'ten-games', icon: '🏟️', title: 'Regular', description: 'Finish 10 games.', xp: 50, check: s => s.games.played >= 10 },
  { id: 'first-win', icon: '🏆', title: 'First victory', description: 'Win a game.', xp: 30, check: s => s.games.wins >= 1 },

  { id: 'xp-500', icon: '⚡', title: '500 XP', description: 'Earn 500 XP.', xp: 30, check: s => s.xp >= 500 },
  { id: 'xp-2000', icon: '💎', title: '2000 XP', description: 'Earn 2000 XP.', xp: 100, check: s => s.xp >= 2000 },

  { id: 'daily-hero', icon: '📅', title: 'Daily hero', description: 'Claim 4 daily missions in one day.', xp: 50, check: s => s.daily.missionsClaimed.length >= 4 },
];

export const MISSION_TEMPLATES = [
  {
    id: 'daily-lesson', icon: '📘', title: 'Complete 1 lesson', target: 1, xp: 20,
    progress: daily => daily.lessons,
  },
  {
    id: 'daily-tactics', icon: '🎯', title: 'Solve 3 tactics', target: 3, xp: 30,
    progress: daily => daily.tactics,
  },
  {
    id: 'daily-game', icon: '♟️', title: 'Play 1 game', target: 1, xp: 25,
    progress: daily => daily.games,
  },
  {
    id: 'daily-xp', icon: '⚡', title: 'Earn 50 XP today', target: 50, xp: 30,
    progress: daily => daily.xp,
  },
  {
    id: 'daily-exercises', icon: '✅', title: 'Answer 5 exercises correctly', target: 5, xp: 20,
    progress: daily => daily.exercises,
  },
];

/**
 * Player level curve: 100 XP for level 2, then +50 XP per level.
 * Returns a value with no "infinite XP" surprises.
 */
export function levelInfo(xp) {
  let level = 1;
  let remaining = Math.max(0, xp);
  let need = 100;
  while (remaining >= need && level < 99) {
    remaining -= need;
    level++;
    need = 100 + (level - 1) * 50;
  }
  return {
    level,
    xpIntoLevel: remaining,
    xpForNext: need,
    progress: Math.max(0, Math.min(1, remaining / need)),
    totalForNext: xp + (need - remaining),
  };
}

/** JSON serializable preview of achievements for the UI. */
export function achievementViews(state) {
  const earned = state.achievements || {};
  return ACHIEVEMENTS.map(a => ({
    id: a.id,
    icon: a.icon,
    title: a.title,
    description: a.description,
    xp: a.xp,
    earnedAt: earned[a.id] || null,
    earned: Boolean(earned[a.id]),
  }));
}

/** Mission views with live progress for today. */
export function missionViews(state) {
  const claimed = new Set((state.daily && state.daily.missionsClaimed) || []);
  return MISSION_TEMPLATES.map(m => {
    const progress = Math.max(0, m.progress(state.daily || {}));
    return {
      id: m.id,
      icon: m.icon,
      title: m.title,
      target: m.target,
      xp: m.xp,
      progress: Math.min(progress, m.target),
      complete: progress >= m.target,
      claimed: claimed.has(m.id),
    };
  });
}

/** Completion ratio of a level (0..1) based on lesson IDs. */
export function levelCompletion(level, completedLessons) {
  const lessons = level.units.flatMap(unit => unit.lessons);
  if (!lessons.length) return 0;
  const done = lessons.filter(lesson => completedLessons[lesson.id]).length;
  return done / lessons.length;
}

/**
 * Level unlock rule: level 0 is open; the next level opens when the previous
 * level is 60% complete. This keeps the path sequential without forcing a
 * perfectionist 100% before moving on.
 */
export function levelUnlocked(levels, levelIndex, completedLessons) {
  if (levelIndex <= 0) return true;
  for (let i = 0; i < levelIndex; i++) {
    if (levelCompletion(levels[i], completedLessons) < 0.6) return false;
  }
  return true;
}

/** Lessons inside an unlocked level remain sequential. */
export function lessonUnlocked(level, lessonIndex, completedLessons) {
  if (lessonIndex <= 0) return true;
  const lessons = level.units.flatMap(unit => unit.lessons);
  return Boolean(completedLessons[lessons[lessonIndex - 1].id]);
}

/**
 * First incomplete lesson in the path, or null when everything is done.
 * `levels` must be ordered.
 */
export function nextLesson(levels, completedLessons) {
  for (let li = 0; li < levels.length; li++) {
    if (!levelUnlocked(levels, li, completedLessons)) break;
    const lessons = levels[li].units.flatMap(unit => unit.lessons);
    for (let i = 0; i < lessons.length; i++) {
      if (!completedLessons[lessons[i].id] && lessonUnlocked(levels[li], i, completedLessons)) {
        return { level: levels[li], levelIndex: li, lesson: lessons[i], lessonIndex: i };
      }
    }
  }
  // Everything completed: return the last lesson for optional review.
  const last = levels[levels.length - 1];
  const lessons = last.units.flatMap(unit => unit.lessons);
  return { level: last, levelIndex: levels.length - 1, lesson: lessons[lessons.length - 1], review: true };
}

/** Aggregate all lessons in the curriculum. */
export function allLessons(levels) {
  return levels.flatMap(level =>
    level.units.flatMap(unit =>
      unit.lessons.map(lesson => ({ ...lesson, levelId: level.id, unitTitle: unit.title }))
    )
  );
}

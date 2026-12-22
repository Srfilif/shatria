/**
 * AuthProvider.jsx — Session, account wallet and cosmetics for the client.
 *
 * The API is the source of truth for the account (XP, coins, reputation,
 * ratings, inventory). This provider mirrors the latest returned payload,
 * applies the equipped cosmetics to the DOM, and exposes progression events
 * (`recordLesson`, `recordTactic`, `recordGame`) that pages fire after the
 * local, framework-free profile has already recorded the activity.
 *
 * Guests keep working exactly as before: the local profile still stores
 * lessons and tactics, and every server call becomes a no-op.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client.js';
import { getLab } from '../../lab.js';
import { profile } from '../../platform/profile.js';
import { diffForImport, localProgressSnapshot } from '../../platform/progressSync.js';
import { readLocalJson, writeLocalJson } from '../../shared/lib/storage.js';

const LOADOUT_KEY = 'chess-ai-lab.cosmetics.v1';

const EMPTY_STATE = {
  user: null,
  account: null,
  loadout: null,
  inventory: [],
  items: [],
};

const AuthContext = createContext(null);

/** Apply the equipped cosmetics globally; chess.css keys off these attributes. */
function applyCosmetics(loadout) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const board = String(loadout?.board || 'board-classic').replace(/^board-/, '');
  const pieces = String(loadout?.pieces || 'pieces-classic').replace(/^pieces-/, '');
  root.dataset.board = board;
  root.dataset.pieces = pieces;
}

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [state, setState] = useState(EMPTY_STATE);
  const [busy, setBusy] = useState(false);

  const hydrate = useCallback(payload => {
    setState({
      user: payload.user,
      account: payload.account,
      loadout: payload.loadout,
      inventory: payload.inventory || [],
      items: payload.items || [],
    });
    writeLocalJson(LOADOUT_KEY, payload.loadout);
    applyCosmetics(payload.loadout);
    // Keep the local learner identity in step with the account so the profile
    // header never shows a stale guest name after signing in.
    profile.updateUser({ name: payload.user.displayName, avatar: payload.user.avatar });
  }, []);

  const refreshLocalProgress = useCallback(() => {
    try { getLab().refresh(); } catch { /* the lab may not be mounted yet */ }
  }, []);

  /**
   * Reconcile local learning progress with the account.
   *
   * 1. Pull the server snapshot.
   * 2. Merge it into the local profile (so a new browser unlocks the path).
   * 3. Push only the entries the server is missing or knows worse about.
   *
   * Failures are silent: the local profile keeps working offline.
   */
  const syncLearning = useCallback(async () => {
    try {
      const remote = await api.progress();
      const merged = profile.mergeRemoteProgress(remote);
      if (merged.lessons || merged.exercises) refreshLocalProgress();

      const pending = diffForImport(localProgressSnapshot(profile.state), remote);
      if (!pending.lessons.length && !pending.exercises.length) return remote;

      const result = await api.importProgress(pending);
      hydrate(result);
      if (result.progress) {
        profile.mergeRemoteProgress(result.progress);
        refreshLocalProgress();
      }
      return result.progress || remote;
    } catch {
      return null;
    }
  }, [hydrate, refreshLocalProgress]);

  useEffect(() => {
    // Show the last equipped look immediately, before /me resolves.
    applyCosmetics(readLocalJson(LOADOUT_KEY, null));

    // The jsdom suite has no API server; skip the request instead of logging
    // a failed fetch for every rendered page.
    if (import.meta.env.MODE === 'test') {
      setStatus('guest');
      return undefined;
    }

    let cancelled = false;
    api.me()
      .then(payload => {
        if (cancelled) return;
        hydrate(payload);
        setStatus('authed');
        syncLearning();
      })
      .catch(() => {
        if (!cancelled) setStatus('guest');
      });
    return () => { cancelled = true; };
  }, [hydrate, syncLearning]);

  const authenticate = useCallback(async action => {
    setBusy(true);
    try {
      const payload = await action();
      hydrate(payload);
      setStatus('authed');
      syncLearning();
      return payload;
    } finally {
      setBusy(false);
    }
  }, [hydrate, syncLearning]);

  /**
   * A password sign-in may stop at the second factor: the API answers
   * `{ mfaRequired, challenge }` and no session exists yet. In that case the
   * result is returned untouched and the page asks for the code.
   */
  const signIn = useCallback(async credentials => {
    setBusy(true);
    try {
      const result = await api.login(credentials);
      if (result?.mfaRequired) return result;
      hydrate(result);
      setStatus('authed');
      syncLearning();
      return result;
    } finally {
      setBusy(false);
    }
  }, [hydrate, syncLearning]);

  const completeMfa = useCallback(
    body => authenticate(() => api.loginMfa(body)),
    [authenticate],
  );

  /**
   * Registration no longer opens a session: the account stays pending until
   * the player opens the verification link. The result is returned as is.
   */
  const signUp = useCallback(async details => {
    setBusy(true);
    try {
      return await api.register(details);
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try { await api.logout(); } catch { /* the local session must end regardless */ }
    setState(EMPTY_STATE);
    setStatus('guest');
    try { localStorage.removeItem(LOADOUT_KEY); } catch { /* ignore */ }
    applyCosmetics(null);
  }, []);

  const authed = status === 'authed';

  /** Fire a progression event; failures never break local learning. */
  const sync = useCallback(async action => {
    if (!authed) return null;
    try {
      const payload = await action();
      hydrate(payload);
      return payload.event || null;
    } catch {
      return null;
    }
  }, [authed, hydrate]);

  const recordLesson = useCallback(
    body => sync(() => api.recordLesson(body)),
    [sync],
  );
  const recordExercise = useCallback(
    body => sync(() => api.recordExercise(body)),
    [sync],
  );
  const recordTactic = useCallback(
    body => sync(() => api.recordTactic(body)),
    [sync],
  );
  const recordGame = useCallback(
    body => sync(() => api.recordGame(body)),
    [sync],
  );

  const purchase = useCallback(async itemId => {
    const payload = await api.purchase(itemId);
    hydrate(payload);
    return payload;
  }, [hydrate]);

  const equip = useCallback(async itemId => {
    const payload = await api.equip(itemId);
    hydrate(payload);
    return payload;
  }, [hydrate]);

  const updateProfile = useCallback(async patch => {
    const payload = await api.updateProfile(patch);
    hydrate(payload);
    return payload;
  }, [hydrate]);

  const loadGames = useCallback((limit = 10) => api.games(limit), []);
  const loadLedger = useCallback((limit = 20) => api.ledger(limit), []);
  const loadLeaderboard = useCallback(category => api.leaderboard(category), []);
  const loadProgress = useCallback(() => api.progress(), []);

  const refresh = useCallback(async () => {
    try {
      const payload = await api.me();
      hydrate(payload);
      setStatus('authed');
      return payload;
    } catch {
      setStatus('guest');
      return null;
    }
  }, [hydrate]);

  const value = useMemo(() => ({
    status,
    busy,
    authed,
    user: state.user,
    account: state.account,
    loadout: state.loadout,
    inventory: state.inventory,
    items: state.items,
    signIn,
    completeMfa,
    signUp,
    signOut,
    recordLesson,
    recordExercise,
    recordTactic,
    recordGame,
    syncLearning,
    purchase,
    equip,
    updateProfile,
    refresh,
    owns: itemId => state.inventory.includes(itemId),
    loadGames,
    loadLedger,
    loadLeaderboard,
    loadProgress,
  }), [
    status, busy, authed, state, signIn, completeMfa, signUp, signOut,
    recordLesson, recordExercise, recordTactic, recordGame, syncLearning,
    purchase, equip, updateProfile, refresh,
    loadGames, loadLedger, loadLeaderboard, loadProgress,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

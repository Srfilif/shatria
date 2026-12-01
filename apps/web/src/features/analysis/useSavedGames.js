/**
 * useSavedGames.js — The player's game library, local first and account aware.
 *
 * Games live in the local profile. When signed in, the account's games are
 * merged in (so a new browser recovers them) and edits are mirrored to the
 * server best-effort. Sharing needs the game to exist on the server.
 */

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useFeedback } from '../../app/providers/FeedbackProvider.jsx';
import { useLab } from '../../app/providers/LabProvider.jsx';
import { useI18n } from '../../shared/i18n/LocaleContext.jsx';

export function shareUrl(token) {
  return `${window.location.origin}/g/${token}`;
}

export default function useSavedGames() {
  const { lab } = useLab();
  const { status, loadGames } = useAuth();
  const { toast } = useFeedback();
  const { t } = useI18n();
  const [, setTick] = useState(0);
  const bump = useCallback(() => setTick(value => value + 1), []);
  const authed = status === 'authed';

  useEffect(() => {
    if (!authed) return undefined;
    let cancelled = false;
    loadGames(100)
      .then(({ games }) => {
        if (!cancelled && lab.profile.mergeRemoteGames(games)) bump();
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [authed, loadGames, lab, bump]);

  const remove = useCallback(game => {
    lab.profile.deleteGame(game.id);
    bump();
    if (authed) api.deleteGame(game.id).catch(() => {});
    toast(t('analysis.gameDeleted'), 'info');
  }, [lab, authed, bump, toast, t]);

  const saveAnalysis = useCallback((gameId, summary) => {
    lab.profile.attachAnalysis(gameId, summary);
    bump();
    if (authed) api.updateGame(gameId, { accuracy: Math.min(100, Math.max(0, summary.accuracy)) }).catch(() => {});
  }, [lab, authed, bump]);

  const copy = useCallback(async token => {
    try {
      await navigator.clipboard.writeText(shareUrl(token));
      toast(t('analysis.shareCopied'), 'success');
    } catch {
      toast(shareUrl(token), 'info');
    }
  }, [toast, t]);

  const share = useCallback(async game => {
    if (!authed) {
      toast(t('analysis.shareNeedsAccount'), 'warn');
      return;
    }
    try {
      const token = game.shareToken || (await api.shareGame(game.id)).token;
      lab.profile.setShareToken(game.id, token);
      bump();
      await copy(token);
    } catch (err) {
      toast(err.status === 404 ? t('analysis.shareNotSynced') : err.message, 'error');
    }
  }, [authed, lab, bump, copy, toast, t]);

  const unshare = useCallback(async game => {
    try {
      await api.unshareGame(game.id);
      lab.profile.setShareToken(game.id, null);
      bump();
      toast(t('analysis.shareRevoked'), 'info');
    } catch (err) {
      toast(err.message, 'error');
    }
  }, [lab, bump, toast, t]);

  return { games: lab.profile.state.games.history, remove, saveAnalysis, share, unshare, copy };
}

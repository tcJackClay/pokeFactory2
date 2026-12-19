import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerProfile } from '@rogue/shared';
import { profileIssues, profileUi } from '../data/uiStrings';
import { apiFetch } from './basePath';
import { resetReviews } from './profileReset';
import { actions, type RecoveredCheckpoint } from './actionClient';
import {
  isIdentityKey,
  ProfileSession,
  SessionError,
  type RestoreAction,
  type SessionAction,
  type SessionIssue,
} from './profileSession';

type Notice = { tone: 'success' | 'error'; text: string };

export function useProfileSession(onBound: () => void) {
  const [session] = useState(() => new ProfileSession(apiFetch));
  const [reviews] = useState(() => resetReviews(actions));
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [issue, setIssue] = useState<SessionIssue | null>(null);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [revision, setRevision] = useState(0);
  const [restoredCheckpoint, setRestoredCheckpoint] = useState<RecoveredCheckpoint>();
  const [, refreshChoices] = useState(0);
  const epoch = useRef(0);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), notice.tone === 'error' ? 6500 : 4500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const invalidate = useCallback((reason: 'unauthorized' | 'changed' = 'changed') => {
    epoch.current++;
    session.cancel();
    actions.clear();
    setRestoredCheckpoint(undefined);
    setNotice(null);
    setResetting(false);
    setProfile(null);
    setIssue(reason);
  }, [session]);

  const enter = useCallback(async (source: 'startup' | 'user', action: SessionAction, owner?: AbortSignal) => {
    const start = epoch.current;
    const restoring = action.kind === 'file' || action.kind === 'transfer';
    const initialChoice = session.loadAwaitingWrite;
    const manualChoice = session.resetAwaitingWrite;
    if (session.pending || ((restoring || action.kind === 'reset') && reviews.checking())) {
      if (restoring) throw new SessionError('busy');
      return;
    }
    setNotice(null);
    if (!restoring) setIssue(null);
    if (action.kind === 'reset') setResetting(true);
    try {
      const result = await session.run(action, owner);
      if (owner?.aborted || start !== epoch.current) return;
      if (session.identityChanged()) return invalidate();
      actions.bind({
        id: result.profile.id,
        valid: () => !session.identityChanged(),
        canRecover: () => {
          // Replacing the page would abort the owner of a confirmed restore.
          if (!session.pending && !session.restoreAwaitingWrite) return true;
          setNotice({ tone: 'error', text: session.restoreAwaitingWrite ? profileUi.storageRetry : profileIssues.busy[0] });
          return false;
        },
        unauthorized: () => invalidate('unauthorized'),
        recover: (next, checkpoint) => {
          setNotice(null);
          setRestoredCheckpoint(checkpoint);
          setRevision(++epoch.current);
          setProfile(next);
        },
      }, result.actionRevision, result.operation === 'restored');
      setRestoredCheckpoint(undefined);
      setRevision(++epoch.current);
      setProfile(result.profile);
      setIssue(null);
      setResetting(false);
      // A first visit can create a guest. Only a deliberate action needs a success message.
      if (source === 'user') {
        setNotice({ tone: 'success', text: profileUi[result.operation] });
      }
      onBound();
    } catch (error) {
      if (owner?.aborted || start !== epoch.current) return;
      const failure = error instanceof SessionError ? error : new SessionError('unavailable');
      if (failure.issue === 'changed') return invalidate();
      if (restoring) {
        // A new credential for the same ID can retire an older choice before
        // storage recovers. Refresh the choices without unmounting the dialog.
        if (initialChoice !== session.loadAwaitingWrite || manualChoice !== session.resetAwaitingWrite) {
          refreshChoices(value => value + 1);
        }
        throw failure;
      }
      setResetting(false);
      setIssue(failure.issue);
      if (action.kind === 'reset') {
        const text = failure.retryWrite ? profileUi.resetRetry : profileIssues[failure.issue][0] + '。' + profileUi.keeping;
        setNotice({ tone: 'error', text });
      }
    }
  }, [invalidate, onBound, reviews, session]);

  useEffect(() => {
    // Avoid a second request during StrictMode's development-only remount.
    let alive = true;
    queueMicrotask(() => { if (alive) void enter('startup', { kind: 'load' }); });
    const changed = (event: StorageEvent) => {
      if (isIdentityKey(event.key) && session.identityChanged()) invalidate();
      else actions.storageChanged(event.key);
    };
    const stopWatching = reviews.watch();
    window.addEventListener('storage', changed);
    return () => {
      alive = false;
      stopWatching();
      epoch.current++;
      session.cancel();
      actions.clear();
      window.removeEventListener('storage', changed);
    };
  }, [enter, invalidate, reviews, session]);

  const updateProfile = useCallback((next: PlayerProfile) => {
    // A delayed page response cannot re-bind a prior visitor or undo a same-ID import.
    if (revision !== epoch.current || profile?.id !== next.id) return;
    if (session.identityChanged()) return invalidate();
    setProfile(next);
  }, [revision, profile?.id, session, invalidate]);

  const ensureProfile = useCallback(async () => {
    if (revision !== epoch.current) return null;
    if (session.identityChanged()) {
      invalidate();
      return null;
    }
    return profile;
  }, [revision, session, invalidate, profile]);

  const prepareReset = useCallback((saveIssued: boolean) => {
    const start = epoch.current;
    const matches = session.reviewReset(saveIssued);
    return reviews.prepare(
      () => start === epoch.current && matches(),
      () => { void enter('user', { kind: 'reset' }); },
    );
  }, [enter, reviews, session]);

  const restore = useCallback((action: RestoreAction, signal: AbortSignal) => enter('user', action, signal), [enter]);
  const retryEpoch = epoch.current;
  const { loadAwaitingWrite, resetAwaitingWrite } = session;
  return {
    profile, issue, resetting, notice, revision, restoredCheckpoint, updateProfile, ensureProfile, restore,
    loadAwaitingWrite, resetAwaitingWrite,
    retry: () => {
      if (!issue || profile || retryEpoch !== epoch.current || reviews.checking() || session.restoreAwaitingWrite ||
          session.loadAwaitingWrite !== loadAwaitingWrite || session.resetAwaitingWrite !== resetAwaitingWrite ||
          (resetAwaitingWrite && !loadAwaitingWrite)) return;
      void enter('user', { kind: 'load' });
    },
    prepareReset,
    dismissNotice: () => setNotice(null),
  };
}

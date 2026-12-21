import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Compass, Monitor, RefreshCw } from 'lucide-react';
import { profileIssues, profileUi } from '../data/uiStrings';
import type { SessionIssue } from '../utils/profileSession';
import { ProfileResetButton, type PrepareReset } from './ProfileResetButton';

interface ProfileGateProps {
  issue: SessionIssue | null;
  creating: boolean;
  loadAwaitingWrite: 'loaded' | 'created' | undefined;
  resetAwaitingWrite: boolean;
  onRetry: () => void;
  prepareReset: PrepareReset;
  children: ReactNode;
}

export function ProfileGate({
  issue, creating, loadAwaitingWrite, resetAwaitingWrite, onRetry, prepareReset, children,
}: ProfileGateProps) {
  const [section, setSection] = useState<'retry' | 'recover'>('retry');
  const heading = useRef<HTMLHeadingElement>(null);
  const choose = !!loadAwaitingWrite && resetAwaitingWrite;
  const original = loadAwaitingWrite === 'loaded';

  useLayoutEffect(() => {
    // A held key from the previous dialog must not choose either profile.
    if (section === 'retry' && choose) heading.current?.focus({ preventScroll: true });
  }, [choose, section]);

  return (
    <main
      className={`wf-shell mx-auto flex h-[100dvh] max-w-[430px] flex-col overflow-y-auto text-[var(--wf-ink)] ${
        issue && section === 'recover' ? '' : 'px-4'
      }`}
      style={{ paddingTop: 'max(1rem, var(--sat))', paddingBottom: 'max(1rem, var(--sab))' }}
    >
      {!issue ? (
        <div role="status" className="m-auto flex items-center gap-2.5 text-sm font-bold">
          <span
            aria-hidden="true"
            className="wf-keep-white inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white shadow-xs"
          >
            <Compass className="h-4.5 w-4.5" />
          </span>
          {creating ? profileUi.creating : profileUi.pending}
        </div>
      ) : section === 'recover' ? (
        <>
          <div className="flex items-center gap-3 px-3">
            <button type="button" className="wf-btn wf-btn-slate h-11 w-11" aria-label={profileUi.back}
              onClick={() => setSection('retry')}>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <h1 className="text-lg font-black">{profileUi.backup}</h1>
          </div>
          {children}
        </>
      ) : (
        <section className="wf-panel my-auto flex flex-col gap-4 p-5">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="wf-keep-white inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--skin-accent)] text-white shadow-xs"
            >
              <Monitor className="h-5 w-5" />
            </span>
            <h1 ref={heading} tabIndex={-1} className="text-lg font-black">{profileIssues[issue][0]}</h1>
          </div>
          <p role="alert" className="text-sm leading-relaxed text-[var(--wf-ink-muted)]">
            {loadAwaitingWrite ? (
              <>
                {original ? profileUi.originalPending : profileUi.firstPending}
                {choose && profileUi.choosePending}
                {profileUi.keepPage}
              </>
            ) : resetAwaitingWrite ? profileUi.resetRetryGate : profileIssues[issue][1]}
          </p>
          {(!resetAwaitingWrite || choose) && (
            <button type="button" className="wf-btn wf-btn-cyan min-h-12 gap-2" onClick={onRetry}>
              <RefreshCw size={16} aria-hidden="true" />
              {choose ? (original ? profileUi.saveOriginal : profileUi.saveFirst)
                : issue === 'changed' ? profileUi.reload : profileUi.retry}
            </button>
          )}
          {resetAwaitingWrite && (
            <ProfileResetButton prepareReset={prepareReset} saveIssued
              className={choose ? 'wf-btn wf-btn-slate min-h-12' : 'wf-btn wf-btn-cyan min-h-12'} />
          )}
          {issue !== 'changed' && (
            <>
              <button type="button" className="wf-btn wf-btn-slate min-h-11" onClick={() => setSection('recover')}>
                {profileUi.backup}
              </button>
              {!resetAwaitingWrite && (
                <ProfileResetButton prepareReset={prepareReset}
                  className="min-h-11 text-sm font-bold text-[var(--wf-ink-muted)] underline underline-offset-4" />
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

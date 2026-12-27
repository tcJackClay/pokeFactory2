import { useEffect, useRef, useState } from 'react';
import type { PlayerProfile, SafariWildPoolEntry } from '@rogue/shared';
import { describeDeparture, nextSafariDeparture, safariDepartures } from '../utils/safariDeparture';
import { NoticeBar } from './WfUi';

export function SafariCapacityWarning({ profile, legendary }: {
  profile?: PlayerProfile | null;
  legendary: boolean;
}) {
  const member = nextSafariDeparture(profile, legendary);
  if (!member) return null;
  return (
    <p className="whitespace-pre-line rounded-lg bg-amber-500/10 px-2 py-1.5 text-[11px] font-bold leading-snug text-amber-900 dark:text-amber-200">
      {describeDeparture(member, false)}
    </p>
  );
}

// App remounts the notice on profile rebind (including imports with the same ID).
export function SafariDepartureNotice({ profile }: { profile: PlayerProfile }) {
  const previous = useRef(profile);
  const [queue, setQueue] = useState<SafariWildPoolEntry[]>([]);
  useEffect(() => {
    const lost = safariDepartures(previous.current, profile);
    previous.current = profile;
    if (lost.length) setQueue(current => [...current, ...lost]);
  }, [profile]);
  if (!queue.length) return null;
  return (
    <NoticeBar tone="warning" className="mx-3 mt-1.5 shrink-0" onDismiss={() => setQueue(current => current.slice(1))}>
      <span className="whitespace-pre-line">{describeDeparture(queue[0], true)}</span>
      {queue.length > 1 && <span> · 另有 {queue.length - 1} 只</span>}
    </NoticeBar>
  );
}

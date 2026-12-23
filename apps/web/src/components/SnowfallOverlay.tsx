import { useEffect, useState, type CSSProperties } from 'react';
import { isChristmasEventActive } from '@rogue/core';
import { UI_PREFS_CHANGE_EVENT, uiPrefs, type VisualQualityPreset } from '../utils/uiPrefs';

interface SnowFlakeSpec {
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
}

const SNOW_FLAKES: readonly SnowFlakeSpec[] = [
  { leftPct: 4, sizePx: 4, durationSec: 11.5, delaySec: -2.1, driftPx: 14, opacity: 0.78 },
  { leftPct: 11, sizePx: 3, durationSec: 14.2, delaySec: -6.8, driftPx: -12, opacity: 0.62 },
  { leftPct: 18, sizePx: 5, durationSec: 10.4, delaySec: -4.3, driftPx: 16, opacity: 0.85 },
  { leftPct: 26, sizePx: 3.5, durationSec: 13.0, delaySec: -9.1, driftPx: -14, opacity: 0.68 },
  { leftPct: 33, sizePx: 4.5, durationSec: 11.8, delaySec: -1.4, driftPx: 12, opacity: 0.76 },
  { leftPct: 41, sizePx: 3, durationSec: 15.1, delaySec: -7.5, driftPx: -10, opacity: 0.58 },
  { leftPct: 49, sizePx: 5, durationSec: 9.8, delaySec: -3.2, driftPx: 18, opacity: 0.82 },
  { leftPct: 57, sizePx: 3.5, durationSec: 12.6, delaySec: -8.4, driftPx: -15, opacity: 0.66 },
  { leftPct: 65, sizePx: 4.5, durationSec: 11.1, delaySec: -5.0, driftPx: 13, opacity: 0.78 },
  { leftPct: 73, sizePx: 3, durationSec: 14.6, delaySec: -10.2, driftPx: -11, opacity: 0.6 },
  { leftPct: 81, sizePx: 5, durationSec: 10.7, delaySec: -2.7, driftPx: 15, opacity: 0.84 },
  { leftPct: 88, sizePx: 3.5, durationSec: 13.4, delaySec: -6.1, driftPx: -16, opacity: 0.68 },
  { leftPct: 94, sizePx: 4, durationSec: 12.0, delaySec: -4.9, driftPx: 10, opacity: 0.74 },
  { leftPct: 15, sizePx: 4, durationSec: 12.8, delaySec: -11.3, driftPx: 12, opacity: 0.7 },
  // Extra depth layer for "rich" preset
  { leftPct: 7, sizePx: 6, durationSec: 9.4, delaySec: -1.9, driftPx: 20, opacity: 0.72 },
  { leftPct: 22, sizePx: 3, durationSec: 15.8, delaySec: -4.7, driftPx: -10, opacity: 0.52 },
  { leftPct: 37, sizePx: 5.5, durationSec: 10.1, delaySec: -7.2, driftPx: 18, opacity: 0.74 },
  { leftPct: 53, sizePx: 3, durationSec: 16.0, delaySec: -2.4, driftPx: -12, opacity: 0.5 },
  { leftPct: 69, sizePx: 5.5, durationSec: 9.6, delaySec: -5.8, driftPx: 17, opacity: 0.74 },
  { leftPct: 85, sizePx: 3.5, durationSec: 14.9, delaySec: -8.9, driftPx: -14, opacity: 0.56 },
  { leftPct: 45, sizePx: 4.5, durationSec: 11.4, delaySec: -9.6, driftPx: 14, opacity: 0.68 },
  { leftPct: 97, sizePx: 4, durationSec: 12.2, delaySec: -3.6, driftPx: -12, opacity: 0.64 },
];

export function SnowfallOverlay() {
  const [preset, setPreset] = useState<VisualQualityPreset>(() => uiPrefs.visualPreset);

  useEffect(() => {
    const sync = () => {
      setPreset(uiPrefs.visualPreset);
    };
    window.addEventListener(UI_PREFS_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(UI_PREFS_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  if (!isChristmasEventActive() || preset === 'eco') {
    return null;
  }

  const count = preset === 'rich' ? SNOW_FLAKES.length : 14;
  const flakes = SNOW_FLAKES.slice(0, count);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {flakes.map((f, idx) => (
        <span
          key={idx}
          className="wf-snowflake"
          style={
            {
              left: `${f.leftPct}%`,
              width: `${f.sizePx}px`,
              height: `${f.sizePx}px`,
              opacity: f.opacity,
              '--snow-dur': `${f.durationSec}s`,
              '--snow-delay': `${f.delaySec}s`,
              '--snow-drift': `${f.driftPx}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

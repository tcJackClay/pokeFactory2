import { useSyncExternalStore } from 'react';

export interface LiveBattleField {
  active: boolean;
  weather?: string;
  terrain?: string;
}

const INACTIVE: LiveBattleField = { active: false };
let current: LiveBattleField = INACTIVE;
const listeners = new Set<() => void>();

export function reportBattleField(next: LiveBattleField): void {
  if (
    current.active === next.active &&
    current.weather === next.weather &&
    current.terrain === next.terrain
  ) {
    return;
  }
  current = next.active ? next : INACTIVE;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useLiveBattleField(): LiveBattleField {
  return useSyncExternalStore(subscribe, () => current, () => INACTIVE);
}

const SHORT_WEATHER_ZH: Record<string, string> = {
  raindance: '下雨',
  rain: '下雨',
  primordialsea: '大雨',
  heavyrain: '大雨',
  sunnyday: '晴朗',
  sun: '晴朗',
  desolateland: '大日照',
  harshsunshine: '大日照',
  sandstorm: '沙暴',
  sand: '沙暴',
  snow: '下雪',
  snowscape: '下雪',
  hail: '冰雹',
  deltastream: '乱流',
};

const ZH_KEYWORDS: Array<[RegExp, string]> = [
  [/大日照/, '大日照'],
  [/大雨|始源/, '大雨'],
  [/下雨|雨天/, '下雨'],
  [/晴朗|大晴天/, '晴朗'],
  [/沙暴/, '沙暴'],
  [/冰雹/, '冰雹'],
  [/下雪|雪天/, '下雪'],
  [/乱流/, '乱流'],
];

export function getShortWeatherZh(raw?: string): string | undefined {
  if (!raw) return undefined;
  const key = raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SHORT_WEATHER_ZH[key]) return SHORT_WEATHER_ZH[key];
  for (const [re, label] of ZH_KEYWORDS) if (re.test(raw)) return label;
  return raw.split(/[·\s（(]/)[0] || undefined;
}

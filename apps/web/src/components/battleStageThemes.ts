import type { BattleKind, RoomType } from '@rogue/shared';
import { withBase } from '../utils/basePath';
import { uiPrefs } from '../utils/uiPrefs';

export type BattleBiomeId =
  | 'meadow'
  | 'sunset_route'
  | 'forest'
  | 'cavern'
  | 'volcano'
  | 'coastal'
  | 'tundra'
  | 'hideout'
  | 'gym'
  | 'sanctum'
  | 'graveyard';

export interface BattleBiomeTheme {
  id: BattleBiomeId;
  labelZh: string;
  bgImage: string;
  playerBaseImage: string;
  enemyBaseImage: string;
  bgFilter?: string;
  atmosphereGradient: string;
  horizonGlow: string;
  padGlow?: string;
  /** 3 discrete flat horizontal sky bands (fallback if PNG loading) */
  skyBands: [string, string, string];
  farHill: string;
  nearHill: string;
  groundFill: string;
  /** Solid 16-bit concentric pixel ground pad palette */
  padRim: string;
  padMain: string;
  padInner: string;
  padSpeckle: string;
}

export const BATTLE_BIOMES: Record<BattleBiomeId, BattleBiomeTheme> = {
  meadow: {
    id: 'meadow',
    labelZh: '翠绿原野',
    bgImage: withBase('/sky-ui/battlebacks/field_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/field_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/field_base1.png'),
    atmosphereGradient:
      'linear-gradient(180deg, rgba(14,165,233,0.16) 0%, rgba(16,185,129,0.06) 52%, rgba(6,78,59,0.28) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 54% 38%, rgba(254,249,195,0.28) 0%, transparent 62%)',
    padGlow: 'rgba(52,211,153,0.28)',
    skyBands: ['#3b82c4', '#5ea3dc', '#8ec7ee'],
    farHill: '#2f855a',
    nearHill: '#256d49',
    groundFill: '#2f8a54',
    padRim: '#a7f3d0',
    padMain: '#38a169',
    padInner: '#48bb78',
    padSpeckle: '#d1fae5',
  },
  sunset_route: {
    id: 'sunset_route',
    labelZh: '落日旷野',
    bgImage: withBase('/sky-ui/battlebacks/field_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/field_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/field_base1.png'),
    bgFilter: 'hue-rotate(-18deg) saturate(1.22) brightness(0.96)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(249,115,22,0.28) 0%, rgba(245,158,11,0.14) 48%, rgba(69,26,3,0.4) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 50% 42%, rgba(253,186,116,0.34) 0%, transparent 64%)',
    padGlow: 'rgba(251,146,60,0.3)',
    skyBands: ['#c2410c', '#ea580c', '#fdba74'],
    farHill: '#7c2d12',
    nearHill: '#5c210e',
    groundFill: '#78350f',
    padRim: '#fed7aa',
    padMain: '#c2410c',
    padInner: '#ea580c',
    padSpeckle: '#fef3c7',
  },
  forest: {
    id: 'forest',
    labelZh: '幽邃密林',
    bgImage: withBase('/sky-ui/battlebacks/field_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/field_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/field_base1.png'),
    bgFilter: 'hue-rotate(16deg) saturate(1.1) brightness(0.76)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(6,78,59,0.42) 0%, rgba(16,185,129,0.08) 54%, rgba(2,44,34,0.52) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 32% 28%, rgba(167,243,208,0.22) 0%, transparent 60%)',
    padGlow: 'rgba(16,185,129,0.26)',
    skyBands: ['#115e59', '#134e4a', '#065f46'],
    farHill: '#064e3b',
    nearHill: '#022c22',
    groundFill: '#065f46',
    padRim: '#6ee7b7',
    padMain: '#047857',
    padInner: '#059669',
    padSpeckle: '#a7f3d0',
  },
  cavern: {
    id: 'cavern',
    labelZh: '晶石幽窟',
    bgImage: withBase('/sky-ui/battlebacks/cave1_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/cave1_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/cave1_base1.png'),
    bgFilter: 'hue-rotate(175deg) saturate(0.85) brightness(0.84)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(15,23,42,0.34) 0%, rgba(56,189,248,0.12) 55%, rgba(15,23,42,0.5) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 65% 44%, rgba(125,211,252,0.24) 0%, transparent 62%)',
    padGlow: 'rgba(56,189,248,0.28)',
    skyBands: ['#1e293b', '#334155', '#475569'],
    farHill: '#334155',
    nearHill: '#1e293b',
    groundFill: '#293548',
    padRim: '#7dd3fc',
    padMain: '#475569',
    padInner: '#64748b',
    padSpeckle: '#bae6fd',
  },
  volcano: {
    id: 'volcano',
    labelZh: '熔岩火山',
    bgImage: withBase('/sky-ui/battlebacks/cave1_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/cave1_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/cave1_base1.png'),
    bgFilter: 'saturate(1.3) contrast(1.08)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(69,10,10,0.34) 0%, rgba(234,88,12,0.12) 52%, rgba(127,29,29,0.44) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 52% 68%, rgba(251,146,60,0.36) 0%, transparent 64%)',
    padGlow: 'rgba(249,115,22,0.34)',
    skyBands: ['#4a2824', '#6b382c', '#8f4c36'],
    farHill: '#633329',
    nearHill: '#4d261f',
    groundFill: '#5c2d24',
    padRim: '#fdba74',
    padMain: '#9a472e',
    padInner: '#b85a3a',
    padSpeckle: '#fde68a',
  },
  coastal: {
    id: 'coastal',
    labelZh: '碧海圣泉',
    bgImage: withBase('/sky-ui/battlebacks/water_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/water_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/water_base1.png'),
    bgFilter: 'saturate(1.12)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(14,165,233,0.18) 0%, rgba(56,189,248,0.08) 54%, rgba(12,74,110,0.34) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 60% 34%, rgba(224,242,254,0.32) 0%, transparent 60%)',
    padGlow: 'rgba(56,189,248,0.3)',
    skyBands: ['#2878b5', '#49a0d6', '#7ec9ef'],
    farHill: '#246b8f',
    nearHill: '#1d5878',
    groundFill: '#226f94',
    padRim: '#bae6fd',
    padMain: '#2b82ad',
    padInner: '#389ac9',
    padSpeckle: '#e0f2fe',
  },
  tundra: {
    id: 'tundra',
    labelZh: '极光冰原',
    bgImage: withBase('/sky-ui/battlebacks/water_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/water_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/water_base1.png'),
    bgFilter: 'hue-rotate(-14deg) saturate(0.65) brightness(1.08)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(30,58,138,0.28) 0%, rgba(103,232,249,0.12) 48%, rgba(15,23,42,0.32) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 50% 24%, rgba(165,243,252,0.34) 0%, transparent 64%)',
    padGlow: 'rgba(103,232,249,0.3)',
    skyBands: ['#1e3a8a', '#3b82f6', '#bae6fd'],
    farHill: '#334155',
    nearHill: '#1e293b',
    groundFill: '#475569',
    padRim: '#cffafe',
    padMain: '#0891b2',
    padInner: '#22d3ee',
    padSpeckle: '#ecfeff',
  },
  hideout: {
    id: 'hideout',
    labelZh: '反派基地',
    bgImage: withBase('/sky-ui/battlebacks/indoor3_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/indoor3_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/indoor3_base1.png'),
    bgFilter: 'contrast(1.1) brightness(0.86)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(24,24,27,0.38) 0%, rgba(225,29,72,0.12) 52%, rgba(9,9,11,0.52) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 50% 38%, rgba(251,113,133,0.24) 0%, transparent 62%)',
    padGlow: 'rgba(244,63,94,0.28)',
    skyBands: ['#382442', '#52315c', '#6e4073'],
    farHill: '#4a2b52',
    nearHill: '#38203f',
    groundFill: '#42264a',
    padRim: '#fda4af',
    padMain: '#6e3450',
    padInner: '#8a4364',
    padSpeckle: '#ffe4e6',
  },
  gym: {
    id: 'gym',
    labelZh: '道馆竞技场',
    bgImage: withBase('/sky-ui/battlebacks/champion1_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/champion1_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/champion1_base1.png'),
    bgFilter: 'contrast(1.06)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(30,58,138,0.24) 0%, rgba(99,102,241,0.08) 54%, rgba(15,23,42,0.44) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 50% 30%, rgba(199,210,254,0.28) 0%, transparent 65%)',
    padGlow: 'rgba(129,140,248,0.3)',
    skyBands: ['#2e407a', '#4259a1', '#5c78c7'],
    farHill: '#384c8a',
    nearHill: '#2c3c70',
    groundFill: '#334680',
    padRim: '#c7d2fe',
    padMain: '#475ea3',
    padInner: '#5a73bd',
    padSpeckle: '#eef2ff',
  },
  sanctum: {
    id: 'sanctum',
    labelZh: '星穹圣殿',
    bgImage: withBase('/sky-ui/battlebacks/distortion_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/distortion_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/distortion_base1.png'),
    bgFilter: 'saturate(1.18)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(46,16,101,0.32) 0%, rgba(168,85,247,0.14) 50%, rgba(15,23,42,0.48) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 50% 36%, rgba(216,180,254,0.28) 0%, transparent 62%)',
    padGlow: 'rgba(192,132,252,0.34)',
    skyBands: ['#3c256b', '#56368f', '#734ab5'],
    farHill: '#4c2e82',
    nearHill: '#3b2266',
    groundFill: '#442975',
    padRim: '#fde047',
    padMain: '#643a99',
    padInner: '#7d4cb8',
    padSpeckle: '#fef9c3',
  },
  graveyard: {
    id: 'graveyard',
    labelZh: '幽冥墓地',
    bgImage: withBase('/sky-ui/battlebacks/cave1_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/cave1_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/cave1_base1.png'),
    bgFilter: 'hue-rotate(215deg) saturate(0.72) brightness(0.42) contrast(1.22)',
    atmosphereGradient:
      'linear-gradient(180deg, rgba(15,10,30,0.68) 0%, rgba(49,17,74,0.32) 48%, rgba(5,7,14,0.82) 100%)',
    horizonGlow: 'radial-gradient(ellipse at 50% 38%, rgba(168,85,247,0.26) 0%, transparent 62%)',
    padGlow: 'rgba(168,85,247,0.28)',
    skyBands: ['#0f0a1e', '#1c1233', '#2a1b47'],
    farHill: '#1a122e',
    nearHill: '#120c21',
    groundFill: '#161026',
    padRim: '#c084fc',
    padMain: '#311a4a',
    padInner: '#432366',
    padSpeckle: '#e9d5ff',
  },
};

const ROUTE_CYCLE_BIOMES: BattleBiomeId[] = [
  'meadow',
  'forest',
  'sunset_route',
  'coastal',
  'cavern',
  'tundra',
];

function hashStageSeed(stage?: number, seed?: string): number {
  let h = (stage ?? 0) * 131 + 17;
  if (seed) {
    for (let i = 0; i < seed.length; i++) {
      h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    }
  }
  return h >>> 0;
}

export function resolveBattleBiome(
  roomType?: RoomType,
  kind?: BattleKind,
  specialtyType?: string,
  stage?: number,
  seed?: string
): BattleBiomeTheme {
  if (roomType === 'LEGENDARY') {
    if (specialtyType === 'Fire' || specialtyType === 'Ground') return BATTLE_BIOMES.volcano;
    if (specialtyType === 'Water') return BATTLE_BIOMES.coastal;
    if (specialtyType === 'Ice') return BATTLE_BIOMES.tundra;
    if (specialtyType === 'Ghost' || specialtyType === 'Dark') return BATTLE_BIOMES.graveyard;
    return BATTLE_BIOMES.sanctum;
  }
  if (roomType === 'TEAM_HIDEOUT') return BATTLE_BIOMES.hideout;
  if (roomType === 'WILD_DEN') {
    if (specialtyType && ['Fire', 'Dragon', 'Ground'].includes(specialtyType)) {
      return BATTLE_BIOMES.volcano;
    }
    return BATTLE_BIOMES.cavern;
  }
  if (roomType === 'SHRINE') {
    return BATTLE_BIOMES.sanctum;
  }
  if (roomType === 'DARK_DEAL') {
    return BATTLE_BIOMES.graveyard;
  }
  if (roomType === 'BOSS' || kind === 'BOSS') {
    if (specialtyType === 'Fire') return BATTLE_BIOMES.volcano;
    if (specialtyType && ['Rock', 'Ground', 'Steel'].includes(specialtyType)) return BATTLE_BIOMES.cavern;
    if (specialtyType === 'Ice') return BATTLE_BIOMES.tundra;
    if (specialtyType === 'Water') return BATTLE_BIOMES.coastal;
    if (specialtyType && ['Grass', 'Bug'].includes(specialtyType)) return BATTLE_BIOMES.forest;
    if (specialtyType && ['Dark', 'Poison', 'Ghost'].includes(specialtyType)) return BATTLE_BIOMES.hideout;
    if (specialtyType && ['Psychic', 'Dragon', 'Fairy'].includes(specialtyType)) return BATTLE_BIOMES.sanctum;
    return BATTLE_BIOMES.gym;
  }
  if (specialtyType) {
    if (specialtyType === 'Fire') return BATTLE_BIOMES.volcano;
    if (['Rock', 'Ground', 'Steel'].includes(specialtyType)) return BATTLE_BIOMES.cavern;
    if (specialtyType === 'Ice') return BATTLE_BIOMES.tundra;
    if (specialtyType === 'Water') return BATTLE_BIOMES.coastal;
    if (['Grass', 'Bug'].includes(specialtyType)) return BATTLE_BIOMES.forest;
    if (['Dark', 'Poison', 'Ghost'].includes(specialtyType)) return BATTLE_BIOMES.hideout;
    if (['Psychic', 'Dragon', 'Fairy'].includes(specialtyType)) return BATTLE_BIOMES.sanctum;
  }
  if (stage !== undefined || seed) {
    const pick = ROUTE_CYCLE_BIOMES[hashStageSeed(stage, seed) % ROUTE_CYCLE_BIOMES.length];
    return BATTLE_BIOMES[pick];
  }
  return BATTLE_BIOMES.meadow;
}

/**
 * Harmonized Dark 16-Bit Move Card Palette:
 * Dark tinted slate body keeps visual focus on the Pokémon battle stage,
 * while a crisp 4px vibrant type accent bar + badge keeps every type instantly readable.
 */
export const MOVE_3D_STYLES: Record<
  string,
  { surface: string; accent: string; badge: string; textDark?: boolean }
> = {
  Normal: {
    surface: 'bg-[#21242b]',
    accent: '#a8a29e',
    badge: 'bg-[#57534e] text-white',
  },
  Fire: {
    surface: 'bg-[#2a1d1c]',
    accent: '#f97316',
    badge: 'bg-[#c2410c] text-orange-50',
  },
  Water: {
    surface: 'bg-[#192434]',
    accent: '#38bdf8',
    badge: 'bg-[#0369a1] text-sky-50',
  },
  Grass: {
    surface: 'bg-[#182924]',
    accent: '#34d399',
    badge: 'bg-[#047857] text-emerald-50',
  },
  Electric: {
    surface: 'bg-[#292519]',
    accent: '#facc15',
    badge: 'bg-[#a16207] text-amber-50',
  },
  Ice: {
    surface: 'bg-[#182830]',
    accent: '#67e8f9',
    badge: 'bg-[#0e7490] text-cyan-50',
  },
  Fighting: {
    surface: 'bg-[#2b1a20]',
    accent: '#ef4444',
    badge: 'bg-[#b91c1c] text-rose-50',
  },
  Poison: {
    surface: 'bg-[#261b30]',
    accent: '#c084fc',
    badge: 'bg-[#7e22ce] text-purple-50',
  },
  Ground: {
    surface: 'bg-[#292218]',
    accent: '#d97706',
    badge: 'bg-[#92400e] text-amber-50',
  },
  Flying: {
    surface: 'bg-[#1c2236]',
    accent: '#818cf8',
    badge: 'bg-[#4338ca] text-indigo-50',
  },
  Psychic: {
    surface: 'bg-[#2b1b28]',
    accent: '#f472b6',
    badge: 'bg-[#be185d] text-pink-50',
  },
  Bug: {
    surface: 'bg-[#20291a]',
    accent: '#a3e635',
    badge: 'bg-[#4d7c0f] text-lime-50',
  },
  Rock: {
    surface: 'bg-[#26231a]',
    accent: '#ca8a04',
    badge: 'bg-[#854d0e] text-yellow-50',
  },
  Ghost: {
    surface: 'bg-[#1f1b30]',
    accent: '#8b5cf6',
    badge: 'bg-[#5b21b6] text-violet-50',
  },
  Dragon: {
    surface: 'bg-[#1c1d36]',
    accent: '#6366f1',
    badge: 'bg-[#3730a3] text-indigo-50',
  },
  Dark: {
    surface: 'bg-[#1f1e26]',
    accent: '#94a3b8',
    badge: 'bg-[#334155] text-slate-100',
  },
  Steel: {
    surface: 'bg-[#1e252e]',
    accent: '#cbd5e1',
    badge: 'bg-[#475569] text-slate-50',
  },
  Fairy: {
    surface: 'bg-[#2b1d29]',
    accent: '#f9a8d4',
    badge: 'bg-[#9d174d] text-pink-50',
  },
};

export const TYPE_HIT_GLOW: Record<string, string> = {
  Normal: '#e7e5e4',
  Fire: '#fb923c',
  Water: '#38bdf8',
  Grass: '#34d399',
  Electric: '#facc15',
  Ice: '#67e8f9',
  Fighting: '#f87171',
  Poison: '#c084fc',
  Ground: '#d97706',
  Flying: '#818cf8',
  Psychic: '#f472b6',
  Bug: '#a3e635',
  Rock: '#ca8a04',
  Ghost: '#8b5cf6',
  Dragon: '#6366f1',
  Dark: '#94a3b8',
  Steel: '#cbd5e1',
  Fairy: '#f9a8d4',
};

export function triggerHaptic(pattern: number | number[]): void {
  if (!uiPrefs.hapticsEnabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported platforms
  }
}

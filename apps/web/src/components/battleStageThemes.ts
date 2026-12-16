import type { BattleKind, RoomType } from '@rogue/shared';
import { withBase } from '../utils/basePath';

export type BattleBiomeId = 'meadow' | 'cavern' | 'coastal' | 'hideout' | 'gym' | 'sanctum';

export interface BattleBiomeTheme {
  id: BattleBiomeId;
  labelZh: string;
  bgImage: string;
  playerBaseImage: string;
  enemyBaseImage: string;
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
    skyBands: ['#3b82c4', '#5ea3dc', '#8ec7ee'],
    farHill: '#2f855a',
    nearHill: '#256d49',
    groundFill: '#2f8a54',
    padRim: '#a7f3d0',
    padMain: '#38a169',
    padInner: '#48bb78',
    padSpeckle: '#d1fae5',
  },
  cavern: {
    id: 'cavern',
    labelZh: '熔岩洞窟',
    bgImage: withBase('/sky-ui/battlebacks/cave1_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/cave1_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/cave1_base1.png'),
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
    skyBands: ['#2878b5', '#49a0d6', '#7ec9ef'],
    farHill: '#246b8f',
    nearHill: '#1d5878',
    groundFill: '#226f94',
    padRim: '#bae6fd',
    padMain: '#2b82ad',
    padInner: '#389ac9',
    padSpeckle: '#e0f2fe',
  },
  hideout: {
    id: 'hideout',
    labelZh: '反派基地',
    bgImage: withBase('/sky-ui/battlebacks/indoor3_bg.png'),
    playerBaseImage: withBase('/sky-ui/battlebacks/indoor3_base0.png'),
    enemyBaseImage: withBase('/sky-ui/battlebacks/indoor3_base1.png'),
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
    skyBands: ['#3c256b', '#56368f', '#734ab5'],
    farHill: '#4c2e82',
    nearHill: '#3b2266',
    groundFill: '#442975',
    padRim: '#fde047',
    padMain: '#643a99',
    padInner: '#7d4cb8',
    padSpeckle: '#fef9c3',
  },
};

export function resolveBattleBiome(
  roomType?: RoomType,
  kind?: BattleKind,
  specialtyType?: string
): BattleBiomeTheme {
  if (roomType === 'LEGENDARY') return BATTLE_BIOMES.sanctum;
  if (roomType === 'TEAM_HIDEOUT') return BATTLE_BIOMES.hideout;
  if (roomType === 'WILD_DEN') return BATTLE_BIOMES.cavern;
  if (roomType === 'SHRINE') return BATTLE_BIOMES.coastal;
  if (roomType === 'BOSS' || kind === 'BOSS') {
    if (specialtyType && ['Fire', 'Rock', 'Ground'].includes(specialtyType)) return BATTLE_BIOMES.cavern;
    if (specialtyType && ['Water', 'Ice'].includes(specialtyType)) return BATTLE_BIOMES.coastal;
    if (specialtyType && ['Dark', 'Poison', 'Ghost'].includes(specialtyType)) return BATTLE_BIOMES.hideout;
    if (specialtyType && ['Psychic', 'Dragon', 'Fairy'].includes(specialtyType)) return BATTLE_BIOMES.sanctum;
    return BATTLE_BIOMES.gym;
  }
  if (specialtyType) {
    if (['Fire', 'Rock', 'Ground'].includes(specialtyType)) return BATTLE_BIOMES.cavern;
    if (['Water', 'Ice'].includes(specialtyType)) return BATTLE_BIOMES.coastal;
    if (['Dark', 'Poison', 'Ghost'].includes(specialtyType)) return BATTLE_BIOMES.hideout;
    if (['Psychic', 'Dragon'].includes(specialtyType)) return BATTLE_BIOMES.sanctum;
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
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported platforms
  }
}

import { TYPE_HIT_GLOW } from './battleStageThemes';

export type MoveVfxArchetype =
  | 'slash'
  | 'impact'
  | 'bolt'
  | 'flame'
  | 'wave'
  | 'frost'
  | 'quake'
  | 'orb'
  | 'beam'
  | 'buff'
  | 'shield'
  | 'heal'
  | 'debuff';

export type SignatureMoveVfxKind =
  | 'sig_meteor'
  | 'sig_hyper'
  | 'sig_inferno'
  | 'sig_rift'
  | 'sig_blades'
  | 'sig_thunder'
  | 'sig_astral'
  | 'sig_combo';

export type MoveVfxKind = MoveVfxArchetype | SignatureMoveVfxKind;

export const SIGNATURE_MOVE_VFX_MAP: Record<string, SignatureMoveVfxKind> = {
  // Meteor & Sky Strike
  dracometeor: 'sig_meteor',
  meteorbeam: 'sig_meteor',
  dragonascent: 'sig_meteor',
  meteormash: 'sig_meteor',
  // Hyper Beams & Prismatic Burst
  judgment: 'sig_hyper',
  hyperbeam: 'sig_hyper',
  roaroftime: 'sig_hyper',
  eternabeam: 'sig_hyper',
  prismaticlaser: 'sig_hyper',
  terastarstorm: 'sig_hyper',
  lightofruin: 'sig_hyper',
  fleurcannon: 'sig_hyper',
  // Sacred / Blue / V-Create Inferno
  sacredfire: 'sig_inferno',
  blueflare: 'sig_inferno',
  blastburn: 'sig_inferno',
  vcreate: 'sig_inferno',
  eruption: 'sig_inferno',
  magmastorm: 'sig_inferno',
  overheat: 'sig_inferno',
  pyroball: 'sig_inferno',
  armorcannon: 'sig_inferno',
  // Spatial Rift & Abyssal Surge
  spacialrend: 'sig_rift',
  originpulse: 'sig_rift',
  hydrocannon: 'sig_rift',
  hydropump: 'sig_rift',
  waterspout: 'sig_rift',
  steameruption: 'sig_rift',
  aeroblast: 'sig_rift',
  // Tectonic Blades & Fissure
  precipiceblades: 'sig_blades',
  thousandarrows: 'sig_blades',
  thousandwaves: 'sig_blades',
  headlongrush: 'sig_blades',
  fissure: 'sig_blades',
  stoneedge: 'sig_blades',
  // Lightning Storm
  volttackle: 'sig_thunder',
  boltstrike: 'sig_thunder',
  thunder: 'sig_thunder',
  plasmafists: 'sig_thunder',
  fusionbolt: 'sig_thunder',
  electrodrift: 'sig_thunder',
  thunderclap: 'sig_thunder',
  // Astral / Psychic / Ghost
  psystrike: 'sig_astral',
  astralbarrage: 'sig_astral',
  moongeistbeam: 'sig_astral',
  shadowforce: 'sig_astral',
  darkvoid: 'sig_astral',
  spectralthief: 'sig_astral',
  photongeyser: 'sig_astral',
  // Multi-Slash Martial / Knight Combo
  closecombat: 'sig_combo',
  sacredsword: 'sig_combo',
  behemothblade: 'sig_combo',
  behemothbash: 'sig_combo',
  glaciallance: 'sig_combo',
  wickedblow: 'sig_combo',
  surgingstrikes: 'sig_combo',
  gigatonhammer: 'sig_combo',
  kowtowcleave: 'sig_combo',
  bitterblade: 'sig_combo',
};

const SIGNATURE_SECONDARY_COLOR: Record<SignatureMoveVfxKind, string> = {
  sig_meteor: '#fb923c',
  sig_hyper: '#fef08a',
  sig_inferno: '#facc15',
  sig_rift: '#c084fc',
  sig_blades: '#fbbf24',
  sig_thunder: '#e0f2fe',
  sig_astral: '#f472b6',
  sig_combo: '#ffffff',
};

const SHIELD_STATUS_IDS = new Set([
  'protect',
  'detect',
  'kingsshield',
  'spikyshield',
  'banefulbunker',
  'obstruct',
  'silktrap',
  'burningbulwark',
  'endure',
  'wideguard',
  'quickguard',
  'matblock',
  'reflect',
  'lightscreen',
  'auroraveil',
  'safeguard',
  'substitute',
  'mist',
]);

const HEAL_STATUS_IDS = new Set([
  'recover',
  'roost',
  'softboiled',
  'milkdrink',
  'slackoff',
  'synthesis',
  'moonlight',
  'morningsun',
  'shoreup',
  'lifedew',
  'wish',
  'rest',
  'healorder',
  'refresh',
  'aromatherapy',
  'healbell',
  'junglehealing',
  'lunarblessing',
  'aquaring',
  'ingrain',
]);

const HEAL_STATUS_BLOCKLIST = new Set(['healblock', 'forestscurse', 'forestcurse']);

const SPREAD_TARGETS = new Set(['allAdjacentFoes', 'allAdjacent', 'all', 'foeSide']);

export interface ResolvedMoveVfx {
  kind: MoveVfxKind;
  color: string;
  secondaryColor?: string;
  intensity: 'normal' | 'heavy' | 'signature';
  isSpread: boolean;
}

export function resolveMoveVfx(input: {
  moveId?: string;
  type?: string;
  category?: string;
  basePower?: number;
  target?: string;
  isZOrMax?: boolean;
}): ResolvedMoveVfx {
  const id = (input.moveId ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const type = input.type || 'Normal';
  const category = input.category || 'Physical';
  const basePower = input.basePower ?? 0;
  const color = TYPE_HIT_GLOW[type] ?? '#e7e5e4';
  const isSpread = Boolean(input.target && SPREAD_TARGETS.has(input.target));

  // 1. Curated signature move override
  const sigKind = SIGNATURE_MOVE_VFX_MAP[id];
  if (sigKind) {
    return {
      kind: sigKind,
      color,
      secondaryColor: SIGNATURE_SECONDARY_COLOR[sigKind],
      intensity: 'signature',
      isSpread,
    };
  }

  // 2. Status sub-kinds (Shield / Heal / Buff / Debuff)
  if (category === 'Status') {
    if (SHIELD_STATUS_IDS.has(id) || /shield|guard|screen|veil|protect|detect/.test(id)) {
      return { kind: 'shield', color: '#38bdf8', secondaryColor: '#e0f2fe', intensity: 'normal', isSpread };
    }
    if (
      !HEAL_STATUS_BLOCKLIST.has(id) &&
      (HEAL_STATUS_IDS.has(id) ||
        id === 'rest' ||
        /recover|roost|wish|synthesis|drink|healbell|healorder|healpulse|floralhealing|lunarblessing|junglehealing|lifedew/.test(
          id
        ))
    ) {
      return { kind: 'heal', color: '#34d399', secondaryColor: '#fef08a', intensity: 'normal', isSpread };
    }
    if (
      input.target === 'self' ||
      input.target === 'adjacentAlly' ||
      input.target === 'adjacentAllyOrSelf' ||
      input.target === 'allySide' ||
      input.target === 'allyTeam' ||
      input.target === 'all'
    ) {
      return { kind: 'buff', color: color === '#e7e5e4' ? '#facc15' : color, secondaryColor: '#fef08a', intensity: 'normal', isSpread };
    }
    return { kind: 'debuff', color, secondaryColor: '#ffffff', intensity: 'normal', isSpread };
  }

  // 3. Offensive 9 archetypes (specific beam/psyshock/iceburn checked before broad element buckets)
  let kind: MoveVfxArchetype;
  if (/beam|ray|cannon|hyper|laser|solar|dragonpulse|darkpulse|terrainpulse|chargebeam|icebeam|aurorabeam|psybeam|signalbeam|flashcannon/.test(id)) {
    kind = 'beam';
  } else if (id === 'psyshock') {
    kind = 'orb';
  } else if (id === 'iceburn') {
    kind = 'frost';
  } else if (/thunder|bolt|shock|volt|spark|discharge|zap|wildcharge|electroweb/.test(id)) {
    kind = 'bolt';
  } else if (/fire|flame|flare|burn|blaze|ember|heat|lava|pyro|incinerate|inferno|willowisp/.test(id)) {
    kind = 'flame';
  } else if (/surf|wave|hydro|water|aqua|scald|muddy|liquidation|bubble|brine|waterfall|pulse/.test(id)) {
    kind = 'wave';
  } else if (/ice|frost|blizzard|freeze|icy|hail|sheer|avalanche|icicle|tripleaxel/.test(id)) {
    kind = 'frost';
  } else if (/quake|earth|rock|stone|sand|mud|tectonic|dig|bulldoze|drill|highhorsepower|stomping/.test(id)) {
    kind = 'quake';
  } else if (/slash|cut|claw|blade|slice|bite|crunch|fang|chop|horn|aerial|brave|xscissor|razor|nightslash|leafblade|aquacutter|psychocut/.test(id)) {
    kind = 'slash';
  } else if (/ball|orb|sphere|bomb|moon|psychic|shadow|energy|focus|aura|dazzling|draining/.test(id)) {
    kind = 'orb';
  } else if (type === 'Electric') {
    kind = 'bolt';
  } else if (type === 'Fire') {
    kind = 'flame';
  } else if (type === 'Water') {
    kind = 'wave';
  } else if (type === 'Ice') {
    kind = 'frost';
  } else if (type === 'Ground' || type === 'Rock') {
    kind = 'quake';
  } else if (category === 'Special') {
    kind = basePower >= 95 ? 'beam' : 'orb';
  } else {
    kind = type === 'Steel' || type === 'Bug' || type === 'Dark' || type === 'Dragon' || type === 'Flying'
      ? 'slash'
      : 'impact';
  }

  const intensity: 'normal' | 'heavy' = input.isZOrMax || basePower >= 100 ? 'heavy' : 'normal';
  return {
    kind,
    color,
    secondaryColor: '#ffffff',
    intensity,
    isSpread,
  };
}

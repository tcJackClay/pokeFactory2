import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { getEffectiveLevelUpLearnset, isSimBattleSpecies } from '../packages/battle-adapter/src/monFactory.js';

const adapterReq = createRequire(path.resolve('packages/battle-adapter/package.json'));
const { Dex: SimDex } = adapterReq('@pkmn/sim') as typeof import('@pkmn/sim');
const { Dex } = adapterReq('@pkmn/dex') as typeof import('@pkmn/dex');

/**
 * Builds a compact, SimDex-validated Showdown/Smogon competitive sets database
 * for all battle-valid Gen 1-9 species & alt forms, mirroring Emerald Rogue 2.0's
 * PokemonDataGenerator (gRoguePokemonProfiles.competitiveSets).
 *
 * Sources:
 *  - https://data.pkmn.cc/sets/gen9.json  (Smogon Gen 9 Singles/Doubles/VGC/NatDex/LC/NFE)
 *  - https://data.pkmn.cc/sets/gen8.json  (Smogon Gen 8 for non-SV species)
 *  - https://data.pkmn.cc/sets/gen7.json  (Smogon Gen 7 for Ultra Beasts & legacy forms)
 *  - https://pkmn.github.io/randbats/data/gen9randombattle.json
 *  - https://pkmn.github.io/randbats/data/gen9randomdoublesbattle.json
 */

export interface CompactCompetitiveSet {
  /** 's' = singles, 'd' = doubles */
  f: 's' | 'd';
  /** 4 validated Showdown move IDs (guaranteed >= 1 damaging move) */
  m: string[];
  /** Validated Showdown item name (non-gimmick; Mega/Z/Primal handled by equipEnemyGimmickGear) */
  i?: string;
  /** Validated legal ability name on this species */
  a?: string;
  /** Validated nature name */
  n?: string;
  /** Validated Tera Type */
  t?: string;
}

const VALID_NATURES = new Set([
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
]);

const CHOICE_ITEMS = new Set(['Choice Band', 'Choice Specs', 'Choice Scarf']);

// Exclude gimmick-gated or battle-broken/unhelpful items from base sets
// (Mega Stones, Z-Crystals, Primal Orbs are equipped by equipEnemyGimmickGear when Enemy Gimmicks is ON)
const EXCLUDED_BASE_ITEMS = new Set([
  'Red Orb',
  'Blue Orb',
  'Berserk Gene',
  'Mail',
  'Stick', // superseded by Leek in Gen 8/9
  'Luck Punch',
]);

// Priority order for Smogon format keys
const SINGLES_TIER_PRIORITY = [
  'ou', 'ubers', 'uu', 'ru', 'nu', 'pu', 'zu', 'lc', 'nfe',
  'nationaldex', 'nationaldexuu', 'nationaldexubers', 'monotype', '1v1',
];

const DOUBLES_TIER_PRIORITY = [
  'doublesou', 'doublesuu', 'doublesubers', 'vgc2025', 'vgc2024', 'vgc2023', 'vgc2022', 'vgc2021', 'vgc2019', 'vgc2018', 'vgc2017', 'bss', 'bsdoubles',
];

function normId(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isGimmickStoneOrCrystal(itemName: string): boolean {
  const item = SimDex.items.get(itemName);
  if (!item || !item.exists) return true;
  if (item.megaStone || item.zMove || item.onPrimal) return true;
  if (EXCLUDED_BASE_ITEMS.has(item.name)) return true;
  // Exclude items that cannot work or are strictly harmful in rogue AI
  if (item.isNonstandard === 'CAP' || item.isNonstandard === 'Custom') return true;
  if (item.name === 'Lagging Tail' || item.name === 'Full Incense' || item.name === 'Iron Ball' || item.name === 'Ring Target') return true;
  if (item.name === 'Sticky Barb' || item.name === 'Macho Brace' || item.name === 'Everstone') return true;
  return false;
}

function firstVal<T>(v: T | T[] | undefined): T | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

function getLegalAbilitiesForSpecies(spId: string): Set<string> {
  const sp = SimDex.species.get(spId);
  const out = new Set<string>();
  if (!sp.exists) return out;
  for (const ab of Object.values(sp.abilities)) {
    if (ab && SimDex.abilities.get(ab).exists) out.add(ab);
  }
  return out;
}

function pickBestMoveFromSlot(slot: string | string[]): string | null {
  const candidates = Array.isArray(slot) ? slot : [slot];
  // Prefer non-Hidden Power moves first when alternatives exist
  const ordered = [
    ...candidates.filter((c) => !c.toLowerCase().startsWith('hidden power')),
    ...candidates.filter((c) => c.toLowerCase().startsWith('hidden power')),
  ];
  for (const raw of ordered) {
    if (!raw || typeof raw !== 'string') continue;
    const clean = raw.replace(/\s+\[.*\]$/, '').trim();
    const mv = SimDex.moves.get(clean);
    if (!mv.exists || mv.isZ || mv.isMax || mv.isNonstandard === 'CAP' || mv.isNonstandard === 'Custom') continue;
    // Skip Hidden Power in Gen 9 (unusable / 0 synergy when better moves exist)
    if (mv.id.startsWith('hiddenpower')) continue;
    // Skip self-KO / useless gimmick moves in rogue AI
    if (mv.id === 'splash' || mv.id === 'celebrate' || mv.id === 'holdhands' || mv.id === 'happyhour' || mv.id === 'memento' || mv.id === 'healingwish' || mv.id === 'lunardance' || mv.id === 'finalgambit') continue;
    return mv.id;
  }
  return null;
}

function sanitizeSet(
  speciesId: string,
  format: 's' | 'd',
  rawMoves: string[],
  rawItem?: string,
  rawAbility?: string,
  rawNature?: string,
  rawTera?: string
): CompactCompetitiveSet | null {
  const sp = SimDex.species.get(speciesId);
  if (!sp.exists || !isSimBattleSpecies(sp.id)) return null;

  // Deduplicate & validate moves
  const moveIds: string[] = [];
  const seen = new Set<string>();
  for (const m of rawMoves) {
    const mv = SimDex.moves.get(m);
    if (!mv.exists || mv.isZ || mv.isMax || seen.has(mv.id)) continue;
    seen.add(mv.id);
    moveIds.push(mv.id);
    if (moveIds.length >= 4) break;
  }
  if (moveIds.length < 2) return null;

  const moveObjs = moveIds.map((id) => SimDex.moves.get(id));
  const damagingCount = moveObjs.filter((m) => m.category !== 'Status' && m.basePower > 0).length;
  const statusCount = moveObjs.length - damagingCount;

  // GBA rogue_trainers.c:3139 — avoid presets without any damaging moves (except Ditto/Wobbuffet/Unown)
  if (damagingCount === 0 && !['ditto', 'wobbuffet', 'wynaut', 'pyukumuku'].includes(sp.id)) {
    return null;
  }

  // Validate item
  let item: string | undefined;
  if (rawItem) {
    const it = SimDex.items.get(rawItem);
    if (it.exists && !isGimmickStoneOrCrystal(it.name)) {
      item = it.name;
    }
  }

  // Anti-self-sabotage & LC-to-scaled-level item guards!
  if (item === 'Berry Juice' || item === 'Oran Berry') {
    item = 'Sitrus Berry';
  }
  if (item === 'Assault Vest' && statusCount > 0) {
    item = 'Sitrus Berry';
  }
  if (item && CHOICE_ITEMS.has(item) && statusCount >= 2) {
    item = 'Life Orb';
  }
  if (item === 'Eviolite' && (!sp.evos || sp.evos.length === 0)) {
    item = 'Leftovers';
  }
  if (item === 'Black Sludge' && !sp.types.includes('Poison')) {
    item = 'Leftovers';
  }
  if (item === 'Flame Orb' && !['Guts', 'Flare Boost', 'Marvel Scale', 'Quick Feet', 'Magic Guard'].includes(rawAbility ?? '')) {
    item = 'Life Orb';
  }
  if (item === 'Toxic Orb' && !['Poison Heal', 'Toxic Boost', 'Quick Feet', 'Guts', 'Magic Guard'].includes(rawAbility ?? '')) {
    item = 'Leftovers';
  }

  // Validate ability
  const legalAbilities = getLegalAbilitiesForSpecies(sp.id);
  const ability = rawAbility && legalAbilities.has(rawAbility) ? rawAbility : undefined;

  // Validate nature
  const nature = rawNature && VALID_NATURES.has(rawNature) ? rawNature : undefined;

  // Validate Tera Type
  const validTera = rawTera && SimDex.types.get(rawTera).exists ? SimDex.types.get(rawTera).name : undefined;

  const out: CompactCompetitiveSet = { f: format, m: moveIds };
  if (item) out.i = item;
  if (ability) out.a = ability;
  if (nature) out.n = nature;
  if (validTera) out.t = validTera;
  return out;
}

function classifyFormat(tierKey: string): 's' | 'd' | null {
  const k = tierKey.toLowerCase();
  if (k.includes('double') || k.includes('vgc') || k === 'bsdoubles') return 'd';
  if (k.includes('cap') || k.includes('bh') || k.includes('balancedhackmons') || k.includes('almostanyability') || k.includes('stabmons') || k.includes('mixandmega') || k.includes('godlygift') || k.includes('camomons') || k.includes('sharedpower') || k.includes('2v2')) {
    return null; // Exclude Other Metagames with illegal abilities/moves!
  }
  return 's';
}

function tierRank(tierKey: string, fmt: 's' | 'd'): number {
  const k = tierKey.toLowerCase();
  const list = fmt === 'd' ? DOUBLES_TIER_PRIORITY : SINGLES_TIER_PRIORITY;
  const idx = list.findIndex((t) => k === t || k.endsWith(t));
  return idx >= 0 ? idx : 50;
}

interface SmogonRawSet {
  moves?: Array<string | string[]>;
  item?: string | string[];
  ability?: string | string[];
  nature?: string | string[];
  teratypes?: string | string[];
}

interface RandbatsRawRole {
  abilities?: string[];
  items?: string[];
  teraTypes?: string[];
  moves?: string[];
}

interface RandbatsRawSpecies {
  abilities?: string[];
  items?: string[];
  roles?: Record<string, RandbatsRawRole>;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return (await res.json()) as T;
}

function synthesizeFallbackSet(spId: string): CompactCompetitiveSet | null {
  const sp = SimDex.species.get(spId);
  if (!sp.exists || !isSimBattleSpecies(sp.id)) return null;

  const dexSp = Dex.species.get(sp.id);
  const { atk, spa, def, spd, spe } = sp.baseStats;
  const isPhysical = atk >= spa + 10;
  const isSpecial = spa >= atk + 10;
  const preferredCat = isPhysical ? 'Physical' : isSpecial ? 'Special' : atk >= spa ? 'Physical' : 'Special';

  // Gather all legal moves from SimDex learnsets (walking prevo/baseSpecies) + level-up learnset
  const learnsetsDb = (SimDex as unknown as { data?: { Learnsets?: Record<string, { learnset?: Record<string, string[]> }> } }).data?.Learnsets ?? {};
  const candidateIds = new Set<string>();
  const visited = new Set<string>();
  const queue = [sp.id];
  while (queue.length > 0) {
    const cid = queue.shift()!;
    if (visited.has(cid)) continue;
    visited.add(cid);
    const entry = learnsetsDb[cid]?.learnset;
    if (entry) {
      for (const mvId of Object.keys(entry)) candidateIds.add(mvId);
    }
    const cur = Dex.species.get(cid);
    if (cur.exists) {
      if (cur.prevo) queue.push(Dex.species.get(cur.prevo).id);
      if (cur.baseSpecies && cur.baseSpecies !== cur.name) queue.push(Dex.species.get(cur.baseSpecies).id);
    }
  }
  for (const [, mvId] of getEffectiveLevelUpLearnset(sp.id)) {
    candidateIds.add(mvId);
  }

  const scoredDamaging: Array<{ id: string; type: string; score: number }> = [];
  const scoredStatus: Array<{ id: string; score: number }> = [];
  const GOOD_STATUS = new Set([
    'swordsdance', 'dragondance', 'nastyplot', 'calmmind', 'bulkup', 'quiverdance', 'shellsmash', 'shiftgear', 'coil',
    'recover', 'roost', 'softboiled', 'slackoff', 'moonlight', 'synthesis', 'morningsun', 'shoreup', 'milkdrink',
    'willowisp', 'thunderwave', 'toxic', 'spore', 'sleeppowder', 'stealthrock', 'spikes', 'toxicspikes', 'stickyweb',
    'protect', 'substitute', 'taunt', 'encore', 'defog', 'partingshot', 'tailwind', 'trickroom', 'auroraveil',
  ]);

  const DEAD_FALLBACK_MOVES = new Set([
    'dreameater', 'nightmare', 'snore', 'sleeptalk', 'belch', 'lastresort',
    'focuspunch', 'synchronoise', 'steelroller', 'bide', 'spitup', 'swallow',
    'futureSight', 'futuresight', 'doomdesire', 'fling', 'naturalgift',
    'covet', 'thief', 'round', 'echoedvoice', 'uproar', 'razorwind',
  ]);

  for (const mvId of candidateIds) {
    if (mvId.startsWith('hiddenpower') || DEAD_FALLBACK_MOVES.has(mvId)) continue;
    const mv = SimDex.moves.get(mvId);
    if (!mv.exists || mv.isZ || mv.isMax) continue;
    if (mv.flags?.charge && mv.id !== 'meteorbeam' && mv.id !== 'electroshot') continue;
    if (mv.flags?.recharge) continue;
    if (mv.selfdestruct) continue;

    if (mv.category !== 'Status' && mv.basePower >= 40) {
      const stab = sp.types.includes(mv.type) ? 1.45 : 1.0;
      const catMatch = mv.category === preferredCat ? 1.25 : 0.72;
      const acc = mv.accuracy === true ? 100 : mv.accuracy;
      const accFactor = acc >= 95 ? 1.0 : acc >= 85 ? 0.92 : acc >= 75 ? 0.8 : 0.6;
      const prioBonus = mv.priority > 0 ? 18 : 0;
      const recoilPenalty = mv.recoil ? 0.95 : 1.0;
      const score = mv.basePower * stab * catMatch * accFactor * recoilPenalty + prioBonus;
      scoredDamaging.push({ id: mv.id, type: mv.type, score });
    } else if (mv.category === 'Status' && GOOD_STATUS.has(mv.id)) {
      let s = 50;
      if (['swordsdance', 'dragondance', 'bulkup', 'coil'].includes(mv.id) && isPhysical) s += 40;
      if (['nastyplot', 'calmmind', 'quiverdance'].includes(mv.id) && isSpecial) s += 40;
      if (['shellsmash', 'shiftgear'].includes(mv.id)) s += 45;
      if (['recover', 'roost', 'softboiled', 'slackoff', 'shoreup', 'milkdrink', 'synthesis', 'moonlight'].includes(mv.id) && (def + spd >= 165)) s += 35;
      if (['spore', 'sleeppowder', 'willowisp', 'thunderwave', 'stealthrock'].includes(mv.id)) s += 25;
      scoredStatus.push({ id: mv.id, score: s });
    }
  }

  scoredDamaging.sort((a, b) => b.score - a.score);
  scoredStatus.sort((a, b) => b.score - a.score);

  const chosen: string[] = [];
  const usedTypes = new Set<string>();
  // 1. Best STAB per type
  for (const t of sp.types) {
    const stab = scoredDamaging.find((m) => m.type === t && !chosen.includes(m.id));
    if (stab) {
      chosen.push(stab.id);
      usedTypes.add(stab.type);
    }
  }
  // 2. Coverage moves of distinct types
  for (const m of scoredDamaging) {
    if (chosen.length >= 3) break;
    if (chosen.includes(m.id) || usedTypes.has(m.type)) continue;
    chosen.push(m.id);
    usedTypes.add(m.type);
  }
  // 3. 1 strong status move or 4th coverage move
  if (chosen.length < 4 && scoredStatus.length > 0 && scoredStatus[0].score >= 70) {
    chosen.push(scoredStatus[0].id);
  }
  for (const m of scoredDamaging) {
    if (chosen.length >= 4) break;
    if (!chosen.includes(m.id)) chosen.push(m.id);
  }
  if (chosen.length < 2) return null;

  const isNfe = Boolean(sp.evos && sp.evos.length > 0);
  const isBulky = sp.baseStats.hp + def + spd >= 260;
  let item = 'Sitrus Berry';
  if (isNfe) item = 'Eviolite';
  else if (isBulky) item = sp.types.includes('Poison') ? 'Black Sludge' : 'Leftovers';
  else if (spe >= 100) item = 'Life Orb';
  else if (Math.max(atk, spa) >= 110) item = 'Expert Belt';
  else item = 'Focus Sash';

  const nature =
    isPhysical
      ? spe >= 85 ? 'Jolly' : 'Adamant'
      : isSpecial
        ? spe >= 85 ? 'Timid' : 'Modest'
        : def >= spd ? 'Bold' : 'Calm';

  const legalAbs = Array.from(getLegalAbilitiesForSpecies(sp.id));
  const ability = dexSp.abilities?.H && legalAbs.includes(dexSp.abilities.H) ? dexSp.abilities.H : legalAbs[0];

  return sanitizeSet(sp.id, 's', chosen, item, ability, nature, sp.types[0]);
}

async function main() {
  console.log('Fetching official Smogon/Showdown sets...');
  const [gen9, gen8, gen7, rbSingles, rbDoubles] = await Promise.all([
    fetchJson<Record<string, Record<string, Record<string, SmogonRawSet>>>>('https://data.pkmn.cc/sets/gen9.json'),
    fetchJson<Record<string, Record<string, Record<string, SmogonRawSet>>>>('https://data.pkmn.cc/sets/gen8.json'),
    fetchJson<Record<string, Record<string, Record<string, SmogonRawSet>>>>('https://data.pkmn.cc/sets/gen7.json'),
    fetchJson<Record<string, RandbatsRawSpecies>>('https://pkmn.github.io/randbats/data/gen9randombattle.json'),
    fetchJson<Record<string, RandbatsRawSpecies>>('https://pkmn.github.io/randbats/data/gen9randomdoublesbattle.json'),
  ]);

  const bySpecies = new Map<string, CompactCompetitiveSet[]>();

  const addSetIfNovel = (spId: string, set: CompactCompetitiveSet, maxPerFormat: number) => {
    const arr = bySpecies.get(spId) ?? [];
    const sameFmt = arr.filter((x) => x.f === set.f);
    if (sameFmt.length >= maxPerFormat) return;
    // Deduplicate identical move+item signatures
    const sig = `${set.f}:${set.i ?? ''}:${[...set.m].sort().join(',')}`;
    if (arr.some((x) => `${x.f}:${x.i ?? ''}:${[...x.m].sort().join(',')}` === sig)) return;
    arr.push(set);
    bySpecies.set(spId, arr);
  };

  const ingestSmogon = (data: Record<string, Record<string, Record<string, SmogonRawSet>>>) => {
    for (const [speciesName, tiers] of Object.entries(data)) {
      const sp = SimDex.species.get(speciesName);
      if (!sp.exists || !isSimBattleSpecies(sp.id)) continue;

      const entries: Array<{ fmt: 's' | 'd'; rank: number; raw: SmogonRawSet }> = [];
      for (const [tierKey, setsMap] of Object.entries(tiers)) {
        const fmt = classifyFormat(tierKey);
        if (!fmt) continue;
        const rank = tierRank(tierKey, fmt);
        for (const raw of Object.values(setsMap)) {
          entries.push({ fmt, rank, raw });
        }
      }
      entries.sort((a, b) => a.rank - b.rank);

      for (const { fmt, raw } of entries) {
        if (!Array.isArray(raw.moves)) continue;
        const pickedMoves = raw.moves
          .map((slot) => pickBestMoveFromSlot(slot))
          .filter((m): m is string => Boolean(m));
        const item = firstVal(raw.item);
        const ability = firstVal(raw.ability);
        const nature = firstVal(raw.nature);
        const tera = firstVal(raw.teratypes);
        const clean = sanitizeSet(sp.id, fmt, pickedMoves, item, ability, nature, tera);
        if (clean) {
          addSetIfNovel(sp.id, clean, fmt === 's' ? 3 : 2);
        }
      }
    }
  };

  const ingestRandbats = (data: Record<string, RandbatsRawSpecies>, fmt: 's' | 'd') => {
    for (const [speciesName, info] of Object.entries(data)) {
      const sp = SimDex.species.get(speciesName);
      if (!sp.exists || !isSimBattleSpecies(sp.id)) continue;
      const roles = Object.values(info.roles ?? {});
      for (const role of roles) {
        const movesPool = role.moves ?? [];
        if (movesPool.length < 4) continue;
        const pickedMoves: string[] = [];
        for (const rawMv of movesPool) {
          const mvId = pickBestMoveFromSlot(rawMv);
          if (mvId && !pickedMoves.includes(mvId)) pickedMoves.push(mvId);
          if (pickedMoves.length >= 4) break;
        }
        const item = role.items?.[0] ?? info.items?.[0];
        const ability = role.abilities?.[0] ?? info.abilities?.[0];
        const tera = role.teraTypes?.[0];
        const clean = sanitizeSet(sp.id, fmt, pickedMoves, item, ability, undefined, tera);
        if (clean) {
          addSetIfNovel(sp.id, clean, fmt === 's' ? 3 : 2);
        }
      }
    }
  };

  // Priority order: Gen 9 Smogon -> Gen 9 Randbats (fills Doubles & SV gaps) -> Gen 8 Smogon -> Gen 7 Smogon
  ingestSmogon(gen9);
  ingestRandbats(rbDoubles, 'd');
  ingestRandbats(rbSingles, 's');
  ingestSmogon(gen8);
  ingestSmogon(gen7);

  const smogonCoveredCount = bySpecies.size;

  // Synthesize smart fallback sets for any battle-valid species/form missing from Smogon/Randbats
  const allBattleSpecies = Dex.species.all().filter((s) => isSimBattleSpecies(s.id) && !s.isCosmeticForme);
  let synthCount = 0;
  for (const sp of allBattleSpecies) {
    if (bySpecies.has(sp.id)) continue;
    const fb = synthesizeFallbackSet(sp.id);
    if (fb) {
      bySpecies.set(sp.id, [fb]);
      synthCount++;
    }
  }

  // Sort keys deterministically
  const sortedOut: Record<string, CompactCompetitiveSet[]> = {};
  let totalSets = 0;
  let doublesSpeciesCount = 0;
  const uniqueItems = new Set<string>();
  for (const k of Array.from(bySpecies.keys()).sort()) {
    const sets = bySpecies.get(k)!;
    sortedOut[k] = sets;
    totalSets += sets.length;
    if (sets.some((s) => s.f === 'd')) doublesSpeciesCount++;
    for (const s of sets) if (s.i) uniqueItems.add(s.i);
  }

  const outPath = path.resolve('packages/assets/data/competitive_sets.json');
  fs.writeFileSync(outPath, JSON.stringify(sortedOut), 'utf8');
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);

  console.log(`Built ${outPath} (${sizeKb} KB)`);
  console.log(`- Total battle-valid non-cosmetic species: ${allBattleSpecies.length}`);
  console.log(`- Covered total: ${Object.keys(sortedOut).length} (Smogon/Randbats authentic: ${smogonCoveredCount}, smart fallback: ${synthCount})`);
  console.log(`- Species with dedicated Doubles sets: ${doublesSpeciesCount}`);
  console.log(`- Total sets: ${totalSets}, unique held items: ${uniqueItems.size}`);
  console.log(`- Sample items: ${Array.from(uniqueItems).slice(0, 30).join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

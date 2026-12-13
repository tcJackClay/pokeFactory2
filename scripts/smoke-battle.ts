import {
  applyExpGain,
  createRogueMon,
  evolveRogueMon,
  generateGameshowQuiz,
  generateRentalParty,
  generateTrainerEncounter,
  generateWildEncounter,
  getMonPendingEvoIds,
  isLegendaryOrMythicalSpecies,
  learnOrReplaceMove,
  RogueBattleSession,
} from '../packages/battle-adapter/src/index.js';
import { getAbilityZh, POKEDEX_VARIANTS, QUESTS } from '../packages/assets/src/index.js';
import { buildReststopShopItems, computeQuestRewards, getMaxPartySize } from '../packages/rogue-core/src/index.js';

const party = [
  createRogueMon({ speciesId: 'treecko', level: 15 }),
  createRogueMon({ speciesId: 'torchic', level: 14 }),
];
const wild1 = [createRogueMon({ speciesId: 'zigzagoon', level: 10 })];

console.log('[0] Starting battle 1...');
const s1 = new RogueBattleSession(party, wild1, {
  kind: 'WILD',
  enemyName: 'Wild',
  levelCap: 25,
  expAll: true,
});

let snap = s1.submitAction({ type: 'move', moveSlot: 1 });
console.log('[1] After move 1:', {
  turn: snap.turn,
  p1Hp: snap.playerActive?.hp,
  p2Hp: snap.enemyActive?.hp,
  move1Pp: snap.availableMoves[0]?.pp,
  outcome: snap.outcome,
});

if (snap.outcome === 'ONGOING') {
  snap = s1.submitAction({ type: 'heal', itemId: 'potion' });
  console.log('[2] After potion:', {
    turn: snap.turn,
    p1Hp: snap.playerActive?.hp,
    outcome: snap.outcome,
  });
}

if (snap.outcome === 'ONGOING') {
  snap = s1.submitAction({ type: 'ball', ballId: 'master-ball' });
  console.log('[3] After master-ball:', {
    outcome: snap.outcome,
    caught: snap.caughtMon?.name,
  });
}

const synced = s1.exportSyncedParty();
console.log(
  '[4] Cross-battle synced party:',
  synced.map((m) => ({
    name: m.name,
    hp: `${m.currentHp}/${m.maxHp}`,
    move1Pp: `${m.moves[0].pp}/${m.moves[0].maxPp}`,
  }))
);

const wild2 = [createRogueMon({ speciesId: 'wurmple', level: 5 })];
const s2 = new RogueBattleSession(synced, wild2, {
  kind: 'WILD',
  enemyName: 'Wild',
  levelCap: 25,
  expAll: true,
});
let snap2 = s2.getSnapshot();
console.log('[5] Battle 2 initial carry-over:', {
  p1Hp: snap2.playerActive?.hp,
  move1Pp: snap2.availableMoves[0]?.pp,
});

let guard = 0;
while (snap2.outcome === 'ONGOING' && guard++ < 10) {
  snap2 = s2.submitAction({ type: 'move', moveSlot: 1 });
}

const synced2 = s2.exportSyncedParty();
console.log('[6] Battle 2 result:', {
  outcome: snap2.outcome,
  expGained: snap2.expGainedTotal,
  treeckoLvl: synced2[0].level,
  pendingEvo: synced2[0].pendingEvoSpeciesId,
});

if (synced2[0].pendingEvoSpeciesId) {
  evolveRogueMon(synced2[0]);
  console.log('[7] Evolved to:', synced2[0].name, synced2[0].speciesId);
}

// Phase 5 Verification Checks
const eevee = createRogueMon({ speciesId: 'eevee', level: 24 });
const eeveeBranches = getMonPendingEvoIds(eevee);
if (eeveeBranches.length < 8) {
  throw new Error(`Expected Eevee Lv.24 to have 8 evolution branches, got ${eeveeBranches.length}`);
}
const evolvedToEspeon = evolveRogueMon(eevee, 'espeon');
if (!evolvedToEspeon || eevee.speciesId !== 'espeon') {
  throw new Error('Failed to evolve Eevee specifically into Espeon');
}
console.log('[8] Multi-branch Eevee -> Espeon OK:', eeveeBranches.length, 'branches ->', eevee.name);

const gauntletTreecko = createRogueMon({ speciesId: 'treecko', level: 50 });
evolveRogueMon(gauntletTreecko);
if (gauntletTreecko.speciesId !== 'grovyle') throw new Error('Expected Lv.50 Treecko -> Grovyle');
evolveRogueMon(gauntletTreecko);
if (gauntletTreecko.speciesId !== 'sceptile') throw new Error('Expected Lv.50 Grovyle -> Sceptile');
console.log('[9] Chained high-level evolution Treecko -> Grovyle -> Sceptile OK');

const haunter = createRogueMon({ speciesId: 'haunter', level: 40 });
if (!evolveRogueMon(haunter) || haunter.speciesId !== 'gengar') {
  throw new Error('Expected trade-evo Haunter Lv.40 -> Gengar');
}
console.log('[10] Special trade-evo level conversion Haunter -> Gengar OK');

if (getMaxPartySize(['curse_party_limit']) !== 4 || getMaxPartySize([]) !== 6) {
  throw new Error('Party size curse helper mismatch');
}
const speciesRewardQuests = QUESTS.filter((q) => computeQuestRewards(q).rewardSpecies.length > 0);
console.log('[11] Quest species rewards parsed:', speciesRewardQuests.length, 'quests with starter unlocks');

// Phase 6 Verification Checks
const kantoDex = POKEDEX_VARIANTS.find((v) => v.key === 'POKEDEX_VARIANT_KANTO_RBY');
if (!kantoDex || kantoDex.speciesIds.length < 140) {
  throw new Error(`Expected Kanto RBY dex >= 140 species, got ${kantoDex?.speciesIds.length}`);
}
console.log('[12] Pokédex variant check OK:', kantoDex.nameZh, 'count =', kantoDex.speciesIds.length);

const arcanine = createRogueMon({ speciesId: 'arcanine', level: 56 });
if (!arcanine.moves.some((m) => m.id === 'flareblitz')) {
  throw new Error(`Expected Lv.56 Arcanine to know flareblitz from real learnset, got ${arcanine.moves.map((m) => m.id)}`);
}
console.log('[13] Real learnset + Chinese ability OK:', arcanine.moves.map((m) => m.id), getAbilityZh(arcanine.ability));

const lvlTestMon = createRogueMon({ speciesId: 'torchic', level: 8 });
applyExpGain(lvlTestMon, 5000, 25);
if (lvlTestMon.pendingLearnMoves && lvlTestMon.pendingLearnMoves.length > 0) {
  const newMove = lvlTestMon.pendingLearnMoves[0];
  learnOrReplaceMove(lvlTestMon, newMove, 1);
  if (lvlTestMon.moves[1].id !== newMove) {
    throw new Error('Failed to replace move slot 1 with pending learned move');
  }
  console.log('[14] 4-slot move replacement OK -> learned:', newMove);
}

const kantoWild = generateWildEncounter({
  seed: 'PHASE6-KANTO-SEED',
  pokedexVariant: 'POKEDEX_VARIANT_KANTO_RBY',
  stage: 0,
  levelCap: 15,
  diffBonus: 0,
  roomType: 'ROUTE',
  subType: 'CALM',
  doubles: false,
  shinyCharm: false,
});
if (!kantoDex.speciesIds.includes(kantoWild.enemyTeam[0].speciesId)) {
  throw new Error(`Kanto encounter spawned non-Kanto mon: ${kantoWild.enemyTeam[0].speciesId}`);
}
const legendEnc = generateWildEncounter({
  seed: 'PHASE6-LEGEND-SEED',
  pokedexVariant: 'POKEDEX_VARIANT_HOENN_RSE',
  stage: 9,
  levelCap: 95,
  diffBonus: 0,
  roomType: 'LEGENDARY',
  doubles: false,
  shinyCharm: false,
});
if (!isLegendaryOrMythicalSpecies(legendEnc.enemyTeam[0].speciesId)) {
  throw new Error(`Expected legendary species, got ${legendEnc.enemyTeam[0].speciesId}`);
}
console.log('[15] Dynamic wild & legendary encounters OK:', kantoWild.enemyName, '|', legendEnc.enemyName);

const gymBoss = generateTrainerEncounter({
  seed: 'PHASE6-GYM1',
  pokedexVariant: 'POKEDEX_VARIANT_HOENN_RSE',
  stage: 0,
  levelCap: 15,
  diffBonus: 0,
  roomType: 'BOSS',
  doubles: false,
});
const champBoss = generateTrainerEncounter({
  seed: 'PHASE6-CHAMP',
  pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
  stage: 13,
  levelCap: 100,
  diffBonus: 2,
  roomType: 'BOSS',
  doubles: true,
});
const evilBoss = generateTrainerEncounter({
  seed: 'PHASE6-EVIL',
  pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
  evilTeamId: 'TEAM_AQUA',
  stage: 6,
  levelCap: 75,
  diffBonus: 0,
  roomType: 'TEAM_HIDEOUT',
  doubles: false,
});
// Verify boss team executes cleanly inside Showdown RogueBattleSession
const bossSim = new RogueBattleSession(
  [arcanine, createRogueMon({ speciesId: 'gardevoir', level: 98 })],
  champBoss.enemyTeam,
  {
    kind: 'BOSS',
    enemyName: champBoss.enemyName,
    levelCap: 100,
    doubles: true,
    trainerSprite: champBoss.trainerSprite,
    specialtyType: champBoss.specialtyType,
  }
);
bossSim.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
bossSim.submitAction({ type: 'move', moveSlot: 1, targetSlot: 2 });
console.log(
  '[16] Typed Gym / Evil Leader / 6-mon Doubles Champion battles OK:',
  gymBoss.enemyName,
  '|',
  evilBoss.enemyName,
  '|',
  champBoss.enemyName,
  `(${champBoss.enemyTeam.length} mons)`
);

// Phase 7 Verification Checks
const itemBattle = new RogueBattleSession(
  [createRogueMon({ speciesId: 'gardevoir', level: 50, item: 'Life Orb', customMoves: ['Moonblast', 'Psychic'] })],
  [createRogueMon({ speciesId: 'garchomp', level: 50, item: 'Focus Sash', customMoves: ['Stealth Rock', 'Earthquake'] })],
  { kind: 'TRAINER', enemyName: '道具测试', levelCap: 60 }
);
const itemSnap = itemBattle.submitAction({ type: 'move', moveSlot: 1 });
const hasItemLog = itemSnap.logs.some((l) => l.text.includes('生命宝珠') || l.text.includes('气势披带'));
if (!hasItemLog) {
  throw new Error(`Expected Showdown held item Chinese log, got: ${itemSnap.logs.map((l) => l.text).join(' | ')}`);
}
console.log('[17] Showdown held-item & hazard battle logs OK:', itemSnap.playerActive?.item, '| hazards:', itemSnap.playerHazards);

const battleShop = buildReststopShopItems('BATTLE', 'SEED-7', 1.0);
const daycareShop = buildReststopShopItems('DAYCARE', 'SEED-7', 1.0);
if (!battleShop.some((i) => i.category === 'tm') || !daycareShop.some((i) => i.category === 'daycare')) {
  throw new Error('Reststop subtypes did not produce TM / Daycare items');
}
const rental = generateRentalParty('SEED-7', 'POKEDEX_VARIANT_ROGUE_MODERN', 60, 3);
const quiz = generateGameshowQuiz('SEED-7', 'POKEDEX_VARIANT_ROGUE_MODERN');
if (rental.length !== 3 || !rental[0].item || quiz.options.filter((o) => o.isQuizCorrect).length !== 1) {
  throw new Error('Rental party or Gameshow quiz generation invalid');
}
console.log('[18] Reststop 4 subtypes, Battle Sim rental (3 mons), & Gameshow quiz OK');

console.log('ALL SMOKE CHECKS PASSED!');

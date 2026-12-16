import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { POKEDEX_VARIANTS, QUESTS } from '../packages/assets/src/index.js';
import {
  applyExpGain,
  calculateCaptureAttempt,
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
import {
  buildReststopShopItems,
  calculateRunScore,
  createInitialRunBag,
  evaluateQuestUnlocks,
  generateStagePath,
  getBountyMultiplier,
  getMaxPartySize,
  getShopPriceMultiplier,
} from '../packages/rogue-core/src/index.js';
import { ProfileStore } from '../apps/server/src/store.js';
import type { RunState } from '../packages/shared/src/index.js';

describe('@rogue/core rules & DAG invariants', () => {
  test('generateStagePath produces connected 5-layer DAG ending in BOSS for all 14 stages', () => {
    for (let stage = 0; stage < 14; stage++) {
      const nodes = generateStagePath('TEST-SEED-2026', stage, 5);
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const roots = nodes.filter((n) => n.depth === 0);
      const bosses = nodes.filter((n) => n.depth === 4);
      assert.ok(roots.length >= 1 && roots.length <= 3, `Expected 1..3 start nodes at stage ${stage}`);
      assert.equal(bosses.length, 1);
      assert.equal(bosses[0].roomType, 'BOSS');
      assert.ok(typeof bosses[0].rngSeed === 'number', 'Boss node must carry deterministic rngSeed');

      // BFS reachability from all depth-0 roots to every node & BOSS
      const visited = new Set<string>();
      const queue = roots.map((r) => r.id);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        const node = byId.get(cur)!;
        assert.ok(typeof node.rngSeed === 'number', `Node ${node.id} must carry deterministic rngSeed`);
        if (node.roomType === 'SIGN') {
          assert.equal(node.rngSeed, bosses[0].rngSeed, 'SIGN must share BOSS rngSeed');
        }
        for (const nxt of node.nextIds) queue.push(nxt);
      }
      assert.equal(visited.size, nodes.length, `All nodes must be reachable at stage ${stage}`);
      assert.ok(visited.has(bosses[0].id), `BOSS must be reachable at stage ${stage}`);
    }
  });

  test('charms, curses, shop multiplier, and party size limits compute accurately', () => {
    assert.equal(getMaxPartySize([]), 6);
    assert.equal(getMaxPartySize(['curse_party_limit']), 4);
    assert.ok(Math.abs(getShopPriceMultiplier(['charm_shop_discount'], []) - 0.7) < 1e-6);
    assert.ok(Math.abs(getShopPriceMultiplier([], ['curse_shop_tax']) - 1.4) < 1e-6);
    assert.ok(getBountyMultiplier(['charm_bounty'], ['curse_everstone']) >= 1.9);
  });

  test('buildReststopShopItems differentiates SHOP, BATTLE, DAYCARE, and FULL subtypes', () => {
    const shop = buildReststopShopItems('SHOP', 'S1', 1);
    const battle = buildReststopShopItems('BATTLE', 'S1', 1);
    const daycare = buildReststopShopItems('DAYCARE', 'S1', 1);
    const full = buildReststopShopItems('FULL', 'S1', 1);

    assert.ok(shop.some((i) => i.category === 'held_item'));
    assert.ok(battle.some((i) => i.category === 'tm'));
    assert.ok(daycare.some((i) => i.category === 'daycare'));
    assert.ok(full.some((i) => i.category === 'tm') && full.some((i) => i.category === 'held_item'));
  });

  test('evaluateQuestUnlocks honors multi-condition BREAK/SUCCESS pipeline', () => {
    const plasmaQuest = QUESTS.find((q) => q.id === 'plasma_triumph');
    assert.ok(plasmaQuest, 'plasma_triumph quest should exist');

    const baseRun: RunState = {
      id: 'run_1',
      profileId: 'p1',
      seed: 'S1',
      status: 'ACTIVE',
      stage: 6,
      badges: 6,
      levelCap: 75,
      difficulty: 'HARD',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_PLASMA',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      money: 2000,
      party: [createRogueMon({ speciesId: 'treecko', level: 50 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 10, monsCaught: 3, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Wrong room -> should NOT unlock
    const wrongRoom = evaluateQuestUnlocks([plasmaQuest], new Set(), 'MAP_SPECIFIC_EVENT', baseRun, {
      roomType: 'ROUTE',
    });
    assert.equal(wrongRoom.length, 0);

    // Correct room + matching evil team -> SHOULD unlock
    const okUnlock = evaluateQuestUnlocks([plasmaQuest], new Set(), 'MAP_SPECIFIC_EVENT', baseRun, {
      roomType: 'TEAM_HIDEOUT',
    });
    assert.equal(okUnlock.length, 1);
    assert.equal(okUnlock[0].questId, 'plasma_triumph');
    assert.ok(calculateRunScore(baseRun) > 1000);
  });
});

describe('@rogue/battle-adapter combat, evolution, and dynamic encounters', () => {
  test('special Pokéballs, multi-branch evolution, and 4-slot move replacement work end-to-end', () => {
    const master = calculateCaptureAttempt({
      ballId: 'master-ball',
      currentHp: 100,
      maxHp: 100,
      status: '',
    });
    assert.equal(master.caught, true);

    const eevee = createRogueMon({ speciesId: 'eevee', level: 24 });
    const branches = getMonPendingEvoIds(eevee);
    assert.ok(branches.length >= 8);
    assert.equal(evolveRogueMon(eevee, 'umbreon'), true);
    assert.equal(eevee.speciesId, 'umbreon');

    const mon = createRogueMon({ speciesId: 'torchic', level: 8 });
    applyExpGain(mon, 5000, 25);
    if (mon.pendingLearnMoves && mon.pendingLearnMoves.length > 0) {
      const targetMove = mon.pendingLearnMoves[0];
      assert.equal(learnOrReplaceMove(mon, targetMove, 0), true);
      assert.equal(mon.moves[0].id, targetMove);
    }
  });

  test('RogueBattleSession enforces curse_no_battle_heal and parses held-item logs', () => {
    const s = new RogueBattleSession(
      [createRogueMon({ speciesId: 'gardevoir', level: 50, item: 'Life Orb', customMoves: ['Moonblast'] })],
      [createRogueMon({ speciesId: 'garchomp', level: 50, item: 'Focus Sash', customMoves: ['Stealth Rock'] })],
      {
        kind: 'TRAINER',
        enemyName: '测试训练家',
        levelCap: 60,
        activeCurses: ['curse_no_battle_heal'],
      }
    );

    const healBlocked = s.submitAction({ type: 'heal', itemId: 'potion' });
    assert.ok(healBlocked.logs.some((l) => l.text.includes('禁药诅咒')));

    const afterTurn = s.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(afterTurn.logs.some((l) => l.text.includes('生命宝珠') || l.text.includes('气势披带')));
  });

  test('dynamic wild, legendary, typed boss, rental team, and gameshow generators succeed', () => {
    const kanto = POKEDEX_VARIANTS.find((v) => v.key === 'POKEDEX_VARIANT_KANTO_RBY')!;
    const wild = generateWildEncounter({
      seed: 'UNIT-KANTO',
      pokedexVariant: kanto.key,
      stage: 0,
      levelCap: 15,
      diffBonus: 0,
      roomType: 'ROUTE',
      doubles: false,
      shinyCharm: false,
    });
    assert.ok(kanto.speciesIds.includes(wild.enemyTeam[0].speciesId));

    const legend = generateWildEncounter({
      seed: 'UNIT-LEGEND',
      pokedexVariant: 'POKEDEX_VARIANT_HOENN_RSE',
      stage: 10,
      levelCap: 100,
      diffBonus: 0,
      roomType: 'LEGENDARY',
      doubles: false,
      shinyCharm: false,
    });
    assert.equal(isLegendaryOrMythicalSpecies(legend.enemyTeam[0].speciesId), true);

    const champ = generateTrainerEncounter({
      seed: 'UNIT-CHAMP',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 13,
      levelCap: 100,
      diffBonus: 2,
      roomType: 'BOSS',
      doubles: true,
    });
    assert.equal(champ.enemyTeam.length, 6);
    assert.ok(champ.enemyTeam.every((m) => Boolean(m.item)));

    const rental = generateRentalParty('UNIT-RENTAL', 'POKEDEX_VARIANT_ROGUE_MODERN', 50, 3);
    assert.equal(rental.length, 3);

    const quiz = generateGameshowQuiz('UNIT-QUIZ', 'POKEDEX_VARIANT_ROGUE_MODERN');
    assert.equal(quiz.options.filter((o) => o.isQuizCorrect).length, 1);
  });
});

describe('@rogue/server SQLite ProfileStore persistence', () => {
  test('persists profiles, active runs, and sorted campaign leaderboard in :memory: SQLite', () => {
    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('SQLiteTester');
      assert.equal(p.nickname, 'SQLiteTester');
      assert.deepEqual(p.masteredSpeciesIds, []);

      p.masteredSpeciesIds = ['sceptile', 'gardevoir'];
      store.saveProfile(p);
      const reloaded = store.get(p.id);
      assert.deepEqual(reloaded?.masteredSpeciesIds, ['sceptile', 'gardevoir']);

      store.addLeaderboardEntry({
        profileId: p.id,
        nickname: p.nickname,
        equippedCardId: p.equippedCardId,
        campaignId: 'classic',
        victory: true,
        badges: 14,
        battlesWon: 40,
        monsCaught: 12,
        score: 25000,
        partySpeciesIds: ['sceptile'],
        finishedAt: new Date().toISOString(),
      });
      store.addLeaderboardEntry({
        profileId: p.id,
        nickname: p.nickname,
        equippedCardId: p.equippedCardId,
        campaignId: 'classic',
        victory: false,
        badges: 4,
        battlesWon: 12,
        monsCaught: 3,
        score: 8000,
        partySpeciesIds: ['treecko'],
        finishedAt: new Date().toISOString(),
      });

      const lb = store.getLeaderboard('classic');
      assert.equal(lb.length, 2);
      assert.equal(lb[0].score, 25000);
      assert.equal(lb[1].score, 8000);
    } finally {
      store.close();
    }
  });
});

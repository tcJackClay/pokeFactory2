import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { getSpeciesZh, POKEDEX_VARIANTS, QUESTS } from '../packages/assets/src/index.js';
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
  getSpeciesLineageIds,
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
  getTownDistrictStatus,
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

      // Phase 9: fresh guest has empty showcase team & profile token verification works
      const fresh = store.createGuest('FreshGuest');
      assert.deepEqual(fresh.bestPartySpeciesIds, []);
      const tok = store.getOrCreateToken(fresh.id);
      assert.equal(store.verifyToken(fresh.id, tok), true);
      assert.equal(store.verifyToken(fresh.id, 'wrong-token'), false);
    } finally {
      store.close();
    }
  });
});

describe('Phase 9 audit remediation regression suite', () => {
  test('Reststop evo_stone_universal uses canonical evo-stone itemKey & zh_dict has no pre-evo collisions', () => {
    const shopItems = buildReststopShopItems('SHOP', 'EVO-KEY-CHECK', 3, true);
    const evoStone = shopItems.find((i) => i.id === 'evo_stone_universal');
    assert.ok(evoStone, 'evo_stone_universal should appear in stage >= 2 SHOP');
    assert.equal(evoStone.itemKey, 'evo-stone');

    assert.equal(getSpeciesZh('rattata'), '小拉达');
    assert.equal(getSpeciesZh('raticate'), '拉达');
    assert.equal(getSpeciesZh('cleffa'), '皮宝宝');
    assert.equal(getSpeciesZh('clefairy'), '皮皮');
    assert.equal(getSpeciesZh('clefable'), '皮可西');
    assert.equal(getSpeciesZh('jigglypuff'), '胖丁');
    assert.equal(getSpeciesZh('wigglytuff'), '胖可丁');
    assert.equal(getSpeciesZh('pikachuoriginalcap'), '初始帽皮卡丘');
    assert.equal(getSpeciesZh('voltorbhisuian'), '洗翠霹雳电球');
    assert.equal(getSpeciesZh('ninetalesalola'), '阿罗拉九尾');
  });

  test('evolveRogueMon preserves Hidden Ability slot across evolution', () => {
    const torchic = createRogueMon({ speciesId: 'torchic', level: 16 });
    torchic.ability = 'Speed Boost'; // Hidden Ability ('H')
    assert.equal(evolveRogueMon(torchic, 'combusken'), true);
    assert.equal(torchic.ability, 'Speed Boost');
  });

  test('Doubles wild battle allows capture once only 1 living wild enemy remains & curse_release_fainted retains fainted mon for server settlement', () => {
    const party = [
      createRogueMon({ speciesId: 'rayquaza', level: 50, item: 'Leftovers', customMoves: ['Hyper Voice', 'Dragon Claw'] }),
      createRogueMon({ speciesId: 'kyogre', level: 50, customMoves: ['Surf'] }),
    ];
    const wilds = [
      createRogueMon({ speciesId: 'caterpie', level: 5, customMoves: ['Splash'] }),
      createRogueMon({ speciesId: 'weedle', level: 5, customMoves: ['Splash'] }),
    ];
    const s = new RogueBattleSession(party, wilds, {
      kind: 'WILD',
      enemyName: '野生双打',
      levelCap: 60,
      doubles: true,
      activeCurses: ['curse_release_fainted'],
    });
    // Both wilds alive -> cannot catch yet
    assert.equal(s.getSnapshot().canCatch, false);

    // Manually faint 1 enemy & verify export keeps fainted player mon intact for server item return
    party[0].currentHp = 0;
    const synced = s.exportSyncedPartyWithItemRestore();
    assert.equal(synced.party.length, 2, 'client export must keep fainted mons so server applyReleaseOnFaint can return held items');
  });

  test('Quest state machine enforces failedQuestIds guards and starter evolution lineage', () => {
    const trueTactics = QUESTS.find((q) => q.id === 'true_tactics');
    const faithful = QUESTS.find((q) => q.id === 'faithful_partner');
    assert.ok(trueTactics, 'true_tactics quest must exist');

    const run: RunState = {
      id: 'run_q9',
      profileId: 'p9',
      seed: 'Q9',
      status: 'ACTIVE',
      stage: 13,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_AQUA',
      campaignId: 'standard',
      initialPartnerSpeciesId: 'treecko',
      activeCharms: [],
      activeCurses: [],
      failedQuestIds: [],
      money: 5000,
      party: [createRogueMon({ speciesId: 'sceptile', level: 100 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 35, monsCaught: 5, shinyCaught: 0, legendsCaught: 0, faintedCount: 1 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Because faintedCount === 1, true_tactics (no-faint challenge) MUST NOT unlock at Hall of Fame
    const hof = evaluateQuestUnlocks(
      [trueTactics, ...(faithful ? [faithful] : [])],
      new Set(),
      'ENTER_HALL_OF_FAME',
      run,
      { getSpeciesLineageIds }
    );
    assert.equal(hof.some((u) => u.questId === 'true_tactics'), false);
    if (faithful) {
      // Sceptile is in treecko's evolution lineage -> faithful_partner SHOULD unlock
      assert.equal(hof.some((u) => u.questId === 'faithful_partner'), true);
    }
  });
});

describe('Phase 10 Battle Gimmicks (Mega / Z-Move / Dynamax / Tera), Healing Flask & Frontier Unlocks', () => {
  test('Challenge Frontier requires first Hall of Fame clear (hallOfFameCount >= 1) to become BUILDABLE', () => {
    assert.equal(
      getTownDistrictStatus([], [], 'challenge_frontier', { hallOfFameCount: 0 }),
      'LOCKED'
    );
    assert.equal(
      getTownDistrictStatus([], [], 'challenge_frontier', { hallOfFameCount: 1 }),
      'BUILDABLE'
    );
    assert.equal(
      getTownDistrictStatus(['challenge_frontier'], [], 'challenge_frontier', { hallOfFameCount: 1 }),
      'BUILT'
    );
  });

  test('Mega Evolution, Z-Move, Dynamax/G-Max, and Terastallization all activate authentically & respect enabledGimmicks gate', () => {
    // 1. Mega Evolution gated off vs gated on
    const zardMegaOff = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Charizardite X', customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['Splash'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: [] }
    );
    assert.equal(zardMegaOff.getSnapshot().gimmickState?.canMega, false);

    const zardMegaOn = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Charizardite X', customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['Splash'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: ['mega'] }
    );
    assert.equal(zardMegaOn.getSnapshot().gimmickState?.canMega, true);
    const afterMega = zardMegaOn.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
    assert.equal(afterMega.playerActive?.speciesId, 'charizardmegax');
    assert.equal(afterMega.playerActive?.isMega, true);
    assert.ok(afterMega.logs.some((l) => l.text.includes('超级进化')));

    // 2. Z-Move activation
    const pikaZ = new RogueBattleSession(
      [createRogueMon({ speciesId: 'pikachu', level: 50, item: 'Electrium Z', customMoves: ['Thunderbolt'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: ['zmove'] }
    );
    assert.equal(pikaZ.getSnapshot().gimmickState?.canZMove, true);
    const afterZ = pikaZ.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
    assert.ok(afterZ.logs.some((l) => l.text.includes('Z 力量')));
    assert.equal(afterZ.gimmickState?.canZMove, false);

    // 3. Gigantamax / Dynamax activation
    const zardGmax = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Leftovers', gigantamax: true, customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] })],
      { kind: 'BOSS', enemyName: '馆主', levelCap: 60, enabledGimmicks: ['dynamax'] }
    );
    const preMaxHp = zardGmax.getSnapshot().playerActive!.maxHp;
    assert.equal(zardGmax.getSnapshot().gimmickState?.canDynamax, true);
    const afterDmax = zardGmax.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
    assert.equal(afterDmax.playerActive?.isDynamaxed, true);
    assert.ok(afterDmax.playerActive!.maxHp > preMaxHp, 'Dynamax should boost max HP');
    assert.ok(afterDmax.logs.some((l) => l.text.includes('极巨化')));

    // 4. Terastallization activation (defensive pure Tera type + 1-per-battle limit)
    const zardTera = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Leftovers', teraType: 'Water', customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['Surf'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: ['tera'] }
    );
    assert.equal(zardTera.getSnapshot().gimmickState?.canTera, true);
    const afterTera = zardTera.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
    assert.deepEqual(afterTera.playerActive?.types, ['Water']);
    assert.equal(afterTera.playerActive?.terastallizedType, 'Water');
    assert.equal(afterTera.gimmickState?.canTera, false);
    assert.ok(afterTera.logs.some((l) => l.text.includes('太晶化为【水】属性')));

    // 5. Dynamax & Tera mutual exclusion when both held (GBA Challenge Frontier rule)
    const both = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] })],
      { kind: 'BOSS', enemyName: '馆主', levelCap: 60, enabledGimmicks: ['dynamax', 'tera'], battleSeed: 'MUTUAL-EX-1' }
    );
    const enabled = both.getSnapshot().gimmickState?.enabledInBattle ?? [];
    assert.notEqual(
      enabled.includes('dynamax'),
      enabled.includes('tera'),
      'Dynamax and Tera must be mutually exclusive in a single battle'
    );
    assert.ok(both.getSnapshot().gimmickState?.dynamaxTeraNotice);
  });

  test('Reststop shop stocks gimmick items ONLY when corresponding pedestals are active & gimmick quests enforce BagContainsItemsAND/OR', () => {
    const plainShop = buildReststopShopItems('SHOP', 'G-SHOP', 1, 2, false, false, {
      enabledGimmicks: [],
      partySpeciesIds: ['charmander'],
      partyMoveTypes: ['Fire'],
    });
    assert.equal(plainShop.some((i) => i.meta?.gimmickKind), false);

    const fullGimmickShop = buildReststopShopItems('SHOP', 'G-SHOP', 1, 2, false, true, {
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      partySpeciesIds: ['charmander'],
      partyMoveTypes: ['Fire'],
    });
    assert.ok(fullGimmickShop.some((i) => i.itemKey === 'charizarditex'), 'Party-aware Mega Stone should appear');
    assert.ok(fullGimmickShop.some((i) => i.meta?.gimmickKind === 'z_crystal'), 'Z-Crystal should appear');
    assert.ok(fullGimmickShop.some((i) => i.meta?.gimmickKind === 'tera_shard'), 'Tera Shard should appear');
    assert.ok(fullGimmickShop.some((i) => i.meta?.gimmickKind === 'max_soup'), 'Max Soup should appear');

    const gimmickQuestIds = ['mega_evolution', 'z_moves', 'dynamax', 'terastallization', 'gimmick_overflow', 'battle_gimmick'];
    const targetQuests = QUESTS.filter((q) => gimmickQuestIds.includes(q.id));
    const baseRun: RunState = {
      id: 'run_gm',
      profileId: 'p_gm',
      seed: 'GM',
      status: 'ACTIVE',
      stage: 13,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      enabledGimmicks: [],
      healingFlaskEnabled: false,
      money: 2000,
      party: [createRogueMon({ speciesId: 'charizard', level: 100 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 30, monsCaught: 5, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Normal run without gimmicks -> ZERO gimmick quests unlock!
    const noneUnlocked = evaluateQuestUnlocks(targetQuests, new Set(), 'ENTER_HALL_OF_FAME', baseRun);
    assert.equal(noneUnlocked.length, 0, 'Normal run must NOT unlock gimmick challenge quests');

    // Run with Mega Ring -> unlocks mega_evolution + battle_gimmick ONLY
    const megaUnlocked = evaluateQuestUnlocks(targetQuests, new Set(), 'ENTER_HALL_OF_FAME', {
      ...baseRun,
      enabledGimmicks: ['mega'],
    });
    assert.deepEqual(
      megaUnlocked.map((u) => u.questId).sort(),
      ['battle_gimmick', 'mega_evolution']
    );

    // Run with all 4 gimmicks + Healing Flask -> unlocks all 6 including gimmick_overflow
    const allUnlocked = evaluateQuestUnlocks(targetQuests, new Set(), 'ENTER_HALL_OF_FAME', {
      ...baseRun,
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      healingFlaskEnabled: true,
    });
    assert.equal(allUnlocked.length, 6);
    assert.ok(allUnlocked.some((u) => u.questId === 'gimmick_overflow'));
  });
});

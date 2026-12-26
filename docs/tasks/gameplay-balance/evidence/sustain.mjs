// 纯内存合成局面，只调用本地引擎。与 scripts/gameplay-route-study.ts 的房间夹具采用相同方式。
// 输入胜利结果与战前进度，观察后续结算。没有 UI 操作、自然战斗、磁盘存档和用户信息。
import { createLocalGameEngine, LocalProfileStore } from '../../../../packages/game-engine/src/index.ts';
import { adapter, core, assert } from './common.mjs';

const stage = 3;
const cap = core.getLevelCapForStage(stage);
function chooseNode(room) {
  for (let i = 0; i < 1000; i++) {
    const seed = 'review-' + i;
    const nodes = core.generateStagePath(seed, stage, 5, 'standard', core.createRunSchedule(seed));
    const node = nodes.find(n => n.roomType === room && (room !== 'ROUTE' || n.depth >= 1));
    if (!node) continue;
    const prefix = [];
    let cur = node;
    while (cur.depth > 0) {
      cur = nodes.find(n => n.nextIds?.includes(cur.id));
      assert(cur);
      prefix.unshift(cur.id);
    }
    return { nodes, node, seed, prefix };
  }
  throw Error(room);
}

async function fixture(input, card, flask) {
  const { seed, nodes, node, prefix } = input;
  const store = new LocalProfileStore();
  const engine = await createLocalGameEngine(store, { localMode: true });
  const player = store.createGuest('离线恢复对照');
  const profileId = player.id;
  const headers = { 'Content-Type': 'application/json', 'X-Profile-Token': store.getOrCreateToken(profileId) };
  const post = async (route, data) => {
    const response = await engine.handleFetch(route, { method: 'POST', headers, body: JSON.stringify(data) });
    const result = await response.json();
    assert.equal(response.status, 200, route.split('/').at(-1) + ' ' + (result.error ?? ''));
    return result;
  };
  player.hasClaimedInitialStarter = true;
  player.safariSpeciesIds = ['mudkip'];
  player.preferredStarterSpeciesId = 'mudkip';
  player.preferredStarterUid = 'starter';
  player.safariMons = [{
    uid: 'starter', speciesId: 'mudkip', dexNum: 258, name: 'Mudkip', ability: 'Torrent',
    shiny: false, isLegendary: false, ivs: { hp: 31, atk: 31, def: 31, spa: 20, spd: 25, spe: 31 },
    nature: 'Adamant', pokeball: 'poke-ball', caughtAt: '2026-12-25T00:00:00.000Z',
  }];
  player.townDistricts = ['town_square', 'prof_lab', 'challenge_frontier', 'berry_field'];
  player.hubUpgrades = ['town_square_school', 'town_lab_dex_rules', 'town_square_campaigns'];
  if (flask !== 'none') player.hubUpgrades.push('town_berry_flask');
  store.saveProfile(player);
  const { run } = await post('/api/runs/start', {
    profileId, starterSpeciesId: 'mudkip', starterUid: 'starter', seed, difficulty: 'AVERAGE',
    battleFormat: 'SINGLES', campaignId: 'standard', patchMode: false, configLab: { releaseOnFaint: false },
  });
  assert.equal(run.seed, seed);
  assert.equal(Boolean(run.healingFlaskEnabled), flask !== 'none');
  assert.equal(run.flaskCharges ?? 0, flask === 'none' ? 0 : 1);
  const mon = (speciesId, uid) => adapter.createRogueMon({
    uid, speciesId, level: 39, fixedIv: 31, nature: 'Hardy', rng: () => 0.5, customMoves: ['Tackle'],
  });
  const party = [mon('mudkip', 'example'), mon('zigzagoon', 'out')];
  assert.equal(party[0].maxHp, 100);
  party[1].currentHp = 0;
  Object.assign(run, {
    stage, levelCap: cap, softLevelCap: cap, levelOffset: 0, party, badges: stage, nodes,
    completedNodeIds: prefix, currentNodeId: prefix.at(-1) ?? null, activeNodeId: null,
    rivalEncounterStages: node.roomType === 'ROUTE' ? [stage] : [], rivalEncounteredStages: [],
    equippedCardId: card, money: 1100,
  });
  if (flask === 'empty') run.flaskCharges = 0;
  assert(core.getSelectableNodeIds(run).includes(node.id));
  run.stats.roomsCleared = 4 * stage + prefix.length;
  store.saveRun(run);
  const endpoint = '/api/runs/' + profileId + '/';
  await post(endpoint + 'enter-node', { nodeId: node.id });
  const live = store.getActiveRun(profileId);
  if (node.roomType === 'TEAM_HIDEOUT') {
    // 直接设置为已经击败前哨、等待据点首领结算的合成场景。
    live.routeProgressByNode ??= {};
    live.routeProgressByNode[node.id] = { clearedTrainerIds: ['hideout_grunt'] };
    store.saveRun(live);
  }
  const endParty = structuredClone(live.party);
  Object.assign(endParty[0], { currentHp: 20, status: 'brn' });
  endParty[0].moves[0].pp = 2;
  const report = { nodeId: node.id, outcome: 'WIN', party: endParty, bag: live.bag, moneyDelta: 0 };
  const initialMoney = live.money;
  if (node.roomType === 'ROUTE') {
    await post(endpoint + 'sync-route-step', { ...report, battleKind: 'TRAINER',
      isRivalGatekeeper: true, clearedTrainerId: 'rival_' + node.id });
  } else {
    await post(endpoint + 'complete-node', report);
  }
  const after = store.getActiveRun(profileId);
  const member = after.party[0];
  const down = after.party.find(m => m.speciesId === 'zigzagoon');
  assert.equal(down?.currentHp, 0);
  const mv = member.moves[0];
  return { room: node.roomType, seed, nodeId: node.id, card, flask,
    hp: member.currentHp, maxHp: member.maxHp, status: member.status || '', pp: mv.pp, maxPp: mv.maxPp,
    down: down.currentHp, coins: after.money - initialMoney, chargesLeft: after.flaskCharges ?? 0, nextStage: after.stage + 1 };
}

const results = [];
for (const room of ['ROUTE', 'TEAM_HIDEOUT', 'BOSS']) {
  for (const card of ['brendan', 'silver']) {
    for (const flask of ['none', 'empty', 'full']) {
      results.push(await fixture(chooseNode(room), card, flask));
    }
  }
}
// 固定当前行为作为对照，候选并未写入游戏。
for (const r of results) {
  const boss = r.room === 'BOSS';
  const restored = r.flask === 'none' || boss;
  const silverExtra = r.card === 'silver' && r.room === 'TEAM_HIDEOUT';
  assert.equal(r.hp, restored ? 100 : silverExtra ? 95 : 70);
  assert.equal(r.pp, restored ? 35 : 2);
  assert.equal(r.status, restored ? '' : 'brn');
  assert.equal(r.coins, !boss && r.card === 'silver' ? 800 : 0);
  assert.equal(r.nextStage, boss ? 5 : 4);
  assert.equal(r.chargesLeft, r.flask === 'full' ? 1 : 0);
}
console.log(JSON.stringify(results, null, 2));

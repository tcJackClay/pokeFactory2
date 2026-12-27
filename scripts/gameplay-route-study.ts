/**
 * Offline paired gameplay checks. Run explicitly with
 *   node --import tsx scripts/gameplay-route-study.ts
 *   node --import tsx scripts/gameplay-route-study.ts --teaching-csv
 * No persistence, cloud bridge or server. All engine sessions are disposable fixtures.
 */
import assert from 'node:assert/strict';
import { createLocalGameEngine, LocalProfileStore } from '../packages/game-engine/src/index.js';
import {
  buildHubMartCatalog, buildTutorExcludeSet, calculatePostRunHubRewards, calculateVictoryLapRewards,
  CHRISTMAS_EVENT_END_MS, CHRISTMAS_EVENT_ID, CHRISTMAS_EVENT_RUN_STAGES, CHRISTMAS_EVENT_START_MS,
  createRunSchedule, generateStagePath, getLevelCapForStage, getSelectableNodeIds, isChristmasEventActive, isRankedDifficulty,
  calculateRunScoreBreakdown, evaluateCardLeaderboardContract,
} from '../packages/rogue-core/src/index.js';
import { createRogueMon, getEffectiveSpeciesBst, getSpeciesTutorMoves } from '../packages/battle-adapter/src/index.js';
import {
  MAX_BOSS_STAGES, type AdventureNode, type EnterNodeResponse, type PlayerProfile, type RunState,
} from '../packages/shared/src/index.js';

const sampleSize = 1000;
const anchors = ['review-1', 'review-13'];
type Stage = AdventureNode[];
const isDeal = (n: AdventureNode) => n.roomType === 'DARK_DEAL';
const isContract = (n: AdventureNode) => isDeal(n) || n.roomType === 'SHRINE';
const isTutor = (n: AdventureNode) =>
  n.roomType === 'RESTSTOP' && (n.subType === 'BATTLE' || n.subType === 'FULL');

function generate(seed: string): Stage[] {
  const schedule = createRunSchedule(seed);
  return Array.from({ length: MAX_BOSS_STAGES }, (_, i) => generateStagePath(seed, i, 5, 'standard', schedule));
}

/** Count actual entrance-to-boss paths. No assumptions about which path people prefer. */
function paths(nodes: Stage) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const result: Stage[] = [];
  const visit = (node: AdventureNode, prefix: Stage) => {
    const path = [...prefix, node];
    if (node.roomType === 'BOSS') {
      result.push(path);
      return;
    }
    assert.ok(node.nextIds.length);
    for (const nextId of node.nextIds) {
      const child = byId.get(nextId);
      assert.ok(child && child.depth === node.depth + 1);
      visit(child, path);
    }
  };
  for (const root of nodes.filter(n => n.depth === 0)) visit(root, []);
  assert.ok(result.length);
  return result;
}

type Trial = { seed: string; from: number; to: number; dealId: string; passId: string };

/**
 * Counterfactual only. Trade a middle deal for an optional early shortcut.
 * Preserve every edge, route, rest stop, shrine, hideout, legend and room total.
 * Stages are zero-based internally. Neither room may touch the protected chain.
 */
function earlierDeal(seed: string, stages: Stage[]): Trial | undefined {
  function optional(nodes: Stage, n: AdventureNode) {
    const routes = paths(nodes);
    return n.depth >= 1 && n.depth <= 3 &&
      nodes.some(m => m.depth === n.depth && m.id !== n.id && m.roomType !== 'PASS') &&
      !nodes.some(m => (m.roomType === 'TEAM_HIDEOUT' || m.roomType === 'LEGENDARY') &&
        (m.nextIds.includes(n.id) || n.nextIds.includes(m.id))) &&
      routes.some(p => p.includes(n)) && routes.some(p => !p.includes(n));
  }
  // Do not reorder a preceding shrine/deal or put a second shortcut on the source stage.
  const from = stages.findIndex(stage => stage.some(isContract));
  if (from < 4 || from > 7 || stages[from].some(n => n.roomType === 'PASS' || n.roomType === 'SHRINE')) return;
  const deal = stages[from].find(n => isDeal(n) && optional(stages[from], n));
  if (!deal) return;
  for (let to = 1; to <= 3; to++) {
    const pass = stages[to].find(n => n.roomType === 'PASS' && optional(stages[to], n));
    if (pass) return { seed, from, to, dealId: deal.id, passId: pass.id };
  }
}

function testLayout(stages: Stage[], trial: Trial) {
  const copy = structuredClone(stages);
  const { from, to, dealId, passId } = trial;
  const deal = copy[from].find(n => n.id === dealId)!;
  const pass = copy[to].find(n => n.id === passId)!;
  assert.equal(deal.roomType, 'DARK_DEAL');
  assert.equal(pass.roomType, 'PASS');
  deal.roomType = 'PASS';
  pass.roomType = 'DARK_DEAL';
  assert.deepEqual(copy.flat().map(n => n.roomType).sort(), stages.flat().map(n => n.roomType).sort());
  for (const i of [from, to]) {
    assert.deepEqual(paths(copy[i]).map(p => p.map(n => n.id)), paths(stages[i]).map(p => p.map(n => n.id)));
    const other = (n: AdventureNode) => n.id !== passId && n.id !== dealId;
    assert.deepEqual(copy[i].filter(other), stages[i].filter(other));
  }
  assert.equal(stages[from].find(n => n.id === dealId)!.roomType, 'DARK_DEAL');
  assert.equal(stages[to].find(n => n.id === passId)!.roomType, 'PASS');
  return copy;
}

function mapStudy() {
  const rows = ['种子,关卡,入口至首领的完整路径数,经过教学站的路径数,教学站节点数,截至此关出现过神殿或暗黑交易,截至此关有教学站的关卡数,截至此关教学站不可绕开的关卡数'];
  const trials: Trial[] = [];
  const routeMix = [{ total: 0, tough: 0 }, { total: 0, tough: 0 }];
  const tutors = Array.from({ length: 8 }, (_, i) => ({
    gym: i + 1, missingSoFar: 0, optionalSoFar: 0, forcedSoFar: 0, availableHere: 0, forcedHere: 0,
    stagePaths: 0, tutorPaths: 0,
  }));
  const baseline = { noContractBy4: 0, noDealBy8: 0, noDealEver: 0 };
  const anchorsFound: Record<string, string[][]> = {};
  const groups: Record<string, string[]> = { early: [], unchangedMiddle: [], late: [], absent: [] };
  for (let i = 0; i < sampleSize; i++) {
    const seed = 'review-' + i;
    const stages = generate(seed);
    const firstDeal = stages.findIndex(nodes => nodes.some(isDeal));
    const firstContract = stages.findIndex(nodes => nodes.some(isContract));
    const noEarly = firstContract < 0 || firstContract >= 4;
    if (noEarly) baseline.noContractBy4++;
    if (firstDeal < 0 || firstDeal >= 8) baseline.noDealBy8++;
    if (firstDeal < 0) baseline.noDealEver++;
    const trial = earlierDeal(seed, stages);
    if (trial) {
      const alt = testLayout(stages, trial);
      assert.ok(noEarly && alt.slice(0, 4).some(nodes => nodes.some(isDeal)));
      trials.push(trial);
    } else {
      const key = !noEarly ? 'early' : firstDeal < 0 ? 'absent' : firstDeal >= 8 ? 'late' : 'unchangedMiddle';
      groups[key].push(seed);
    }

    let seen = 0, forced = 0;
    stages.forEach((nodes, index) => {
      const mix = routeMix[Number(index >= 8)];
      for (const n of nodes) if (n.roomType === 'ROUTE') {
        mix.total++;
        if (n.subType === 'TOUGH') mix.tough++;
      }
      if (index >= 8) return;
      const all = paths(nodes);
      const via = all.filter(p => p.some(isTutor)).length;
      const stats = tutors[index];
      stats.stagePaths += all.length;
      stats.tutorPaths += via;
      if (via) { seen++; stats.availableHere++; }
      if (via === all.length) { forced++; stats.forcedHere++; }
      if (!seen) stats.missingSoFar++;
      else if (forced) stats.forcedSoFar++;
      else stats.optionalSoFar++;
      rows.push([seed, index + 1, all.length, via, nodes.filter(isTutor).length,
        Number(firstContract >= 0 && firstContract <= index), seen, forced].join(','));
      if ((i === 1 && index === 2) || (i === 13 && index === 0)) {
        const origin = i === 1 ? 's2-d1-y1' : 's0-d0-y2';
        const unique = new Set(all.filter(p => p.some(n => n.id === origin))
          .map(p => p.slice(p.findIndex(n => n.id === origin)).map(n => n.id).join(',')));
        anchorsFound[seed] = [...unique].map(path => path.split(','));
      }
    });
  }
  assert.deepEqual(baseline, { noContractBy4: 738, noDealBy8: 327, noDealEver: 63 });
  assert.equal(tutors[4].missingSoFar, 85);
  assert.deepEqual(routeMix, [{ total: 29439, tough: 2273 }, { total: 14218, tough: 11466 }]);
  assert.ok(trials.length >= 4);
  const trialSeeds = [...trials.slice(0, 4).map(t => t.seed), 'review-91'];
  const strata = [groups.early, groups.unchangedMiddle, groups.late, groups.absent];
  const panel = [...new Set([...anchors, ...trialSeeds, ...strata.map(g => g[0]), ...strata.flatMap(g => g.slice(1, 3))])].slice(0, 12);
  assert.equal(panel.length, 12);
  return { rows, trials, summary: {
    sampleSize, stages: sampleSize * MAX_BOSS_STAGES, baseline, routeMix,
    tutors: tutors.slice(2, 6), anchors: anchorsFound, panel,
    experiment: { moved: trials.length, unchanged: sampleSize - trials.length,
      noContractBy4: baseline.noContractBy4 - trials.length,
      byStage: [1, 2, 3].map(to => trials.filter(t => t.to === to).length),
      unchangedGroups: Object.fromEntries(Object.entries(groups).map(([key, seeds]) => [key, seeds.length])),
    },
  } };
}


type FixtureOptions = {
  card?: 'brendan' | 'may';
  marts?: boolean;
  stocked?: boolean;
  wipe?: boolean;
  winter?: boolean;
  easy?: boolean;
};

/** Only a RAM-backed engine instance. Never open or import a profile. */
async function fixture(seed: string, opts: FixtureOptions = {}) {
  const store = new LocalProfileStore();
  const engine = await createLocalGameEngine(store, { localMode: true });
  const player = store.createGuest('路线测试');
  const profileId = player.id;
  const headers = { 'Content-Type': 'application/json', 'X-Profile-Token': store.getOrCreateToken(profileId) };
  async function post<T>(route: string, data: object, status = 200): Promise<T> {
    const response = await engine.handleFetch(route, { method: 'POST', headers, body: JSON.stringify(data) });
    const body = await response.json();
    assert.equal(response.status, status, route.split('/').at(-1) + ' ' + (body.error ?? ''));
    return body as T;
  }

  player.hasClaimedInitialStarter = true;
  player.safariSpeciesIds = ['mudkip'];
  player.preferredStarterSpeciesId = 'mudkip';
  player.preferredStarterUid = 'starter';
  player.safariMons = [{
    uid: 'starter', speciesId: 'mudkip', dexNum: 258, name: 'Mudkip', ability: 'Torrent', shiny: false, isLegendary: false,
    ivs: { hp: 31, atk: 31, def: 31, spa: 20, spd: 25, spe: 31 },
    nature: 'Adamant', pokeball: 'poke-ball', caughtAt: '2026-12-25T00:00:00.000Z',
  }];
  // Unlock seed entry, bag wipe and winter negative controls in each synthetic profile.
  player.townDistricts = ['town_square', 'prof_lab', 'challenge_frontier'];
  player.hubUpgrades = ['town_square_school', 'town_lab_dex_rules', 'town_square_campaigns', 'frontier_gimmick_mega'];
  if (opts.marts) player.townDistricts.push('marts');
  player.money = 10000;
  store.saveProfile(player);
  await post('/api/cards/equip', { profileId, cardId: opts.card ?? 'brendan' });

  const purchases: Array<{ item: string; count: number; unit: number }> = [];
  if (opts.stocked) {
    const catalog = buildHubMartCatalog(store.get(profileId)!);
    for (const [item, count] of [['poke-ball', 10], ['potion', 5]] as const) {
      const entry = catalog.find(e => e.itemKey === item);
      assert.ok(entry);
      await post('/api/profile/' + profileId + '/hub-mart/buy', { entryId: entry.id, quantity: count });
      purchases.push({ item, count, unit: entry.price });
    }
  }
  const before = store.get(profileId)!;
  const hubSpend = 10000 - before.money;
  const beforeBag = structuredClone(before.hubBag);
  const request = {
    profileId, starterSpeciesId: 'mudkip', starterUid: 'starter', seed, difficulty: opts.easy ? 'EASY' : 'AVERAGE',
    battleFormat: 'SINGLES', campaignId: 'standard', patchMode: false, configLab: { bagWipe: !!opts.wipe },
    ...(opts.winter ? {
      seasonalEventId: CHRISTMAS_EVENT_ID, difficulty: 'BRUTAL', battleFormat: 'DOUBLES',
      campaignId: 'one_hp', patchMode: true, configLab: { bagWipe: true, releaseOnFaint: true },
      enabledGimmicks: ['mega'], enemyGimmicksEnabled: true,
    } : {}),
  };
  const { run } = await post<{ run: RunState }>('/api/runs/start', request);
  assert.deepEqual(store.get(profileId)!.hubBag, beforeBag);
  if (!opts.winter) {
    assert.equal(run.seed, seed);
    assert.deepEqual(run.nodes, JSON.parse(JSON.stringify(generate(seed)[0])));
  }
  const opening = {
    card: run.equippedCardId, money: run.money, captureMult: run.wildCaptureBonusMult,
    basicBalls: run.bag.balls['poke-ball'] ?? 0, greatBalls: run.bag.balls['great-ball'] ?? 0,
    potions: run.bag.heals.potion ?? 0, superPotions: run.bag.heals['super-potion'] ?? 0,
    hubSpend, purchases, wipe: run.configLab?.bagWipe, startLevel: run.party[0].level,
  };
  const endpoint = '/api/runs/' + profileId + '/';
  const enter = (nodeId: string) => post<EnterNodeResponse>(endpoint + 'enter-node', { nodeId });
  return { store, profileId, run, post, enter, endpoint, opening };
}


type Session = Awaited<ReturnType<typeof fixture>>;

/** Place a synthetic run immediately before a reachable room without simulating earlier battles. */
function atRoom(session: Session, index: number, nodes: Stage, nodeId: string) {
  const run = structuredClone(session.run);
  const path = paths(nodes).find(p => p.some(n => n.id === nodeId));
  assert.ok(path);
  const prefix = path.slice(0, path.findIndex(n => n.id === nodeId));
  run.stage = index;
  if (index > 0) run.levelCap = getLevelCapForStage(index);
  run.badges = index;
  run.nodes = structuredClone(nodes);
  run.completedNodeIds = prefix.map(n => n.id);
  run.currentNodeId = run.completedNodeIds.at(-1) ?? null;
  run.activeNodeId = null;
  run.stats.roomsCleared = index * path.length + prefix.length;
  run.stats.battlesWon = index;
  assert.ok(getSelectableNodeIds(run).includes(nodeId));
  session.store.saveRun(run);
  return run;
}

type Settlement = { run: RunState; profile: PlayerProfile };
async function finishRoom(f: Session, nodeId: string, outcome: 'WIN' | 'EVENT_DONE', grant?: {
  charmId: string; curseId: string;
}) {
  const run = f.store.getActiveRun(f.profileId)!;
  return f.post<Settlement>(f.endpoint + 'complete-node', {
    nodeId, outcome, party: run.party, bag: run.bag, moneyDelta: 0,
    ...(grant ? { grantCharmId: grant.charmId, grantCurseId: grant.curseId } : {}),
  });
}


async function openingStudy(panel: string[]) {
  const roles: Array<Session['opening'] & {
    seed: string; lessons: number; affordable: string[]; mudSlapRemainingOrShortfall?: number;
  }> = [];
  for (const seed of panel) {
    const brendan = await fixture(seed);
    const may = await fixture(seed, { card: 'may' });
    assert.deepEqual(brendan.run.nodes, may.run.nodes);
    assert.deepEqual(brendan.run.party[0].moves, may.run.party[0].moves);
    assert.equal(brendan.opening.money - may.opening.money, 500);
    assert.equal(may.opening.greatBalls - brendan.opening.greatBalls, 2);
    assert.deepEqual([brendan.opening.captureMult, may.opening.captureMult], [1, 1.08]);
    for (const f of [brendan, may]) {
      // Hold all intermediate earnings/spending and the starter's build fixed.
      const moves = getSpeciesTutorMoves(f.run.party[0], buildTutorExcludeSet(f.run.runTrPool), false);
      const affordable = moves.filter(m => m.price <= f.run.money);
      if (seed === 'review-13') {
        const id = 's0-d3-y1';
        const run = atRoom(f, 0, f.run.nodes, id);
        const station = await f.enter(id);
        assert.equal(station.reststopSubType, 'BATTLE');
        const lesson = moves.find(m => m.id === 'mudslap');
        assert.ok(lesson && lesson.price === 1000);
        const canPay = f.run.money >= lesson.price;
        const res = await f.post<{ run?: RunState; cost?: number; error?: string }>(f.endpoint + 'tutor-move', {
          nodeId: id, monUid: run.party[0].uid, moveId: lesson.id, replaceSlotIndex: 0,
        }, canPay ? 200 : 400);
        if (canPay) {
          assert.equal(res.cost, lesson.price);
          assert.equal(res.run?.money, f.run.money - lesson.price);
          assert.ok(res.run?.party[0].moves.some(m => m.id === lesson.id));
        } else {
          assert.match(res.error ?? '', /资金不足/);
          assert.equal(f.store.getActiveRun(f.profileId)?.money, f.run.money);
        }
      }
      roles.push({ seed, ...f.opening, lessons: moves.length, affordable: affordable.map(m => m.id),
        mudSlapRemainingOrShortfall: seed === 'review-13' ? f.run.money - 1000 : undefined });
    }
  }

  const supply = [];
  const seed = 'review-1';
  for (const variant of ['base', 'stocked', 'wipe']) {
    const f = await fixture(seed, { marts: true, stocked: variant !== 'base', wipe: variant === 'wipe' });
    const { basicBalls, potions, hubSpend } = f.opening;
    assert.deepEqual([basicBalls, potions, hubSpend], variant === 'base' ? [6, 2, 0] :
      variant === 'stocked' ? [16, 7, 3325] : [5, 1, 3325]);
    const id = 's2-d3-y1';
    atRoom(f, 2, generate(seed)[2], id);
    const shop = await f.enter(id);
    assert.equal(shop.reststopSubType, 'SHOP');
    const price = (key: string) => {
      const item = shop.shopItems?.find(i => i.itemKey === key);
      assert.ok(item);
      return item.price;
    };
    // Counterfactual budget only, not observed consumption or an automatic purchase.
    const ballsLeft = basicBalls - 5, potionsLeft = potions - 1;
    const refill = Math.max(0, 6 - ballsLeft) * price('poke-ball') + Math.max(0, 2 - potionsLeft) * price('potion');
    supply.push({ variant, ...f.opening, ballsLeft, potionsLeft, refill, shortfall: Math.max(0, refill - f.run.money) });
  }
  const rolePanel = ['brendan', 'may'].map(card => {
    const list = roles.filter(r => r.card === card);
    const affordable = list.map(r => r.affordable.length);
    return { card, pairedSeeds: list.length, minAffordable: Math.min(...affordable), maxAffordable: Math.max(...affordable) };
  });
  return { roles: roles.filter(r => anchors.includes(r.seed)), rolePanel, supply };
}

/** The first four listed trials and a wild-count example replay both refusal and each paid pair. */
async function contractStudy(trials: Trial[]) {
  const selected = [...trials.slice(0, 4), trials.find(t => t.seed === 'review-91')!];
  assert.ok(selected.every(Boolean));
  const examples = [];
  let rerolled = 0;
  for (const t of trials) {
    const f = await fixture(t.seed);
    const stages = generate(t.seed);
    const alt = testLayout(stages, t);
    const menus = [];
    for (const [index, nodes, nodeId] of [
      [t.from, stages[t.from], t.dealId], [t.to, alt[t.to], t.passId],
    ] as const) {
      atRoom(f, index, nodes, nodeId);
      const room = await f.enter(nodeId);
      const offers = room.darkDealOffers;
      assert.ok(offers && offers.length === 3);
      assert.equal(new Set(offers.map(o => o.charmId)).size, 3);
      assert.ok(offers.every(o => o.charmId && o.curseId));
      assert.ok(room.eventOptions?.some(o => o.id === 'dark_leave'));
      if (selected.includes(t)) {
        for (const pick of [undefined, ...offers]) {
          atRoom(f, index, nodes, nodeId);
          const again = await f.enter(nodeId);
          assert.deepEqual(again.darkDealOffers, offers);
          const { run } = await finishRoom(f, nodeId, 'EVENT_DONE', pick);
          assert.deepEqual(run.activeCharms, pick ? [pick.charmId] : []);
          assert.deepEqual(run.activeCurses, pick ? [pick.curseId] : []);
        }
      }
      menus.push(offers.map(o => [o.charmId, o.curseId]));
    }
    // Stage is part of the node seed. A clean, timing-only paper comparison must keep the original menu.
    const pairs = (menu: string[][]) => menu.map(pair => pair.join('+')).sort().join(',');
    if (pairs(menus[0]) !== pairs(menus[1])) rerolled++;
    if (selected.includes(t)) examples.push({
      seed: t.seed, fromStage: t.from + 1, toStage: t.to + 1, source: t.dealId, destination: t.passId,
      fixedMenu: menus[0], regeneratedMenu: menus[1],
    });
  }
  const wild = examples.find(t => t.seed === 'review-91')?.fixedMenu.find(([id]) => id === 'charm_wild_count');
  assert.ok(wild);
  // Separate mechanic probe: apply only a valid paired offer to three fixed route fixtures.
  const f = await fixture('review-13');
  const spots = [];
  for (const id of ['s0-d0-y2', 's0-d0-y0', 's0-d1-y0']) {
    const counts: number[] = [];
    for (const signed of [false, true]) {
      const run = atRoom(f, 0, f.run.nodes, id);
      if (signed) {
        run.activeCharms = [wild[0]];
        run.activeCurses = [wild[1]];
        f.store.saveRun(run);
      }
      const route = await f.enter(id);
      assert.ok(route.routeExplore);
      counts.push(route.routeExplore.wildSpots.length);
    }
    spots.push({ id, type: f.run.nodes.find(n => n.id === id)?.subType, counts });
  }
  assert.deepEqual(spots.map(s => s.counts), [[4, 6], [5, 6], [6, 6]]);
  return { rerolled, examples, spots, settlements: selected.length * 2 * 4 };
}


function wallyExample(state: RunState) {
  const run = structuredClone(state);
  run.equippedCardId = 'wally';
  const make = (item?: string) => createRogueMon({
    uid: 'trial', speciesId: 'mawile', level: 37, item, fixedIv: 31, nature: 'Serious', rng: () => 0.35,
  });
  const check = (item?: string) => {
    run.party = [make(item)];
    const bst = getEffectiveSpeciesBst('mawile', item, run.party[0].ability, false);
    const status = evaluateCardLeaderboardContract(run, { getEffectiveBst: () => bst });
    return { bst, intact: status.intact, bonusPct: status.bonusPct };
  };
  const before = check();
  const equipped = check('Mawilite');
  const removed = check();
  const score = (status: 'DEFEAT' | 'VICTORY') =>
    calculateRunScoreBreakdown({ ...run, status }).additiveModifiers.some(m => m.labelZh.includes('试炼'));
  assert.ok(before.intact && !equipped.intact && removed.intact);
  assert.ok(score('VICTORY') && !score('DEFEAT'));
  // Simulate a recorded trainer battle at the higher BST and check whether removal can repair it.
  run.stats.maxMonBstUsed = equipped.bst;
  const afterTrainer = check();
  assert.ok(!afterTrainer.intact && !score('VICTORY'));
  return { before, equipped, removed, afterTrainer };
}

async function rewardStudy() {
  assert.ok(!isChristmasEventActive(CHRISTMAS_EVENT_START_MS - 1));
  assert.ok(isChristmasEventActive(CHRISTMAS_EVENT_START_MS));
  assert.ok(isChristmasEventActive(CHRISTMAS_EVENT_END_MS));
  assert.ok(!isChristmasEventActive(CHRISTMAS_EVENT_END_MS + 1));
  const results = [];
  for (const mode of ['standard', 'easy', 'winter']) {
    const winter = mode === 'winter';
    const f = await fixture('review-1', { easy: mode === 'easy', winter });
    const count = f.run.maxStages ?? MAX_BOSS_STAGES;
    if (winter) {
      assert.equal(count, CHRISTMAS_EVENT_RUN_STAGES);
      assert.equal(f.run.difficulty, 'EASY');
      assert.equal(f.run.battleFormat, 'SINGLES');
      assert.equal(f.run.campaignId, 'standard');
      assert.ok(!f.run.patchMode && !f.run.configLab?.bagWipe && !f.run.configLab?.releaseOnFaint);
      assert.ok(!f.run.enabledGimmicks?.length && !f.run.enemyGimmicksEnabled && !f.run.usedCustomSeed);
      assert.equal(f.opening.startLevel, 15);
      assert.equal(f.opening.money, 1000);
    }
    const index = count - 1;
    const nodes = generateStagePath(f.run.seed, index, winter ? 4 : 5, 'standard', f.run.schedule);
    const id = nodes.find(n => n.roomType === 'BOSS')!.id;
    // Controlled terminal fixture: one complete map path per stage and one boss win per stage.
    // No claim about real play time, choice, encounter difficulty or win rate.
    atRoom(f, index, nodes, id);
    await f.enter(id);
    const { run, profile } = await finishRoom(f, id, 'WIN');
    assert.equal(run.status, 'VICTORY');
    const summary = run.settlement;
    assert.ok(summary);
    const base = calculatePostRunHubRewards(run, true, 0);
    assert.equal(summary.buildingSuppliesAwarded, 15);
    assert.equal(summary.hubMoneyAwarded, base.hubMoneyAwarded);
    assert.equal(profile.hallOfFameCount, winter ? 0 : 1);
    const ranked = isRankedDifficulty(run.difficulty) && !run.seasonalEventId;
    assert.equal(!!run.hallOfFameChampionId, ranked);
    assert.equal(f.store.getLeaderboard().length, Number(ranked));
    const lap = await f.post<{ ok?: boolean; error?: string }>(f.endpoint + 'victory-lap', {}, ranked ? 200 : 400);
    assert.equal(!!lap.ok, ranked);
    if (!ranked) assert.match(lap.error ?? '', /简单模式/);
    const defeat = calculatePostRunHubRewards({
      ...f.run, stage: 2, badges: 2, completedNodeIds: [],
      stats: { ...f.run.stats, roomsCleared: 10, battlesWon: 2 },
    }, false, 0);
    results.push({
      mode, difficulty: run.difficulty, stages: count, level: f.opening.startLevel,
      startMoney: f.opening.money, rooms: summary.roomsCleared, battlesWon: summary.battlesWon,
      supplies: summary.buildingSuppliesAwarded, money: summary.hubMoneyAwarded,
      hallOfFameCount: profile.hallOfFameCount, eventMilestone: !!profile.christmasEvent?.milestoneEligible,
      ranked, victoryLapAllowed: !!lap.ok, lossAtTenRooms: {
        money: defeat.hubMoneyAwarded, supplies: defeat.buildingSuppliesAwarded,
      },
    });
  }
  return {
    results, victoryLap: [5, 10, 15, 30].map(wins => {
      const first = calculateVictoryLapRewards(wins);
      const repeat = calculateVictoryLapRewards(wins, first.newlyClaimedMilestones);
      assert.equal(repeat.milestoneSuppliesAwarded, 0);
      return { wins, money: first.hubMoneyAwarded, oneTime: first.milestoneSuppliesAwarded,
        repeatable: repeat.baseSuppliesAwarded };
    }),
  };
}

async function study() {
  const maps = mapStudy();
  if (process.argv.includes('--teaching-csv')) {
    console.log(maps.rows.join('\n'));
    return;
  }
  const actualNow = Date.now;
  try {
    // Standalone test clock, including when the seasonal entry is closed on the machine running the script.
    Date.now = () => CHRISTMAS_EVENT_START_MS + 86400000;
    const opening = await openingStudy(maps.summary.panel);
    const contracts = await contractStudy(maps.trials);
    const wally = wallyExample((await fixture('review-1')).run);
    const rewards = await rewardStudy();
    console.log(JSON.stringify({ maps: maps.summary, ...opening, contracts, wally, rewards }, null, 2));
  } finally {
    Date.now = actualNow;
  }
}
await study();

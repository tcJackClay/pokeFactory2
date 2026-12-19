import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { appliedReply, assertVisitor, bindRun, expectedProtocol, matchesApi, pageOrigin, responseFor, writesSince } from './observation.mjs';
import { withMobileLab, runScenario, runSummary, tag } from './harness.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const mapButton = page => button(page, '放弃');
const grass = page => button(page, '探索草丛');
const moveCards = page => page.locator('section button[aria-pressed]').filter({ hasText: /\d+\/\d+/ });
const finish = page => button(page, /^(继续前进|结算冒险)/);
const nextFrame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

// Receive the game's own response. No extra game requests or state injection.
export async function observe(page, pathPattern, action, { visitor, runId, newVisitor, protocol, acceptRequest, readRequest } = {}) {
  const scope = { page, origin: pageOrigin(page), visitor, runId, newVisitor };
  const matches = responseFor(scope, pathPattern, protocol);
  const [res] = await Promise.all([
    page.waitForResponse(r => matches(r) && (!acceptRequest || acceptRequest(r.request()))),
    action(),
  ]);
  const data = await appliedReply(res);
  readRequest?.(res.request());
  return data;
}

export async function adoptStarter(s, { ball = 1 } = {}) {
  const { page, tap, shot, result, origin, at } = s;
  const t0 = at();
  const [issued, current] = await Promise.all([
    page.waitForResponse(responseFor(s,'auth/guest')),
    observe(page, 'runs/current', () => page.goto(origin, { waitUntil: 'domcontentloaded' })),
  ]);
  assert.equal(issued.status(),200);
  assertVisitor(page,(await issued.json()).profile.id);
  assert(!current.run, 'Guest already has a run');
  const claim = button(page, /领取搭档/);
  await claim.waitFor();
  result.timings.homeReadyMs = at() - t0;
  assert.equal(result.api.filter(r => r.action === 'auth/guest' && r.status === 200).length, 1);
  await shot('home');
  await tap(claim, 'claim');
  await tap(button(page, new RegExp('精灵球\\s*' + ball)), 'reveal');
  const starter = await observe(page, 'profile/claim-starter', () => tap(button(page, /^领养「/), 'adopt'));
  result.guest = tag(starter.profile.id);
  await button(page, /出发冒险/).waitFor();
  await nextFrame(page);
  result.hitAreas = await page.getByRole('button').evaluateAll(buttons => buttons.flatMap(el => {
    const text = el.innerText.trim();
    if (!/^(出发冒险！?|随机搭档|装配携带物|配置|培养|更换)$/.test(text)) return [];
    const { x, y, width, height } = el.getBoundingClientRect();
    return [{ text, x, y, width, height }];
  }));
  await shot('prep');
}

export async function embark(s, { readRequest } = {}) {
  const { page, tap, shot, result } = s;
  const start = await observe(page, 'runs/start', () => tap(button(page, /出发冒险/), 'embark'),
    { visitor:s.visitor, readRequest });
  assert.equal(start.run.stage, 0);
  assert.equal(start.run.status, 'ACTIVE');
  if (result.guest) assert.equal(tag(start.run.profileId), result.guest);
  result.embark = runSummary(start);
  await mapButton(page).waitFor();
  await shot('map');
  return start;
}

// AdventurePathMap renders one positioned button per node in run.nodes order.
export async function enterRoute(s, start) {
  const { page, tap, shot, result } = s;
  bindRun(s,start.run);
  const nodes = start.run.nodes;
  const routes = nodes.filter(n => n.roomType === 'ROUTE' && start.selectableNodeIds.includes(n.id));
  if (!routes.length) throw new NaturalRetry('No route offered in the first column');
  const selected = routes.find(n => n.subType === 'CALM') ?? routes[0];
  const cards = page.locator('main button[style*="left:"][style*="top:"]');
  assert.equal(await cards.count(), nodes.length, 'Node buttons no longer match the map');
  const card = cards.nth(nodes.indexOf(selected));
  await tap(card, 'preview-route');
  await button(page, '进入').waitFor();
  await shot('route-preview');
  const data = await observe(page, 'runs/enter-node', () => tap(button(page, '进入'), 'enter-route'),
    { visitor:start.run.profileId, runId:start.run.id });
  assert.equal(data.node.id, selected.id);
  assert(data.routeExplore);
  result.route = { node: data.node.id, type: data.node.roomType, difficulty: selected.subType };
  await grass(page).waitFor();
  await shot('route');
  return data;
}

// An item or berry can issue one extra sync before a battle. Verify the claim
// from the actual tap instead of allowing arbitrary extra syncs.
export async function exploreBush(s, bush, ready) {
  const { page, tap, result } = s;
  const requests = [];
  const sync = 'runs/sync-route-step';
  const note = req => { if (matchesApi(req, s, sync)) requests.push(req); };
  const from = result.apiRequests.length;
  page.on('request',note);
  try {
    await tap(bush, 'explore', { animated: true });
    await nextFrame(page);
    await ready.first().waitFor();
    assert(requests.length <= 1, 'Duplicate bush claim');
    writesSince(result, from, { business: requests.length ? [sync] : [],
      legacy: requests.length && expectedProtocol(page,sync) === 'legacy' ? [sync] : [] });
    if (!requests.length) return;
    const req = requests[0];
    const body = req.postDataJSON();
    const item = Boolean(body.claimedItemId);
    assert(body.outcome === 'LOOT' && item !== Boolean(body.claimedEventId), 'Unconfirmed pickup type');
    const response = await req.response();
    assert(response, 'No response to pickup');
    const data = await appliedReply(response);
    assert(data.run?.status === 'ACTIVE' && tag(data.run.id) === result.embark.run);
    assert(data.run.activeNodeId === body.nodeId);
    const progress = data.run.routeProgressByNode?.[body.nodeId];
    const claims = item ? progress?.claimedItemIds : progress?.claimedEventIds;
    const claim = item ? body.claimedItemId : body.claimedEventId;
    assert(Array.isArray(claims) && claims.filter(id => id === claim).length === 1);
    assert(Number.isInteger(body.progress?.deckCursor) && progress.deckCursor === body.progress.deckCursor);
    (result.pickups ??= []).push({ at:s.at(), kind:item ? 'item' : 'berry', cursor:progress.deckCursor });
    // The next exploration is a fresh decision on the same control.
    await page.waitForTimeout(400);
    return data;
  } finally {
    page.off('request',note);
  }
}

export async function startBattle(s) {
  const { page, tap, shot, result, at } = s;
  const meet = button(page, '迎战');
  const firstMove = moveCards(page).first();
  let enteredAt = at();
  for (let i = 0; i < 30; i++) {
    if (await firstMove.isVisible()) {
      result.timings.battleReadyMs = at() - enteredAt;
      await shot('battle');
      return;
    }
    enteredAt = at();
    if (await meet.isVisible()) {
      await tap(meet, 'meet-trainer');
      await firstMove.waitFor();
    } else {
      const bush = grass(page);
      await exploreBush(s,bush,firstMove.or(meet).or(bush.and(page.locator(':enabled'))));
    }
  }
  throw new Error('No battle after exploring the route');
}

const typeLabels = new Set('一般 火 水 草 电 冰 格斗 毒 地面 飞行 超能 虫 岩石 幽灵 龙 恶 钢 妖精 星晶'.split(' '));
const effects = { '没有效果': 0, '几乎无效': 0.25, '效果不好': 0.5, '效果绝佳': 2, '效果极佳': 4 };

export function moveObservation({ index, text, disabled, markers }) {
  const labels = [...new Set(markers.filter(m => m.visible).flatMap(m => [m.title, m.aria]).filter(Boolean))];
  const matches = labels.filter(label => Object.hasOwn(effects, label));
  const types = labels.filter(label => typeLabels.has(label));
  const categories = labels.filter(label => ['物理', '特殊', '变化'].includes(label));
  assert(matches.length <= 1 && types.length <= 1 && categories.length <= 1, 'Contradictory move labels');
  assert(labels.length === matches.length + types.length + categories.length, 'Unknown move label');
  const ppText = text.match(/(\d+)\s*\/\s*(\d+)/);
  assert(ppText, 'No PP on visible move');
  const [, pp, maxPp] = ppText.map(Number);
  const powerText = text.slice(ppText.index + ppText[0].length).trim().split(/\s+/).at(-1);
  const power = /^\d+$/.test(powerText) ? Number(powerText) : 0;
  const name = text.slice(0, ppText.index).trim().split('\n')[0].trim();
  const matchup = matches[0] ?? null;
  const fixed = power > 0 && categories[0] !== '变化';
  // BattleIcons hides both neutral and unavailable effects. "ordinary" is a
  // visible presentation convention for fixed power, not a damage calculation.
  const display = !fixed ? 'unrated' : matchup ? 'icon' : 'ordinary';
  const factor = !fixed ? null : matchup ? effects[matchup] : 1;
  return { index, name, type: types[0] ?? null, category: categories[0] ?? null, pp, maxPp,
    power, matchup, factor, display, disabled };
}

export async function visibleMoves(page) {
  const rows = await moveCards(page).evaluateAll(buttons => buttons.map((b, index) => ({
    index, disabled: b.disabled, text: b.innerText,
    markers: [...b.querySelectorAll('[title],[aria-label]')].map(el => ({
      title: el.getAttribute('title'), aria: el.getAttribute('aria-label'),
      visible: el.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    })),
  })));
  return rows.map(moveObservation);
}

export async function fight(s, { label = 'opening', turnLimit = 45 } = {}) {
  const { page, tap, shot, result, at } = s;
  const cards = moveCards(page);
  const next = finish(page);
  const available = cards.and(page.locator(':enabled')).first();
  const battle = { label, actions: [] };
  (result.battles ??= []).push(battle);
  for (let i = 0; i < turnLimit; i++) {
    await next.or(available).first().waitFor();
    if (await next.isVisible()) break;
    const moves = await visibleMoves(page);
    const pick = moves.filter(m => !m.disabled).sort((a, b) => (b.factor ?? 0) * b.power - (a.factor ?? 0) * a.power)[0];
    assert(pick, 'No usable move');
    await tap(cards.nth(pick.index), 'preview-move');
    const confirm = button(page, '出招');
    await confirm.waitFor();
    if (!i) await shot(label + '-choice');
    const submitted = at();
    await tap(confirm, 'confirm-move');
    await confirm.waitFor({ state: 'hidden' });
    await next.or(available).first().waitFor();
    const ended = await next.isVisible();
    const after = ended ? null : (await visibleMoves(page))[pick.index]?.pp;
    const action = { ...pick, options: moves, submitted, after, resolved: at(), ended };
    battle.actions.push(action);
    if (!i) {
      await shot(label + '-after-command');
      if (label === 'opening') result.timings.firstCommandAtMs = submitted;
    }
    if (ended) break;
  }
  assert(battle.actions.length > 0 && await next.isVisible(), 'No confirmed battle outcome');
  battle.lost = (await next.innerText()).includes('结算冒险');
  await shot(label + '-outcome');
  const sync = await observe(page, 'runs/sync-route-step', () => tap(next, 'settle-battle'));
  battle.synced = runSummary(sync);
  if (battle.lost && sync.run.status === 'DEFEAT') throw new NaturalRetry('Natural defeat on the route');
  assert.equal(sync.run.status, 'ACTIVE');
  await grass(page).waitFor();
  return sync;
}

export async function leaveRoute(s) {
  const { page, tap, shot, result } = s;
  const gate = button(page, '守门战');
  if (await gate.isVisible()) {
    await tap(gate, 'gatekeeper');
    await tap(button(page, '确认迎战'), 'confirm-gatekeeper');
    await fight(s, { label: 'rival' });
  }
  const completed = await observe(page, 'runs/complete-node', () => tap(button(page, /^离开/), 'leave'));
  await mapButton(page).waitFor();
  assert.equal(completed.run.status, 'ACTIVE');
  assert(!completed.run.activeNodeId);
  if (result.route) assert(completed.run.completedNodeIds.includes(result.route.node));
  result.afterRoute = runSummary(completed);
  await shot('after-route');
  return completed;
}

export async function freshRun(s) {
  await adoptStarter(s);
  const start = await embark(s);
  await enterRoute(s, start);
  await startBattle(s);
  await fight(s);
  await leaveRoute(s);
  const current = await observe(s.page, /^\/api\/runs\/current\//, () => s.page.reload({ waitUntil: 'domcontentloaded' }));
  await mapButton(s.page).waitFor();
  s.result.recovered = runSummary(current);
  await s.shot('reloaded');
  assert.deepEqual(s.result.recovered, s.result.afterRoute, 'Current run differs after refresh');
  assert.equal(s.result.api.filter(r => r.action === 'auth/guest').length, 1);
  assert(s.result.api.every(r => r.status < 400), 'Unexpected API failure');
  const expected = ['auth/guest', 'profile/claim-starter', 'runs/start', 'runs/enter-node',
    ...(s.result.pickups ?? []).map(() => 'runs/sync-route-step'),
    ...s.result.battles.map(() => 'runs/sync-route-step'), 'runs/complete-node'];
  writesSince(s.result, 0, { business: expected });
  assert.equal(s.result.errors.length, 0, 'Unexpected browser error');
}

export async function missingTrainer(s) {
  const blocked = new Set();
  await s.page.route(s.origin + '/trainers/*.png', route => {
    const asset = new URL(route.request().url()).pathname.slice(1);
    if (fs.existsSync(path.join(s.lab.dist, asset))) blocked.add(asset);
    return route.abort('failed');
  });
  await adoptStarter(s);
  assert(blocked.size > 0, 'No local trainer image was blocked');
  s.result.blockedLocalImages = [...blocked];
  await s.shot('trainer-fallback');
  await embark(s);
  writesSince(s.result, 0, { business: ['auth/guest', 'profile/claim-starter', 'runs/start'] });
}

class NaturalRetry extends Error {
  name = 'NaturalRetry';
}

async function main() {
  const args = process.argv.slice(2);
  const smoke = args.includes('--smoke');
  const video = args.includes('--video');
  const tasks = ['360', '390', 'fallback'];
  const selected = args.find(a => a.startsWith('--only='))?.slice(7);
  assert(!selected || tasks.includes(selected), 'Expected --only=360, --only=390 or --only=fallback');
  await withMobileLab({ smoke }, async lab => {
    console.log('Build', lab.build.id, lab.build.version, smoke ? '(development smoke)' : '(acceptance)');
    for (const name of selected ? [selected] : tasks) {
      const fallback = name === 'fallback';
      const viewport = name === '360' ? { width: 360, height: 640 } : { width: 390, height: 844 };
      const options = { name: fallback ? 'missing-trainer' : 'natural-' + name, viewport, controlled: fallback, video };
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          await runScenario(lab, options, fallback ? missingTrainer : freshRun);
          break;
        } catch (error) {
          if (!(error instanceof NaturalRetry) || attempt === 4) throw error;
          console.log('New guest after natural route result:', error.message);
        }
      }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.name, error.stack?.match(/(?:baseline|observation)\.mjs:\d+/)?.[0] ?? 'setup', tag(error.message));
    process.exitCode = 1;
  });
}

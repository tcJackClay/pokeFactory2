import assert from 'node:assert/strict';
import { createLocalGameEngine, LocalProfileStore } from '../packages/game-engine/src/index.js';
import {
  createRunSchedule, generateStagePath, getLevelCapForStage, getSelectableNodeIds,
} from '../packages/rogue-core/src/index.js';
import type { AdventureNode, EnterNodeResponse, RunState } from '../packages/shared/src/index.js';

// Disposable RAM guest. Keep the real room graph and go through the normal entry / settlement routes.
export async function balanceRoom(
  seed: string, stage: number, room: AdventureNode['roomType'], flask = false,
) {
  const store = new LocalProfileStore();
  const engine = await createLocalGameEngine(store, { localMode: true });
  const player = store.createGuest('平衡回归');
  const profileId = player.id;
  const headers = { 'Content-Type': 'application/json', 'X-Profile-Token': store.getOrCreateToken(profileId) };
  async function post<T>(action: string, data: object): Promise<T> {
    const route = action === 'start' ? '/api/runs/start' : `/api/runs/${profileId}/${action}`;
    const response = await engine.handleFetch(route, { method: 'POST', headers, body: JSON.stringify(data) });
    const body = await response.json();
    assert.equal(response.status, 200, action + ' ' + (body.error ?? ''));
    return body as T;
  }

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
  if (flask) player.hubUpgrades.push('town_berry_flask');
  store.saveProfile(player);
  const { run } = await post<{ run: RunState }>('start', {
    profileId, starterSpeciesId: 'mudkip', starterUid: 'starter', seed, difficulty: 'AVERAGE',
    battleFormat: 'SINGLES', campaignId: 'standard', patchMode: false, configLab: { releaseOnFaint: false },
  });
  assert.equal(run.seed, seed);
  assert.equal(Boolean(run.healingFlaskEnabled), flask);
  const nodes = generateStagePath(seed, stage, 5, 'standard', createRunSchedule(seed));
  const node = nodes.find(n => n.roomType === room && (room !== 'ROUTE' || n.depth >= 1));
  assert.ok(node, seed + ' ' + room);
  const prefix: string[] = [];
  let cursor = node;
  while (cursor.depth > 0) {
    const parent = nodes.find(n => n.nextIds?.includes(cursor.id));
    assert.ok(parent);
    prefix.unshift(parent.id);
    cursor = parent;
  }
  const cap = getLevelCapForStage(stage);
  Object.assign(run, {
    stage, badges: stage, nodes, levelCap: cap, softLevelCap: cap, levelOffset: 0,
    completedNodeIds: prefix, currentNodeId: prefix.at(-1) ?? null, activeNodeId: null,
    rivalEncounterStages: [], rivalEncounteredStages: [],
  });
  run.stats.roomsCleared = 4 * stage + prefix.length;
  assert.ok(getSelectableNodeIds(run).includes(node.id));
  const current = () => {
    const active = store.getActiveRun(profileId);
    assert.ok(active);
    return active;
  };
  const enter = async () => {
    store.saveRun(run);
    return post<EnterNodeResponse>('enter-node', { nodeId: node.id });
  };
  return { run, nodeId: node.id, enter, post, current };
}

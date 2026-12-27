import assert from 'node:assert/strict';
import test from 'node:test';
import { createRogueMon } from '../packages/battle-adapter/src/index.js';
import { createLocalGameEngine, LocalProfileStore } from '../packages/game-engine/src/index.js';
import { CHRISTMAS_EVENT_ID } from '../packages/rogue-core/src/index.js';
import type { DynamicUniqueOffer, PlayerProfile, RouteWildSpot } from '../packages/shared/src/index.js';
import {
  pickExtraBushWildSpot,
  summarizeRouteWildDiscovery,
} from '../apps/web/src/utils/routeDiscovery.js';

async function jsonReq(app: Awaited<ReturnType<typeof createLocalGameEngine>>, path: string, init?: RequestInit) {
  const res = await app.handleFetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json();
  return { status: res.status, ok: res.ok, body };
}

async function createProfileWithStarter(
  store: LocalProfileStore,
  app: Awaited<ReturnType<typeof createLocalGameEngine>>,
  nickname: string
) {
  const guestRes = await jsonReq(app, '/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ nickname }),
  });
  assert.equal(guestRes.status, 200);
  const profileId = (guestRes.body.profile as PlayerProfile).id;
  const authToken = (guestRes.body.authToken ?? guestRes.body.token) as string | undefined;
  const authHeaders: Record<string, string> = authToken ? { 'X-Profile-Token': authToken } : {};

  const p = store.get(profileId)!;
  const now = new Date().toISOString();
  p.hasClaimedInitialStarter = true;
  p.safariSpeciesIds = ['mudkip'];
  p.preferredStarterSpeciesId = 'mudkip';
  p.preferredStarterUid = 'starter_mudkip';
  p.safariMons = [
    {
      uid: 'starter_mudkip',
      speciesId: 'mudkip',
      dexNum: 258,
      name: 'Mudkip',
      nature: 'Adamant',
      ability: 'Torrent',
      shiny: false,
      ivs: { hp: 31, atk: 31, def: 31, spa: 20, spd: 25, spe: 31 },
      pokeball: 'poke-ball',
      caughtAt: now,
    },
  ];
  store.saveProfile(p);
  return { profileId, authHeaders };
}

function makeSpot(id: string, speciesId: string, isRoamer = false): RouteWildSpot {
  return {
    id,
    mon: createRogueMon({ speciesId, level: 25, fixedIv: 15 }),
    isRoamer,
  };
}

test('Route discovery counter strictly intersects visibleWildSpots and ignores stale IDs', () => {
  const spots = [
    makeSpot('wild_0_cutiefly', 'cutiefly'),
    makeSpot('wild_1_bramblin', 'bramblin'),
    makeSpot('wild_2_gulpin', 'gulpin'),
    makeSpot('wild_3_snover', 'snover'),
    makeSpot('wild_4_flabebe', 'flabebe'),
  ];
  // Simulate stale ID from an older resolved unique spot ('wild_4_snorlax') while slot 5 is 'wild_4_flabebe'
  const discovered = [
    'wild_0_cutiefly',
    'wild_1_bramblin',
    'wild_2_gulpin',
    'wild_3_snover',
    'wild_4_snorlax',
  ];

  const summary = summarizeRouteWildDiscovery(spots, discovered);
  assert.equal(summary.discoveredCount, 4, 'Counter must show 4/5, never 5/5 when slot 5 is undiscovered');
  assert.deepEqual(
    summary.undiscoveredSpots.map((s) => s.id),
    ['wild_4_flabebe']
  );

  // Extra bush exploration must deterministically uncover the remaining '?' slot first
  const pick1 = pickExtraBushWildSpot(spots, discovered, () => 0);
  assert.ok(pick1);
  assert.equal(pick1.spot.id, 'wild_4_flabebe');
  assert.equal(pick1.isRepeat, false);

  // Once all 5 are discovered, extra bush falls back to repeatable wilds
  const allDiscovered = [...discovered, 'wild_4_flabebe'];
  const summaryFull = summarizeRouteWildDiscovery(spots, allDiscovered);
  assert.equal(summaryFull.discoveredCount, 5);
  assert.equal(summaryFull.undiscoveredSpots.length, 0);
  const pick2 = pickExtraBushWildSpot(spots, allDiscovered, () => 0.4);
  assert.ok(pick2);
  assert.equal(pick2.isRepeat, true);
});

test('Re-entering a ROUTE node after catching a Seasonal Unique preserves slot IDs without reverting to "?" or duplicating Unique', async () => {
  const store = new LocalProfileStore();
  const app = await createLocalGameEngine(store, { localMode: true });
  const { profileId, authHeaders } = await createProfileWithStarter(store, app, 'RouteStabilityTester');

  const startRes = await jsonReq(app, '/api/runs/start', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      profileId,
      starterSpeciesId: 'mudkip',
      starterUid: 'starter_mudkip',
      seasonalEventId: CHRISTMAS_EVENT_ID,
    }),
  });
  assert.equal(startRes.status, 200);

  const run = store.getActiveRun(profileId)!;
  const routeNode = run.nodes.find((n) => n.roomType === 'ROUTE');
  assert.ok(routeNode, 'Expected a ROUTE node in stage 0');

  // 1. First enter-node: rare slot contains the Seasonal Unique
  const enter1 = await jsonReq(app, `/api/runs/${profileId}/enter-node`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ nodeId: routeNode.id }),
  });
  assert.equal(enter1.status, 200);
  const spots1: RouteWildSpot[] = enter1.body.routeExplore.wildSpots;
  const uniqueSpot = spots1.find((s) => Boolean(s.mon.uniqueMeta));
  assert.ok(uniqueSpot, 'Expected Seasonal Unique spot on first ROUTE entry');
  const idsBefore = spots1.map((s) => s.id);

  // 2. Catch the Seasonal Unique via sync-route-step and mark all spots discovered
  const liveRun1 = store.getActiveRun(profileId)!;
  const syncRes = await jsonReq(app, `/api/runs/${profileId}/sync-route-step`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      nodeId: routeNode.id,
      outcome: 'CAUGHT',
      party: liveRun1.party,
      bag: liveRun1.bag,
      moneyDelta: 0,
      battleKind: 'WILD',
      caughtMon: uniqueSpot.mon,
      progress: {
        deckCursor: 99,
        discoveredWildIds: idsBefore,
        consumedSpotIds: [uniqueSpot.id],
      },
    }),
  });
  assert.equal(syncRes.status, 200);
  assert.equal(store.getActiveRun(profileId)!.seasonalUniqueResolved, true);

  // 3. Reload / re-enter the exact same ROUTE node: slot IDs must remain 100% stable and Unique must NOT duplicate
  const enter2 = await jsonReq(app, `/api/runs/${profileId}/enter-node`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ nodeId: routeNode.id }),
  });
  assert.equal(enter2.status, 200);
  const spots2: RouteWildSpot[] = enter2.body.routeExplore.wildSpots;
  assert.deepEqual(
    spots2.map((s) => s.id),
    idsBefore,
    'Reloading ROUTE after catching Seasonal Unique must keep identical wildSpot IDs so no card reverts to "?"'
  );
  const reloadedSlot = spots2.find((s) => s.id === uniqueSpot.id)!;
  assert.equal(reloadedSlot.mon.uniqueMeta, undefined, 'Resolved Unique slot must be stripped of uniqueMeta');
  assert.equal(reloadedSlot.mon.shiny, false, 'Resolved Unique slot must be stripped of guaranteed shiny');

  const summary = summarizeRouteWildDiscovery(
    spots2,
    store.getActiveRun(profileId)!.routeProgressByNode?.[routeNode.id]?.discoveredWildIds ?? []
  );
  assert.equal(summary.discoveredCount, spots2.length);
  assert.equal(summary.undiscoveredSpots.length, 0);
});

test('Re-entering a ROUTE node after catching a Lab Tracked Unique preserves slot IDs without reverting to "?"', async () => {
  const store = new LocalProfileStore();
  const app = await createLocalGameEngine(store, { localMode: true });
  const { profileId, authHeaders } = await createProfileWithStarter(store, app, 'LabUniqueRouteTester');

  const startRes = await jsonReq(app, '/api/runs/start', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      profileId,
      starterSpeciesId: 'mudkip',
      starterUid: 'starter_mudkip',
    }),
  });
  assert.equal(startRes.status, 200);

  const run = store.getActiveRun(profileId)!;
  const routeNode = run.nodes.find((n) => n.roomType === 'ROUTE')!;
  const labOffer: DynamicUniqueOffer = {
    id: 'dyn_test_lab_snorlax',
    speciesId: 'snorlax',
    dexNum: 143,
    name: 'Snorlax',
    rarity: 'EXOTIC',
    exoticAbility: 'Thick Fat',
    exoticMoveIds: ['playrough'],
    nature: 'Adamant',
    runsRemaining: 1,
    lockCost: 400,
    locked: true,
    paid: true,
  };
  run.trackedUniqueOffers = [labOffer];
  run.assignedUniqueSignalByNode = { [routeNode.id]: labOffer.id };
  store.saveRun(run);

  const enter1 = await jsonReq(app, `/api/runs/${profileId}/enter-node`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ nodeId: routeNode.id }),
  });
  assert.equal(enter1.status, 200);
  const spots1: RouteWildSpot[] = enter1.body.routeExplore.wildSpots;
  const uniqueSpot = spots1.find((s) => s.mon.speciesId === labOffer.speciesId && Boolean(s.mon.uniqueMeta));
  assert.ok(uniqueSpot, 'Expected Lab Tracked Unique on assigned ROUTE node');
  const idsBefore = spots1.map((s) => s.id);

  const liveRun1 = store.getActiveRun(profileId)!;
  const syncRes = await jsonReq(app, `/api/runs/${profileId}/sync-route-step`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      nodeId: routeNode.id,
      outcome: 'CAUGHT',
      party: liveRun1.party,
      bag: liveRun1.bag,
      moneyDelta: 0,
      battleKind: 'WILD',
      caughtMon: uniqueSpot.mon,
      progress: {
        deckCursor: 99,
        discoveredWildIds: idsBefore,
        consumedSpotIds: [uniqueSpot.id],
      },
    }),
  });
  assert.equal(syncRes.status, 200);
  assert.ok(store.getActiveRun(profileId)!.resolvedUniqueOfferIds?.includes(labOffer.id));

  // Re-enter the same ROUTE node: IDs stay identical and uniqueMeta/shiny are stripped
  const enter2 = await jsonReq(app, `/api/runs/${profileId}/enter-node`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ nodeId: routeNode.id }),
  });
  assert.equal(enter2.status, 200);
  const spots2: RouteWildSpot[] = enter2.body.routeExplore.wildSpots;
  assert.deepEqual(spots2.map((s) => s.id), idsBefore);
  const reloadedSlot = spots2.find((s) => s.id === uniqueSpot.id)!;
  assert.equal(reloadedSlot.mon.uniqueMeta, undefined);
  assert.equal(reloadedSlot.mon.shiny, false);
});

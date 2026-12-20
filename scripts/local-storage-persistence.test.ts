import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  compactSnapshotForLocalStorage,
  createBrowserLocalStoragePersistence,
  LOCAL_SAVE_ERROR_MESSAGE,
  LOCAL_SAVE_KEY,
  LOCAL_SAVE_SEQ_KEY,
} from '../apps/web/src/local/localStoragePersistence.js';
import { ActionClient } from '../apps/web/src/utils/actionClient.js';
import { createLocalGameEngine, LocalProfileStore, type EngineSnapshot } from '../packages/game-engine/src/index.js';
import { createRogueMon } from '../packages/battle-adapter/src/index.js';

class FakeStorage implements Storage {
  private map = new Map<string, string>();
  constructor(private readonly maxBytes = Number.POSITIVE_INFINITY, public failAllWrites = false) {}

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failAllWrites) {
      throw new Error('QuotaExceededError: storage blocked');
    }
    const next = new Map(this.map);
    next.set(key, String(value));
    let total = 0;
    for (const [k, v] of next) total += k.length + v.length;
    if (total > this.maxBytes) {
      throw new Error('QuotaExceededError: exceeded test quota');
    }
    this.map.set(key, String(value));
  }
}

describe('Pure-Local Synchronous localStorage Persistence & ActionClient Local Mode', () => {
  test('saves synchronously to localStorage and restores full profile + active run on reload', async () => {
    const sharedStorage = new FakeStorage();
    const handle1 = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => null,
      listenWindowStorage: false,
    });
    const store1 = new LocalProfileStore(handle1.persistence);
    const engine1 = await createLocalGameEngine(store1, { localMode: true });

    const guestRes = await engine1.inject({ method: 'POST', url: '/api/auth/guest', payload: { nickname: '本地训练家' } });
    assert.equal(guestRes.statusCode, 200);
    const { profile, authToken } = guestRes.json();
    store1.saveProfile({
      ...profile,
      money: 4500,
      hasClaimedInitialStarter: true,
      safariSpeciesIds: ['treecko'],
      safariMons: [
        {
          uid: 'pc_treecko_1',
          speciesId: 'treecko',
          dexNum: 252,
          name: 'Treecko',
          nature: 'Timid',
          ability: 'Overgrow',
          ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
          shiny: false,
          pokeball: 'poke-ball',
          isLegendary: false,
          caughtAt: new Date().toISOString(),
        },
      ],
    });

    // Plain POST /api/runs/start works directly in localMode without X-Action-Id
    const startRes = await engine1.inject({
      method: 'POST',
      url: '/api/runs/start',
      headers: { 'x-profile-token': authToken },
      payload: { profileId: profile.id, difficulty: 'AVERAGE', battleFormat: 'SINGLES', starterUid: 'pc_treecko_1' },
    });
    assert.equal(startRes.statusCode, 200);
    const startedRunId = startRes.json().run.id;
    assert.ok(sharedStorage.getItem(LOCAL_SAVE_KEY), 'Snapshot must be written synchronously to localStorage');
    assert.ok(Number(sharedStorage.getItem(LOCAL_SAVE_SEQ_KEY)) >= 2, 'Monotonic sequence must advance');

    // Simulate full browser reload with a brand-new persistence handle + store
    const handle2 = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => {
        throw new Error('Must not touch IndexedDB once localStorage save exists');
      },
      listenWindowStorage: false,
    });
    const store2 = new LocalProfileStore(handle2.persistence);
    assert.equal(store2.get(profile.id)?.money, 4500);
    assert.equal(store2.getActiveRun(profile.id)?.id, startedRunId);
  });

  test('multi-tab stale tab calls syncIfNewer() before mutating and never rolls back a newer tab', async () => {
    const sharedStorage = new FakeStorage();

    // Tab A creates profile at money=1000
    const handleA = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => null,
      listenWindowStorage: false,
    });
    const storeA = new LocalProfileStore(handleA.persistence);
    const p = storeA.createGuest('多标签测试');
    assert.equal(storeA.get(p.id)?.money, 1000);

    // Tab B opens, advances money to 9999 (Tab A misses all storage events, simulating iOS/mobile tab freeze)
    const handleB = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => null,
      listenWindowStorage: false,
    });
    const storeB = new LocalProfileStore(handleB.persistence);
    storeB.saveProfile({ ...storeB.get(p.id)!, money: 9999, buildingSupplies: 55 });
    assert.ok(handleB.getLoadedSeq() > handleA.getLoadedSeq());

    // Tab A wakes up and syncs before handling any request
    const freshForA = handleA.syncIfNewer();
    assert.ok(freshForA, 'Stale tab must detect newer seq in localStorage');
    storeA.replaceFromSnapshot(freshForA);
    assert.equal(storeA.get(p.id)?.money, 9999);
    assert.equal(storeA.get(p.id)?.buildingSupplies, 55);

    // Tab A now makes an incremental edit -> builds on Tab B's 9999 instead of rolling back to 1000!
    storeA.saveProfile({ ...storeA.get(p.id)!, money: 10500 });
    const rawSaved = JSON.parse(sharedStorage.getItem(LOCAL_SAVE_KEY)!) as EngineSnapshot;
    assert.equal(rawSaved.profiles[p.id].money, 10500);
    assert.equal(rawSaved.profiles[p.id].buildingSupplies, 55);
  });

  test('compacts out cloud HoF pool and preserves RAM cloud pool across setCachedHallOfFamePool and replaceFromSnapshot', async () => {
    const sharedStorage = new FakeStorage();
    let saveCount = 0;
    const handle = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => null,
      listenWindowStorage: false,
    });
    const trackedPersistence = {
      load: () => handle.persistence.load(),
      save: (snap: EngineSnapshot) => {
        saveCount += 1;
        handle.persistence.save(snap);
      },
    };
    const store = new LocalProfileStore(trackedPersistence);
    const ownProfile = store.createGuest('本地冠军');
    const party = [createRogueMon({ speciesId: 'swampert', level: 100 })];

    const savesBeforePool = saveCount;
    // Hydrate 20 foreign cloud champions -> must stay in RAM only (zero localStorage saves)
    const cloudPool = Array.from({ length: 20 }, (_, i) => ({
      id: `hof_cloud_${i}`,
      profileId: `guest_cloud_${i}`,
      nickname: `云端选手${i}`,
      equippedCardId: 'cynthia',
      equippedLookId: null,
      trainerSprite: 'cynthia',
      equippedTitleId: null,
      equippedFrameId: 'classic_mint',
      equippedBadgeIds: [],
      trainerRank: 20,
      difficulty: 'BRUTAL' as const,
      battleFormat: 'SINGLES' as const,
      campaignId: 'standard' as const,
      seed: `SEED_${i}`,
      score: 100000 + i,
      bestStreak: 3,
      party,
      partySpeciesIds: ['swampert'],
      partyShinyFlags: [false],
      enabledGimmicks: [],
      isActivePool: true,
      clearedAt: new Date().toISOString(),
    }));
    store.setCachedHallOfFamePool(cloudPool);
    assert.equal(saveCount, savesBeforePool, 'setCachedHallOfFamePool must not dirty localStorage');
    assert.equal(store.getActiveHallOfFameChampions().length, 20);

    // Save local profile change -> compacted localStorage payload must exclude all 20 foreign cloud champions
    store.saveProfile({ ...store.get(ownProfile.id)!, money: 2222 });
    const persisted = JSON.parse(sharedStorage.getItem(LOCAL_SAVE_KEY)!) as EngineSnapshot;
    assert.equal(persisted.hofChampions.length, 0, 'Foreign cloud HoF pool must never be written to localStorage');

    // Syncing compact snapshot back via replaceFromSnapshot must preserve in-memory cloud HoF pool
    store.replaceFromSnapshot(persisted);
    assert.equal(store.getActiveHallOfFameChampions().length, 20, 'In-memory cloud HoF pool must survive cross-tab sync');
  });

  test('self-heals QuotaExceededError by pruning orphaned profiles & caches, and surfaces visible error if unrecoverable', async () => {
    const errors: Array<string | null> = [];
    let evictedSprites = 0;

    // Build a snapshot with 1 active profile + 1 huge orphaned profile
    const seedStore = new LocalProfileStore();
    const active = seedStore.createGuest('活跃档案');
    const orphan = seedStore.createGuest('废弃旧档');
    seedStore.saveProfile({
      ...orphan,
      safariMons: Array.from({ length: 40 }, (_, i) => ({
        uid: `orphan_mon_${i}`,
        speciesId: 'charizard',
        dexNum: 6,
        name: 'Charizard',
        nature: 'Jolly',
        ability: 'Blaze',
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
        shiny: false,
        pokeball: 'poke-ball',
        isLegendary: false,
        caughtAt: new Date().toISOString(),
      })),
    });
    const fullSnap = seedStore.exportSnapshot();
    const fullSize = JSON.stringify(compactSnapshotForLocalStorage(fullSnap)).length;
    const prunedSize = JSON.stringify(
      compactSnapshotForLocalStorage(fullSnap, { aggressive: true, activeProfileId: active.id })
    ).length;
    assert.ok(prunedSize < fullSize, 'Aggressive compaction must meaningfully shrink payload');

    // Tight storage fits pruned active profile, but rejects full snapshot with orphan
    const tightStorage = new FakeStorage(prunedSize + 200);
    tightStorage.setItem('rogue_profile_id', active.id);
    const handle = await createBrowserLocalStoragePersistence({
      storage: tightStorage,
      readLegacyIdb: async () => null,
      evictSpriteCache: () => {
        evictedSprites += 1;
      },
      onSaveError: (msg) => errors.push(msg),
      listenWindowStorage: false,
    });

    handle.persistence.save(fullSnap);
    assert.equal(evictedSprites, 1, 'Quota recovery must evict sprite cache');
    assert.equal(errors.at(-1), null, 'Self-healed write must clear save error');
    const savedAfterHeal = JSON.parse(tightStorage.getItem(LOCAL_SAVE_KEY)!) as EngineSnapshot;
    assert.ok(savedAfterHeal.profiles[active.id], 'Active profile must survive emergency compaction');
    assert.equal(savedAfterHeal.profiles[orphan.id], undefined, 'Orphaned profile must be pruned under quota pressure');

    // Now simulate completely locked/full storage -> must surface visible error (never silently swallow!)
    tightStorage.failAllWrites = true;
    handle.persistence.save(fullSnap);
    assert.equal(errors.at(-1), LOCAL_SAVE_ERROR_MESSAGE, 'Unrecoverable save failure must surface visible alert');
  });

  test('performs one-time read-only lift from legacy IndexedDB into localStorage', async () => {
    const sharedStorage = new FakeStorage();
    const legacyStore = new LocalProfileStore();
    const legacyProfile = legacyStore.createGuest('IDB迁移玩家');
    legacyStore.saveProfile({ ...legacyProfile, money: 7777 });
    const legacySnapshot = legacyStore.exportSnapshot();

    let idbReads = 0;
    const handle1 = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => {
        idbReads += 1;
        return legacySnapshot;
      },
      listenWindowStorage: false,
    });
    assert.equal(idbReads, 1);
    assert.equal(handle1.persistence.load()?.profiles[legacyProfile.id]?.money, 7777);
    assert.ok(sharedStorage.getItem(LOCAL_SAVE_KEY), 'Migrated IDB snapshot must be written to localStorage');

    // Second boot reads straight from localStorage and NEVER touches IndexedDB again
    const handle2 = await createBrowserLocalStoragePersistence({
      storage: sharedStorage,
      readLegacyIdb: async () => {
        idbReads += 1;
        return null;
      },
      listenWindowStorage: false,
    });
    assert.equal(idbReads, 1, 'Subsequent boots must never re-open legacy IndexedDB');
    assert.equal(handle2.persistence.load()?.profiles[legacyProfile.id]?.money, 7777);
  });

  test('ActionClient localMode cleans stale pending markers and never enters offline/upgrade/review lockouts', async () => {
    const storage = new FakeStorage();
    storage.setItem(
      'rogue_pending_action:guest_abc123:0123456789abcdef.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      JSON.stringify({ actionId: '0123456789abcdef.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', action: 'runs/start' })
    );

    const client = new ActionClient(() => storage);
    client.setLocalMode(true);
    assert.equal(storage.length, 0, 'setLocalMode(true) must sweep legacy rogue_pending_action:* markers');

    client.bind({
      id: 'guest_abc123',
      valid: () => true,
      unauthorized: () => {},
      recover: () => {},
    });
    assert.equal(client.hasReview(), false);
    assert.equal(client.snapshot().state, 'idle');

    // Even if /api/health fails (offline), localMode stays idle & never blocks gameplay
    const health = await client.probe(async () => {
      throw new Error('offline');
    });
    assert.equal(health, null);
    assert.equal(client.snapshot().state, 'idle');
    assert.equal(client.hasReview(), false);

    // Storage event on pending-action keys never triggers review lockout in localMode
    client.storageChanged('rogue_pending_action:guest_abc123:anything');
    assert.equal(client.hasReview(), false);
    assert.equal(client.requireReview(), false);

    // Destructive dialog guard stays valid when page and profile binding remain current
    const guard = client.reviewGuard();
    assert.equal(guard(), true);
    client.setPage('town');
    assert.equal(guard(), false);
  });
});

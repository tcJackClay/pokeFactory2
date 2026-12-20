import type { EngineSnapshot, GameEnginePersistence } from '@rogue/game-engine';

const DB_NAME = 'emerald_rogue_local_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const SNAPSHOT_KEY = 'engine_snapshot_v1';
const CHANNEL_NAME = 'emerald_rogue_local_sync_v1';

const TAB_ID =
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2)}_${Date.now()}`;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readSnapshotFromDb(db: IDBDatabase): Promise<EngineSnapshot | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(SNAPSHOT_KEY);
      req.onsuccess = () => {
        const val = req.result as EngineSnapshot | undefined;
        resolve(val && typeof val === 'object' && val.version === 1 ? val : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeSnapshotToDb(db: IDBDatabase, snapshot: EngineSnapshot): Promise<void> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, SNAPSHOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface BrowserPersistenceHandle {
  persistence: GameEnginePersistence;
  flush(): Promise<void>;
  reloadFromDb(): Promise<EngineSnapshot | null>;
  onExternalUpdate(cb: (snapshot: EngineSnapshot) => void): () => void;
}

/**
 * Hydrates the entire local save snapshot from IndexedDB once on boot, then
 * persists every committed transaction sequentially in background IndexedDB
 * transactions while syncing sibling tabs via BroadcastChannel.
 */
export async function createBrowserIndexedDbPersistence(): Promise<BrowserPersistenceHandle> {
  const db = await openDatabase();
  let cached: EngineSnapshot | null = db ? await readSnapshotFromDb(db) : null;
  let writeChain: Promise<void> = Promise.resolve();
  let requestedPersist = false;
  const externalListeners = new Set<(snap: EngineSnapshot) => void>();

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        const msg = event.data as { tabId?: string; type?: string } | null;
        if (!msg || msg.tabId === TAB_ID || msg.type !== 'snapshot-updated' || !db) return;
        void readSnapshotFromDb(db).then((fresh) => {
          if (!fresh) return;
          cached = fresh;
          for (const listener of externalListeners) {
            try {
              listener(fresh);
            } catch {
              // isolate listener failures
            }
          }
        });
      };
    } catch {
      channel = null;
    }
  }

  const requestPersistentStorageOnce = () => {
    if (requestedPersist) return;
    requestedPersist = true;
    try {
      void navigator.storage?.persist?.().catch(() => {});
    } catch {
      // ignore unsupported storage persistence API
    }
  };

  const persistence: GameEnginePersistence = {
    load() {
      return cached ? structuredClone(cached) : null;
    },
    save(snapshot: EngineSnapshot) {
      cached = structuredClone(snapshot);
      requestPersistentStorageOnce();
      if (!db) return;
      const payload = cached;
      writeChain = writeChain
        .then(() => writeSnapshotToDb(db, payload))
        .then(() => {
          try {
            channel?.postMessage({ tabId: TAB_ID, type: 'snapshot-updated', at: Date.now() });
          } catch {
            // ignore broadcast errors
          }
        });
    },
  };

  return {
    persistence,
    async flush() {
      await writeChain;
    },
    async reloadFromDb() {
      if (!db) return cached;
      await writeChain;
      const fresh = await readSnapshotFromDb(db);
      if (fresh) cached = fresh;
      return fresh;
    },
    onExternalUpdate(cb: (snapshot: EngineSnapshot) => void) {
      externalListeners.add(cb);
      return () => {
        externalListeners.delete(cb);
      };
    },
  };
}

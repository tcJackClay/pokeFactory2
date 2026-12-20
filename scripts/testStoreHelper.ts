import fs from 'node:fs';
import path from 'node:path';
import {
  createLocalGameEngine,
  LocalProfileStore,
  type EngineSnapshot,
  type GameEnginePersistence,
} from '../packages/game-engine/src/index.js';

function createJsonFilePersistence(filePath: string): GameEnginePersistence {
  return {
    load(): EngineSnapshot | null {
      try {
        if (!fs.existsSync(filePath)) return null;
        const raw = fs.readFileSync(filePath, 'utf8');
        if (!raw.trim()) return null;
        return JSON.parse(raw) as EngineSnapshot;
      } catch {
        return null;
      }
    },
    save(snapshot: EngineSnapshot): void {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmp, filePath);
    },
  };
}

export class FileBackedLocalStore extends LocalProfileStore {
  readonly filePath: string | null;
  private syncing = false;

  constructor(location = ':memory:') {
    const isFile = Boolean(location && location !== ':memory:');
    super(isFile ? createJsonFilePersistence(location) : undefined);
    this.filePath = isFile ? location : null;
  }

  private reloadLatestFromDisk(): void {
    if (!this.filePath || this.syncing) return;
    this.syncing = true;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        if (raw.trim()) {
          this.replaceFromSnapshot(JSON.parse(raw) as EngineSnapshot);
        }
      }
    } finally {
      this.syncing = false;
    }
  }

  override runInTransaction<T>(fn: () => T & (T extends PromiseLike<unknown> ? never : unknown)): T {
    this.reloadLatestFromDisk();
    return super.runInTransaction(fn);
  }
}

export async function createTestGameServer(
  store: LocalProfileStore,
  signingSecret: string,
  quiet = true
) {
  return createLocalGameEngine(store, { signingSecret, localMode: false }, quiet);
}

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BrowserWorkerDecider,
  DEFAULT_AI_REMOTE_CONFIG,
  RogueBattleSession,
  createRogueMon,
  runAiDecisionRequest,
  type EnemyDecisionRequest,
  type WorkerLike,
  type WorkerWireRequest,
  type WorkerWireResponse,
} from '../packages/battle-adapter/src/index.js';

function createMockWorker(mode: 'normal' | 'slow' | 'crash'): WorkerLike {
  const w: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg: unknown) {
      const wire = msg as WorkerWireRequest;
      if (wire.type === 'warmup') {
        setTimeout(() => w.onmessage?.({ data: { type: 'ready' } satisfies WorkerWireResponse }), 5);
        return;
      }
      if (mode === 'crash') {
        setTimeout(() => w.onerror?.(new Error('worker boom')), 5);
        return;
      }
      if (mode === 'slow') {
        // Never responds within timeout
        return;
      }
      setTimeout(() => {
        const response = runAiDecisionRequest(wire.payload);
        const out: WorkerWireResponse = { reqId: wire.reqId, response };
        w.onmessage?.({ data: out });
      }, 5);
    },
    terminate() {
      // no-op
    },
  };
  return w;
}

function makeDummyReq(turn = 1, timeoutMs = 400): EnemyDecisionRequest {
  const p1 = [
    createRogueMon({ speciesId: 'garchomp', level: 60, customMoves: ['earthquake', 'dragonclaw', 'rockslide', 'protect'] }),
  ];
  const p2 = [
    createRogueMon({ speciesId: 'blastoise', level: 60, customMoves: ['icebeam', 'surf', 'aurasphere', 'protect'] }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Test Boss',
    levelCap: 60,
    stage: 10,
    difficulty: 'BRUTAL',
    battleRole: 'ELITE',
    battleSeed: 'worker-test-1',
  });
  const snap = (sess as unknown as { buildEnemyDecisionRequest(): EnemyDecisionRequest | null }).buildEnemyDecisionRequest();
  assert.ok(snap);
  return {
    ...snap,
    turn,
    config: { ...DEFAULT_AI_REMOTE_CONFIG, hardTimeoutMs: timeoutMs },
  };
}

test('P2: BrowserWorkerDecider caches precomputed turn and resolves cleanly', async () => {
  const decider = new BrowserWorkerDecider(() => createMockWorker('normal'));
  const req = makeDummyReq(1);
  decider.prepareTurn(req);
  await new Promise((r) => setTimeout(r, 35));
  const res = await decider.resolveDecision(req, () => 'move 1');
  assert.equal(res.timedOut, false);
  assert.ok(res.choice.startsWith('move ') || res.choice.startsWith('switch '));
  decider.dispose();
});

test('P2: BrowserWorkerDecider falls back to legacy on timeout', async () => {
  const decider = new BrowserWorkerDecider(() => createMockWorker('slow'));
  const req = makeDummyReq(1, 300);
  const res = await decider.resolveDecision(req, () => 'move 2');
  assert.equal(res.timedOut, true);
  assert.equal(res.fallback, true);
  assert.equal(res.choice, 'move 2');
  decider.dispose();
});

test('P2: BrowserWorkerDecider falls back to legacy on worker crash', async () => {
  const decider = new BrowserWorkerDecider(() => createMockWorker('crash'));
  const req = makeDummyReq(1, 500);
  const res = await decider.resolveDecision(req, () => 'move 3');
  assert.equal(res.fallback, true);
  assert.equal(res.choice, 'move 3');
  decider.dispose();
});

test('P2: RogueBattleSession.submitActionAsync advances battle cleanly with mock Worker', async () => {
  const p1 = [
    createRogueMon({ speciesId: 'garchomp', level: 60, customMoves: ['earthquake', 'dragonclaw', 'rockslide', 'protect'] }),
  ];
  const p2 = [
    createRogueMon({ speciesId: 'blastoise', level: 60, customMoves: ['icebeam', 'surf', 'aurasphere', 'protect'] }),
  ];
  const sess = new RogueBattleSession(p1, p2, {
    kind: 'BOSS',
    enemyName: 'Test Boss',
    levelCap: 60,
    stage: 10,
    difficulty: 'BRUTAL',
    battleRole: 'ELITE',
    battleSeed: 'worker-session-1',
  });
  assert.equal(sess.needsAsyncAi(), true);
  sess.setEnemyDecider(new BrowserWorkerDecider(() => createMockWorker('normal')));
  const snap = await sess.submitActionAsync({ type: 'move', moveSlot: 1 });
  assert.ok(snap.turn >= 2 || snap.outcome !== 'ONGOING');
  const tel = sess.getAiTelemetry();
  assert.ok(tel);
  assert.equal(tel.battleRole, 'ELITE');
  assert.equal(tel.tier, 'T3');
  sess.dispose();
});

test('P0: Persistent BrowserWorkerDecider warms up once and reuses Worker across battles without terminating on dispose', async () => {
  let createdCount = 0;
  let terminatedCount = 0;
  let warmupCount = 0;

  const decider = new BrowserWorkerDecider(
    () => {
      createdCount += 1;
      const w: WorkerLike = {
        onmessage: null,
        onerror: null,
        postMessage(msg: unknown) {
          const wire = msg as WorkerWireRequest;
          if (wire.type === 'warmup') {
            warmupCount += 1;
            setTimeout(() => w.onmessage?.({ data: { type: 'ready' } satisfies WorkerWireResponse }), 5);
            return;
          }
          setTimeout(() => {
            const response = runAiDecisionRequest(wire.payload);
            w.onmessage?.({ data: { type: 'result', reqId: wire.reqId, response } satisfies WorkerWireResponse });
          }, 5);
        },
        terminate() {
          terminatedCount += 1;
        },
      };
      return w;
    },
    { persistent: true }
  );

  decider.warmup();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(createdCount, 1);
  assert.equal(warmupCount, 1);
  assert.equal(decider.isReady(), true);

  // Battle 1
  const r1 = await decider.resolveDecision(makeDummyReq(1), () => 'move 1');
  assert.equal(r1.timedOut, false);
  assert.equal(r1.fallback, false);
  decider.dispose(); // Must NOT terminate persistent worker
  assert.equal(terminatedCount, 0);
  assert.equal(decider.isReady(), true);

  // Battle 2 reuses the exact same warm worker
  decider.resetSession();
  const r2 = await decider.resolveDecision(makeDummyReq(1), () => 'move 1');
  assert.equal(r2.timedOut, false);
  assert.equal(r2.fallback, false);
  assert.equal(createdCount, 1);
  assert.equal(terminatedCount, 0);

  decider.destroy();
  assert.equal(terminatedCount, 1);
});

test('P0: Cold-booting Worker is preserved on first timeout and succeeds on Turn 2, while hung ready Worker is terminated', async () => {
  let createdCount = 0;
  let terminatedCount = 0;
  let dropCurrent = true;
  let activeWorker: WorkerLike | null = null;

  const decider = new BrowserWorkerDecider(
    () => {
      createdCount += 1;
      const w: WorkerLike = {
        onmessage: null,
        onerror: null,
        postMessage(msg: unknown) {
          const wire = msg as WorkerWireRequest;
          if (wire.type === 'warmup') return;
          if (dropCurrent) {
            // Simulate cold-boot exceeding hardTimeoutMs on Turn 1
            return;
          }
          setTimeout(() => {
            const response = runAiDecisionRequest(wire.payload);
            w.onmessage?.({ data: { type: 'result', reqId: wire.reqId, response } satisfies WorkerWireResponse });
          }, 5);
        },
        terminate() {
          terminatedCount += 1;
        },
      };
      activeWorker = w;
      return w;
    },
    { persistent: true }
  );

  // Turn 1: cold-start timeout -> fallback, but Worker stays alive to finish booting
  const t1 = await decider.resolveDecision(makeDummyReq(1, 300), () => 'move 2');
  assert.equal(t1.timedOut, true);
  assert.equal(t1.fallback, true);
  assert.equal(t1.choice, 'move 2');
  assert.equal(createdCount, 1);
  assert.equal(terminatedCount, 0, 'Cold-booting worker must NOT be killed on first timeout');

  // Worker finishes booting and emits ready
  activeWorker!.onmessage?.({ data: { type: 'ready' } satisfies WorkerWireResponse });
  assert.equal(decider.isReady(), true);
  dropCurrent = false;

  // Turn 2 succeeds immediately on the SAME worker
  const t2 = await decider.resolveDecision(makeDummyReq(2, 300), () => 'move 2');
  assert.equal(t2.timedOut, false);
  assert.equal(t2.fallback, false);
  assert.equal(createdCount, 1);
  assert.equal(terminatedCount, 0);

  // Turn 3: genuinely hung AFTER ready -> MUST terminate so Turn 4 gets a fresh worker
  dropCurrent = true;
  const t3 = await decider.resolveDecision(makeDummyReq(3, 300), () => 'move 3');
  assert.equal(t3.timedOut, true);
  assert.equal(terminatedCount, 1, 'Hung ready worker must be terminated');
  assert.equal(decider.isReady(), false);

  decider.destroy();
});

test('Audit #3: BrowserWorkerDecider invalidates cached choice when same-turn board snapshot changes', async () => {
  let postCount = 0;
  const decider = new BrowserWorkerDecider(
    () => {
      const w: WorkerLike = {
        onmessage: null,
        onerror: null,
        postMessage(msg: unknown) {
          const wire = msg as WorkerWireRequest;
          if (wire.type === 'warmup') return;
          postCount += 1;
          const choice = postCount === 1 ? 'move 1' : 'move 3';
          setTimeout(() => {
            w.onmessage?.({
              data: {
                type: 'result',
                reqId: wire.reqId,
                response: { choice, ms: 5, fallback: false, timedOut: false, nodesEvaluated: 4 },
              } satisfies WorkerWireResponse,
            });
          }, 5);
        },
        terminate() {},
      };
      return w;
    },
    { persistent: true }
  );

  // Precompute Turn 2 before player uses a Potion (same turn=2, snapshot A)
  const reqA = makeDummyReq(2);
  decider.prepareTurn(reqA);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(postCount, 1);

  // Board mutates on the same turn=2 (snapshot B differs from snapshot A)
  const reqB = { ...makeDummyReq(2), battleSnapStr: `${reqA.battleSnapStr} ` };
  const resB = await decider.resolveDecision(reqB, () => 'move 4');
  assert.equal(postCount, 2, 'Mutated same-turn board must trigger a fresh Worker decision');
  assert.equal(resB.choice, 'move 3', 'Must NOT return stale pre-heal cached choice "move 1"');
  decider.destroy();
});

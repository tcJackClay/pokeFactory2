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

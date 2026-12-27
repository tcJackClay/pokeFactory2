import {
  getDexMoveSummary,
  getDexSpeciesById,
  registerAiSearchEngine,
  runAiDecisionRequest,
  runMatrixSearchDecision,
  type WorkerWireRequest,
  type WorkerWireResponse,
} from '@rogue/battle-adapter/battle';

// Explicitly register the search engine so Rollup/Vite never tree-shakes turnSearch.ts out of the Worker chunk
registerAiSearchEngine(runMatrixSearchDecision);

// Immediately signal main thread that the ~8.7MB ES module bundle has finished compiling
const readySignal: WorkerWireResponse = { type: 'ready' };
self.postMessage(readySignal);

let warmed = false;

self.onmessage = (event: MessageEvent<WorkerWireRequest>) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'warmup') {
    if (!warmed) {
      warmed = true;
      try {
        getDexSpeciesById('pikachu');
        getDexMoveSummary('tackle');
      } catch {
        // Warmup is best-effort only
      }
    }
    self.postMessage(readySignal);
    return;
  }

  const { reqId, payload } = data;
  try {
    const response = runAiDecisionRequest(payload);
    const out: WorkerWireResponse = { type: 'result', reqId, response };
    self.postMessage(out);
  } catch (err) {
    const out: WorkerWireResponse = {
      type: 'result',
      reqId,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(out);
  }
};

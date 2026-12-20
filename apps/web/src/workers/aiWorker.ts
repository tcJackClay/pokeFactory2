import {
  registerAiSearchEngine,
  runAiDecisionRequest,
  runMatrixSearchDecision,
  type WorkerWireRequest,
  type WorkerWireResponse,
} from '@rogue/battle-adapter/battle';

// Explicitly register the search engine so Rollup/Vite never tree-shakes turnSearch.ts out of the Worker chunk
registerAiSearchEngine(runMatrixSearchDecision);

self.onmessage = (event: MessageEvent<WorkerWireRequest>) => {
  const { reqId, payload } = event.data;
  try {
    const response = runAiDecisionRequest(payload);
    const out: WorkerWireResponse = { reqId, response };
    self.postMessage(out);
  } catch (err) {
    const out: WorkerWireResponse = {
      reqId,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(out);
  }
};

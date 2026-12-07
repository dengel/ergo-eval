type ActiveRunState = {
  controllers: Map<string, AbortController>;
};

type GlobalWithAgentRuns = typeof globalThis & {
  __ergoAgentRunState?: ActiveRunState;
};

const globalStore = globalThis as GlobalWithAgentRuns;
const state = globalStore.__ergoAgentRunState || {
  controllers: new Map<string, AbortController>(),
};
globalStore.__ergoAgentRunState = state;

export function registerAgentRun(id: string) {
  const controller = new AbortController();
  state.controllers.set(id, controller);
  return controller;
}

export function finishAgentRun(id: string) {
  state.controllers.delete(id);
}

export function isAgentRunActive(id: string) {
  return state.controllers.has(id);
}

export function stopAgentRun(id: string) {
  const controller = state.controllers.get(id);
  if (!controller) return false;
  controller.abort();
  return true;
}

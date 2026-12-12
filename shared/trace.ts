// Public, typed evidence from the running app. No prompts, cookies, credentials, or model internals.
export type TraceStep = {
  runId: string;
  seq: number;
  elapsedMs: number;
  phase: 'start' | 'step' | 'finish';
  action: 'assist' | 'verify' | 'transfer' | 'buy' | 'confirm' | 'cancel' | 'market';
  source: 'request' | 'model' | 'registry' | 'policy' | 'store' | 'wallet';
  label: string;
  value: string;
  status: 'active' | 'pass' | 'warn' | 'block';
};

// Subscribe once when a wallet is ready. Keep the listener alive when toggling the presentation.
export function watchTrace(onStep: (event: TraceStep) => void, onReady?: (ready: boolean) => void): () => void {
  if (typeof EventSource === 'undefined') return () => {};
  const stream = new EventSource('/api/trace');
  stream.onopen = () => onReady?.(true);
  stream.onerror = () => onReady?.(false);
  stream.onmessage = event => {
    let item: TraceStep;
    try {
      item = JSON.parse(event.data);
    } catch { return; }
    if (item && typeof item.label === 'string' && typeof item.value === 'string' &&
        typeof item.runId === 'string' && Number.isInteger(item.seq) && item.seq > 0) onStep(item);
  };
  return () => stream.close();
}

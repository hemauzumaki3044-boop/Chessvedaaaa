import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  WorkerPredictionMessage,
  WorkerResponse,
} from '../workers/maia-worker';

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'fallback' | 'error';

interface PendingRequest {
  resolve: (value: WorkerPredictionMessage) => void;
  reject: (err: Error) => void;
}

export function useMaiaEngine() {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<number, PendingRequest>>(new Map());
  const pendingEvalsRef = useRef<Map<number, (winProb: number) => void>>(new Map());
  const nextIdRef = useRef(1);

  const [status, setStatus] = useState<EngineStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const worker = new Worker(
      new URL('../workers/maia-worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;
    setStatus('loading');
    setError(null);

    const handleMessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;

      if (msg.type === 'progress') {
        if (msg.total > 0) {
          setProgress(Math.min(1, msg.loaded / msg.total));
        }
        return;
      }

      if (msg.type === 'ready') {
        setProgress(1);
        setStatus('ready');
        setError(null);
        return;
      }

      if (msg.type === 'fallback') {
        setProgress(1);
        setStatus('fallback');
        setError(msg.reason);
        return;
      }

      if (msg.type === 'prediction') {
        const entry = pendingRef.current.get(msg.requestId);
        if (entry) {
          pendingRef.current.delete(msg.requestId);
          entry.resolve(msg);
        }
        return;
      }

      if (msg.type === 'eval') {
        const resolve = pendingEvalsRef.current.get(msg.requestId);
        if (resolve) {
          pendingEvalsRef.current.delete(msg.requestId);
          resolve(msg.winProbability);
        }
        return;
      }

      if (msg.type === 'error') {
        if (msg.requestId !== undefined) {
          const entry = pendingRef.current.get(msg.requestId);
          if (entry) {
            pendingRef.current.delete(msg.requestId);
            entry.reject(new Error(msg.message));
          }
        } else {
          setStatus('error');
          setError(msg.message);
        }
      }
    };

    const handleError = (event: ErrorEvent) => {
      setStatus('error');
      setError(event.message || 'Maia-3 worker crashed.');
      for (const entry of pendingRef.current.values()) {
        entry.reject(new Error('Maia-3 worker error.'));
      }
      pendingRef.current.clear();
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    worker.postMessage({ type: 'init' });

    return () => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      worker.terminate();
      workerRef.current = null;
      pendingRef.current.clear();
      pendingEvalsRef.current.clear();
    };
  }, []);

  const retryLoad = useCallback(() => {
    if (!workerRef.current) return;
    setStatus('loading');
    setProgress(0);
    setError(null);
    workerRef.current.postMessage({ type: 'init' });
  }, []);

  const predictMove = useCallback(
    (fen: string, elo: number, priorMoves: string[]): Promise<WorkerPredictionMessage> => {
      const worker = workerRef.current;
      if (!worker) {
        return Promise.reject(new Error('Maia-3 worker unavailable.'));
      }
      const requestId = nextIdRef.current++;
      return new Promise<WorkerPredictionMessage>((resolve, reject) => {
        pendingRef.current.set(requestId, { resolve, reject });
        worker.postMessage({
          type: 'predict',
          requestId,
          fen,
          elo,
          priorMoves,
        });
      });
    },
    []
  );

  const evaluatePosition = useCallback(
    (fen: string, elo: number, priorMoves: string[]): Promise<number> => {
      const worker = workerRef.current;
      if (!worker) {
        return Promise.resolve(0.5);
      }
      const requestId = nextIdRef.current++;
      return new Promise<number>((resolve) => {
        pendingEvalsRef.current.set(requestId, resolve);
        worker.postMessage({
          type: 'eval',
          requestId,
          fen,
          elo,
          priorMoves,
        });
      });
    },
    []
  );

  const cancelAll = useCallback(() => {
    pendingRef.current.clear();
  }, []);

  return {
    status,
    progress,
    error,
    retryLoad,
    predictMove,
    evaluatePosition,
    cancelAll,
  };
}

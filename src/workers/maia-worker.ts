/// <reference lib="webworker" />

import * as ort from 'onnxruntime-web';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { Maia3 } from 'maia3-js/web';

// Exact installed version from node_modules/onnxruntime-web/package.json
const ORT_WASM_CDN_URL =
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

// Configure ORT globally before any InferenceSession is created so it runs
// cleanly inside iframes without SharedArrayBuffer / COOP / COEP headers.
function configureOrtWasm(): void {
  ort.env.wasm.wasmPaths = ORT_WASM_CDN_URL;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.simd = true;
}

configureOrtWasm();

export interface WorkerPredictRequest {
  type: 'predict';
  requestId: number;
  fen: string;
  elo: number;
  priorMoves: string[];
}

export interface WorkerEvalRequest {
  type: 'eval';
  requestId: number;
  fen: string;
  elo: number;
  priorMoves: string[];
}

export interface WorkerInitRequest {
  type: 'init';
}

export type WorkerRequest =
  | WorkerInitRequest
  | WorkerPredictRequest
  | WorkerEvalRequest;

export interface WorkerProgressMessage {
  type: 'progress';
  loaded: number;
  total: number;
}

export interface WorkerReadyMessage {
  type: 'ready';
}

export interface WorkerFallbackMessage {
  type: 'fallback';
  reason: string;
}

export interface WorkerErrorMessage {
  type: 'error';
  requestId?: number;
  message: string;
}

export interface WorkerPredictionMessage {
  type: 'prediction';
  requestId: number;
  move: string;
  topMoves: Array<{ uci: string; prob: number }>;
  winProbability: number;
  inferenceMs: number;
  selfElo: number;
  oppoElo: number;
  engineMode: 'maia3' | 'fallback';
}

export interface WorkerEvalMessage {
  type: 'eval';
  requestId: number;
  winProbability: number;
  engineMode: 'maia3' | 'fallback';
}

export type WorkerResponse =
  | WorkerProgressMessage
  | WorkerReadyMessage
  | WorkerFallbackMessage
  | WorkerErrorMessage
  | WorkerPredictionMessage
  | WorkerEvalMessage;

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let maia: Maia3 | null = null;
let initPromise: Promise<void> | null = null;
let fallbackActive = false;

function getSamplingConfig(elo: number): { topK: number; temperature: number } {
  if (elo <= 950) return { topK: 8, temperature: 1.05 };
  if (elo <= 1350) return { topK: 6, temperature: 0.98 };
  if (elo <= 1750) return { topK: 5, temperature: 0.92 };
  if (elo <= 2150) return { topK: 4, temperature: 0.85 };
  return { topK: 3, temperature: 0.78 };
}

/**
 * Top-k probability sampling from Maia-3's legal move policy distribution.
 * Preserves authentic human-like move variety at the locked Elo rating.
 */
function sampleTopK(
  movesMap: Map<string, number>,
  elo: number
): { chosen: string; topMoves: Array<{ uci: string; prob: number }> } {
  const { topK, temperature } = getSamplingConfig(elo);
  const sorted = [...movesMap.entries()].sort((a, b) => b[1] - a[1]);

  if (sorted.length === 0) {
    throw new Error('Maia-3 returned no legal moves.');
  }

  const slice = sorted.slice(0, Math.min(topK, sorted.length));
  const topMoves = sorted.slice(0, 5).map(([uci, prob]) => ({ uci, prob }));

  const weights: number[] = [];
  let maxLog = -Infinity;
  for (const [, p] of slice) {
    const safeP = Math.max(p, 1e-8);
    const logW = Math.log(safeP) / temperature;
    weights.push(logW);
    if (logW > maxLog) maxLog = logW;
  }

  let sum = 0;
  const exps = weights.map((w) => {
    const e = Math.exp(w - maxLog);
    sum += e;
    return e;
  });

  if (sum <= 0 || !Number.isFinite(sum)) {
    return { chosen: slice[0][0], topMoves };
  }

  let r = Math.random() * sum;
  for (let i = 0; i < slice.length; i++) {
    r -= exps[i];
    if (r <= 0) {
      return { chosen: slice[i][0], topMoves };
    }
  }

  return { chosen: slice[slice.length - 1][0], topMoves };
}

// ---------------------------------------------------------------------------
// Clean offline human-like fallback move selector (no Stockfish / no engine).
// Used gracefully only if the Maia-3 ONNX model fails to load offline.
// ---------------------------------------------------------------------------
const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 0,
};

const CENTER_CORE = new Set<Square>(['d4', 'e4', 'd5', 'e5']);
const CENTER_RING = new Set<Square>([
  'c3', 'd3', 'e3', 'f3',
  'c4', 'f4', 'c5', 'f5',
  'c6', 'd6', 'e6', 'f6',
]);

function gaussianNoise(stdDev: number): number {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * stdDev;
}

function selectFallbackMove(
  fen: string,
  elo: number
): {
  chosen: string;
  topMoves: Array<{ uci: string; prob: number }>;
  winProbability: number;
} {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) {
    throw new Error('No legal moves available.');
  }

  const plyCount = (chess.moveNumber() - 1) * 2 + (chess.turn() === 'b' ? 1 : 0);
  const skillFactor = Math.max(0, Math.min(1, (elo - 600) / 2000));
  const noiseStd = (1 - skillFactor) * 240 + 28;

  const scored = legal.map((move) => {
    let score = 0;

    if (move.captured) {
      score += PIECE_VALUES[move.captured] * 1.05 - PIECE_VALUES[move.piece] * 0.12;
    }
    if (move.promotion) {
      score += PIECE_VALUES[move.promotion] - 100;
    }
    if (move.flags.includes('k') || move.flags.includes('q')) {
      score += 65;
    }
    if (CENTER_CORE.has(move.to)) {
      score += move.piece === 'p' ? 36 : 24;
    } else if (CENTER_RING.has(move.to)) {
      score += 14;
    }
    // Encourage developing minor pieces early
    if (plyCount < 16 && (move.piece === 'n' || move.piece === 'b')) {
      const startRank = move.color === 'w' ? '1' : '8';
      if (move.from[1] === startRank) score += 28;
    }
    // Discourage aimless early queen sorties
    if (plyCount < 10 && move.piece === 'q' && !move.captured) {
      score -= 35;
    }

    const next = new Chess(fen);
    next.move(move);

    if (next.isCheckmate()) {
      score += 100000;
    } else if (next.inCheck()) {
      score += 32;
    }

    // Light 1-ply opponent reply check to reduce obvious hanging-piece blunders at higher Elo
    if (!next.isGameOver()) {
      const replies = next.moves({ verbose: true });
      let maxOppGain = 0;
      for (const reply of replies) {
        if (reply.captured) {
          const gain = PIECE_VALUES[reply.captured];
          if (gain > maxOppGain) maxOppGain = gain;
        }
        if (reply.san.endsWith('#')) {
          maxOppGain = 50000;
          break;
        }
      }
      const blunderAwareness = 0.35 + skillFactor * 0.65;
      score -= maxOppGain * blunderAwareness;
    }

    return {
      uci: `${move.from}${move.to}${move.promotion ?? ''}`,
      rawScore: score,
      noisyScore: score + gaussianNoise(noiseStd),
    };
  });

  scored.sort((a, b) => b.noisyScore - a.noisyScore);

  // Softmax top-k probabilities for natural human-like choice
  const { topK } = getSamplingConfig(elo);
  const topSlice = scored.slice(0, Math.min(topK, scored.length));
  const temp = (1 - skillFactor) * 180 + 55;
  const maxS = topSlice[0].noisyScore;
  let expSum = 0;
  const weights = topSlice.map((item) => {
    const w = Math.exp((item.noisyScore - maxS) / temp);
    expSum += w;
    return w;
  });

  let r = Math.random() * expSum;
  let chosen = topSlice[0].uci;
  for (let i = 0; i < topSlice.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      chosen = topSlice[i].uci;
      break;
    }
  }

  const topMoves = topSlice.slice(0, 5).map((item, idx) => ({
    uci: item.uci,
    prob: expSum > 0 ? weights[idx] / expSum : 1 / topSlice.length,
  }));

  const bestRaw = scored[0].rawScore;
  const winProbability = Math.max(0.05, Math.min(0.95, 1 / (1 + Math.exp(-bestRaw / 350))));

  return { chosen, topMoves, winProbability };
}

async function ensureLoaded(forceRetry = false): Promise<void> {
  if (maia && maia.isLoaded()) return;
  if (fallbackActive && !forceRetry) return;
  if (initPromise) return initPromise;

  if (forceRetry) {
    fallbackActive = false;
  }

  configureOrtWasm();

  initPromise = (async () => {
    const instance = new Maia3({
      variant: '5m',
      url: '/models/maia3_5m.onnx',
      wasmPaths: ORT_WASM_CDN_URL,
      executionProviders: ['wasm'],
      simd: true,
      numThreads: 1,
      proxy: false,
      topK: 0,
      onProgress: (loaded, total) => {
        ctx.postMessage({
          type: 'progress',
          loaded,
          total,
        } satisfies WorkerProgressMessage);
      },
    });

    await instance.load();
    maia = instance;
    fallbackActive = false;
    ctx.postMessage({ type: 'ready' } satisfies WorkerReadyMessage);
  })().catch((err: unknown) => {
    initPromise = null;
    maia = null;
    fallbackActive = true;
    const reason =
      err instanceof Error ? err.message : 'Unable to load Maia-3 ONNX model.';
    ctx.postMessage({
      type: 'fallback',
      reason,
    } satisfies WorkerFallbackMessage);
  });

  return initPromise;
}

ctx.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'init') {
    await ensureLoaded(true);
    return;
  }

  if (msg.type === 'eval') {
    const lockedElo = Math.round(msg.elo);
    try {
      await ensureLoaded(false);
      if (maia && maia.isLoaded() && !fallbackActive) {
        const recentMoves = msg.priorMoves.slice(-16);
        const result = await maia.predict({
          fen: msg.fen,
          selfElo: lockedElo,
          oppoElo: lockedElo,
          priorMoves: recentMoves.length > 0 ? recentMoves : undefined,
          temperature: 1.0,
          topK: 0,
        });
        ctx.postMessage({
          type: 'eval',
          requestId: msg.requestId,
          winProbability: result.winProbability,
          engineMode: 'maia3',
        } satisfies WorkerEvalMessage);
        return;
      }

      const fb = selectFallbackMove(msg.fen, lockedElo);
      ctx.postMessage({
        type: 'eval',
        requestId: msg.requestId,
        winProbability: fb.winProbability,
        engineMode: 'fallback',
      } satisfies WorkerEvalMessage);
    } catch {
      ctx.postMessage({
        type: 'eval',
        requestId: msg.requestId,
        winProbability: 0.5,
        engineMode: 'fallback',
      } satisfies WorkerEvalMessage);
    }
    return;
  }

  if (msg.type === 'predict') {
    const start = performance.now();
    const lockedElo = Math.round(msg.elo);

    try {
      await ensureLoaded(false);

      if (maia && maia.isLoaded() && !fallbackActive) {
        const recentMoves = msg.priorMoves.slice(-16);

        const result = await maia.predict({
          fen: msg.fen,
          selfElo: lockedElo,
          oppoElo: lockedElo,
          priorMoves: recentMoves.length > 0 ? recentMoves : undefined,
          temperature: 1.0,
          topK: 0,
        });

        const { chosen, topMoves } = sampleTopK(result.moves, lockedElo);
        const inferenceMs = Math.round(performance.now() - start);

        ctx.postMessage({
          type: 'prediction',
          requestId: msg.requestId,
          move: chosen,
          topMoves,
          winProbability: result.winProbability,
          inferenceMs,
          selfElo: lockedElo,
          oppoElo: lockedElo,
          engineMode: 'maia3',
        } satisfies WorkerPredictionMessage);
        return;
      }

      // Clean offline fallback so matches stay smoothly playable
      const fb = selectFallbackMove(msg.fen, lockedElo);
      const inferenceMs = Math.round(performance.now() - start);

      ctx.postMessage({
        type: 'prediction',
        requestId: msg.requestId,
        move: fb.chosen,
        topMoves: fb.topMoves,
        winProbability: fb.winProbability,
        inferenceMs,
        selfElo: lockedElo,
        oppoElo: lockedElo,
        engineMode: 'fallback',
      } satisfies WorkerPredictionMessage);
    } catch {
      try {
        const fb = selectFallbackMove(msg.fen, lockedElo);
        const inferenceMs = Math.round(performance.now() - start);
        ctx.postMessage({
          type: 'prediction',
          requestId: msg.requestId,
          move: fb.chosen,
          topMoves: fb.topMoves,
          winProbability: fb.winProbability,
          inferenceMs,
          selfElo: lockedElo,
          oppoElo: lockedElo,
          engineMode: 'fallback',
        } satisfies WorkerPredictionMessage);
      } catch (err) {
        ctx.postMessage({
          type: 'error',
          requestId: msg.requestId,
          message: err instanceof Error ? err.message : 'Move generation failed.',
        } satisfies WorkerErrorMessage);
      }
    }
  }
});

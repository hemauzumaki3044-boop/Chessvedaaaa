import React from 'react';
import { Shuffle, X, RotateCw } from 'lucide-react';
import {
  QUICK_ELOS,
  getEloLabel,
  type PlayerColorChoice,
} from '../game/chessHelpers';
import type { EngineStatus } from '../hooks/useMaiaEngine';
import { ChessPiece } from './ChessPieces';
import { PWAInstallButton } from './PWAInstallButton';

interface PreMatchModalProps {
  open: boolean;
  canClose: boolean;
  colorChoice: PlayerColorChoice;
  selectedElo: number;
  engineStatus: EngineStatus;
  engineProgress: number;
  engineError: string | null;
  onColorChange: (c: PlayerColorChoice) => void;
  onEloChange: (elo: number) => void;
  onStart: () => void;
  onClose: () => void;
  onRetryEngine: () => void;
}

export const PreMatchModal: React.FC<PreMatchModalProps> = ({
  open,
  canClose,
  colorChoice,
  selectedElo,
  engineStatus,
  engineProgress,
  engineError,
  onColorChange,
  onEloChange,
  onStart,
  onClose,
  onRetryEngine,
}) => {
  if (!open) return null;

  const progressPct = Math.round(engineProgress * 100);
  const strengthLabel = getEloLabel(selectedElo);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#07090C]/76 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prematch-title"
    >
      <div className="relative w-full max-w-[420px] max-h-[calc(100dvh-24px)] overflow-y-auto thin-scroll rounded-2xl bg-[#151A22] ring-1 ring-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.65)] p-5 sm:p-7">
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-lg text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="mb-6">
          <h2
            id="prematch-title"
            className="text-[28px] leading-tight font-semibold tracking-tight text-[#EDEAE2]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            New Match
          </h2>
          <p className="mt-1.5 text-sm text-[#9AA3B2]">
            Human-like chess powered by Maia-3 · Adjust Elo anytime
          </p>
        </div>

        {/* Player Color Selection */}
        <div className="mb-6">
          <div className="text-xs font-medium text-[#9AA3B2] mb-2.5">
            Play as
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'w', label: 'White' },
                { value: 'random', label: 'Random' },
                { value: 'b', label: 'Black' },
              ] as const
            ).map((opt) => {
              const active = colorChoice === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onColorChange(opt.value)}
                  className={`min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-xl border transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
                    active
                      ? 'bg-[#202733] border-[#D4A359] text-[#EDEAE2]'
                      : 'bg-[#11151C] border-white/8 text-[#9AA3B2] hover:text-[#EDEAE2] hover:border-white/15'
                  }`}
                >
                  <span className="w-6 h-6 flex items-center justify-center">
                    {opt.value === 'random' ? (
                      <Shuffle className="w-[18px] h-[18px]" />
                    ) : (
                      <ChessPiece color={opt.value} type="k" />
                    )}
                  </span>
                  <span className="text-xs font-medium">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Target Elo Strength */}
        <div className="mb-6">
          <div className="flex items-baseline justify-between mb-3">
            <label
              htmlFor="elo-range"
              className="text-xs font-medium text-[#9AA3B2]"
            >
              Target Elo
            </label>
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-[#9AA3B2]">{strengthLabel}</span>
              <span aria-hidden="true" className="text-[#4B5565]">
                ·
              </span>
              <span
                className="text-2xl font-semibold tabular-nums text-[#EDEAE2]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {selectedElo}
              </span>
            </div>
          </div>

          <input
            id="elo-range"
            type="range"
            min={600}
            max={2600}
            step={50}
            value={selectedElo}
            onChange={(e) => onEloChange(Number(e.target.value))}
            className="elo-slider"
          />

          <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#6F7989] mt-2 mb-3">
            <span>600</span>
            <span>1600</span>
            <span>2600</span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_ELOS.map((elo) => {
              const active = selectedElo === elo;
              return (
                <button
                  key={elo}
                  type="button"
                  onClick={() => onEloChange(elo)}
                  className={`min-h-[40px] rounded-lg text-xs font-mono font-medium tabular-nums border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
                    active
                      ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F1D09B]'
                      : 'bg-[#11151C] border-white/8 text-[#9AA3B2] hover:text-[#EDEAE2] hover:border-white/15'
                  }`}
                >
                  {elo}
                </button>
              );
            })}
          </div>
        </div>

        {/* Engine loading / error feedback */}
        {engineStatus === 'loading' && (
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs text-[#9AA3B2] mb-1.5">
              <span>Loading Maia-3 model</span>
              <span className="font-mono tabular-nums">
                {progressPct > 0 ? `${progressPct}%` : 'Initializing'}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#232A35] overflow-hidden">
              <div
                className="h-full bg-[#D4A359] transition-all duration-150"
                style={{
                  width: `${Math.max(progressPct, 8)}%`,
                }}
              />
            </div>
          </div>
        )}

        {engineStatus === 'fallback' && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-[#232018] border border-[#D4A359]/30 px-3 py-2.5 text-xs text-[#E8CFA0]">
            <span className="truncate">
              Offline fallback ready · Maia-3 model unavailable
            </span>
            <button
              type="button"
              onClick={onRetryEngine}
              className="flex items-center gap-1 font-medium text-[#EDEAE2] hover:text-[#D4A359] whitespace-nowrap shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {engineStatus === 'error' && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-[#2A181A] border border-[#D64545]/35 px-3 py-2.5 text-xs text-[#F2B8B8]">
            <span className="truncate">{engineError || 'Model load failed.'}</span>
            <button
              type="button"
              onClick={onRetryEngine}
              className="flex items-center gap-1 font-medium text-[#EDEAE2] hover:text-[#D4A359] whitespace-nowrap shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onStart}
          className="w-full min-h-[48px] rounded-xl bg-[#D4A359] hover:bg-[#DFB26C] active:scale-[0.99] text-[#0E1116] text-sm font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F1D09B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151A22]"
        >
          Start Match
        </button>

        <div className="mt-2.5">
          <PWAInstallButton fullWidth />
        </div>

        {canClose && (
          <button
            type="button"
            onClick={onClose}
            className="mt-2 w-full min-h-[40px] rounded-xl text-xs font-medium text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
          >
            Resume Current Game
          </button>
        )}
      </div>
    </div>
  );
};

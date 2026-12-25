import React from 'react';
import { X } from 'lucide-react';
import { QUICK_ELOS, getEloLabel } from '../game/chessHelpers';

interface LiveEloModalProps {
  open: boolean;
  elo: number;
  onChange: (elo: number) => void;
  onClose: () => void;
}

export const LiveEloModal: React.FC<LiveEloModalProps> = ({
  open,
  elo,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#07090C]/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-elo-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[380px] rounded-t-2xl sm:rounded-2xl bg-[#151A22] ring-1 ring-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-5 sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div
          className="sm:hidden w-10 h-1 rounded-full bg-white/15 mx-auto mb-4"
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2
              id="live-elo-title"
              className="text-lg font-semibold text-[#EDEAE2]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Adjust AI Strength
            </h2>
            <p className="mt-0.5 text-xs text-[#9AA3B2]">
              Applies immediately from the next move
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close strength selector"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-baseline justify-between mb-3">
          <span className="text-xs font-medium text-[#9AA3B2]">
            {getEloLabel(elo)}
          </span>
          <span
            className="text-2xl font-semibold tabular-nums text-[#D4A359]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {elo} Elo
          </span>
        </div>

        <input
          type="range"
          min={600}
          max={2600}
          step={50}
          value={elo}
          aria-label="Target AI Elo"
          onChange={(e) => onChange(Number(e.target.value))}
          className="elo-slider"
        />

        <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#6F7989] mt-2 mb-4">
          <span>600</span>
          <span>1600</span>
          <span>2600</span>
        </div>

        <div className="grid grid-cols-5 gap-1.5 mb-5">
          {QUICK_ELOS.map((preset) => {
            const active = elo === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChange(preset)}
                className={`min-h-[42px] rounded-lg text-xs font-mono font-medium tabular-nums border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
                  active
                    ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F1D09B]'
                    : 'bg-[#11151C] border-white/8 text-[#9AA3B2] hover:text-[#EDEAE2] hover:border-white/15'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-xl bg-[#D4A359] hover:bg-[#DFB26C] active:scale-[0.99] text-[#0E1116] text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F1D09B]"
        >
          Done
        </button>
      </div>
    </div>
  );
};

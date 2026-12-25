import React from 'react';
import type { Color } from 'chess.js';
import type { PromoPiece } from '../game/chessHelpers';
import { ChessPiece } from './ChessPieces';

interface PromotionModalProps {
  open: boolean;
  color: Color;
  onSelect: (piece: PromoPiece) => void;
  onCancel: () => void;
}

const OPTIONS: Array<{ piece: PromoPiece; label: string }> = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
];

export const PromotionModal: React.FC<PromotionModalProps> = ({
  open,
  color,
  onSelect,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090C]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Choose promotion piece"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[320px] rounded-2xl bg-[#151A22] ring-1 ring-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.6)] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-[#EDEAE2] mb-4 text-center">
          Promote pawn
        </h3>
        <div className="grid grid-cols-4 gap-2">
          {OPTIONS.map(({ piece, label }) => (
            <button
              key={piece}
              type="button"
              onClick={() => onSelect(piece)}
              className="min-h-[72px] flex flex-col items-center justify-center gap-1 rounded-xl bg-[#1D232E] hover:bg-[#27303F] border border-white/8 hover:border-[#D4A359] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
              aria-label={label}
            >
              <span className="w-10 h-10 flex items-center justify-center">
                <ChessPiece color={color} type={piece} />
              </span>
              <span className="text-[11px] font-medium text-[#9AA3B2]">
                {label}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 w-full min-h-[40px] rounded-lg text-xs font-medium text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/5 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

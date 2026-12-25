import React from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import { ChessPiece } from './ChessPieces';

interface CapturedStripProps {
  /** Color of the pieces that were captured (opposite of the player who captured them) */
  pieceColor: Color;
  pieces: PieceSymbol[];
  advantage: number;
}

export const CapturedStrip: React.FC<CapturedStripProps> = ({
  pieceColor,
  pieces,
  advantage,
}) => {
  if (pieces.length === 0 && advantage <= 0) {
    return <div className="h-5" aria-hidden="true" />;
  }

  return (
    <div className="flex items-center gap-1.5 h-5 min-w-0">
      <div className="flex items-center -space-x-1.5 overflow-hidden">
        {pieces.map((p, idx) => (
          <span key={`${p}-${idx}`} className="w-[18px] h-[18px] shrink-0 opacity-90">
            <ChessPiece color={pieceColor} type={p} />
          </span>
        ))}
      </div>
      {advantage > 0 && (
        <span className="text-[11px] font-mono font-medium tabular-nums text-[#9AA3B2] shrink-0">
          +{advantage}
        </span>
      )}
    </div>
  );
};

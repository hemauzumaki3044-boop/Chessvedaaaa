import React from 'react';
import type { Color } from 'chess.js';
import type { GameOutcome } from '../game/chessHelpers';

interface WinProbBarProps {
  /** White's estimated win probability from 0 to 1 */
  whiteWinProb: number;
  playerColor: Color;
  flipped: boolean;
  outcome: GameOutcome | null;
  orientation: 'horizontal' | 'vertical';
}

export const WinProbBar: React.FC<WinProbBarProps> = ({
  whiteWinProb,
  playerColor,
  flipped,
  outcome,
  orientation,
}) => {
  const effectiveWhite = outcome
    ? outcome.winner === 'w'
      ? 1
      : outcome.winner === 'b'
        ? 0
        : 0.5
    : Math.max(0.02, Math.min(0.98, whiteWinProb));

  const whitePct = Math.round(effectiveWhite * 100);
  const blackPct = 100 - whitePct;

  const userIsWhite = playerColor === 'w';
  const userPct = userIsWhite ? whitePct : blackPct;
  const aiPct = 100 - userPct;

  if (orientation === 'horizontal') {
    const leftIsWhite = !flipped;
    const leftPct = leftIsWhite ? whitePct : blackPct;
    const leftBg = leftIsWhite ? '#E7DFCC' : '#262E3B';
    const rightBg = leftIsWhite ? '#262E3B' : '#E7DFCC';

    return (
      <div
        className="w-full flex flex-col gap-1"
        aria-label={`Win probability: You ${userPct} percent, Maia-3 ${aiPct} percent`}
      >
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#9AA3B2] px-0.5 leading-none">
          <span>
            {leftIsWhite ? 'White' : 'Black'}{' '}
            <strong className="text-[#EDEAE2] font-medium">
              {leftIsWhite ? whitePct : blackPct}%
            </strong>
          </span>
          <span>
            <strong className="text-[#EDEAE2] font-medium">
              {leftIsWhite ? blackPct : whitePct}%
            </strong>{' '}
            {leftIsWhite ? 'Black' : 'White'}
          </span>
        </div>
        <div
          className="relative w-full h-2 rounded-full overflow-hidden ring-1 ring-white/10"
          style={{ backgroundColor: rightBg }}
        >
          <div
            className="h-full transition-all duration-300 ease-out"
            style={{
              width: `${leftPct}%`,
              backgroundColor: leftBg,
            }}
          />
          {/* Split hairline accent */}
          <span
            className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-[#D4A359] transition-all duration-300 ease-out"
            style={{ left: `calc(${leftPct}% - 0.75px)` }}
          />
        </div>
      </div>
    );
  }

  // Desktop vertical evaluation bar paired alongside chessboard height
  const bottomIsWhite = !flipped;
  const bottomPct = bottomIsWhite ? whitePct : blackPct;
  const topPct = 100 - bottomPct;
  const bottomBg = bottomIsWhite ? '#E7DFCC' : '#262E3B';
  const topBg = bottomIsWhite ? '#262E3B' : '#E7DFCC';
  const bottomTextColor = bottomIsWhite ? 'text-[#181C23]' : 'text-[#EDEAE2]';
  const topTextColor = bottomIsWhite ? 'text-[#EDEAE2]' : 'text-[#181C23]';

  return (
    <div
      className="relative w-[30px] h-full rounded-lg overflow-hidden ring-1 ring-white/10 shrink-0 select-none"
      style={{ backgroundColor: topBg }}
      title={`White ${whitePct}% · Black ${blackPct}%`}
      aria-label={`Win probability: White ${whitePct} percent, Black ${blackPct} percent`}
    >
      {/* Bottom fill */}
      <div
        className="absolute inset-x-0 bottom-0 transition-all duration-300 ease-out"
        style={{
          height: `${bottomPct}%`,
          backgroundColor: bottomBg,
        }}
      />

      {/* Split hairline accent */}
      <span
        className="pointer-events-none absolute inset-x-0 h-[1.5px] bg-[#D4A359] transition-all duration-300 ease-out"
        style={{ bottom: `calc(${bottomPct}% - 0.75px)` }}
      />

      {/* Top percentage readout */}
      {topPct >= 14 && (
        <span
          className={`pointer-events-none absolute top-1.5 inset-x-0 text-center text-[10px] font-mono font-semibold tabular-nums leading-none ${topTextColor}`}
        >
          {topPct}
        </span>
      )}

      {/* Bottom percentage readout */}
      {bottomPct >= 14 && (
        <span
          className={`pointer-events-none absolute bottom-1.5 inset-x-0 text-center text-[10px] font-mono font-semibold tabular-nums leading-none ${bottomTextColor}`}
        >
          {bottomPct}
        </span>
      )}
    </div>
  );
};

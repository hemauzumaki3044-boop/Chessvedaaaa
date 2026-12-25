import React, { useEffect, useRef } from 'react';
import type { HistoryEntry } from '../game/chessHelpers';

interface MoveHistoryProps {
  history: HistoryEntry[];
  cursor: number;
  variant: 'strip' | 'panel';
  onSelectPly: (ply: number) => void;
}

export const MoveHistory: React.FC<MoveHistoryProps> = ({
  history,
  cursor,
  variant,
  onSelectPly,
}) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeRef.current) {
      activeRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'end',
      });
    }
  }, [cursor, history.length]);

  if (variant === 'strip') {
    if (history.length === 0) {
      return (
        <div className="h-9 flex items-center text-xs text-[#6F7989] px-1">
          Moves will appear here
        </div>
      );
    }

    return (
      <div className="thin-scroll flex items-center gap-1 overflow-x-auto h-9 px-0.5 whitespace-nowrap">
        {history.map((entry, idx) => {
          const ply = idx + 1;
          const isCurrent = ply === cursor;
          const isWhite = idx % 2 === 0;
          const moveNum = Math.floor(idx / 2) + 1;
          const isFuture = ply > cursor;

          return (
            <React.Fragment key={`${ply}-${entry.uci}`}>
              {isWhite && (
                <span className="text-[11px] font-mono tabular-nums text-[#6F7989] pl-1.5 pr-0.5 shrink-0">
                  {moveNum}.
                </span>
              )}
              <button
                ref={isCurrent ? activeRef : undefined}
                type="button"
                onClick={() => onSelectPly(ply)}
                className={`px-2 h-7 rounded-md text-xs font-mono tabular-nums transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
                  isCurrent
                    ? 'bg-[#D4A359]/22 text-[#F3D5A3] font-semibold'
                    : isFuture
                      ? 'text-[#5E6776] hover:text-[#EDEAE2] hover:bg-white/5'
                      : 'text-[#C8CDD5] hover:text-[#EDEAE2] hover:bg-white/5'
                }`}
              >
                {entry.san}
              </button>
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  // Desktop vertical two-column tabular move list
  const pairs: Array<{
    num: number;
    white?: { entry: HistoryEntry; ply: number };
    black?: { entry: HistoryEntry; ply: number };
  }> = [];

  for (let i = 0; i < history.length; i += 2) {
    pairs.push({
      num: Math.floor(i / 2) + 1,
      white: { entry: history[i], ply: i + 1 },
      black: history[i + 1]
        ? { entry: history[i + 1], ply: i + 2 }
        : undefined,
    });
  }

  if (pairs.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-[#6F7989] py-8">
        No moves played yet
      </div>
    );
  }

  return (
    <div className="thin-scroll flex-1 overflow-y-auto pr-1 min-h-0">
      <div className="space-y-0.5">
        {pairs.map((row) => (
          <div
            key={row.num}
            className="grid grid-cols-[36px_1fr_1fr] items-center gap-1 text-xs font-mono tabular-nums"
          >
            <span className="text-[#6F7989] pl-1">{row.num}.</span>
            {row.white && (
              <button
                ref={row.white.ply === cursor ? activeRef : undefined}
                type="button"
                onClick={() => onSelectPly(row.white!.ply)}
                className={`text-left px-2.5 py-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
                  row.white.ply === cursor
                    ? 'bg-[#D4A359]/22 text-[#F3D5A3] font-semibold'
                    : row.white.ply > cursor
                      ? 'text-[#5E6776] hover:text-[#EDEAE2] hover:bg-white/5'
                      : 'text-[#D6DAE1] hover:text-[#EDEAE2] hover:bg-white/5'
                }`}
              >
                {row.white.entry.san}
              </button>
            )}
            {row.black ? (
              <button
                ref={row.black.ply === cursor ? activeRef : undefined}
                type="button"
                onClick={() => onSelectPly(row.black!.ply)}
                className={`text-left px-2.5 py-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
                  row.black.ply === cursor
                    ? 'bg-[#D4A359]/22 text-[#F3D5A3] font-semibold'
                    : row.black.ply > cursor
                      ? 'text-[#5E6776] hover:text-[#EDEAE2] hover:bg-white/5'
                      : 'text-[#D6DAE1] hover:text-[#EDEAE2] hover:bg-white/5'
                }`}
              >
                {row.black.entry.san}
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { ChessPiece } from './ChessPieces';
import { FILES, RANKS } from '../game/chessHelpers';

interface ChessBoardProps {
  fen: string;
  playerColor: Color;
  flipped: boolean;
  interactive: boolean;
  lastMove: { from: Square; to: Square } | null;
  checkedSquare: Square | null;
  onMove: (from: Square, to: Square) => void;
}

interface DragState {
  from: Square;
  piece: { color: Color; type: PieceSymbol };
  clientX: number;
  clientY: number;
  startX: number;
  startY: number;
  isDragging: boolean;
  isTouch: boolean;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  playerColor,
  flipped,
  interactive,
  lastMove,
  checkedSquare,
  onMove,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverSquare, setHoverSquare] = useState<Square | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const boardMatrix = useMemo(() => chess.board(), [chess]);

  // Reset selection cleanly when position changes (e.g. undo/redo/move)
  useEffect(() => {
    setSelectedSquare(null);
    setDrag(null);
    setHoverSquare(null);
  }, [fen]);

  const activeSquare = drag ? drag.from : selectedSquare;

  const legalTargets = useMemo(() => {
    const map = new Map<Square, boolean>();
    if (!activeSquare || !interactive) return map;
    const moves = chess.moves({ square: activeSquare, verbose: true });
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, activeSquare, interactive]);

  const orderedRanks = flipped ? [...RANKS].reverse() : RANKS;
  const orderedFiles = flipped ? [...FILES].reverse() : FILES;

  const getSquareFromPoint = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return `${orderedFiles[col]}${orderedRanks[row]}` as Square;
  };

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    sq: Square,
    piece: { color: Color; type: PieceSymbol } | null
  ) => {
    if (!interactive) return;

    // Clicking a highlighted legal destination when a piece is already selected
    if (selectedSquare && legalTargets.has(sq)) {
      e.preventDefault();
      const from = selectedSquare;
      setSelectedSquare(null);
      onMove(from, sq);
      return;
    }

    // Start dragging or selecting player's own piece
    if (piece && piece.color === playerColor && chess.turn() === playerColor) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setSelectedSquare(sq);
      setHoverSquare(sq);
      setDrag({
        from: sq,
        piece,
        clientX: e.clientX,
        clientY: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        isTouch: e.pointerType === 'touch',
      });
      return;
    }

    // Otherwise clear selection
    setSelectedSquare(null);
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    const isDragging = drag.isDragging || dist > 6;
    const over = getSquareFromPoint(e.clientX, e.clientY);
    setHoverSquare(over);
    setDrag({
      ...drag,
      clientX: e.clientX,
      clientY: e.clientY,
      isDragging,
    });
  };

  const handleBoardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const target = getSquareFromPoint(e.clientX, e.clientY);
    const { from, isDragging } = drag;

    setDrag(null);
    setHoverSquare(null);

    if (isDragging && target && target !== from) {
      const moves = chess.moves({ square: from, verbose: true });
      if (moves.some((m) => m.to === target)) {
        setSelectedSquare(null);
        onMove(from, target);
      }
    }
  };

  const handleBoardPointerCancel = () => {
    setDrag(null);
    setHoverSquare(null);
  };

  const dragOffset = useMemo(() => {
    if (!drag || !drag.isDragging || !boardRef.current) return null;
    const rect = boardRef.current.getBoundingClientRect();
    const sqSize = rect.width / 8;
    const touchLift = drag.isTouch ? sqSize * 0.45 : 0;
    return {
      x: drag.clientX - rect.left - sqSize / 2,
      y: drag.clientY - rect.top - sqSize / 2 - touchLift,
      size: sqSize * 1.12,
    };
  }, [drag]);

  return (
    <div className="relative select-none w-full aspect-square rounded-lg p-[5px] sm:p-[7px] bg-[#1B2028] shadow-[0_18px_48px_rgba(0,0,0,0.5)] ring-1 ring-white/10">
      <div
        ref={boardRef}
        className="relative w-full h-full grid grid-cols-8 grid-rows-8 rounded-[4px] overflow-hidden touch-none"
        onPointerMove={handleBoardPointerMove}
        onPointerUp={handleBoardPointerUp}
        onPointerCancel={handleBoardPointerCancel}
      >
        {orderedRanks.map((rank, rowIdx) =>
          orderedFiles.map((file, colIdx) => {
            const sq = `${file}${rank}` as Square;
            const boardRow = RANKS.indexOf(rank);
            const boardCol = FILES.indexOf(file);
            const piece = boardMatrix[boardRow][boardCol];

            const isLight = (boardRow + boardCol) % 2 === 0;
            const isSelected = selectedSquare === sq;
            const isLastFrom = lastMove?.from === sq;
            const isLastTo = lastMove?.to === sq;
            const isChecked = checkedSquare === sq;
            const isTarget = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isHoverDrag =
              drag?.isDragging && hoverSquare === sq && isTarget;
            const isDraggedSource = drag?.isDragging && drag.from === sq;

            const squareBg = isLight ? 'bg-[#DDD3BC]' : 'bg-[#566E64]';
            const coordColor = isLight ? 'text-[#4F625A]' : 'text-[#E3D9C2]/80';

            return (
              <button
                key={sq}
                type="button"
                aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
                onPointerDown={(e) => handleSquarePointerDown(e, sq, piece)}
                className={`relative w-full h-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4A359] ${squareBg} ${
                  interactive && piece?.color === playerColor && chess.turn() === playerColor
                    ? 'cursor-grab active:cursor-grabbing'
                    : isTarget
                      ? 'cursor-pointer'
                      : 'cursor-default'
                }`}
              >
                {/* Last move highlight */}
                {(isLastFrom || isLastTo) && (
                  <span
                    className={`pointer-events-none absolute inset-0 ${
                      isLight ? 'bg-[#D4A359]/38' : 'bg-[#D4A359]/32'
                    }`}
                  />
                )}

                {/* Selected square highlight */}
                {isSelected && (
                  <span className="pointer-events-none absolute inset-0 bg-[#D4A359]/48" />
                )}

                {/* Subtle check highlight on checked king */}
                {isChecked && (
                  <span
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at center, rgba(220,58,58,0.85) 0%, rgba(185,35,35,0.45) 55%, rgba(185,35,35,0) 100%)',
                    }}
                  />
                )}

                {/* Hover ring while dragging */}
                {isHoverDrag && (
                  <span className="pointer-events-none absolute inset-0 ring-[3px] ring-inset ring-[#F6F1E5]/80" />
                )}

                {/* Coordinates (left file & bottom rank only) */}
                {colIdx === 0 && (
                  <span
                    className={`pointer-events-none absolute top-[2px] left-[3px] text-[9px] sm:text-[10px] font-semibold leading-none font-mono ${coordColor}`}
                  >
                    {rank}
                  </span>
                )}
                {rowIdx === 7 && (
                  <span
                    className={`pointer-events-none absolute bottom-[2px] right-[3px] text-[9px] sm:text-[10px] font-semibold leading-none font-mono ${coordColor}`}
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <span
                    className={`pointer-events-none w-[88%] h-[88%] flex items-center justify-center transition-opacity duration-100 ${
                      isDraggedSource ? 'opacity-25' : 'opacity-100'
                    }`}
                  >
                    <ChessPiece color={piece.color} type={piece.type} />
                  </span>
                )}

                {/* Legal move dot / capture ring */}
                {isTarget && !isCaptureTarget && (
                  <span
                    className={`pointer-events-none absolute w-[26%] h-[26%] rounded-full ${
                      isLight ? 'bg-[#1D2428]/26' : 'bg-[#0E1116]/32'
                    }`}
                  />
                )}
                {isTarget && isCaptureTarget && (
                  <span
                    className={`pointer-events-none absolute inset-[6%] rounded-full border-[3.5px] sm:border-[4.5px] ${
                      isLight ? 'border-[#1D2428]/28' : 'border-[#0E1116]/34'
                    }`}
                  />
                )}
              </button>
            );
          })
        )}

        {/* Active dragged piece overlay */}
        {drag?.isDragging && dragOffset && (
          <div
            className="pointer-events-none absolute top-0 left-0 z-20 drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]"
            style={{
              width: dragOffset.size,
              height: dragOffset.size,
              transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
            }}
          >
            <ChessPiece color={drag.piece.color} type={drag.piece.type} />
          </div>
        )}
      </div>
    </div>
  );
};

import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export const STARTPOS_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type PlayerColorChoice = 'w' | 'b' | 'random';
export type PromoPiece = 'q' | 'r' | 'b' | 'n';

export interface HistoryEntry {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  flags: string;
  fen: string;
  isCheck: boolean;
  isCheckmate: boolean;
}

export interface CapturedSummary {
  /** Pieces captured by White (i.e. black pieces taken) */
  byWhite: PieceSymbol[];
  /** Pieces captured by Black (i.e. white pieces taken) */
  byBlack: PieceSymbol[];
  /** Positive means White is ahead in material; negative means Black is ahead */
  advantage: number;
}

export interface GameOutcome {
  winner: Color | 'draw';
  reason: string;
}

export const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const CAPTURE_ORDER: Record<PieceSymbol, number> = {
  q: 0,
  r: 1,
  b: 2,
  n: 3,
  p: 4,
  k: 5,
};

export function getCapturedPieces(moves: HistoryEntry[]): CapturedSummary {
  const byWhite: PieceSymbol[] = [];
  const byBlack: PieceSymbol[] = [];
  let whiteMat = 0;
  let blackMat = 0;

  for (const m of moves) {
    if (m.captured) {
      if (m.color === 'w') {
        byWhite.push(m.captured);
        whiteMat += PIECE_VALUE[m.captured];
      } else {
        byBlack.push(m.captured);
        blackMat += PIECE_VALUE[m.captured];
      }
    }
  }

  byWhite.sort((a, b) => CAPTURE_ORDER[a] - CAPTURE_ORDER[b]);
  byBlack.sort((a, b) => CAPTURE_ORDER[a] - CAPTURE_ORDER[b]);

  return {
    byWhite,
    byBlack,
    advantage: whiteMat - blackMat,
  };
}

export function findCheckedKingSquare(chess: Chess): Square | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (sq && sq.type === 'k' && sq.color === turn) {
        return sq.square;
      }
    }
  }
  return null;
}

export function evaluateOutcome(chess: Chess): GameOutcome | null {
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    const winner: Color = chess.turn() === 'w' ? 'b' : 'w';
    return { winner, reason: 'Checkmate' };
  }
  if (chess.isStalemate()) {
    return { winner: 'draw', reason: 'Stalemate' };
  }
  if (chess.isThreefoldRepetition()) {
    return { winner: 'draw', reason: 'Threefold repetition' };
  }
  if (chess.isInsufficientMaterial()) {
    return { winner: 'draw', reason: 'Insufficient material' };
  }
  if (chess.isDraw()) {
    return { winner: 'draw', reason: 'Fifty-move rule' };
  }
  return { winner: 'draw', reason: 'Draw' };
}

export function getEloLabel(elo: number): string {
  if (elo < 900) return 'Beginner';
  if (elo < 1150) return 'Novice';
  if (elo < 1400) return 'Casual Club';
  if (elo < 1650) return 'Intermediate';
  if (elo < 1900) return 'Club Player';
  if (elo < 2150) return 'Advanced';
  if (elo < 2400) return 'Expert';
  return 'Master';
}

export const QUICK_ELOS = [800, 1200, 1600, 2000, 2400] as const;

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function squareToCoords(
  square: Square,
  flipped: boolean
): { fileIdx: number; rankIdx: number } {
  const file = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rank = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  return flipped
    ? { fileIdx: 7 - file, rankIdx: 7 - rank }
    : { fileIdx: file, rankIdx: rank };
}

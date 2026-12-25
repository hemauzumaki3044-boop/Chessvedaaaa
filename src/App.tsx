import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Square } from 'chess.js';
import {
  Undo2,
  Redo2,
  FlipVertical2,
  Plus,
  Volume2,
  VolumeX,
  WifiOff,
  Loader2,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import { ChessPiece } from './components/ChessPieces';
import { PreMatchModal } from './components/PreMatchModal';
import { LiveEloModal } from './components/LiveEloModal';
import { PromotionModal } from './components/PromotionModal';
import { CapturedStrip } from './components/CapturedStrip';
import { MoveHistory } from './components/MoveHistory';
import { WinProbBar } from './components/WinProbBar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { chessAudio } from './audio/chessAudio';
import { useMaiaEngine } from './hooks/useMaiaEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  STARTPOS_FEN,
  evaluateOutcome,
  findCheckedKingSquare,
  getCapturedPieces,
  getEloLabel,
  QUICK_ELOS,
  type HistoryEntry,
  type PlayerColorChoice,
  type PromoPiece,
} from './game/chessHelpers';

const STORAGE_ELO_KEY = 'maia3_preferred_elo';
const STORAGE_COLOR_KEY = 'maia3_preferred_color';

function loadSavedElo(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_ELO_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= 600 && parsed <= 2600) {
      return Math.round(parsed / 50) * 50;
    }
  } catch {
    // ignore storage failures
  }
  return 1600;
}

function loadSavedColor(): PlayerColorChoice {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLOR_KEY);
    if (raw === 'w' || raw === 'b' || raw === 'random') return raw;
  } catch {
    // ignore storage failures
  }
  return 'w';
}

function playMoveSound(entry: HistoryEntry): void {
  if (entry.isCheckmate || entry.isCheck) {
    chessAudio.playCheck();
  } else if (entry.captured) {
    chessAudio.playCapture();
  } else if (entry.flags.includes('k') || entry.flags.includes('q')) {
    chessAudio.playCastle();
  } else {
    chessAudio.playMove();
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const {
    status: engineStatus,
    progress: engineProgress,
    error: engineError,
    retryLoad,
    predictMove,
    evaluatePosition,
    cancelAll,
  } = useMaiaEngine();

  // Pre-match configuration state
  const [colorChoice, setColorChoice] = useState<PlayerColorChoice>(loadSavedColor);
  const [draftElo, setDraftElo] = useState<number>(loadSavedElo);
  const [setupOpen, setSetupOpen] = useState(true);
  const [matchStarted, setMatchStarted] = useState(false);

  // Active match settings (Elo can be adjusted live anytime during gameplay)
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [lockedElo, setLockedElo] = useState<number>(1600);
  // Default orientation keeps real player at the TOP and engine (Maia-3) at the BOTTOM
  const [flipped, setFlipped] = useState(true);
  const [eloModalOpen, setEloModalOpen] = useState(false);

  // Dynamic container-fit board sizing for split-screen / small PWA windows
  const boardSlotRef = useRef<HTMLDivElement | null>(null);
  const [boardLayout, setBoardLayout] = useState<{ size: number; isDesktop: boolean }>({
    size: 320,
    isDesktop: false,
  });

  useEffect(() => {
    const el = boardSlotRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const isDesktop = window.innerWidth >= 1024;
      const barExtra = isDesktop ? 42 : 0; // 30px vertical bar + 12px gap
      const maxBoard = isDesktop ? 640 : 620;
      const availW = Math.max(0, rect.width - barExtra);
      const availH = Math.max(0, rect.height);
      const nextSize = Math.max(
        140,
        Math.min(maxBoard, Math.floor(Math.min(availW, availH)))
      );
      setBoardLayout((prev) =>
        prev.size === nextSize && prev.isDesktop === isDesktop
          ? prev
          : { size: nextSize, isDesktop }
      );
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Deterministic move history + cursor for rock-solid Undo / Redo / Review
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [cursor, setCursor] = useState(0);

  // AI turn & cancellation state
  const [isAIThinking, setIsAIThinking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiRetryTick, setAiRetryTick] = useState(0);
  const aiRequestIdRef = useRef(0);
  const aiTimeoutRef = useRef<number | null>(null);
  const autoAiAllowedRef = useRef(true);

  // Win probability cache keyed by FEN (stored as White's win probability 0..1)
  const [evalByFen, setEvalByFen] = useState<Record<string, number>>({
    [STARTPOS_FEN]: 0.5,
  });
  const [lastKnownWhiteProb, setLastKnownWhiteProb] = useState<number>(0.5);

  // Pawn promotion modal state
  const [pendingPromo, setPendingPromo] = useState<{
    from: Square;
    to: Square;
  } | null>(null);

  // Sound mute toggle
  const [muted, setMuted] = useState(() => chessAudio.isMuted());

  const aiColor: Color = playerColor === 'w' ? 'b' : 'w';

  const currentFen = cursor === 0 ? STARTPOS_FEN : history[cursor - 1].fen;
  const activeHistory = useMemo(() => history.slice(0, cursor), [history, cursor]);

  const chessInstance = useMemo(() => new Chess(currentFen), [currentFen]);
  const currentTurn: Color = chessInstance.turn();
  const checkedSquare = useMemo(
    () => findCheckedKingSquare(chessInstance),
    [chessInstance]
  );
  const outcome = useMemo(() => evaluateOutcome(chessInstance), [chessInstance]);
  const captured = useMemo(
    () => getCapturedPieces(activeHistory),
    [activeHistory]
  );
  const lastMove =
    cursor > 0
      ? { from: history[cursor - 1].from, to: history[cursor - 1].to }
      : null;

  const cancelPendingAI = useCallback(() => {
    aiRequestIdRef.current += 1;
    if (aiTimeoutRef.current !== null) {
      window.clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }
    cancelAll();
    setIsAIThinking(false);
    setAiError(null);
  }, [cancelAll]);

  // Clean up any timer on unmount
  useEffect(() => {
    return () => {
      if (aiTimeoutRef.current !== null) {
        window.clearTimeout(aiTimeoutRef.current);
      }
    };
  }, []);

  // Persist user preferences
  const handleColorChange = useCallback((c: PlayerColorChoice) => {
    setColorChoice(c);
    try {
      window.localStorage.setItem(STORAGE_COLOR_KEY, c);
    } catch {
      // ignore
    }
  }, []);

  const handleEloChange = useCallback((elo: number) => {
    setDraftElo(elo);
    try {
      window.localStorage.setItem(STORAGE_ELO_KEY, String(elo));
    } catch {
      // ignore
    }
  }, []);

  // Adjust AI Elo live mid-game; if AI is currently thinking, restart with the new Elo
  const handleLiveEloChange = useCallback(
    (elo: number) => {
      const clamped = Math.max(600, Math.min(2600, Math.round(elo / 50) * 50));
      setLockedElo(clamped);
      setDraftElo(clamped);
      try {
        window.localStorage.setItem(STORAGE_ELO_KEY, String(clamped));
      } catch {
        // ignore
      }
      if (isAIThinking) {
        cancelPendingAI();
        autoAiAllowedRef.current = true;
        setAiRetryTick((t) => t + 1);
      }
    },
    [isAIThinking, cancelPendingAI]
  );

  // Apply a validated move to history at the current cursor
  const commitMove = useCallback(
    (
      from: Square,
      to: Square,
      promotion?: PromoPiece,
      options?: { isAI?: boolean }
    ): HistoryEntry | null => {
      const game = new Chess(currentFen);
      let result;
      try {
        result = game.move({ from, to, promotion });
      } catch {
        return null;
      }
      if (!result) return null;

      const entry: HistoryEntry = {
        san: result.san,
        uci: `${result.from}${result.to}${result.promotion ?? ''}`,
        from: result.from,
        to: result.to,
        color: result.color,
        piece: result.piece,
        captured: result.captured,
        promotion: result.promotion,
        flags: result.flags,
        fen: game.fen(),
        isCheck: game.inCheck(),
        isCheckmate: game.isCheckmate(),
      };

      setHistory((prev) => [...prev.slice(0, cursor), entry]);
      setCursor((prev) => prev + 1);

      if (game.isGameOver()) {
        chessAudio.playGameOver();
      } else {
        playMoveSound(entry);
      }

      if (!options?.isAI) {
        autoAiAllowedRef.current = true;
      }

      return entry;
    },
    [currentFen, cursor]
  );

  // Trigger Maia-3 move whenever it is the AI's turn at the live position
  useEffect(() => {
    if (
      !matchStarted ||
      setupOpen ||
      (engineStatus !== 'ready' && engineStatus !== 'fallback') ||
      outcome !== null ||
      currentTurn !== aiColor ||
      cursor !== history.length ||
      isAIThinking ||
      !autoAiAllowedRef.current
    ) {
      return;
    }

    const requestId = ++aiRequestIdRef.current;
    const fenSnapshot = currentFen;
    const eloSnapshot = lockedElo;
    const priorMoves = activeHistory.map((m) => m.uci);
    const startTime = performance.now();

    setIsAIThinking(true);
    setAiError(null);

    predictMove(fenSnapshot, eloSnapshot, priorMoves)
      .then((res) => {
        if (aiRequestIdRef.current !== requestId) return;

        // Save Maia-3's win probability for the current position (converted to White's POV)
        const whiteProb =
          aiColor === 'w' ? res.winProbability : 1 - res.winProbability;
        setEvalByFen((prev) => ({ ...prev, [fenSnapshot]: whiteProb }));
        setLastKnownWhiteProb(whiteProb);

        const uci = res.move;
        const from = uci.slice(0, 2) as Square;
        const to = uci.slice(2, 4) as Square;
        const promo = uci.length > 4 ? (uci[4] as PromoPiece) : undefined;

        const elapsed = performance.now() - startTime;
        const minThinkMs = priorMoves.length === 0 ? 380 : 320;
        const remaining = Math.max(0, minThinkMs - elapsed);

        const applyAiMove = () => {
          if (aiRequestIdRef.current !== requestId) return;
          aiTimeoutRef.current = null;

          const game = new Chess(fenSnapshot);
          let moveObj;
          try {
            moveObj = game.move({ from, to, promotion: promo });
          } catch {
            moveObj = null;
          }

          if (!moveObj) {
            setIsAIThinking(false);
            setAiError('Maia-3 returned an invalid move.');
            return;
          }

          const entry: HistoryEntry = {
            san: moveObj.san,
            uci: `${moveObj.from}${moveObj.to}${moveObj.promotion ?? ''}`,
            from: moveObj.from,
            to: moveObj.to,
            color: moveObj.color,
            piece: moveObj.piece,
            captured: moveObj.captured,
            promotion: moveObj.promotion,
            flags: moveObj.flags,
            fen: game.fen(),
            isCheck: game.inCheck(),
            isCheckmate: game.isCheckmate(),
          };

          setHistory((prev) => [...prev, entry]);
          setCursor((prev) => prev + 1);
          setIsAIThinking(false);

          if (game.isGameOver()) {
            chessAudio.playGameOver();
          } else {
            playMoveSound(entry);
          }
        };

        if (remaining > 16) {
          aiTimeoutRef.current = window.setTimeout(applyAiMove, remaining);
        } else {
          applyAiMove();
        }
      })
      .catch((err) => {
        if (aiRequestIdRef.current !== requestId) return;
        setIsAIThinking(false);
        setAiError(err instanceof Error ? err.message : 'AI move failed.');
      });
  }, [
    matchStarted,
    setupOpen,
    engineStatus,
    outcome,
    currentTurn,
    aiColor,
    cursor,
    history.length,
    isAIThinking,
    currentFen,
    lockedElo,
    activeHistory,
    predictMove,
    aiRetryTick,
  ]);

  // Start a fresh match with locked Elo & resolved color
  const handleStartMatch = useCallback(() => {
    chessAudio.unlock();
    cancelPendingAI();

    const resolvedColor: Color =
      colorChoice === 'random'
        ? Math.random() < 0.5
          ? 'w'
          : 'b'
        : colorChoice;

    setPlayerColor(resolvedColor);
    setLockedElo(draftElo);
    // Keep real player at the TOP and Maia-3 engine at the BOTTOM:
    // White starts on rank 1 (bottom when flipped=false), so flipped=true puts White on top.
    // Black starts on rank 8 (top when flipped=false), so flipped=false puts Black on top.
    setFlipped(resolvedColor === 'w');
    setHistory([]);
    setCursor(0);
    setEvalByFen({ [STARTPOS_FEN]: 0.5 });
    setLastKnownWhiteProb(0.5);
    setPendingPromo(null);
    autoAiAllowedRef.current = true;
    setMatchStarted(true);
    setSetupOpen(false);
  }, [cancelPendingAI, colorChoice, draftElo]);

  // Evaluate uncached positions quietly (e.g. right after an AI move or when browsing history)
  useEffect(() => {
    if (
      !matchStarted ||
      setupOpen ||
      (engineStatus !== 'ready' && engineStatus !== 'fallback') ||
      outcome !== null ||
      isAIThinking ||
      currentFen in evalByFen
    ) {
      return;
    }

    let cancelled = false;
    const fenSnapshot = currentFen;
    const turnAtEval = currentTurn;
    const priorMoves = activeHistory.map((m) => m.uci);

    evaluatePosition(fenSnapshot, lockedElo, priorMoves).then((sideProb) => {
      if (cancelled) return;
      const whiteProb = turnAtEval === 'w' ? sideProb : 1 - sideProb;
      setEvalByFen((prev) => ({ ...prev, [fenSnapshot]: whiteProb }));
      setLastKnownWhiteProb(whiteProb);
    });

    return () => {
      cancelled = true;
    };
  }, [
    matchStarted,
    setupOpen,
    engineStatus,
    outcome,
    isAIThinking,
    currentFen,
    currentTurn,
    lockedElo,
    activeHistory,
    evalByFen,
    evaluatePosition,
  ]);

  const currentWhiteWinProb = evalByFen[currentFen] ?? lastKnownWhiteProb;

  // Handle player move attempt (checks for pawn promotion first)
  const handlePlayerMove = useCallback(
    (from: Square, to: Square) => {
      if (!matchStarted || setupOpen || outcome !== null) return;
      if (currentTurn !== playerColor || isAIThinking) return;

      chessAudio.unlock();

      const legal = chessInstance.moves({ square: from, verbose: true });
      const matching = legal.filter((m) => m.to === to);
      if (matching.length === 0) return;

      const needsPromo = matching.some((m) => Boolean(m.promotion));
      if (needsPromo) {
        setPendingPromo({ from, to });
        return;
      }

      commitMove(from, to);
    },
    [
      matchStarted,
      setupOpen,
      outcome,
      currentTurn,
      playerColor,
      isAIThinking,
      chessInstance,
      commitMove,
    ]
  );

  const handlePromotionSelect = useCallback(
    (piece: PromoPiece) => {
      if (!pendingPromo) return;
      const { from, to } = pendingPromo;
      setPendingPromo(null);
      commitMove(from, to, piece);
    },
    [pendingPromo, commitMove]
  );

  // Smart Reverse / Undo
  const canUndo =
    matchStarted &&
    ((isAIThinking && cursor > 0 && history[cursor - 1]?.color === playerColor) ||
      (!isAIThinking &&
        ((playerColor === 'w' && cursor >= 1) ||
          (playerColor === 'b' && cursor >= 2) ||
          (cursor > 0 && currentTurn !== playerColor && history[cursor - 1]?.color === playerColor))));

  const handleUndo = useCallback(() => {
    if (!matchStarted) return;
    const wasThinking = isAIThinking;
    cancelPendingAI();
    setPendingPromo(null);
    autoAiAllowedRef.current = false;

    if (wasThinking) {
      // Cancel pending AI move and undo player's last move cleanly
      if (cursor > 0 && history[cursor - 1]?.color === playerColor) {
        setCursor((c) => Math.max(0, c - 1));
        chessAudio.playUndo();
      }
      return;
    }

    if (currentTurn === playerColor) {
      // Player's turn: reverse AI's last move + player's last move (2 half-moves)
      if (cursor >= 2) {
        setCursor((c) => c - 2);
        chessAudio.playUndo();
      } else if (cursor === 1 && playerColor === 'w') {
        setCursor(0);
        chessAudio.playUndo();
      }
    } else {
      // Currently AI's turn (e.g. reviewing history or after AI error): undo 1 half-move
      if (cursor > 0) {
        setCursor((c) => c - 1);
        chessAudio.playUndo();
      }
    }
  }, [
    matchStarted,
    isAIThinking,
    cancelPendingAI,
    cursor,
    history,
    playerColor,
    currentTurn,
  ]);

  // Redo forward cleanly
  const canRedo = matchStarted && !isAIThinking && cursor < history.length;

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    cancelPendingAI();
    setPendingPromo(null);

    let nextCursor: number;
    if (currentTurn === playerColor && cursor + 2 <= history.length) {
      // Step forward a full ply pair to keep it on the player's turn
      nextCursor = cursor + 2;
      autoAiAllowedRef.current = false;
    } else {
      nextCursor = cursor + 1;
      autoAiAllowedRef.current = nextCursor === history.length;
    }

    setCursor(nextCursor);
    const landed = history[nextCursor - 1];
    if (landed) {
      if (landed.isCheckmate) {
        chessAudio.playGameOver();
      } else {
        playMoveSound(landed);
      }
    }
  }, [canRedo, cancelPendingAI, currentTurn, playerColor, cursor, history]);

  // Jump to any move clicked in Move History
  const handleSelectPly = useCallback(
    (ply: number) => {
      cancelPendingAI();
      setPendingPromo(null);
      autoAiAllowedRef.current = false;
      const clamped = Math.max(0, Math.min(history.length, ply));
      setCursor(clamped);
      if (clamped > 0) {
        playMoveSound(history[clamped - 1]);
      } else {
        chessAudio.playUndo();
      }
    },
    [cancelPendingAI, history]
  );

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    chessAudio.setMuted(next);
  }, [muted]);

  const handleRetryAiMove = useCallback(() => {
    setAiError(null);
    autoAiAllowedRef.current = true;
    setIsAIThinking(false);
    setAiRetryTick((t) => t + 1);
  }, []);

  // Keyboard shortcuts for desktop comfort
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (setupOpen || pendingPromo) return;
      if (e.key === 'f' || e.key === 'F') {
        setFlipped((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === 'ArrowLeft') {
        handleUndo();
      } else if (e.key === 'ArrowRight') {
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupOpen, pendingPromo, handleUndo, handleRedo]);

  const canInteractBoard =
    matchStarted &&
    !setupOpen &&
    !outcome &&
    !isAIThinking &&
    currentTurn === playerColor;

  // Determine captured pieces displayed on top (AI's side) vs bottom (Player's side)
  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';

  const getSideCaptured = (side: Color) => {
    if (side === 'w') {
      return {
        takenPieceColor: 'b' as Color,
        pieces: captured.byWhite,
        adv: captured.advantage > 0 ? captured.advantage : 0,
      };
    }
    return {
      takenPieceColor: 'w' as Color,
      pieces: captured.byBlack,
      adv: captured.advantage < 0 ? Math.abs(captured.advantage) : 0,
    };
  };

  const topCaptured = getSideCaptured(topColor);
  const bottomCaptured = getSideCaptured(bottomColor);

  const renderSideLabel = (side: Color) => {
    const isPlayer = side === playerColor;
    return (
      <div className="flex items-center justify-between gap-2 px-0.5 min-h-[24px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-4 h-4 shrink-0">
            <ChessPiece color={side} type="k" />
          </span>
          <span className="text-xs font-medium text-[#D6DAE1] truncate">
            {isPlayer ? 'You' : 'Maia-3'}
          </span>
          {!isPlayer && (
            <>
              <span aria-hidden="true" className="text-[#4B5565] text-xs">
                ·
              </span>
              <span className="text-xs font-mono tabular-nums text-[#9AA3B2] shrink-0">
                {lockedElo}
              </span>
            </>
          )}
          {!isPlayer && isAIThinking && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#D4A359] shrink-0">
              <Loader2 className="w-3 h-3 animate-spin" />
              Thinking
            </span>
          )}
        </div>
        <CapturedStrip
          pieceColor={side === topColor ? topCaptured.takenPieceColor : bottomCaptured.takenPieceColor}
          pieces={side === topColor ? topCaptured.pieces : bottomCaptured.pieces}
          advantage={side === topColor ? topCaptured.adv : bottomCaptured.adv}
        />
      </div>
    );
  };

  // Turn / Outcome human-readable status
  const statusText = useMemo(() => {
    if (!matchStarted) return 'Ready';
    if (outcome) {
      if (outcome.winner === 'draw') return `Draw · ${outcome.reason}`;
      return outcome.winner === playerColor
        ? `You won · ${outcome.reason}`
        : `Maia-3 won · ${outcome.reason}`;
    }
    if (isAIThinking) return 'Maia-3 thinking';
    if (currentTurn === playerColor) {
      return checkedSquare ? 'Your turn · Check' : 'Your turn';
    }
    return cursor < history.length ? 'Reviewing move' : "Maia-3's turn";
  }, [
    matchStarted,
    outcome,
    playerColor,
    isAIThinking,
    currentTurn,
    checkedSquare,
    cursor,
    history.length,
  ]);

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0E1116] text-[#EDEAE2] overflow-hidden pt-safe pb-safe">
      {/* Compact Top Bar */}
      <header className="shrink-0 h-[52px] px-3 sm:px-6 border-b border-white/8 flex items-center justify-between gap-3 bg-[#11151C]/90 backdrop-blur-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="text-base sm:text-lg font-semibold tracking-tight text-[#EDEAE2] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Maia-3 Chess
          </span>
          {matchStarted && (
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#9AA3B2] whitespace-nowrap">
              <span aria-hidden="true" className="text-[#4B5565]">
                ·
              </span>
              <button
                type="button"
                onClick={() => setEloModalOpen(true)}
                aria-label="Change AI strength"
                className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[#D4A359] hover:text-[#F1D09B] font-medium transition-colors rounded-md px-1.5 py-1 hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
              >
                <SlidersHorizontal className="w-3 h-3" />
                {lockedElo} Elo
              </button>
              <span aria-hidden="true" className="text-[#4B5565]">
                ·
              </span>
              <span className="truncate">{statusText}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {matchStarted && (
            <button
              type="button"
              onClick={() => setEloModalOpen(true)}
              aria-label="Change AI strength"
              className="sm:hidden min-h-[38px] inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#D4A359] hover:text-[#F1D09B] font-medium px-2 rounded-lg bg-[#181E27] border border-white/8 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              <SlidersHorizontal className="w-3 h-3" />
              {lockedElo}
            </button>
          )}
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/6 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            {muted ? (
              <VolumeX className="w-[18px] h-[18px]" />
            ) : (
              <Volume2 className="w-[18px] h-[18px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="min-h-[40px] px-3 sm:px-3.5 flex items-center gap-1.5 rounded-lg bg-[#1D2430] hover:bg-[#273040] border border-white/10 text-xs font-medium text-[#EDEAE2] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <Plus className="w-3.5 h-3.5 text-[#D4A359]" />
            <span>New</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Arena */}
      <main className="flex-1 min-h-0 min-w-0 flex flex-col lg:flex-row lg:items-center lg:justify-center lg:gap-8 lg:px-6 lg:py-4 overflow-hidden">
        {/* Chessboard Column — shrinks cleanly in split-screen & small floating windows */}
        <section className="flex-1 min-h-0 min-w-0 w-full flex flex-col items-center px-2.5 py-1.5 sm:px-5 lg:w-auto lg:p-0 overflow-hidden">
          {/* Top compact status + mobile win-prob + top player label */}
          <div
            className="shrink-0 w-full flex flex-col gap-1 pb-1"
            style={{
              maxWidth: boardLayout.size + (boardLayout.isDesktop ? 42 : 0),
            }}
          >
            <div className="sm:hidden flex items-center justify-between text-xs text-[#9AA3B2] px-0.5 leading-tight">
              <span
                className={`font-medium truncate ${
                  outcome
                    ? 'text-[#F1D09B]'
                    : checkedSquare && currentTurn === playerColor
                      ? 'text-[#F29C9C]'
                      : 'text-[#C8CDD5]'
                }`}
              >
                {statusText}
              </span>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#D4A359] shrink-0">
                  <WifiOff className="w-3 h-3" />
                  Offline
                </span>
              )}
            </div>

            <div className="lg:hidden">
              <WinProbBar
                whiteWinProb={currentWhiteWinProb}
                playerColor={playerColor}
                flipped={flipped}
                outcome={outcome}
                orientation="horizontal"
              />
            </div>

            <div className="lg:pl-[42px]">
              {renderSideLabel(topColor)}
            </div>
          </div>

          {/* Dedicated square measurement slot for zero-clipping board fit */}
          <div
            ref={boardSlotRef}
            className="flex-1 min-h-0 min-w-0 w-full flex items-center justify-center overflow-hidden"
          >
            <div
              className="flex items-stretch gap-3 shrink-0"
              style={{
                width: boardLayout.size + (boardLayout.isDesktop ? 42 : 0),
                height: boardLayout.size,
              }}
            >
              {/* Desktop Vertical Win Probability Bar */}
              <div className="hidden lg:block self-stretch">
                <WinProbBar
                  whiteWinProb={currentWhiteWinProb}
                  playerColor={playerColor}
                  flipped={flipped}
                  outcome={outcome}
                  orientation="vertical"
                />
              </div>

              <div
                className="relative shrink-0"
                style={{ width: boardLayout.size, height: boardLayout.size }}
              >
                <ChessBoard
                  fen={currentFen}
                  playerColor={playerColor}
                  flipped={flipped}
                  interactive={canInteractBoard}
                  lastMove={lastMove}
                  checkedSquare={checkedSquare}
                  onMove={handlePlayerMove}
                />

                {/* Inline AI error banner without blocking the board */}
                {aiError && (
                  <div className="absolute inset-x-3 bottom-3 z-10 flex items-center justify-between gap-2 rounded-lg bg-[#2A181A]/95 border border-[#D64545]/40 px-3 py-2 text-xs text-[#F2B8B8] shadow-lg">
                    <span className="truncate">{aiError}</span>
                    <button
                      type="button"
                      onClick={handleRetryAiMove}
                      className="flex items-center gap-1 font-medium text-[#EDEAE2] hover:text-[#D4A359] whitespace-nowrap shrink-0"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom player label (engine Maia-3 by default) */}
          <div
            className="shrink-0 w-full pt-1 lg:pl-[42px]"
            style={{
              maxWidth: boardLayout.size + (boardLayout.isDesktop ? 42 : 0),
            }}
          >
            {renderSideLabel(bottomColor)}
          </div>
        </section>

        {/* Desktop Right Studio Panel */}
        <aside className="hidden lg:flex flex-col w-[320px] xl:w-[340px] h-full max-h-[680px] min-h-0 rounded-2xl bg-[#141921] ring-1 ring-white/8 p-5 shrink-0">
          {/* Live Opponent Info & Mid-Game Elo Control */}
          <div className="pb-4 border-b border-white/8">
            <div className="flex items-baseline justify-between gap-2">
              <h1
                className="text-xl font-semibold text-[#EDEAE2]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Maia-3
              </h1>
              <span className="font-mono text-sm font-medium tabular-nums text-[#D4A359]">
                {lockedElo} Elo
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-[#9AA3B2]">
              <span>{getEloLabel(lockedElo)}</span>
              <span aria-hidden="true" className="text-[#4B5565]">
                ·
              </span>
              <span>Playing {playerColor === 'w' ? 'White' : 'Black'}</span>
              {engineStatus === 'fallback' && (
                <>
                  <span aria-hidden="true" className="text-[#4B5565]">
                    ·
                  </span>
                  <span className="text-[#D4A359]">Fallback AI</span>
                </>
              )}
              {!isOnline && (
                <>
                  <span aria-hidden="true" className="text-[#4B5565]">
                    ·
                  </span>
                  <span className="text-[#D4A359]">Offline</span>
                </>
              )}
            </div>

            {/* Inline Live Strength Adjustment */}
            <div className="mt-3.5">
              <input
                type="range"
                min={600}
                max={2600}
                step={50}
                value={lockedElo}
                aria-label="Adjust AI Elo during game"
                onChange={(e) => handleLiveEloChange(Number(e.target.value))}
                className="elo-slider"
              />
              <div className="mt-2.5 grid grid-cols-5 gap-1">
                {QUICK_ELOS.map((preset) => {
                  const active = lockedElo === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleLiveEloChange(preset)}
                      className={`min-h-[30px] rounded-md text-[11px] font-mono tabular-nums border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359] ${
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
            </div>
          </div>

          {/* Match Status / Outcome Banner */}
          <div className="py-3.5 border-b border-white/8 flex items-center justify-between gap-2">
            <div
              className={`text-sm font-medium ${
                outcome
                  ? 'text-[#F1D09B]'
                  : checkedSquare && currentTurn === playerColor
                    ? 'text-[#F29C9C]'
                    : 'text-[#EDEAE2]'
              }`}
            >
              {statusText}
            </div>
            {engineStatus === 'loading' && (
              <span className="text-xs font-mono tabular-nums text-[#9AA3B2]">
                {Math.round(engineProgress * 100)}%
              </span>
            )}
          </div>

          {/* Tabular Move History */}
          <div className="flex-1 min-h-0 py-3 flex flex-col">
            <div className="text-[11px] font-medium text-[#6F7989] mb-2">
              Move history
            </div>
            <MoveHistory
              history={history}
              cursor={cursor}
              variant="panel"
              onSelectPly={handleSelectPly}
            />
          </div>

          {/* Desktop Control Actions */}
          <div className="pt-4 border-t border-white/8 space-y-2">
            {outcome && (
              <button
                type="button"
                onClick={handleStartMatch}
                className="w-full min-h-[44px] rounded-xl bg-[#D4A359] hover:bg-[#DFB26C] text-[#0E1116] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Play Again
              </button>
            )}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#1D2430] hover:bg-[#273040] disabled:opacity-35 disabled:hover:bg-[#1D2430] border border-white/8 text-xs font-medium text-[#EDEAE2] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
              >
                <Undo2 className="w-4 h-4 text-[#D4A359]" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo}
                className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#1D2430] hover:bg-[#273040] disabled:opacity-35 disabled:hover:bg-[#1D2430] border border-white/8 text-xs font-medium text-[#EDEAE2] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
              >
                <Redo2 className="w-4 h-4" />
                Redo
              </button>
              <button
                type="button"
                onClick={() => setFlipped((prev) => !prev)}
                className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#1D2430] hover:bg-[#273040] border border-white/8 text-xs font-medium text-[#EDEAE2] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
              >
                <FlipVertical2 className="w-4 h-4" />
                Flip
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="w-full min-h-[40px] rounded-xl text-xs font-medium text-[#9AA3B2] hover:text-[#EDEAE2] hover:bg-white/5 transition-colors whitespace-nowrap"
            >
              Change Color or Rating
            </button>
          </div>
        </aside>
      </main>

      {/* Mobile Bottom Dock: History Strip + Prominent Undo / Redo / Flip */}
      <footer className="lg:hidden shrink-0 border-t border-white/8 bg-[#11151C]/95 backdrop-blur-sm px-2.5 pt-1.5 pb-2">
        <MoveHistory
          history={history}
          cursor={cursor}
          variant="strip"
          onSelectPly={handleSelectPly}
        />

        <div className="mt-1.5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo last turn"
            className="min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#1F2734] hover:bg-[#2A3445] active:scale-[0.98] disabled:opacity-35 disabled:active:scale-100 border border-[#D4A359]/35 disabled:border-white/8 text-xs font-semibold text-[#EDEAE2] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <Undo2 className="w-[18px] h-[18px] text-[#D4A359]" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo move"
            className="min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#181E27] hover:bg-[#222A37] active:scale-[0.98] disabled:opacity-35 disabled:active:scale-100 border border-white/8 text-xs font-medium text-[#EDEAE2] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
          >
            <Redo2 className="w-[18px] h-[18px]" />
            <span>Redo</span>
          </button>
          {outcome ? (
            <button
              type="button"
              onClick={handleStartMatch}
              className="min-h-[46px] flex items-center justify-center gap-1.5 rounded-xl bg-[#D4A359] text-[#0E1116] text-xs font-semibold active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <span>Rematch</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setFlipped((prev) => !prev)}
              aria-label="Flip board"
              className="min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#181E27] hover:bg-[#222A37] active:scale-[0.98] border border-white/8 text-xs font-medium text-[#EDEAE2] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A359]"
            >
              <FlipVertical2 className="w-[18px] h-[18px]" />
              <span>Flip</span>
            </button>
          )}
        </div>
      </footer>

      {/* Pre-Match Setup Modal */}
      <PreMatchModal
        open={setupOpen}
        canClose={matchStarted}
        colorChoice={colorChoice}
        selectedElo={draftElo}
        engineStatus={engineStatus}
        engineProgress={engineProgress}
        engineError={engineError}
        onColorChange={handleColorChange}
        onEloChange={handleEloChange}
        onStart={handleStartMatch}
        onClose={() => setSetupOpen(false)}
        onRetryEngine={retryLoad}
      />

      {/* Live Mid-Game Elo Strength Sheet / Modal */}
      <LiveEloModal
        open={eloModalOpen}
        elo={lockedElo}
        onChange={handleLiveEloChange}
        onClose={() => setEloModalOpen(false)}
      />

      {/* Pawn Promotion Picker Modal */}
      <PromotionModal
        open={pendingPromo !== null}
        color={playerColor}
        onSelect={handlePromotionSelect}
        onCancel={() => setPendingPromo(null)}
      />
    </div>
  );
}

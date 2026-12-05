import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  BookOpen,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  FlipVertical2,
  FolderOpen,
  GraduationCap,
  Search,
  Swords,
  Zap,
} from 'lucide-react';
import type { AnalyzedMove, ChessComGame, EvalScore, PieceColor } from './types/chess';
import { WEAKNESS_PROFILES, type WeaknessCategory } from './data/weaknessPuzzles';
import { CARO_KANN_LINES } from './data/caroKannLines';
import { fetchChessComGames, SAMPLE_GAMES } from './services/chessComApi';
import {
  analyzeGameWithStockfish,
  computeGameSummary,
  cpToWhiteWinPct,
  parsePgnMoves,
  stockfishClient,
} from './services/stockfishEngine';
import { createMistakeQuiz } from './services/sparringCoach';
import { type BoardArrow, ChessBoard } from './components/ChessBoard';
import { EvalBar } from './components/EvalBar';
import {
  CoachPanel,
  type LinePreviewState,
  type PuzzleDrillState,
  type RetryState,
} from './components/CoachPanel';
import {
  BOT_LEVELS,
  type BotLevel,
  PlayCoachPanel,
  type SparringQuizProgress,
} from './components/PlayCoachPanel';
import { CaroKannPanel, type CaroKannQuizState } from './components/CaroKannPanel';
import { GamePickerModal } from './components/GamePickerModal';

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

function computeMaterialDiff(fen: string): number {
  const chess = new Chess(fen);
  let diff = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      const val = PIECE_VALUES[sq.type] ?? 0;
      diff += sq.color === 'w' ? val : -val;
    }
  }
  return diff;
}

function replayUciSteps(startFen: string, uciMoves: string[], count: number) {
  const chess = new Chess(startFen);
  let lastMove: { from: string; to: string } | null = null;
  for (let i = 0; i < Math.min(count, uciMoves.length); i++) {
    const uci = uciMoves[i];
    if (!uci || uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      if (!m) break;
      lastMove = { from: m.from, to: m.to };
    } catch {
      break;
    }
  }
  return { fen: chess.fen(), lastMove };
}

function replaySanSteps(sanMoves: string[], count: number) {
  const chess = new Chess();
  let lastMove: { from: string; to: string; color: PieceColor } | null = null;
  for (let i = 0; i < Math.min(count, sanMoves.length); i++) {
    try {
      const m = chess.move(sanMoves[i]);
      if (!m) break;
      lastMove = { from: m.from, to: m.to, color: m.color };
    } catch {
      break;
    }
  }
  return { fen: chess.fen(), lastMove };
}

function getGameOverMessage(chess: Chess): string | null {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'Black' : 'White';
    return `Checkmate! ${winner} wins the game.`;
  }
  if (chess.isStalemate()) return 'Draw by stalemate.';
  if (chess.isThreefoldRepetition()) return 'Draw by threefold repetition.';
  if (chess.isInsufficientMaterial()) return 'Draw by insufficient material.';
  if (chess.isDraw()) return 'Game drawn.';
  return null;
}

const INITIAL_RETRY: RetryState = {
  active: false,
  targetPly: 0,
  status: 'prompt',
  lastAttemptSan: null,
  showHint: false,
};

const INITIAL_PUZZLE_DRILL: PuzzleDrillState = {
  active: false,
  weaknessId: 'hanging_piece',
  puzzleIndex: 0,
  status: 'prompt',
  lastAttemptSan: null,
  showHint: false,
  solvedIds: [],
};

const INITIAL_CK_QUIZ: CaroKannQuizState = {
  active: false,
  expectedIndex: 1,
  status: 'prompt',
  lastAttemptSan: null,
  showHint: false,
  completedLineIds: [],
};

export function App() {
  const [appMode, setAppMode] = useState<'review' | 'play' | 'carokann'>('review');

  // --- REVIEW MODE STATE ---
  const [usernameInput, setUsernameInput] = useState('');
  const [loadedUsername, setLoadedUsername] = useState('');
  const [chessComGames, setChessComGames] = useState<ChessComGame[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'chesscom' | 'pgn'>('chesscom');

  const [activeGame, setActiveGame] = useState<ChessComGame>(SAMPLE_GAMES[0]);
  const [orientation, setOrientation] = useState<PieceColor>(SAMPLE_GAMES[0].userColor ?? 'w');
  const [analysisDepth, setAnalysisDepth] = useState<number>(12);

  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [currentPly, setCurrentPly] = useState(0);
  const [retryState, setRetryState] = useState<RetryState>(INITIAL_RETRY);
  const [linePreview, setLinePreview] = useState<LinePreviewState | null>(null);
  const [puzzleDrill, setPuzzleDrill] = useState<PuzzleDrillState>(INITIAL_PUZZLE_DRILL);

  const abortRef = useRef<AbortController | null>(null);

  // --- PLAY VS COACH STATE ---
  const [playUserColor, setPlayUserColor] = useState<PieceColor>('w');
  const [botLevel, setBotLevel] = useState<BotLevel>(BOT_LEVELS[1]); // Club ~1400
  const [playFen, setPlayFen] = useState<string>(new Chess().fen());
  const [playHistory, setPlayHistory] = useState<string[]>([]);
  const [playFenStack, setPlayFenStack] = useState<string[]>([new Chess().fen()]);
  const [playLastMove, setPlayLastMove] = useState<{ from: string; to: string } | null>(null);
  const [playEval, setPlayEval] = useState<EvalScore | null>({ cp: 15, mate: null, whiteWinPct: 51 });
  const [playThinking, setPlayThinking] = useState(false);
  const [playStatus, setPlayStatus] = useState('Your turn! Make a move on the board.');
  const [playGameOver, setPlayGameOver] = useState<string | null>(null);
  const [mistakesCaught, setMistakesCaught] = useState(0);
  const [quizProgress, setQuizProgress] = useState<SparringQuizProgress | null>(null);
  const playSessionRef = useRef(0);

  // --- CARO-KANN TRAINER STATE ---
  const [ckLineId, setCkLineId] = useState<string>(CARO_KANN_LINES[0].id);
  const [ckStepIndex, setCkStepIndex] = useState<number>(0);
  const [ckQuiz, setCkQuiz] = useState<CaroKannQuizState>(INITIAL_CK_QUIZ);

  const selectedCkLine = useMemo(
    () => CARO_KANN_LINES.find((l) => l.id === ckLineId) ?? CARO_KANN_LINES[0],
    [ckLineId]
  );

  const ckSanList = useMemo(() => selectedCkLine.steps.map((s) => s.san), [selectedCkLine]);

  const ckBoardState = useMemo(() => {
    const count = ckQuiz.active ? ckQuiz.expectedIndex : ckStepIndex;
    return replaySanSteps(ckSanList, count);
  }, [ckSanList, ckQuiz.active, ckQuiz.expectedIndex, ckStepIndex]);

  const ckExpectedMoveDetails = useMemo(() => {
    if (!ckQuiz.active || ckQuiz.expectedIndex >= ckSanList.length) return null;
    const chess = new Chess(ckBoardState.fen);
    try {
      const m = chess.move(ckSanList[ckQuiz.expectedIndex]);
      return m ? { from: m.from, to: m.to, san: m.san } : null;
    } catch {
      return null;
    }
  }, [ckQuiz.active, ckQuiz.expectedIndex, ckSanList, ckBoardState.fen]);

  const parsedGame = useMemo(() => {
    try {
      return parsePgnMoves(activeGame.pgn);
    } catch {
      return parsePgnMoves(SAMPLE_GAMES[0].pgn);
    }
  }, [activeGame.pgn]);

  const summary = useMemo(() => computeGameSummary(analyzedMoves), [analyzedMoves]);

  // Run Stockfish 19 analysis in Review mode whenever activeGame or depth changes
  useEffect(() => {
    if (appMode !== 'review') {
      abortRef.current?.abort();
      setIsAnalyzing(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setAnalyzedMoves([]);
    setCurrentPly(0);
    setRetryState(INITIAL_RETRY);
    setLinePreview(null);
    setPuzzleDrill((prev) => ({ ...prev, active: false }));
    setOrientation(activeGame.userColor ?? 'w');
    setIsAnalyzing(true);
    setProgress({ completed: 0, total: parsedGame.fens.length });

    analyzeGameWithStockfish(parsedGame, {
      depth: analysisDepth,
      signal: controller.signal,
      onProgress: (completed, total, soFar) => {
        setProgress({ completed, total });
        setAnalyzedMoves(soFar);
      },
    })
      .then((allMoves) => {
        if (!controller.signal.aborted) {
          setAnalyzedMoves(allMoves);
          setIsAnalyzing(false);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Stockfish analysis error:', err);
        setIsAnalyzing(false);
      });

    return () => {
      controller.abort();
    };
  }, [appMode, activeGame, parsedGame, analysisDepth]);

  // --- PLAY VS COACH LOGIC ---
  const triggerBotReply = useCallback(
    async (fenForBot: string, sessionId: number, level: BotLevel) => {
      const check = new Chess(fenForBot);
      const over = getGameOverMessage(check);
      if (over) {
        setPlayGameOver(over);
        setPlayThinking(false);
        return;
      }

      setPlayThinking(true);
      setPlayStatus(`Coach (${level.label}) is thinking…`);

      try {
        const botUci = await stockfishClient.getBotMove(fenForBot, level.skillLevel, level.depth);
        if (playSessionRef.current !== sessionId) return;
        if (!botUci || botUci.length < 4) {
          setPlayThinking(false);
          return;
        }

        const nextChess = new Chess(fenForBot);
        const moved = nextChess.move({
          from: botUci.slice(0, 2) as Square,
          to: botUci.slice(2, 4) as Square,
          promotion: botUci.length === 5 ? botUci[4] : 'q',
        });

        if (!moved) {
          setPlayThinking(false);
          return;
        }

        const nextFen = nextChess.fen();
        setPlayFen(nextFen);
        setPlayHistory((prev) => [...prev, moved.san]);
        setPlayFenStack((prev) => [...prev, nextFen]);
        setPlayLastMove({ from: moved.from, to: moved.to });

        const afterOver = getGameOverMessage(nextChess);
        if (afterOver) {
          setPlayGameOver(afterOver);
        } else {
          setPlayStatus(`Coach played ${moved.san}. Your turn!`);
        }

        const ev = await stockfishClient.evaluateFen(nextFen, 8);
        if (playSessionRef.current === sessionId) {
          setPlayEval({
            cp: ev.cp,
            mate: ev.mate,
            whiteWinPct: cpToWhiteWinPct(ev.cp, ev.mate),
          });
        }
      } catch (err) {
        console.error('Bot move error:', err);
      } finally {
        if (playSessionRef.current === sessionId) {
          setPlayThinking(false);
        }
      }
    },
    []
  );

  const startNewPlayGame = useCallback(
    (color: PieceColor = playUserColor, level: BotLevel = botLevel) => {
      playSessionRef.current += 1;
      const sessionId = playSessionRef.current;
      stockfishClient.stop();

      const fresh = new Chess();
      const startFen = fresh.fen();
      setPlayUserColor(color);
      setOrientation(color);
      setPlayFen(startFen);
      setPlayHistory([]);
      setPlayFenStack([startFen]);
      setPlayLastMove(null);
      setPlayEval({ cp: 15, mate: null, whiteWinPct: 51 });
      setPlayGameOver(null);
      setMistakesCaught(0);
      setQuizProgress(null);

      if (color === 'b') {
        setPlayStatus('Coach is playing White’s opening move…');
        triggerBotReply(startFen, sessionId, level);
      } else {
        setPlayThinking(false);
        setPlayStatus('Your turn! Play any opening move on the board.');
      }
    },
    [playUserColor, botLevel, triggerBotReply]
  );

  const handlePlayUserMove = async (from: string, to: string) => {
    if (playThinking || playGameOver || quizProgress) return;
    const fenBefore = playFen;
    const chess = new Chess(fenBefore);
    if (chess.turn() !== playUserColor) return;

    let moved;
    try {
      moved = chess.move({ from: from as Square, to: to as Square, promotion: 'q' });
    } catch {
      return;
    }
    if (!moved) return;

    const fenAfter = chess.fen();
    const playedUci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    const moveNumber = Math.floor(playHistory.length / 2) + 1;
    const sessionId = playSessionRef.current;

    setPlayFen(fenAfter);
    setPlayLastMove({ from: moved.from, to: moved.to });
    setPlayThinking(true);
    setPlayStatus(`Checking ${moved.san}…`);

    try {
      const multiPvBefore = await stockfishClient.evaluateMultiPv(fenBefore, 10, 3);
      if (playSessionRef.current !== sessionId) return;

      const afterChess = new Chess(fenAfter);
      const evalAfterRaw = afterChess.isCheckmate()
        ? {
            cp: (afterChess.turn() === 'w' ? -1 : 1) * 10000,
            mate: 0,
            bestMoveUci: '',
            pvUci: [],
          }
        : afterChess.isDraw()
          ? { cp: 0, mate: null, bestMoveUci: '', pvUci: [] }
          : await stockfishClient.evaluateFen(fenAfter, 10);

      if (playSessionRef.current !== sessionId) return;

      const quiz = createMistakeQuiz({
        fenBefore,
        fenAfterMistake: fenAfter,
        playedSan: moved.san,
        playedUci,
        userColor: playUserColor,
        moveNumber,
        multiPvBefore,
        evalAfterRaw,
      });

      if (quiz) {
        setPlayFen(fenBefore);
        setPlayLastMove(null);
        setPlayEval(quiz.evalBefore);
        setPlayThinking(false);
        setMistakesCaught((c) => c + 1);
        setQuizProgress({
          quiz,
          selectedWhyId: null,
          whySolved: false,
          selectedMoveId: null,
          moveSolved: false,
        });
        return;
      }

      setPlayHistory((prev) => [...prev, moved.san]);
      setPlayFenStack((prev) => [...prev, fenAfter]);
      setPlayEval({
        cp: evalAfterRaw.cp,
        mate: evalAfterRaw.mate,
        whiteWinPct: cpToWhiteWinPct(evalAfterRaw.cp, evalAfterRaw.mate),
      });

      const over = getGameOverMessage(afterChess);
      if (over) {
        setPlayGameOver(over);
        setPlayThinking(false);
        return;
      }

      await triggerBotReply(fenAfter, sessionId, botLevel);
    } catch (err) {
      console.error('Sparring check error:', err);
      if (playSessionRef.current === sessionId) {
        setPlayThinking(false);
        setPlayStatus('Your turn!');
      }
    }
  };

  const commitSparringMoveAndContinue = async (uci: string) => {
    if (!quizProgress) return;
    const { fenBefore } = quizProgress.quiz;
    const chess = new Chess(fenBefore);
    let moved;
    try {
      moved = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? uci[4] : 'q',
      });
    } catch {
      return;
    }
    if (!moved) return;

    const nextFen = chess.fen();
    const sessionId = playSessionRef.current;
    setQuizProgress(null);
    setPlayFen(nextFen);
    setPlayHistory((prev) => [...prev, moved.san]);
    setPlayFenStack((prev) => [...prev, nextFen]);
    setPlayLastMove({ from: moved.from, to: moved.to });

    await triggerBotReply(nextFen, sessionId, botLevel);
  };

  const handlePlayUndo = () => {
    if (playThinking || quizProgress || playFenStack.length <= 1) return;
    const stepsBack = playFenStack.length >= 3 ? 2 : 1;
    const nextStack = playFenStack.slice(0, playFenStack.length - stepsBack);
    const nextHistory = playHistory.slice(0, playHistory.length - stepsBack);
    setPlayFenStack(nextStack);
    setPlayHistory(nextHistory);
    setPlayFen(nextStack[nextStack.length - 1]);
    setPlayLastMove(null);
    setPlayGameOver(null);
    setPlayStatus('Took back the last turn. Your move!');
  };

  // --- CARO-KANN QUIZ HANDLER ---
  const handleCkQuizMove = (from: string, to: string) => {
    if (!ckQuiz.active || ckQuiz.status === 'complete' || !ckExpectedMoveDetails) return;
    const sim = new Chess(ckBoardState.fen);
    let moved;
    try {
      moved = sim.move({ from: from as Square, to: to as Square, promotion: 'q' });
    } catch {
      return;
    }
    if (!moved) return;

    if (moved.from === ckExpectedMoveDetails.from && moved.to === ckExpectedMoveDetails.to) {
      // Advance past Black's move AND auto-play White's next move (if any)
      const nextBlackIndex = ckQuiz.expectedIndex + 2;
      if (nextBlackIndex >= selectedCkLine.steps.length) {
        setCkQuiz((prev) => ({
          ...prev,
          expectedIndex: selectedCkLine.steps.length,
          status: 'complete',
          lastAttemptSan: moved.san,
          showHint: false,
          completedLineIds: prev.completedLineIds.includes(selectedCkLine.id)
            ? prev.completedLineIds
            : [...prev.completedLineIds, selectedCkLine.id],
        }));
      } else {
        setCkQuiz((prev) => ({
          ...prev,
          expectedIndex: nextBlackIndex,
          status: 'prompt',
          lastAttemptSan: moved.san,
          showHint: false,
        }));
      }
    } else {
      setCkQuiz((prev) => ({
        ...prev,
        status: 'wrong',
        lastAttemptSan: moved.san,
      }));
    }
  };

  // --- REVIEW MODE HANDLERS ---
  const handleSearchUsername = useCallback(async (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    setAppMode('review');
    setUsernameInput(clean);
    setLoadedUsername(clean);
    setGamesLoading(true);
    setGamesError(null);
    setModalTab('chesscom');
    setModalOpen(true);

    try {
      const { games } = await fetchChessComGames(clean, 40);
      setChessComGames(games);
    } catch (err) {
      setChessComGames([]);
      setGamesError(err instanceof Error ? err.message : 'Failed to fetch Chess.com games.');
    } finally {
      setGamesLoading(false);
    }
  }, []);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearchUsername(usernameInput);
  };

  const handleSelectPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(parsedGame.moves.length, ply));
      setCurrentPly(clamped);
      setRetryState(INITIAL_RETRY);
      setLinePreview(null);
      setPuzzleDrill((prev) => ({ ...prev, active: false }));
    },
    [parsedGame.moves.length]
  );

  const criticalPlies = useMemo(() => {
    const filtered = analyzedMoves.filter(
      (m) => m.isCritical && (!activeGame.userColor || m.color === activeGame.userColor)
    );
    const list = filtered.length > 0 ? filtered : analyzedMoves.filter((m) => m.isCritical);
    return list.map((m) => m.ply);
  }, [analyzedMoves, activeGame.userColor]);

  const jumpToNextCritical = useCallback(() => {
    if (criticalPlies.length === 0) return;
    const next = criticalPlies.find((p) => p > currentPly) ?? criticalPlies[0];
    handleSelectPly(next);
  }, [criticalPlies, currentPly, handleSelectPly]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (appMode === 'carokann' && !ckQuiz.active) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCkStepIndex((s) => Math.max(0, s - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCkStepIndex((s) => Math.min(selectedCkLine.steps.length, s + 1));
        } else if (e.key === 'Home') {
          e.preventDefault();
          setCkStepIndex(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          setCkStepIndex(selectedCkLine.steps.length);
        } else if (e.key.toLowerCase() === 'f') {
          setOrientation((o) => (o === 'w' ? 'b' : 'w'));
        }
        return;
      }

      if (appMode !== 'review' || puzzleDrill.active) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSelectPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSelectPly(currentPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        handleSelectPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        handleSelectPly(parsedGame.moves.length);
      } else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    appMode,
    ckQuiz.active,
    selectedCkLine.steps.length,
    puzzleDrill.active,
    currentPly,
    handleSelectPly,
    parsedGame.moves.length,
  ]);

  const currentMove = currentPly > 0 ? analyzedMoves[currentPly - 1] ?? null : null;

  const activePuzzle = useMemo(() => {
    if (!puzzleDrill.active) return null;
    return WEAKNESS_PROFILES[puzzleDrill.weaknessId]?.puzzles[puzzleDrill.puzzleIndex] ?? null;
  }, [puzzleDrill.active, puzzleDrill.weaknessId, puzzleDrill.puzzleIndex]);

  const handleStartPuzzleDrill = (weaknessId: WeaknessCategory, puzzleIndex: number) => {
    const pz = WEAKNESS_PROFILES[weaknessId]?.puzzles[puzzleIndex];
    if (!pz) return;
    setRetryState(INITIAL_RETRY);
    setLinePreview(null);
    setOrientation(pz.sideToMove);
    setPuzzleDrill((prev) => ({
      ...prev,
      active: true,
      weaknessId,
      puzzleIndex,
      status: 'prompt',
      lastAttemptSan: null,
      showHint: false,
    }));
  };

  const handleSelectPuzzleIndex = (index: number) => {
    const pz = WEAKNESS_PROFILES[puzzleDrill.weaknessId]?.puzzles[index];
    if (!pz) return;
    setOrientation(pz.sideToMove);
    setPuzzleDrill((prev) => ({
      ...prev,
      puzzleIndex: index,
      status: 'prompt',
      lastAttemptSan: null,
      showHint: false,
    }));
  };

  const handlePuzzleMove = (from: string, to: string) => {
    if (!puzzleDrill.active || !activePuzzle || puzzleDrill.status === 'solved') return;
    const sim = new Chess(activePuzzle.fen);
    let moved;
    try {
      moved = sim.move({ from: from as Square, to: to as Square, promotion: 'q' });
    } catch {
      return;
    }
    if (!moved) return;

    const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    const isExactMatch = uci.slice(0, 4) === activePuzzle.solutionUci.slice(0, 4);
    const isAlsoCheckmate = sim.isCheckmate();

    if (isExactMatch || isAlsoCheckmate) {
      setPuzzleDrill((prev) => ({
        ...prev,
        status: 'solved',
        lastAttemptSan: moved.san,
        showHint: false,
        solvedIds: prev.solvedIds.includes(activePuzzle.id)
          ? prev.solvedIds
          : [...prev.solvedIds, activePuzzle.id],
      }));
    } else {
      setPuzzleDrill((prev) => ({
        ...prev,
        status: 'wrong',
        lastAttemptSan: moved.san,
      }));
    }
  };

  const previewReplay = useMemo(() => {
    if (!linePreview || !currentMove) return null;
    if (linePreview.mode === 'best') {
      return replayUciSteps(currentMove.fenBefore, currentMove.bestPvUci, linePreview.step);
    }
    return replayUciSteps(currentMove.fenAfter, currentMove.refutationPvUci, linePreview.step);
  }, [linePreview, currentMove]);

  const reviewDisplayedFen = useMemo(() => {
    if (puzzleDrill.active && activePuzzle) {
      return puzzleDrill.status === 'solved'
        ? replayUciSteps(activePuzzle.fen, [activePuzzle.solutionUci], 1).fen
        : activePuzzle.fen;
    }
    if (previewReplay) return previewReplay.fen;
    if (retryState.active && currentMove) {
      return retryState.status === 'solved'
        ? replayUciSteps(currentMove.fenBefore, [currentMove.bestMoveUci], 1).fen
        : currentMove.fenBefore;
    }
    return parsedGame.fens[currentPly] ?? parsedGame.fens[0];
  }, [puzzleDrill, activePuzzle, previewReplay, retryState, currentMove, parsedGame.fens, currentPly]);

  const reviewDisplayedEval = useMemo(() => {
    if (puzzleDrill.active) return null;
    if (linePreview && currentMove) {
      return linePreview.mode === 'best' ? currentMove.evalBefore : currentMove.evalAfter;
    }
    if (retryState.active && currentMove) return currentMove.evalBefore;
    if (currentMove) return currentMove.evalAfter;
    if (analyzedMoves[0]) return analyzedMoves[0].evalBefore;
    return null;
  }, [puzzleDrill.active, linePreview, retryState.active, currentMove, analyzedMoves]);

  const reviewArrows = useMemo<BoardArrow[]>(() => {
    if (puzzleDrill.active && activePuzzle) {
      if (puzzleDrill.status === 'solved') {
        return [
          {
            from: activePuzzle.solutionUci.slice(0, 2),
            to: activePuzzle.solutionUci.slice(2, 4),
            color: '#257a55',
          },
        ];
      }
      return [];
    }
    if (!currentMove) return [];
    if (previewReplay && previewReplay.lastMove) {
      return [
        {
          from: previewReplay.lastMove.from,
          to: previewReplay.lastMove.to,
          color: linePreview?.mode === 'best' ? '#257a55' : '#be2e2e',
        },
      ];
    }
    if (retryState.active) {
      if (retryState.status === 'solved' && currentMove.bestMoveUci.length >= 4) {
        return [
          {
            from: currentMove.bestMoveUci.slice(0, 2),
            to: currentMove.bestMoveUci.slice(2, 4),
            color: '#257a55',
          },
        ];
      }
      return [];
    }

    const arrows: BoardArrow[] = [];
    if (
      currentMove.bestMoveUci &&
      currentMove.bestMoveUci.length >= 4 &&
      currentMove.classification !== 'best' &&
      currentMove.classification !== 'good'
    ) {
      arrows.push({
        from: currentMove.bestMoveUci.slice(0, 2),
        to: currentMove.bestMoveUci.slice(2, 4),
        color: '#257a55',
      });
    }
    return arrows;
  }, [puzzleDrill, activePuzzle, currentMove, previewReplay, linePreview?.mode, retryState]);

  const playArrows = useMemo<BoardArrow[]>(() => {
    if (!quizProgress) return [];
    const { quiz, moveSolved, selectedMoveId } = quizProgress;
    const arrows: BoardArrow[] = [
      {
        from: quiz.playedUci.slice(0, 2),
        to: quiz.playedUci.slice(2, 4),
        color: '#be2e2e',
      },
    ];
    if (moveSolved && quiz.bestMoveUci.length >= 4) {
      arrows.push({
        from: quiz.bestMoveUci.slice(0, 2),
        to: quiz.bestMoveUci.slice(2, 4),
        color: '#257a55',
      });
    } else if (selectedMoveId) {
      const picked = quiz.moveOptions.find((o) => o.id === selectedMoveId);
      if (picked && picked.uci.length >= 4) {
        arrows.push({
          from: picked.uci.slice(0, 2),
          to: picked.uci.slice(2, 4),
          color: picked.isCorrect ? '#257a55' : '#c98a1a',
        });
      }
    }
    return arrows;
  }, [quizProgress]);

  const ckArrows = useMemo<BoardArrow[]>(() => {
    if (ckQuiz.active || !ckBoardState.lastMove) return [];
    return [
      {
        from: ckBoardState.lastMove.from,
        to: ckBoardState.lastMove.to,
        color: ckBoardState.lastMove.color === 'b' ? '#257a55' : '#57534e',
      },
    ];
  }, [ckQuiz.active, ckBoardState.lastMove]);

  const handleRetryMove = (from: string, to: string) => {
    if (!retryState.active || !currentMove) return;
    const sim = new Chess(currentMove.fenBefore);
    let moved;
    try {
      moved = sim.move({ from: from as Square, to: to as Square, promotion: 'q' });
    } catch {
      return;
    }
    if (!moved) return;

    const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
    const bestBase = currentMove.bestMoveUci.slice(0, 4);
    if (uci.slice(0, 4) === bestBase) {
      setRetryState((prev) => ({
        ...prev,
        status: 'solved',
        lastAttemptSan: moved.san,
        showHint: false,
      }));
    } else {
      setRetryState((prev) => ({
        ...prev,
        status: 'wrong',
        lastAttemptSan: moved.san,
      }));
    }
  };

  // Unified board values across all 3 pages
  const displayedFen =
    appMode === 'play'
      ? playFen
      : appMode === 'carokann'
        ? ckBoardState.fen
        : reviewDisplayedFen;

  const displayedEval =
    appMode === 'play' ? playEval : appMode === 'carokann' ? null : reviewDisplayedEval;

  const boardArrows =
    appMode === 'play' ? playArrows : appMode === 'carokann' ? ckArrows : reviewArrows;

  const boardBadge =
    appMode === 'review' &&
    currentMove &&
    !retryState.active &&
    !linePreview &&
    !puzzleDrill.active
      ? { square: currentMove.to, classification: currentMove.classification }
      : null;

  const lastMoveHighlight = useMemo(() => {
    if (appMode === 'play') return playLastMove;
    if (appMode === 'carokann') {
      return ckBoardState.lastMove
        ? { from: ckBoardState.lastMove.from, to: ckBoardState.lastMove.to }
        : null;
    }
    if (puzzleDrill.active && activePuzzle) {
      return puzzleDrill.status === 'solved'
        ? {
            from: activePuzzle.solutionUci.slice(0, 2),
            to: activePuzzle.solutionUci.slice(2, 4),
          }
        : null;
    }
    if (previewReplay) return previewReplay.lastMove;
    if (retryState.active) {
      if (retryState.status === 'solved' && currentMove && currentMove.bestMoveUci.length >= 4) {
        return {
          from: currentMove.bestMoveUci.slice(0, 2),
          to: currentMove.bestMoveUci.slice(2, 4),
        };
      }
      return null;
    }
    if (currentPly === 0) return null;
    const raw = parsedGame.moves[currentPly - 1];
    return raw ? { from: raw.from, to: raw.to } : null;
  }, [
    appMode,
    playLastMove,
    ckBoardState.lastMove,
    puzzleDrill,
    activePuzzle,
    previewReplay,
    retryState,
    currentMove,
    currentPly,
    parsedGame.moves,
  ]);

  const materialDiff = useMemo(() => computeMaterialDiff(displayedFen), [displayedFen]);

  const topPlayer =
    appMode === 'play'
      ? orientation === playUserColor
        ? { username: `Stockfish Coach (${botLevel.label})`, rating: null }
        : { username: 'You', rating: null }
      : appMode === 'carokann'
        ? orientation === 'b'
          ? { username: 'White (1. e4)', rating: null }
          : { username: 'Black (Caro-Kann)', rating: null }
        : puzzleDrill.active && activePuzzle
          ? {
              username:
                orientation === activePuzzle.sideToMove ? 'Puzzle Opponent' : 'You (Puzzle)',
              rating: null,
            }
          : orientation === 'w'
            ? activeGame.black
            : activeGame.white;

  const bottomPlayer =
    appMode === 'play'
      ? orientation === playUserColor
        ? { username: 'You', rating: null }
        : { username: `Stockfish Coach (${botLevel.label})`, rating: null }
      : appMode === 'carokann'
        ? orientation === 'b'
          ? { username: 'Black (Caro-Kann)', rating: null }
          : { username: 'White (1. e4)', rating: null }
        : puzzleDrill.active && activePuzzle
          ? {
              username:
                orientation === activePuzzle.sideToMove ? 'You (Puzzle)' : 'Puzzle Opponent',
              rating: null,
            }
          : orientation === 'w'
            ? activeGame.white
            : activeGame.black;

  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;
  const topIsUser =
    appMode === 'play'
      ? topColor === playUserColor
      : appMode === 'carokann'
        ? topColor === 'b'
        : puzzleDrill.active && activePuzzle
          ? topColor === activePuzzle.sideToMove
          : activeGame.userColor === topColor;
  const bottomIsUser =
    appMode === 'play'
      ? bottomColor === playUserColor
      : appMode === 'carokann'
        ? bottomColor === 'b'
        : puzzleDrill.active && activePuzzle
          ? bottomColor === activePuzzle.sideToMove
          : activeGame.userColor === bottomColor;

  const hintSquare = useMemo(() => {
    if (appMode === 'carokann') {
      return ckQuiz.active && ckQuiz.showHint && ckExpectedMoveDetails
        ? ckExpectedMoveDetails.from
        : null;
    }
    if (appMode !== 'review') return null;
    if (puzzleDrill.active && puzzleDrill.showHint && activePuzzle) {
      return activePuzzle.solutionUci.slice(0, 2);
    }
    if (
      retryState.active &&
      retryState.showHint &&
      currentMove &&
      currentMove.bestMoveUci.length >= 2
    ) {
      return currentMove.bestMoveUci.slice(0, 2);
    }
    return null;
  }, [appMode, ckQuiz, ckExpectedMoveDetails, puzzleDrill, activePuzzle, retryState, currentMove]);

  const isBoardInteractive =
    appMode === 'play'
      ? !playThinking && !playGameOver && !quizProgress
      : appMode === 'carokann'
        ? ckQuiz.active && ckQuiz.status !== 'complete'
        : puzzleDrill.active
          ? puzzleDrill.status !== 'solved'
          : retryState.active && retryState.status !== 'solved';

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand-row">
            <div className="brand">
              <div className="brand-mark" aria-hidden="true">
                <Crown size={18} />
              </div>
              <div>
                <h1 className="brand-title">Knightly</h1>
                <div className="brand-sub">Chess.com Coach · Stockfish 19</div>
              </div>
            </div>

            <div className="mode-switcher" role="tablist" aria-label="App mode">
              <button
                id="mode-review-btn"
                type="button"
                role="tab"
                aria-selected={appMode === 'review'}
                className={`mode-tab ${appMode === 'review' ? 'active' : ''}`}
                onClick={() => setAppMode('review')}
              >
                <BookOpen size={14} />
                <span>Review</span>
              </button>
              <button
                id="mode-play-btn"
                type="button"
                role="tab"
                aria-selected={appMode === 'play'}
                className={`mode-tab ${appMode === 'play' ? 'active' : ''}`}
                onClick={() => {
                  setAppMode('play');
                  setOrientation(playUserColor);
                }}
              >
                <Swords size={14} />
                <span>Play</span>
              </button>
              <button
                id="mode-carokann-btn"
                type="button"
                role="tab"
                aria-selected={appMode === 'carokann'}
                className={`mode-tab ${appMode === 'carokann' ? 'active' : ''}`}
                onClick={() => {
                  setAppMode('carokann');
                  setOrientation('b');
                }}
              >
                <GraduationCap size={14} />
                <span>Caro-Kann</span>
              </button>
            </div>
          </div>

          {appMode === 'review' && (
            <>
              <div className="search-cluster">
                <form className="username-form" onSubmit={handleFormSubmit}>
                  <Search size={15} color="var(--text-muted)" style={{ marginRight: 8, flexShrink: 0 }} />
                  <input
                    id="chesscom-username-input"
                    className="username-input"
                    type="text"
                    placeholder="Chess.com username…"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    aria-label="Chess.com username"
                  />
                  <button
                    id="fetch-games-btn"
                    type="submit"
                    className="btn btn-primary"
                    disabled={gamesLoading || !usernameInput.trim()}
                  >
                    {gamesLoading ? 'Loading…' : 'Get Games'}
                  </button>
                </form>
              </div>

              <div className="header-actions">
                {chessComGames.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => {
                      setModalTab('chesscom');
                      setModalOpen(true);
                    }}
                  >
                    <FolderOpen size={14} />
                    Games ({chessComGames.length})
                  </button>
                )}
                <button
                  id="open-pgn-modal-btn"
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => {
                    setModalTab('pgn');
                    setModalOpen(true);
                  }}
                >
                  <FileText size={14} />
                  PGN / Samples
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="workspace">
        {/* Left: Board + Eval Bar + Transport */}
        <section className="board-column" aria-label="Chessboard and controls">
          {/* Top Player */}
          <div className="player-strip">
            <div className="player-info">
              <span className={`player-color-dot ${topColor === 'w' ? 'white' : 'black'}`} />
              <span className="player-name">{topPlayer.username}</span>
              {topPlayer.rating && <span className="player-rating">({topPlayer.rating})</span>}
              {topIsUser && <span className="player-badge you">You</span>}
            </div>
            <div className="player-meta-right">
              {((topColor === 'w' && materialDiff > 0) || (topColor === 'b' && materialDiff < 0)) && (
                <span>+{Math.abs(materialDiff)}</span>
              )}
            </div>
          </div>

          <div className="board-stage">
            <EvalBar evalScore={displayedEval} orientation={orientation} />
            <ChessBoard
              fen={displayedFen}
              orientation={orientation}
              lastMove={lastMoveHighlight}
              arrows={boardArrows}
              badge={boardBadge}
              interactive={isBoardInteractive}
              hintSquare={hintSquare}
              onUserMove={
                appMode === 'play'
                  ? handlePlayUserMove
                  : appMode === 'carokann'
                    ? handleCkQuizMove
                    : puzzleDrill.active
                      ? handlePuzzleMove
                      : handleRetryMove
              }
            />
          </div>

          {/* Bottom Player */}
          <div className="player-strip">
            <div className="player-info">
              <span className={`player-color-dot ${bottomColor === 'w' ? 'white' : 'black'}`} />
              <span className="player-name">{bottomPlayer.username}</span>
              {bottomPlayer.rating && (
                <span className="player-rating">({bottomPlayer.rating})</span>
              )}
              {bottomIsUser && <span className="player-badge you">You</span>}
            </div>
            <div className="player-meta-right">
              {((bottomColor === 'w' && materialDiff > 0) ||
                (bottomColor === 'b' && materialDiff < 0)) && (
                <span>+{Math.abs(materialDiff)}</span>
              )}
            </div>
          </div>

          {/* Transport Bar */}
          {appMode === 'review' ? (
            <div className="transport-bar">
              <div className="transport-group">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleSelectPly(0)}
                  disabled={currentPly === 0}
                  title="Start of game (Home)"
                  aria-label="Start of game"
                >
                  <ChevronFirst size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleSelectPly(currentPly - 1)}
                  disabled={currentPly === 0}
                  title="Previous move (Left Arrow)"
                  aria-label="Previous move"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleSelectPly(currentPly + 1)}
                  disabled={currentPly >= parsedGame.moves.length}
                  title="Next move (Right Arrow)"
                  aria-label="Next move"
                >
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => handleSelectPly(parsedGame.moves.length)}
                  disabled={currentPly >= parsedGame.moves.length}
                  title="End of game (End)"
                  aria-label="End of game"
                >
                  <ChevronLast size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  title="Flip board (F)"
                  aria-label="Flip board"
                >
                  <FlipVertical2 size={16} />
                </button>
              </div>

              <button
                id="next-critical-btn"
                type="button"
                className="btn btn-primary next-critical-btn"
                onClick={jumpToNextCritical}
                disabled={criticalPlies.length === 0}
              >
                <Zap size={14} />
                Next Critical Moment
              </button>
            </div>
          ) : appMode === 'carokann' ? (
            <div className="transport-bar">
              <div className="transport-group">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setCkStepIndex(0)}
                  disabled={ckQuiz.active || ckStepIndex === 0}
                  title="Start of line"
                  aria-label="Start of line"
                >
                  <ChevronFirst size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setCkStepIndex((s) => Math.max(0, s - 1))}
                  disabled={ckQuiz.active || ckStepIndex === 0}
                  title="Previous move"
                  aria-label="Previous move"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setCkStepIndex((s) => Math.min(selectedCkLine.steps.length, s + 1))}
                  disabled={ckQuiz.active || ckStepIndex >= selectedCkLine.steps.length}
                  title="Next move"
                  aria-label="Next move"
                >
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setCkStepIndex(selectedCkLine.steps.length)}
                  disabled={ckQuiz.active || ckStepIndex >= selectedCkLine.steps.length}
                  title="End of line"
                  aria-label="End of line"
                >
                  <ChevronLast size={18} />
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              >
                <FlipVertical2 size={15} />
                Flip
              </button>
            </div>
          ) : (
            <div className="transport-bar">
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', paddingLeft: 6 }}>
                {quizProgress
                  ? 'Paused for coaching quiz'
                  : playThinking
                    ? 'Coach is thinking…'
                    : playGameOver ?? 'Tap or drag a piece to play'}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-compact"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              >
                <FlipVertical2 size={15} />
                Flip
              </button>
            </div>
          )}
        </section>

        {/* Right: Review CoachPanel OR PlayCoachPanel OR CaroKannPanel */}
        {appMode === 'review' ? (
          <CoachPanel
            game={activeGame}
            moves={analyzedMoves}
            summary={summary}
            currentPly={currentPly}
            isAnalyzing={isAnalyzing}
            progress={progress}
            analysisDepth={analysisDepth}
            onChangeDepth={setAnalysisDepth}
            onSelectPly={handleSelectPly}
            retryState={retryState}
            onStartRetry={(ply) => {
              setCurrentPly(ply);
              setLinePreview(null);
              setPuzzleDrill((prev) => ({ ...prev, active: false }));
              setRetryState({
                active: true,
                targetPly: ply,
                status: 'prompt',
                lastAttemptSan: null,
                showHint: false,
              });
            }}
            onExitRetry={() => setRetryState(INITIAL_RETRY)}
            onToggleHint={() => setRetryState((prev) => ({ ...prev, showHint: !prev.showHint }))}
            onRevealBestMove={() =>
              setRetryState((prev) => ({ ...prev, status: 'solved', showHint: false }))
            }
            linePreview={linePreview}
            onStartLinePreview={(mode) => {
              setRetryState(INITIAL_RETRY);
              setPuzzleDrill((prev) => ({ ...prev, active: false }));
              setLinePreview({ mode, step: 1 });
            }}
            onStepLinePreview={(delta) => {
              setLinePreview((prev) => {
                if (!prev || !currentMove) return prev;
                const maxLen =
                  prev.mode === 'best'
                    ? currentMove.bestPvSan.length
                    : currentMove.refutationPvSan.length;
                const nextStep = Math.max(1, Math.min(maxLen, prev.step + delta));
                return { ...prev, step: nextStep };
              });
            }}
            onExitLinePreview={() => setLinePreview(null)}
            puzzleDrill={puzzleDrill}
            onStartPuzzleDrill={handleStartPuzzleDrill}
            onExitPuzzleDrill={() => {
              setPuzzleDrill((prev) => ({ ...prev, active: false }));
              setOrientation(activeGame.userColor ?? 'w');
            }}
            onTogglePuzzleHint={() =>
              setPuzzleDrill((prev) => ({ ...prev, showHint: !prev.showHint }))
            }
            onRevealPuzzleSolution={() => {
              if (!activePuzzle) return;
              setPuzzleDrill((prev) => ({
                ...prev,
                status: 'solved',
                showHint: false,
                solvedIds: prev.solvedIds.includes(activePuzzle.id)
                  ? prev.solvedIds
                  : [...prev.solvedIds, activePuzzle.id],
              }));
            }}
            onSelectPuzzleIndex={handleSelectPuzzleIndex}
          />
        ) : appMode === 'carokann' ? (
          <CaroKannPanel
            selectedLine={selectedCkLine}
            stepIndex={ckStepIndex}
            onSelectLine={(id) => {
              setCkLineId(id);
              setCkStepIndex(0);
              setCkQuiz((prev) => ({ ...prev, active: false }));
            }}
            onSelectStep={(step) => setCkStepIndex(step)}
            quizState={ckQuiz}
            onStartQuiz={() => {
              setOrientation('b');
              setCkQuiz((prev) => ({
                ...prev,
                active: true,
                expectedIndex: 1, // After 1. e4, Black plays 1... c6
                status: 'prompt',
                lastAttemptSan: null,
                showHint: false,
              }));
            }}
            onExitQuiz={() => setCkQuiz((prev) => ({ ...prev, active: false }))}
            onToggleQuizHint={() => setCkQuiz((prev) => ({ ...prev, showHint: !prev.showHint }))}
          />
        ) : (
          <PlayCoachPanel
            userColor={playUserColor}
            botLevel={botLevel}
            onChangeUserColor={(c) => startNewPlayGame(c, botLevel)}
            onChangeBotLevel={(lvl) => setBotLevel(lvl)}
            onNewGame={() => startNewPlayGame(playUserColor, botLevel)}
            onUndo={handlePlayUndo}
            canUndo={playFenStack.length > 1}
            isThinking={playThinking}
            statusMessage={playStatus}
            gameOverText={playGameOver}
            mistakesCaught={mistakesCaught}
            moveHistory={playHistory}
            quizProgress={quizProgress}
            onSelectWhy={(optId) => {
              setQuizProgress((prev) => {
                if (!prev) return prev;
                const opt = prev.quiz.whyOptions.find((o) => o.id === optId);
                return {
                  ...prev,
                  selectedWhyId: optId,
                  whySolved: prev.whySolved || Boolean(opt?.isCorrect),
                };
              });
            }}
            onSelectMoveOption={(optId) => {
              setQuizProgress((prev) => {
                if (!prev) return prev;
                const opt = prev.quiz.moveOptions.find((o) => o.id === optId);
                return {
                  ...prev,
                  selectedMoveId: optId,
                  moveSolved: prev.moveSolved || Boolean(opt?.isCorrect),
                };
              });
            }}
            onPlayBetterMove={() => {
              if (quizProgress) {
                commitSparringMoveAndContinue(quizProgress.quiz.bestMoveUci);
              }
            }}
            onKeepOriginalMove={() => {
              if (quizProgress) {
                commitSparringMoveAndContinue(quizProgress.quiz.playedUci);
              }
            }}
          />
        )}
      </main>

      <GamePickerModal
        open={modalOpen}
        initialTab={modalTab}
        username={loadedUsername}
        games={chessComGames}
        loading={gamesLoading}
        error={gamesError}
        onClose={() => setModalOpen(false)}
        onSelectGame={(g) => {
          setAppMode('review');
          setActiveGame(g);
        }}
        onSearchUsername={handleSearchUsername}
      />
    </div>
  );
}

export default App;

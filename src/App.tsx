import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  FlipVertical2,
  FolderOpen,
  Search,
  Zap,
} from 'lucide-react';
import type { AnalyzedMove, ChessComGame, PieceColor } from './types/chess';
import { fetchChessComGames, SAMPLE_GAMES } from './services/chessComApi';
import {
  analyzeGameWithStockfish,
  computeGameSummary,
  parsePgnMoves,
} from './services/stockfishEngine';
import { type BoardArrow, ChessBoard } from './components/ChessBoard';
import { EvalBar } from './components/EvalBar';
import { CoachPanel, type RetryState } from './components/CoachPanel';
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

const INITIAL_RETRY: RetryState = {
  active: false,
  targetPly: 0,
  status: 'prompt',
  lastAttemptSan: null,
  showHint: false,
};

export function App() {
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

  const abortRef = useRef<AbortController | null>(null);

  const parsedGame = useMemo(() => {
    try {
      return parsePgnMoves(activeGame.pgn);
    } catch {
      return parsePgnMoves(SAMPLE_GAMES[0].pgn);
    }
  }, [activeGame.pgn]);

  const summary = useMemo(() => computeGameSummary(analyzedMoves), [analyzedMoves]);

  // Run Stockfish 19 analysis whenever activeGame or depth changes
  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setAnalyzedMoves([]);
    setCurrentPly(0);
    setRetryState(INITIAL_RETRY);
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
  }, [activeGame, parsedGame, analysisDepth]);

  const handleSearchUsername = useCallback(async (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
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
    },
    [parsedGame.moves.length]
  );

  // Critical moments list (for quick jump button)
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

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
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
  }, [currentPly, handleSelectPly, parsedGame.moves.length]);

  const currentMove = currentPly > 0 ? analyzedMoves[currentPly - 1] ?? null : null;

  // Determine FEN displayed on the board (rewinds to fenBefore during Retry mode)
  const displayedFen = useMemo(() => {
    if (retryState.active && currentMove) {
      return retryState.status === 'solved'
        ? (() => {
            const c = new Chess(currentMove.fenBefore);
            try {
              c.move({
                from: currentMove.bestMoveUci.slice(0, 2) as Square,
                to: currentMove.bestMoveUci.slice(2, 4) as Square,
                promotion:
                  currentMove.bestMoveUci.length === 5 ? currentMove.bestMoveUci[4] : 'q',
              });
            } catch {
              return currentMove.fenBefore;
            }
            return c.fen();
          })()
        : currentMove.fenBefore;
    }
    return parsedGame.fens[currentPly] ?? parsedGame.fens[0];
  }, [retryState, currentMove, parsedGame.fens, currentPly]);

  const displayedEval = useMemo(() => {
    if (retryState.active && currentMove) return currentMove.evalBefore;
    if (currentMove) return currentMove.evalAfter;
    if (analyzedMoves[0]) return analyzedMoves[0].evalBefore;
    return null;
  }, [retryState.active, currentMove, analyzedMoves]);

  // Coaching arrows on the board
  const boardArrows = useMemo<BoardArrow[]>(() => {
    if (!currentMove) return [];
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
  }, [currentMove, retryState]);

  const boardBadge = useMemo(() => {
    if (!currentMove || retryState.active) return null;
    return { square: currentMove.to, classification: currentMove.classification };
  }, [currentMove, retryState.active]);

  const lastMoveHighlight = useMemo(() => {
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
  }, [retryState, currentMove, currentPly, parsedGame.moves]);

  // Handle user attempt during Retry This Moment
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

  const materialDiff = useMemo(() => computeMaterialDiff(displayedFen), [displayedFen]);

  const topPlayer = orientation === 'w' ? activeGame.black : activeGame.white;
  const bottomPlayer = orientation === 'w' ? activeGame.white : activeGame.black;
  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;

  const hintSquare =
    retryState.active && retryState.showHint && currentMove && currentMove.bestMoveUci.length >= 2
      ? currentMove.bestMoveUci.slice(0, 2)
      : null;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Crown size={18} />
            </div>
            <div>
              <h1 className="brand-title">Knightly</h1>
              <div className="brand-sub">Chess.com Game Coach · Stockfish 19</div>
            </div>
          </div>

          <div className="search-cluster">
            <form className="username-form" onSubmit={handleFormSubmit}>
              <Search size={15} color="var(--text-muted)" style={{ marginRight: 8, flexShrink: 0 }} />
              <input
                id="chesscom-username-input"
                className="username-input"
                type="text"
                placeholder="Enter your Chess.com username…"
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
                className="btn btn-secondary"
                onClick={() => {
                  setModalTab('chesscom');
                  setModalOpen(true);
                }}
              >
                <FolderOpen size={15} />
                Games ({chessComGames.length})
              </button>
            )}
            <button
              id="open-pgn-modal-btn"
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setModalTab('pgn');
                setModalOpen(true);
              }}
            >
              <FileText size={15} />
              PGN / Samples
            </button>
          </div>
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
              {activeGame.userColor === topColor && <span className="player-badge you">You</span>}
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
              interactive={retryState.active && retryState.status !== 'solved'}
              hintSquare={hintSquare}
              onUserMove={handleRetryMove}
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
              {activeGame.userColor === bottomColor && (
                <span className="player-badge you">You</span>
              )}
            </div>
            <div className="player-meta-right">
              {((bottomColor === 'w' && materialDiff > 0) ||
                (bottomColor === 'b' && materialDiff < 0)) && (
                <span>+{Math.abs(materialDiff)}</span>
              )}
            </div>
          </div>

          {/* Transport Bar */}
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
              className="btn btn-primary"
              onClick={jumpToNextCritical}
              disabled={criticalPlies.length === 0}
            >
              <Zap size={14} />
              Next Critical Moment
            </button>
          </div>
        </section>

        {/* Right: Coaching & Analysis Panel */}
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
        />
      </main>

      <GamePickerModal
        open={modalOpen}
        initialTab={modalTab}
        username={loadedUsername}
        games={chessComGames}
        loading={gamesLoading}
        error={gamesError}
        onClose={() => setModalOpen(false)}
        onSelectGame={(g) => setActiveGame(g)}
        onSearchUsername={handleSearchUsername}
      />
    </div>
  );
}

export default App;

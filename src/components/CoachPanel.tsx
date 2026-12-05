import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Dumbbell,
  Eye,
  Flame,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import type {
  AnalyzedMove,
  ChessComGame,
  GameSummary,
  MoveClassification,
} from '../types/chess';
import { WEAKNESS_PROFILES, type WeaknessCategory } from '../data/weaknessPuzzles';
import { formatEval } from '../services/coachExplainer';
import { EvalGraph } from './EvalGraph';

export interface RetryState {
  active: boolean;
  targetPly: number;
  status: 'prompt' | 'wrong' | 'solved';
  lastAttemptSan: string | null;
  showHint: boolean;
}

export interface LinePreviewState {
  mode: 'best' | 'refutation';
  step: number; // 1..moves.length
}

export interface PuzzleDrillState {
  active: boolean;
  weaknessId: WeaknessCategory;
  puzzleIndex: number; // 0..4
  status: 'prompt' | 'wrong' | 'solved';
  lastAttemptSan: string | null;
  showHint: boolean;
  solvedIds: string[];
}

interface CoachPanelProps {
  game: ChessComGame;
  moves: AnalyzedMove[];
  summary: GameSummary;
  currentPly: number;
  isAnalyzing: boolean;
  progress: { completed: number; total: number };
  analysisDepth: number;
  onChangeDepth: (depth: number) => void;
  onSelectPly: (ply: number) => void;
  retryState: RetryState;
  onStartRetry: (ply: number) => void;
  onExitRetry: () => void;
  onToggleHint: () => void;
  onRevealBestMove: () => void;
  linePreview: LinePreviewState | null;
  onStartLinePreview: (mode: 'best' | 'refutation') => void;
  onStepLinePreview: (delta: number) => void;
  onExitLinePreview: () => void;
  puzzleDrill: PuzzleDrillState;
  onStartPuzzleDrill: (weaknessId: WeaknessCategory, puzzleIndex: number) => void;
  onExitPuzzleDrill: () => void;
  onTogglePuzzleHint: () => void;
  onRevealPuzzleSolution: () => void;
  onSelectPuzzleIndex: (index: number) => void;
}

const CLS_LABELS: Record<MoveClassification, { label: string; symbol: string; color: string; bg: string }> = {
  best: { label: 'Best Move', symbol: '★', color: 'var(--cls-best)', bg: 'var(--cls-best-bg)' },
  good: { label: 'Good', symbol: '✓', color: 'var(--cls-good)', bg: 'var(--cls-good-bg)' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: 'var(--cls-inaccuracy)', bg: 'var(--cls-inaccuracy-bg)' },
  mistake: { label: 'Mistake', symbol: '?', color: 'var(--cls-mistake)', bg: 'var(--cls-mistake-bg)' },
  blunder: { label: 'Blunder', symbol: '??', color: 'var(--cls-blunder)', bg: 'var(--cls-blunder-bg)' },
  missed_win: { label: 'Missed Win', symbol: '!', color: 'var(--cls-missed)', bg: 'var(--cls-missed-bg)' },
};

export const CoachPanel: React.FC<CoachPanelProps> = ({
  game,
  moves,
  summary,
  currentPly,
  isAnalyzing,
  progress,
  analysisDepth,
  onChangeDepth,
  onSelectPly,
  retryState,
  onStartRetry,
  onExitRetry,
  onToggleHint,
  onRevealBestMove,
  linePreview,
  onStartLinePreview,
  onStepLinePreview,
  onExitLinePreview,
  puzzleDrill,
  onStartPuzzleDrill,
  onExitPuzzleDrill,
  onTogglePuzzleHint,
  onRevealPuzzleSolution,
  onSelectPuzzleIndex,
}) => {
  const [listTab, setListTab] = useState<'moments' | 'moves'>('moments');
  const [onlyMyMoments, setOnlyMyMoments] = useState<boolean>(true);

  const currentMove = currentPly > 0 ? moves[currentPly - 1] ?? null : null;

  const criticalMoments = useMemo(() => {
    const allCritical = moves.filter((m) => m.isCritical);
    if (onlyMyMoments && game.userColor) {
      return allCritical.filter((m) => m.color === game.userColor);
    }
    return allCritical;
  }, [moves, onlyMyMoments, game.userColor]);

  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; white?: AnalyzedMove; black?: AnalyzedMove }[] = [];
    for (const m of moves) {
      let row = pairs[pairs.length - 1];
      if (!row || row.moveNumber !== m.moveNumber) {
        row = { moveNumber: m.moveNumber };
        pairs.push(row);
      }
      if (m.color === 'w') row.white = m;
      else row.black = m;
    }
    return pairs;
  }, [moves]);

  const pct = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  const activeLineSan = useMemo(() => {
    if (!currentMove || !linePreview) return [];
    return linePreview.mode === 'best' ? currentMove.bestPvSan : currentMove.refutationPvSan;
  }, [currentMove, linePreview]);

  const currentWeaknessProfile = currentMove
    ? WEAKNESS_PROFILES[currentMove.coaching.weaknessId]
    : null;

  const activeDrillProfile = puzzleDrill.active
    ? WEAKNESS_PROFILES[puzzleDrill.weaknessId]
    : null;
  const activePuzzle = activeDrillProfile?.puzzles[puzzleDrill.puzzleIndex] ?? null;

  return (
    <div className="coach-column">
      {/* Main Analysis Card */}
      <section className="panel-card" aria-label="Game analysis and coaching">
        <div className="panel-header">
          <div style={{ minWidth: 0 }}>
            <h2 className="panel-title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {game.openingName}
            </h2>
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: 'var(--text-muted)',
              flexShrink: 0,
            }}
          >
            Depth
            <select
              value={analysisDepth}
              onChange={(e) => onChangeDepth(Number(e.target.value))}
              style={{
                border: '1px solid var(--border-strong)',
                borderRadius: 6,
                padding: '3px 6px',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <option value={10}>10 (Fast)</option>
              <option value={12}>12 (Balanced)</option>
              <option value={14}>14 (Deep)</option>
            </select>
          </label>
        </div>

        {/* Live Stockfish Progress */}
        {isAnalyzing && (
          <div className="progress-strip">
            <div className="progress-row">
              <span>Stockfish 19 analyzing position {progress.completed} of {progress.total}…</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{pct}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        {/* Accuracy Summary */}
        <div className="summary-grid">
          {(['w', 'b'] as const).map((color) => {
            const player = color === 'w' ? game.white : game.black;
            const acc = color === 'w' ? summary.whiteAccuracy : summary.blackAccuracy;
            const c = summary.counts[color];
            const isUser = game.userColor === color;

            return (
              <div key={color} className="accuracy-box">
                <div className="accuracy-label">
                  <span className={`player-color-dot ${color === 'w' ? 'white' : 'black'}`} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {player.username}
                  </span>
                  {isUser && <span className="player-badge you">You</span>}
                </div>
                <div className="accuracy-value">
                  {moves.length > 0 ? `${acc.toFixed(1)}%` : '—'}
                </div>
                <div className="mistake-pills">
                  {c.blunder > 0 && (
                    <span
                      className="mini-pill"
                      style={{ background: 'var(--cls-blunder-bg)', color: 'var(--cls-blunder)' }}
                      title="Blunders"
                    >
                      {c.blunder} ??
                    </span>
                  )}
                  {c.mistake > 0 && (
                    <span
                      className="mini-pill"
                      style={{ background: 'var(--cls-mistake-bg)', color: 'var(--cls-mistake)' }}
                      title="Mistakes"
                    >
                      {c.mistake} ?
                    </span>
                  )}
                  {c.missed_win > 0 && (
                    <span
                      className="mini-pill"
                      style={{ background: 'var(--cls-missed-bg)', color: 'var(--cls-missed)' }}
                      title="Missed Wins"
                    >
                      {c.missed_win} !
                    </span>
                  )}
                  {c.inaccuracy > 0 && (
                    <span
                      className="mini-pill"
                      style={{ background: 'var(--cls-inaccuracy-bg)', color: 'var(--cls-inaccuracy)' }}
                      title="Inaccuracies"
                    >
                      {c.inaccuracy} ?!
                    </span>
                  )}
                  {moves.length > 0 &&
                    c.blunder === 0 &&
                    c.mistake === 0 &&
                    c.missed_win === 0 &&
                    c.inaccuracy === 0 && (
                      <span
                        className="mini-pill"
                        style={{ background: 'var(--cls-best-bg)', color: 'var(--cls-best)' }}
                      >
                        Clean game
                      </span>
                    )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive Eval Graph */}
        <EvalGraph moves={moves} currentPly={currentPly} onSelectPly={onSelectPly} />

        {/* Coaching Card for Current Move OR Active Pattern Puzzle Drill */}
        <div className="coach-card">
          {puzzleDrill.active && activeDrillProfile && activePuzzle ? (
            <div className="puzzle-active-card" id="pattern-puzzle-card">
              <div className="puzzle-active-top">
                <div>
                  <div className="puzzle-eyebrow">
                    <Dumbbell size={13} />
                    {activeDrillProfile.title} · Puzzle {puzzleDrill.puzzleIndex + 1} of 5
                  </div>
                  <h3 className="coach-headline" style={{ marginTop: 2 }}>
                    {activePuzzle.title}
                  </h3>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-compact"
                  onClick={onExitPuzzleDrill}
                >
                  Back to Game
                </button>
              </div>

              {/* 5-puzzle progress pills */}
              <div className="puzzle-dots-row">
                {activeDrillProfile.puzzles.map((pz, idx) => {
                  const isSolved = puzzleDrill.solvedIds.includes(pz.id);
                  const isCurrent = idx === puzzleDrill.puzzleIndex;
                  return (
                    <button
                      key={pz.id}
                      type="button"
                      className={`puzzle-dot-btn ${isCurrent ? 'current' : ''} ${
                        isSolved ? 'solved' : ''
                      }`}
                      onClick={() => onSelectPuzzleIndex(idx)}
                      title={pz.title}
                    >
                      {isSolved ? <CheckCircle2 size={12} /> : idx + 1}
                    </button>
                  );
                })}
              </div>

              <div
                className={`retry-banner ${
                  puzzleDrill.status === 'wrong'
                    ? 'wrong'
                    : puzzleDrill.status === 'solved'
                      ? 'solved'
                      : ''
                }`}
              >
                <div className="retry-title">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {puzzleDrill.status === 'solved' ? (
                      <>
                        <CheckCircle2 size={16} color="var(--cls-best)" />
                        Solved! {activePuzzle.solutionSan}
                      </>
                    ) : puzzleDrill.status === 'wrong' ? (
                      <>
                        <AlertTriangle size={16} color="var(--cls-blunder)" />
                        {puzzleDrill.lastAttemptSan} isn’t the tactic — try again
                      </>
                    ) : (
                      <>
                        <Target size={16} color="var(--accent)" />
                        {activePuzzle.sideToMove === 'w' ? 'White' : 'Black'} to move — find the best move
                      </>
                    )}
                  </span>
                </div>

                <p className="coach-body" style={{ fontSize: 13 }}>
                  {puzzleDrill.status === 'solved'
                    ? activePuzzle.explanation
                    : puzzleDrill.showHint
                      ? `Hint: ${activePuzzle.hint}`
                      : activeDrillProfile.trainingGoal}
                </p>

                <div className="coach-actions">
                  {puzzleDrill.status === 'solved' ? (
                    puzzleDrill.puzzleIndex < activeDrillProfile.puzzles.length - 1 ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        id="next-pattern-puzzle-btn"
                        onClick={() => onSelectPuzzleIndex(puzzleDrill.puzzleIndex + 1)}
                      >
                        Next Puzzle ({puzzleDrill.puzzleIndex + 2}/5)
                        <ChevronRight size={14} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={onExitPuzzleDrill}
                      >
                        All 5 Done — Back to Game
                      </button>
                    )
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={onTogglePuzzleHint}
                      >
                        <Lightbulb size={14} />
                        {puzzleDrill.showHint ? 'Hint Shown' : 'Hint'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={onRevealPuzzleSolution}
                      >
                        <Eye size={14} />
                        Show Solution
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : retryState.active && currentMove ? (
            <div
              className={`retry-banner ${
                retryState.status === 'wrong'
                  ? 'wrong'
                  : retryState.status === 'solved'
                    ? 'solved'
                    : ''
              }`}
            >
              <div className="retry-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {retryState.status === 'solved' ? (
                    <>
                      <CheckCircle2 size={16} color="var(--cls-best)" />
                      Great find!
                    </>
                  ) : retryState.status === 'wrong' ? (
                    <>
                      <AlertTriangle size={16} color="var(--cls-blunder)" />
                      Not quite — {retryState.lastAttemptSan} wasn’t the best move
                    </>
                  ) : (
                    <>
                      <Target size={16} color="var(--accent)" />
                      Retry Move {currentMove.moveNumber}: Beat {currentMove.san}
                    </>
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ padding: '2px 8px', fontSize: 12 }}
                  onClick={onExitRetry}
                >
                  Exit
                </button>
              </div>
              <p className="coach-body" style={{ fontSize: 13 }}>
                {retryState.status === 'solved'
                  ? `You found ${currentMove.bestMoveSan}! ${currentMove.coaching.whyBestWorks}`
                  : 'Tap or drag a piece on the board to play a stronger continuation.'}
              </p>
              {retryState.status !== 'solved' && (
                <div className="coach-actions">
                  <button type="button" className="btn btn-secondary" onClick={onToggleHint}>
                    <Lightbulb size={14} />
                    {retryState.showHint ? 'Hint Shown' : 'Hint (Piece)'}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onRevealBestMove}>
                    <Eye size={14} />
                    Show Best Move
                  </button>
                </div>
              )}
            </div>
          ) : currentMove ? (
            <>
              <div className="coach-move-head">
                <span className={`cls-tag ${currentMove.classification}`}>
                  <span>{CLS_LABELS[currentMove.classification].symbol}</span>
                  <span>
                    {currentMove.moveNumber}
                    {currentMove.color === 'w' ? '. ' : '... '}
                    {currentMove.san} — {CLS_LABELS[currentMove.classification].label}
                  </span>
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="concept-pill">{currentMove.coaching.concept}</span>
                  <span className="eval-delta">
                    {formatEval(currentMove.evalBefore)} → {formatEval(currentMove.evalAfter)}
                  </span>
                </div>
              </div>

              <h3 className="coach-headline">{currentMove.coaching.headline}</h3>

              {/* Levy-Style Coach Commentary Banner */}
              <div className="levy-callout" id="levy-commentary-banner">
                <div className="levy-callout-badge">
                  <Flame size={13} />
                  <span>Coach’s Take</span>
                </div>
                <p className="levy-callout-text">{currentMove.coaching.levyCallout}</p>
              </div>

              {/* Interactive Line Preview Banner */}
              {linePreview && activeLineSan.length > 0 && (
                <div className={`line-preview-bar ${linePreview.mode}`}>
                  <div className="line-preview-top">
                    <span className="line-preview-title">
                      {linePreview.mode === 'best'
                        ? `Playing Best Line (${linePreview.step}/${activeLineSan.length})`
                        : `Seeing Punishment (${linePreview.step}/${activeLineSan.length})`}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '2px 8px', fontSize: 12 }}
                      onClick={onExitLinePreview}
                    >
                      Back to Game
                    </button>
                  </div>
                  <div className="line-preview-moves">
                    {activeLineSan.map((san, idx) => (
                      <span
                        key={`${san}-${idx}`}
                        className={`pv-token ${idx + 1 === linePreview.step ? 'active' : ''}`}
                      >
                        {san}
                      </span>
                    ))}
                  </div>
                  <div className="line-preview-controls">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      disabled={linePreview.step <= 1}
                      onClick={() => onStepLinePreview(-1)}
                    >
                      <ChevronLeft size={14} /> Prev
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      disabled={linePreview.step >= activeLineSan.length}
                      onClick={() => onStepLinePreview(1)}
                    >
                      Next <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}

              {/* Structured Teaching Breakdown */}
              <div className="lesson-grid">
                <div className="lesson-block">
                  <div className="lesson-block-title">
                    <ShieldAlert size={13} />
                    {currentMove.classification === 'best' || currentMove.classification === 'good'
                      ? 'Board Verdict'
                      : `How ${currentMove.san} Gets Punished`}
                  </div>
                  <p className="coach-body">{currentMove.coaching.whatWentWrong}</p>
                </div>

                {currentMove.classification !== 'best' && currentMove.bestMoveSan && (
                  <div className="lesson-block best">
                    <div className="lesson-block-title">
                      <BookOpen size={13} />
                      Why {currentMove.bestMoveSan} Wins the Moment
                    </div>
                    <p className="coach-body">{currentMove.coaching.whyBestWorks}</p>
                  </div>
                )}
              </div>

              {/* Actionable Habits Checklist for Critical Moments */}
              {currentMove.coaching.checklist.length > 0 ? (
                <div className="checklist-box">
                  <div className="checklist-title">
                    <Compass size={14} />
                    How to spot this next time
                  </div>
                  <ul className="checklist-list">
                    {currentMove.coaching.checklist.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="coach-takeaway">
                  <Compass size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />
                  <span>{currentMove.coaching.takeaway}</span>
                </div>
              )}

              {/* Interactive Action Buttons */}
              {currentMove.classification !== 'best' && (
                <div className="coach-actions">
                  {currentMove.isCritical && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      id="retry-moment-btn"
                      onClick={() => onStartRetry(currentMove.ply)}
                    >
                      <RotateCcw size={14} />
                      Retry Moment
                    </button>
                  )}
                  {currentMove.bestPvUci.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onStartLinePreview('best')}
                    >
                      <Play size={13} />
                      Play Best Line
                    </button>
                  )}
                  {currentMove.isCritical && currentMove.refutationPvUci.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onStartLinePreview('refutation')}
                    >
                      <Eye size={13} />
                      See Punishment
                    </button>
                  )}
                </div>
              )}

              {/* Weakness Summary & 5 Similar Pattern Puzzles for Blunders / Critical Moments */}
              {currentMove.isCritical && currentWeaknessProfile && (
                <div className="weakness-drill-box" id="weakness-puzzles-box">
                  <div className="weakness-drill-header">
                    <div className="weakness-drill-title">
                      <Dumbbell size={14} />
                      Weakness Diagnosis: {currentWeaknessProfile.title}
                    </div>
                    <span className="weakness-progress-pill">
                      {
                        currentWeaknessProfile.puzzles.filter((p) =>
                          puzzleDrill.solvedIds.includes(p.id)
                        ).length
                      }
                      /5 solved
                    </span>
                  </div>

                  <p className="coach-body" style={{ fontSize: 12.5 }}>
                    {currentWeaknessProfile.weaknessSummary}
                  </p>

                  <div className="puzzle-chip-list">
                    {currentWeaknessProfile.puzzles.map((pz, idx) => {
                      const solved = puzzleDrill.solvedIds.includes(pz.id);
                      return (
                        <button
                          key={pz.id}
                          type="button"
                          className={`puzzle-chip ${solved ? 'solved' : ''}`}
                          onClick={() =>
                            onStartPuzzleDrill(currentWeaknessProfile.id, idx)
                          }
                        >
                          <span className="puzzle-chip-num">
                            {solved ? <CheckCircle2 size={13} /> : `#${idx + 1}`}
                          </span>
                          <span className="puzzle-chip-title">{pz.title}</span>
                          <ChevronRight size={13} style={{ flexShrink: 0, opacity: 0.6 }} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)', fontWeight: 600, fontSize: 13 }}>
                <Sparkles size={15} />
                Ready to Review
              </div>
              <p className="coach-body">
                {criticalMoments.length > 0
                  ? `Stockfish found ${criticalMoments.length} critical moment${criticalMoments.length === 1 ? '' : 's'} to study. Tap any moment below to see the weakness summary and practice 5 matching pattern puzzles.`
                  : isAnalyzing
                    ? 'Stockfish 19 is scanning each move to pinpoint blunders, mistakes, and missed wins…'
                    : 'Step through the moves or tap any point on the evaluation timeline.'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Key Moments / All Moves Card */}
      <section className="panel-card" aria-label="Critical moments and move list">
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${listTab === 'moments' ? 'active' : ''}`}
            onClick={() => setListTab('moments')}
          >
            Key Moments
            <span className="tab-count">{criticalMoments.length}</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${listTab === 'moves' ? 'active' : ''}`}
            onClick={() => setListTab('moves')}
          >
            All Moves
            <span className="tab-count">{moves.length}</span>
          </button>
        </div>

        {listTab === 'moments' ? (
          <>
            {game.userColor && (
              <div className="moments-filter">
                <span>
                  Showing {onlyMyMoments ? 'your critical moments' : 'both players'}
                </span>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => setOnlyMyMoments((v) => !v)}
                >
                  {onlyMyMoments ? 'Show Both Sides' : 'Only My Moves'}
                </button>
              </div>
            )}

            <div className="scroll-list">
              {criticalMoments.length === 0 ? (
                <div className="empty-state">
                  {isAnalyzing
                    ? 'Scanning for critical moments…'
                    : 'No major blunders or mistakes detected for this filter.'}
                </div>
              ) : (
                criticalMoments.map((m) => {
                  const meta = CLS_LABELS[m.classification];
                  return (
                    <button
                      key={m.ply}
                      type="button"
                      className={`moment-item ${currentPly === m.ply ? 'active' : ''}`}
                      onClick={() => onSelectPly(m.ply)}
                    >
                      <div className="moment-left">
                        <span
                          className="moment-symbol"
                          style={{ background: meta.bg, color: meta.color }}
                        >
                          {meta.symbol}
                        </span>
                        <div className="moment-text">
                          <div className="moment-move-line">
                            <span>
                              {m.moveNumber}
                              {m.color === 'w' ? '.' : '...'} {m.san}
                            </span>
                            <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--text-muted)' }}>
                              Best: {m.bestMoveSan}
                            </span>
                          </div>
                          <div className="moment-sub">
                            {m.coaching.concept} · 5 pattern puzzles
                          </div>
                        </div>
                      </div>
                      <span className="eval-delta" style={{ flexShrink: 0 }}>
                        {formatEval(m.evalAfter)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="scroll-list">
            {movePairs.length === 0 ? (
              <div className="empty-state">Waiting for moves…</div>
            ) : (
              <div className="move-table">
                {movePairs.map((pair) => (
                  <div key={pair.moveNumber} className="move-row">
                    <span className="move-num">{pair.moveNumber}.</span>
                    {[pair.white, pair.black].map((m, idx) =>
                      m ? (
                        <button
                          key={m.ply}
                          type="button"
                          className={`move-cell ${currentPly === m.ply ? 'active' : ''}`}
                          onClick={() => onSelectPly(m.ply)}
                        >
                          <span>{m.san}</span>
                          {m.classification !== 'good' && m.classification !== 'best' && (
                            <span
                              className="move-cls-dot"
                              style={{ background: CLS_LABELS[m.classification].color }}
                              title={CLS_LABELS[m.classification].label}
                            />
                          )}
                        </button>
                      ) : (
                        <span key={`empty-${idx}`} className="move-cell" />
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

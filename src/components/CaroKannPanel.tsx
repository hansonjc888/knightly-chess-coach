import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  Lightbulb,
  RotateCcw,
  Target,
} from 'lucide-react';
import { CARO_KANN_LINES, type CaroKannLine } from '../data/caroKannLines';

export interface CaroKannQuizState {
  active: boolean;
  /** Next expected ply index (0-based into line.steps) */
  expectedIndex: number;
  status: 'prompt' | 'wrong' | 'complete';
  lastAttemptSan: string | null;
  showHint: boolean;
  completedLineIds: string[];
}

interface CaroKannPanelProps {
  selectedLine: CaroKannLine;
  stepIndex: number; // 0 = starting position, 1..steps.length = after step N
  onSelectLine: (lineId: string) => void;
  onSelectStep: (step: number) => void;
  quizState: CaroKannQuizState;
  onStartQuiz: () => void;
  onExitQuiz: () => void;
  onToggleQuizHint: () => void;
}

export const CaroKannPanel: React.FC<CaroKannPanelProps> = ({
  selectedLine,
  stepIndex,
  onSelectLine,
  onSelectStep,
  quizState,
  onStartQuiz,
  onExitQuiz,
  onToggleQuizHint,
}) => {
  const currentStep = stepIndex > 0 ? selectedLine.steps[stepIndex - 1] ?? null : null;
  const currentMoveNum = stepIndex > 0 ? Math.ceil(stepIndex / 2) : 0;
  const isWhiteMove = stepIndex % 2 === 1;

  const expectedStep =
    quizState.active && quizState.expectedIndex < selectedLine.steps.length
      ? selectedLine.steps[quizState.expectedIndex]
      : null;

  return (
    <div className="coach-column">
      {/* Opening Header + 5 Main Lines Selector */}
      <section className="panel-card" aria-label="Caro-Kann Opening Trainer">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <GraduationCap size={19} color="var(--accent)" />
            <div>
              <h2 className="panel-title">Caro-Kann Defense (1. e4 c6)</h2>
            </div>
          </div>
          <span className="weakness-progress-pill">
            {quizState.completedLineIds.length}/5 practiced
          </span>
        </div>

        {/* 5 Main Line Pills */}
        <div className="ck-line-tabs" role="tablist" aria-label="Caro-Kann main lines">
          {CARO_KANN_LINES.map((line, idx) => {
            const active = line.id === selectedLine.id;
            const mastered = quizState.completedLineIds.includes(line.id);
            return (
              <button
                key={line.id}
                id={`ck-line-${line.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                className={`ck-line-tab ${active ? 'active' : ''} ${mastered ? 'mastered' : ''}`}
                onClick={() => onSelectLine(line.id)}
              >
                <span className="ck-line-num">
                  {mastered ? <CheckCircle2 size={12} /> : idx + 1}
                </span>
                <span>{line.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Main Content Area: Practice Mode OR Step-by-Step Guide */}
        <div className="coach-card">
          {quizState.active ? (
            <div className="puzzle-active-card" id="ck-quiz-card">
              <div className="puzzle-active-top">
                <div>
                  <div className="puzzle-eyebrow">
                    <Target size={13} />
                    Practice Mode · {selectedLine.name}
                  </div>
                  <h3 className="coach-headline" style={{ marginTop: 2 }}>
                    Play Black’s Caro-Kann Moves
                  </h3>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-compact"
                  onClick={onExitQuiz}
                >
                  Back to Lesson
                </button>
              </div>

              <div
                className={`retry-banner ${
                  quizState.status === 'wrong'
                    ? 'wrong'
                    : quizState.status === 'complete'
                      ? 'solved'
                      : ''
                }`}
              >
                <div className="retry-title">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {quizState.status === 'complete' ? (
                      <>
                        <CheckCircle2 size={16} color="var(--cls-best)" />
                        Line Mastered!
                      </>
                    ) : quizState.status === 'wrong' ? (
                      <>
                        <AlertTriangle size={16} color="var(--cls-blunder)" />
                        {quizState.lastAttemptSan} isn’t the main-line move — try again
                      </>
                    ) : (
                      <>
                        <Target size={16} color="var(--accent)" />
                        Move {Math.ceil((quizState.expectedIndex + 1) / 2)} for Black — your turn!
                      </>
                    )}
                  </span>
                </div>

                <p className="coach-body" style={{ fontSize: 13 }}>
                  {quizState.status === 'complete'
                    ? `Awesome work! You played every Black move in the ${selectedLine.name} cleanly.`
                    : quizState.showHint && expectedStep
                      ? `Hint: ${expectedStep.keyIdea}`
                      : 'Play the thematic Caro-Kann move on the chessboard.'}
                </p>

                <div className="coach-actions">
                  {quizState.status === 'complete' ? (
                    <>
                      <button type="button" className="btn btn-primary" onClick={onStartQuiz}>
                        <RotateCcw size={14} />
                        Practice Again
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={onExitQuiz}>
                        Review Explanations
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={onToggleQuizHint}
                    >
                      <Lightbulb size={14} />
                      {quizState.showHint ? 'Hint Shown' : 'Hint'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Variation Header */}
              <div className="coach-move-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="concept-pill">{selectedLine.eco}</span>
                  <span style={{ fontWeight: 700, fontSize: 13.5 }}>{selectedLine.name}</span>
                </div>
                <span className="eval-delta">
                  Step {stepIndex} / {selectedLine.steps.length}
                </span>
              </div>

              {/* Current Step Explanation */}
              {currentStep ? (
                <div className="ck-step-card">
                  <div className="ck-step-top">
                    <span className={`ck-move-badge ${isWhiteMove ? 'white' : 'black'}`}>
                      {currentMoveNum}
                      {isWhiteMove ? '.' : '...'} {currentStep.san}
                    </span>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>
                      {isWhiteMove ? 'White plays' : 'Black plays'}
                    </span>
                  </div>
                  <h3 className="coach-headline">{currentStep.title}</h3>
                  <div className="lesson-block best">
                    <div className="lesson-block-title">
                      <BookOpen size={13} />
                      Why this move?
                    </div>
                    <p className="coach-body">{currentStep.why}</p>
                  </div>
                  <div className="coach-takeaway">
                    <Compass size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />
                    <span>
                      <strong>Key Idea:</strong> {currentStep.keyIdea}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="ck-step-card">
                  <h3 className="coach-headline">{selectedLine.name} Overview</h3>
                  <p className="coach-body">{selectedLine.strategicOverview}</p>
                  <div className="coach-takeaway">
                    <Compass size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />
                    <span>
                      Tap <strong>Next Step</strong> below to walk through every move and understand
                      why it is played.
                    </span>
                  </div>
                </div>
              )}

              {/* Step Controls + Practice Button */}
              <div className="coach-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={stepIndex <= 0}
                  onClick={() => onSelectStep(stepIndex - 1)}
                >
                  <ChevronLeft size={14} />
                  Prev
                </button>
                <button
                  id="ck-next-step-btn"
                  type="button"
                  className="btn btn-primary"
                  disabled={stepIndex >= selectedLine.steps.length}
                  onClick={() => onSelectStep(stepIndex + 1)}
                >
                  Next Step
                  <ChevronRight size={14} />
                </button>
                <button
                  id="ck-practice-btn"
                  type="button"
                  className="btn btn-secondary"
                  onClick={onStartQuiz}
                >
                  <Target size={14} />
                  Practice Black
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Clickable Move Timeline + Black's Game Plan */}
      <section className="panel-card" aria-label="Line moves and strategic plan">
        <div className="panel-header" style={{ padding: '10px 16px' }}>
          <span style={{ fontWeight: 600, fontSize: 13 }}>Move-by-Move Timeline</span>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Tap any move to jump</span>
        </div>

        <div className="ck-timeline">
          {selectedLine.steps.map((st, idx) => {
            const ply = idx + 1;
            const moveNum = Math.ceil(ply / 2);
            const isWhite = ply % 2 === 1;
            const isActive = !quizState.active && stepIndex === ply;
            const isLockedInQuiz = quizState.active && idx >= quizState.expectedIndex;
            return (
              <button
                key={`${st.san}-${idx}`}
                type="button"
                disabled={quizState.active}
                className={`ck-move-pill ${isActive ? 'active' : ''} ${
                  isLockedInQuiz ? 'locked' : ''
                }`}
                onClick={() => onSelectStep(ply)}
              >
                {isWhite ? `${moveNum}. ` : ''}
                {isLockedInQuiz ? '???' : st.san}
              </button>
            );
          })}
        </div>

        <div className="ck-plan-box">
          <div className="checklist-title">
            <Compass size={14} />
            Black’s 3-Step Plan in the {selectedLine.name}
          </div>
          <ul className="checklist-list">
            {selectedLine.blackPlan.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};

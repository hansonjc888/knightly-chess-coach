import React from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Compass,
  Flame,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Undo2,
} from 'lucide-react';
import type { PieceColor } from '../types/chess';
import type { MistakeQuiz } from '../services/sparringCoach';
import { formatEval } from '../services/coachExplainer';

export interface BotLevel {
  id: string;
  label: string;
  elo: string;
  skillLevel: number;
  depth: number;
}

export const BOT_LEVELS: BotLevel[] = [
  { id: 'beginner', label: 'Beginner', elo: '~1000', skillLevel: 2, depth: 6 },
  { id: 'club', label: 'Club', elo: '~1400', skillLevel: 6, depth: 8 },
  { id: 'intermediate', label: 'Intermediate', elo: '~1700', skillLevel: 11, depth: 10 },
  { id: 'strong', label: 'Strong', elo: '~2100', skillLevel: 16, depth: 12 },
];

export interface SparringQuizProgress {
  quiz: MistakeQuiz;
  selectedWhyId: string | null;
  whySolved: boolean;
  selectedMoveId: string | null;
  moveSolved: boolean;
}

interface PlayCoachPanelProps {
  userColor: PieceColor;
  botLevel: BotLevel;
  onChangeUserColor: (color: PieceColor) => void;
  onChangeBotLevel: (level: BotLevel) => void;
  onNewGame: () => void;
  onUndo: () => void;
  canUndo: boolean;
  isThinking: boolean;
  statusMessage: string;
  gameOverText: string | null;
  mistakesCaught: number;
  moveHistory: string[];
  quizProgress: SparringQuizProgress | null;
  onSelectWhy: (optionId: string) => void;
  onSelectMoveOption: (optionId: string) => void;
  onPlayBetterMove: () => void;
  onKeepOriginalMove: () => void;
}

export const PlayCoachPanel: React.FC<PlayCoachPanelProps> = ({
  userColor,
  botLevel,
  onChangeUserColor,
  onChangeBotLevel,
  onNewGame,
  onUndo,
  canUndo,
  isThinking,
  statusMessage,
  gameOverText,
  mistakesCaught,
  moveHistory,
  quizProgress,
  onSelectWhy,
  onSelectMoveOption,
  onPlayBetterMove,
  onKeepOriginalMove,
}) => {
  const quiz = quizProgress?.quiz ?? null;
  const selectedWhy = quiz?.whyOptions.find((o) => o.id === quizProgress?.selectedWhyId) ?? null;
  const selectedMove =
    quiz?.moveOptions.find((o) => o.id === quizProgress?.selectedMoveId) ?? null;

  return (
    <div className="coach-column">
      {/* Sparring Controls & Status Card */}
      <section className="panel-card" aria-label="Play against Stockfish Coach">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Swords size={18} color="var(--accent)" />
            <h2 className="panel-title">Play vs Coach</h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={onUndo}
              disabled={!canUndo || isThinking || Boolean(quizProgress)}
              title="Undo last turn"
            >
              <Undo2 size={14} />
              Undo
            </button>
            <button
              type="button"
              className="btn btn-primary btn-compact"
              onClick={onNewGame}
              disabled={isThinking}
            >
              <RotateCcw size={13} />
              New Game
            </button>
          </div>
        </div>

        {/* Settings Strip */}
        <div className="sparring-settings">
          <div className="setting-group">
            <span className="setting-label">Play as</span>
            <div className="segmented-mini">
              <button
                type="button"
                className={`seg-mini-btn ${userColor === 'w' ? 'active' : ''}`}
                onClick={() => onChangeUserColor('w')}
              >
                White
              </button>
              <button
                type="button"
                className={`seg-mini-btn ${userColor === 'b' ? 'active' : ''}`}
                onClick={() => onChangeUserColor('b')}
              >
                Black
              </button>
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">Coach Strength</span>
            <select
              value={botLevel.id}
              onChange={(e) => {
                const found = BOT_LEVELS.find((l) => l.id === e.target.value);
                if (found) onChangeBotLevel(found);
              }}
              className="setting-select"
            >
              {BOT_LEVELS.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {lvl.label} ({lvl.elo})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Mistake Interruption Quiz OR Live Status */}
        <div className="coach-card">
          {quiz && quizProgress ? (
            <div className="mcq-container" id="mistake-mcq-card">
              <div className="mcq-alert-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={17} color="var(--cls-blunder)" />
                  <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--cls-blunder)' }}>
                    Hold on! {quiz.playedSan} was a{' '}
                    {quiz.classification === 'blunder'
                      ? 'blunder'
                      : quiz.classification === 'missed_win'
                        ? 'missed win'
                        : 'mistake'}
                  </span>
                </div>
                <span className="eval-delta">
                  {formatEval(quiz.evalBefore)} → {formatEval(quiz.evalAfter)}
                </span>
              </div>

              <p className="coach-body" style={{ fontSize: 13 }}>
                I took <strong>{quiz.playedSan}</strong> back so you can spot the problem and choose
                a stronger move.
              </p>

              {/* Step 1: WHY was it a mistake? */}
              <div className="mcq-step">
                <div className="mcq-step-title">
                  <HelpCircle size={14} />
                  Step 1: Why was {quiz.playedSan} a mistake?
                </div>
                <div className="mcq-options">
                  {quiz.whyOptions.map((opt) => {
                    const isPicked = quizProgress.selectedWhyId === opt.id;
                    const showCorrect = quizProgress.whySolved && opt.isCorrect;
                    const showWrong = isPicked && !opt.isCorrect;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`mcq-opt-btn ${showCorrect ? 'correct' : ''} ${
                          showWrong ? 'wrong' : ''
                        }`}
                        disabled={quizProgress.whySolved}
                        onClick={() => onSelectWhy(opt.id)}
                      >
                        <span>{opt.label}</span>
                        {showCorrect && <CheckCircle2 size={16} style={{ flexShrink: 0 }} />}
                      </button>
                    );
                  })}
                </div>
                {selectedWhy && (
                  <div className={`mcq-feedback ${selectedWhy.isCorrect ? 'good' : 'bad'}`}>
                    {selectedWhy.feedback}
                  </div>
                )}
              </div>

              {/* Step 2: WHICH MOVE is better? */}
              {quizProgress.whySolved && (
                <div className="mcq-step">
                  <div className="mcq-step-title">
                    <Sparkles size={14} />
                    Step 2: Which move is better here?
                  </div>
                  <div className="mcq-move-grid">
                    {quiz.moveOptions.map((opt) => {
                      const isPicked = quizProgress.selectedMoveId === opt.id;
                      const showCorrect = quizProgress.moveSolved && opt.isCorrect;
                      const showWrong = isPicked && !opt.isCorrect;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`mcq-move-btn ${showCorrect ? 'correct' : ''} ${
                            showWrong ? 'wrong' : ''
                          }`}
                          disabled={quizProgress.moveSolved}
                          onClick={() => onSelectMoveOption(opt.id)}
                        >
                          <span>{opt.san}</span>
                          {showCorrect && <CheckCircle2 size={15} />}
                        </button>
                      );
                    })}
                  </div>
                  {selectedMove && (
                    <div className={`mcq-feedback ${selectedMove.isCorrect ? 'good' : 'bad'}`}>
                      {selectedMove.feedback}
                    </div>
                  )}
                </div>
              )}

              {/* Levy-style Recap & Checklist once solved */}
              {quizProgress.moveSolved && (
                <div className="levy-callout">
                  <div className="levy-callout-badge">
                    <Flame size={13} />
                    <span>Coach’s Take</span>
                  </div>
                  <p className="levy-callout-text">{quiz.coaching.levyCallout}</p>
                </div>
              )}

              {quizProgress.moveSolved && quiz.coaching.checklist.length > 0 && (
                <div className="checklist-box">
                  <div className="checklist-title">
                    <Compass size={14} />
                    Remember for next time
                  </div>
                  <ul className="checklist-list">
                    {quiz.coaching.checklist.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Continue Actions */}
              <div className="coach-actions" style={{ marginTop: 4 }}>
                {quizProgress.moveSolved && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    id="play-better-move-btn"
                    onClick={onPlayBetterMove}
                  >
                    <Play size={14} />
                    Play {quiz.bestMoveSan} & Continue
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: 12 }}
                  onClick={onKeepOriginalMove}
                >
                  Keep {quiz.playedSan} anyway
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
                  <Bot size={16} color="var(--accent)" />
                  <span>{gameOverText ? 'Game Over' : isThinking ? 'Coach is analyzing…' : 'Coach is watching'}</span>
                </div>
                <span className="concept-pill">
                  {mistakesCaught} mistake{mistakesCaught === 1 ? '' : 's'} caught
                </span>
              </div>

              <p className="coach-body">{gameOverText ?? statusMessage}</p>

              <div className="coach-takeaway">
                <Compass size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} />
                <span>
                  Play normally on the board. Whenever you make a key mistake or blunder, I will
                  pause, take it back, and quiz you on <strong>why</strong> and{' '}
                  <strong>which move is better</strong>.
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Compact Move List */}
      <section className="panel-card" aria-label="Sparring move history">
        <div className="panel-header" style={{ padding: '10px 16px' }}>
          <span style={{ fontWeight: 600, fontSize: 13 }}>Game Moves</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
            {Math.ceil(moveHistory.length / 2)} moves
          </span>
        </div>
        <div className="sparring-moves-list">
          {moveHistory.length === 0 ? (
            <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
              Make your first move on the board to begin.
            </span>
          ) : (
            moveHistory.map((san, idx) => (
              <span key={`${san}-${idx}`} className="sparring-move-chip">
                {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                {san}
              </span>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

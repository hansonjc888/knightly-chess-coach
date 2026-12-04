import React from 'react';
import type { EvalScore, PieceColor } from '../types/chess';
import { formatEval } from '../services/coachExplainer';

interface EvalBarProps {
  evalScore: EvalScore | null;
  orientation: PieceColor;
}

export const EvalBar: React.FC<EvalBarProps> = ({ evalScore, orientation }) => {
  const whitePct = evalScore ? Math.max(4, Math.min(96, evalScore.whiteWinPct)) : 50;
  const label = evalScore ? formatEval(evalScore) : '0.0';
  const whiteAhead = (evalScore?.whiteWinPct ?? 50) >= 50;

  // When White is at the bottom, white bar fills from bottom; when flipped, from top
  const showAtBottom = orientation === 'w' ? whiteAhead : !whiteAhead;

  return (
    <div
      className={`eval-bar ${orientation === 'b' ? 'flipped' : ''}`}
      aria-label={`Position evaluation ${label}`}
      title={`Evaluation: ${label}`}
    >
      <div className="eval-bar-white" style={{ height: `${whitePct}%` }} />
      <span className={`eval-bar-label ${showAtBottom ? 'bottom' : 'top'}`}>
        {label}
      </span>
    </div>
  );
};

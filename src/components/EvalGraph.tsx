import React from 'react';
import type { AnalyzedMove } from '../types/chess';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

const DOT_COLORS: Record<string, string> = {
  blunder: '#d93838',
  mistake: '#e06732',
  missed_win: '#3a78d1',
  inaccuracy: '#d99a26',
};

export const EvalGraph: React.FC<EvalGraphProps> = ({
  moves,
  currentPly,
  onSelectPly,
}) => {
  const totalPlies = moves.length;
  if (totalPlies === 0) {
    return (
      <div className="eval-graph-wrap">
        <div className="eval-graph-header">
          <span>Evaluation Timeline</span>
          <span>Waiting for engine…</span>
        </div>
        <div
          className="eval-graph-svg"
          style={{ display: 'grid', placeItems: 'center', color: '#a8a29e', fontSize: 12 }}
        >
          Analyzing moves with Stockfish 19…
        </div>
      </div>
    );
  }

  const width = 420;
  const height = 82;

  // Build points: ply 0 is 50%, then each analyzed move's evalAfter.whiteWinPct
  const points: { ply: number; x: number; y: number }[] = [
    { ply: 0, x: 0, y: height / 2 },
  ];

  moves.forEach((m, idx) => {
    const ply = idx + 1;
    const x = (ply / totalPlies) * width;
    const y = height - (m.evalAfter.whiteWinPct / 100) * height;
    points.push({ ply, x, y });
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  const currentX = (Math.min(currentPly, totalPlies) / totalPlies) * width;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(ratio * totalPlies);
    onSelectPly(targetPly);
  };

  return (
    <div className="eval-graph-wrap">
      <div className="eval-graph-header">
        <span>Evaluation Timeline (click to jump)</span>
        <span>
          Move {Math.ceil(currentPly / 2)} / {Math.ceil(totalPlies / 2)}
        </span>
      </div>
      <svg
        className="eval-graph-svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        onClick={handleSvgClick}
        role="img"
        aria-label="Game evaluation chart"
      >
        {/* White advantage fill */}
        <path d={areaPath} fill="#f4efe5" />

        {/* Equal 0.0 midline */}
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="rgba(168, 162, 158, 0.45)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {/* Eval stroke */}
        <path d={linePath} fill="none" stroke="#1c1917" strokeWidth="1.4" opacity="0.7" />

        {/* Current ply cursor */}
        <line
          x1={currentX}
          y1="0"
          x2={currentX}
          y2={height}
          stroke="#25634b"
          strokeWidth="2"
        />

        {/* Critical moment markers */}
        {moves.map((m, idx) => {
          if (!m.isCritical) return null;
          const pt = points[idx + 1];
          const fill = DOT_COLORS[m.classification] ?? '#be2e2e';
          return (
            <circle
              key={m.ply}
              cx={pt.x}
              cy={pt.y}
              r={currentPly === m.ply ? 4.8 : 3.4}
              fill={fill}
              stroke="#ffffff"
              strokeWidth="1.2"
            />
          );
        })}
      </svg>
    </div>
  );
};

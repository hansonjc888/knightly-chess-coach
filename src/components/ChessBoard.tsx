import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { MoveClassification, PieceColor } from '../types/chess';
import { ChessPieceSvg } from './ChessPieces';

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
}

interface ChessBoardProps {
  fen: string;
  orientation: PieceColor;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  badge?: { square: string; classification: MoveClassification } | null;
  interactive?: boolean;
  hintSquare?: string | null;
  onUserMove?: (from: string, to: string) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const BADGE_META: Record<MoveClassification, { symbol: string; bg: string }> = {
  best: { symbol: '★', bg: '#257a55' },
  good: { symbol: '✓', bg: '#4f7f67' },
  inaccuracy: { symbol: '?!', bg: '#b87a14' },
  mistake: { symbol: '?', bg: '#c95524' },
  blunder: { symbol: '??', bg: '#be2e2e' },
  missed_win: { symbol: '!', bg: '#27589c' },
};

function squareToCoords(sq: string, orientation: PieceColor): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  lastMove,
  arrows = [],
  badge,
  interactive = false,
  hintSquare = null,
  onUserMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!interactive || !selectedSquare) return new Set<string>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, interactive, selectedSquare]);

  const checkedKingSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const sq of row) {
        if (sq && sq.type === 'k' && sq.color === turn) {
          return sq.square;
        }
      }
    }
    return null;
  }, [chess]);

  const squares = useMemo(() => {
    const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
    const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
    const list: { sq: Square; isLight: boolean; rankLabel: string | null; fileLabel: string | null }[] = [];

    orderedRanks.forEach((rank, rIdx) => {
      orderedFiles.forEach((file, fIdx) => {
        const sq = `${file}${rank}` as Square;
        const isLight = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 0;
        list.push({
          sq,
          isLight,
          rankLabel: fIdx === 0 ? rank : null,
          fileLabel: rIdx === 7 ? file : null,
        });
      });
    });

    return list;
  }, [orientation]);

  const handleSquareClick = (sq: Square) => {
    if (!interactive || !onUserMove) return;

    if (selectedSquare && legalTargets.has(sq)) {
      onUserMove(selectedSquare, sq);
      setSelectedSquare(null);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(sq === selectedSquare ? null : sq);
    } else {
      setSelectedSquare(null);
    }
  };

  return (
    <div className="board-wrapper" id="interactive-chessboard">
      <div className="board-grid">
        {squares.map(({ sq, isLight, rankLabel, fileLabel }) => {
          const piece = chess.get(sq);
          const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
          const isSelected = interactive && selectedSquare === sq;
          const isLegalTarget = legalTargets.has(sq);
          const isInCheck = checkedKingSquare === sq;
          const isHint = hintSquare === sq;
          const sqBadge = badge?.square === sq ? BADGE_META[badge.classification] : null;

          const classNames = [
            'square',
            isLight ? 'light' : 'dark',
            isLastMove ? 'last-move' : '',
            isSelected ? 'selected' : '',
            isInCheck ? 'in-check' : '',
            isHint ? 'hint-from' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={sq}
              className={classNames}
              onClick={() => handleSquareClick(sq)}
              data-square={sq}
              draggable={interactive && Boolean(piece && piece.color === chess.turn())}
              onDragStart={(e) => {
                if (!interactive || !piece || piece.color !== chess.turn()) {
                  e.preventDefault();
                  return;
                }
                setSelectedSquare(sq);
                e.dataTransfer.setData('text/plain', sq);
              }}
              onDragOver={(e) => {
                if (interactive) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!interactive || !onUserMove) return;
                e.preventDefault();
                const fromSq = e.dataTransfer.getData('text/plain') || selectedSquare;
                if (fromSq && fromSq !== sq) {
                  const moves = chess.moves({ square: fromSq as Square, verbose: true });
                  if (moves.some((m) => m.to === sq)) {
                    onUserMove(fromSq, sq);
                  }
                }
                setSelectedSquare(null);
              }}
            >
              {rankLabel && <span className="coord rank">{rankLabel}</span>}
              {fileLabel && <span className="coord file">{fileLabel}</span>}

              {isLegalTarget && !piece && <span className="legal-dot" />}
              {isLegalTarget && piece && <span className="legal-ring" />}

              {piece && (
                <div className="piece-wrap">
                  <ChessPieceSvg code={`${piece.color}${piece.type.toUpperCase()}`} />
                </div>
              )}

              {sqBadge && (
                <span
                  className="move-badge-sq"
                  style={{ background: sqBadge.bg }}
                  title={badge?.classification.replace('_', ' ')}
                >
                  {sqBadge.symbol}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Coaching Arrows Overlay */}
      {arrows.length > 0 && (
        <svg className="board-arrows" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            {arrows.map((arrow, idx) => (
              <marker
                key={`marker-${idx}`}
                id={`arrowhead-${idx}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.7"
                refY="2.1"
                orient="auto"
              >
                <polygon points="0 0, 4.2 2.1, 0 4.2" fill={arrow.color} />
              </marker>
            ))}
          </defs>
          {arrows.map((arrow, idx) => {
            if (!arrow.from || !arrow.to || arrow.from.length < 2 || arrow.to.length < 2) {
              return null;
            }
            const start = squareToCoords(arrow.from, orientation);
            const end = squareToCoords(arrow.to, orientation);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy);
            if (len < 1) return null;
            // Shorten tip slightly so arrowhead lands neatly inside target square
            const shorten = 2.6;
            const x2 = end.x - (dx / len) * shorten;
            const y2 = end.y - (dy / len) * shorten;
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${idx}`}
                x1={start.x}
                y1={start.y}
                x2={x2}
                y2={y2}
                stroke={arrow.color}
                strokeWidth="2.15"
                strokeLinecap="round"
                opacity="0.86"
                markerEnd={`url(#arrowhead-${idx})`}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
};

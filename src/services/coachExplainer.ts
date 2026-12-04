import { Chess, type Square } from 'chess.js';
import type {
  CoachingExplanation,
  EvalScore,
  MoveClassification,
  PieceColor,
} from '../types/chess';

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

function countMaterial(chess: Chess, color: PieceColor): number {
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color && sq.type !== 'k') {
        total += PIECE_VALUES[sq.type] ?? 0;
      }
    }
  }
  return total;
}

export function formatEval(ev: EvalScore): string {
  if (ev.mate !== null) {
    return ev.mate > 0 ? `M${ev.mate}` : `-M${Math.abs(ev.mate)}`;
  }
  const pawns = ev.cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function getHangingPieces(chess: Chess, defenderColor: PieceColor): { square: Square; type: string }[] {
  const attackerColor: PieceColor = defenderColor === 'w' ? 'b' : 'w';
  const hanging: { square: Square; type: string }[] = [];

  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== defenderColor || sq.type === 'k' || sq.type === 'p') continue;
      const attackers = chess.attackers(sq.square, attackerColor);
      if (attackers.length === 0) continue;
      const defenders = chess.attackers(sq.square, defenderColor);
      if (defenders.length === 0) {
        hanging.push({ square: sq.square, type: sq.type });
      }
    }
  }
  return hanging;
}

function detectForkOnMove(fenBefore: string, moveUci: string): string[] {
  const chess = new Chess(fenBefore);
  const from = moveUci.slice(0, 2) as Square;
  const to = moveUci.slice(2, 4) as Square;
  const promotion = moveUci.length === 5 ? moveUci[4] : undefined;

  let moved;
  try {
    moved = chess.move({ from, to, promotion });
  } catch {
    return [];
  }
  if (!moved) return [];

  const moverColor = moved.color;
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const movedValue = PIECE_VALUES[moved.piece] ?? 1;

  // Inspect opponent high-value or undefended pieces attacked by the square we moved to
  const targets: string[] = [];
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== oppColor || sq.type === 'p') continue;
      const attackers = chess.attackers(sq.square, moverColor);
      if (attackers.includes(to)) {
        const targetValue = PIECE_VALUES[sq.type] ?? 0;
        const defenders = chess.attackers(sq.square, oppColor);
        if (sq.type === 'k' || targetValue > movedValue || defenders.length === 0) {
          targets.push(`${PIECE_NAMES[sq.type]} on ${sq.square}`);
        }
      }
    }
  }
  return targets;
}

export function generateCoachingExplanation(params: {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  bestMoveSan: string;
  bestMoveUci: string;
  bestPvSan: string[];
  color: PieceColor;
  moveNumber: number;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  winPctLoss: number;
  classification: MoveClassification;
}): CoachingExplanation {
  const {
    fenBefore,
    fenAfter,
    playedSan,
    playedUci,
    bestMoveSan,
    bestMoveUci,
    bestPvSan,
    color,
    moveNumber,
    evalBefore,
    evalAfter,
    winPctLoss,
    classification,
  } = params;

  const sideName = color === 'w' ? 'White' : 'Black';
  const oppName = color === 'w' ? 'Black' : 'White';
  const moveLabel = color === 'w' ? `${moveNumber}. ${playedSan}` : `${moveNumber}... ${playedSan}`;
  const bestLabel = bestMoveSan || bestMoveUci;

  // Positive/neutral moves
  if (classification === 'best') {
    const chessBefore = new Chess(fenBefore);
    const moveObj = chessBefore.move({
      from: playedUci.slice(0, 2) as Square,
      to: playedUci.slice(2, 4) as Square,
      promotion: playedUci.length === 5 ? playedUci[4] : undefined,
    });
    const tags = ['Engine Choice'];
    let body = `${moveLabel} matches Stockfish's top recommendation, keeping the evaluation at ${formatEval(evalAfter)}.`;
    if (moveObj?.san.includes('#')) {
      tags.push('Checkmate');
      body = `Clinical finish — ${moveLabel} delivers checkmate.`;
    } else if (moveObj?.captured) {
      tags.push('Strong Capture');
      body = `${moveLabel} captures the ${PIECE_NAMES[moveObj.captured]} cleanly and is the strongest continuation (${formatEval(evalAfter)}).`;
    } else if (moveObj?.san === 'O-O' || moveObj?.san === 'O-O-O') {
      tags.push('King Safety');
      body = `${moveLabel} tucks the king to safety and brings the rook into the game.`;
    }
    return {
      headline: `Strongest move: ${playedSan}`,
      body,
      takeaway: 'This was the most accurate way to handle the position.',
      tags,
    };
  }

  if (classification === 'good') {
    return {
      headline: `Solid choice: ${playedSan}`,
      body: `${moveLabel} is a playable move (${formatEval(evalAfter)}). Stockfish slightly preferred ${bestLabel}, but your choice keeps the position well under control.`,
      takeaway: bestLabel && bestLabel !== playedSan
        ? `Compare ${playedSan} with ${bestLabel} to see the subtle difference in piece activity.`
        : 'Keep maintaining piece coordination and king safety.',
      tags: ['Playable'],
    };
  }

  // Critical / suboptimal moves: inspect tactical & positional reasons
  const tags: string[] = [];
  const reasons: string[] = [];
  let headline = '';
  let takeaway = '';

  const sign = color === 'w' ? 1 : -1;
  const hadMateForMe = evalBefore.mate !== null && evalBefore.mate * sign > 0;
  const nowMateAgainstMe = evalAfter.mate !== null && evalAfter.mate * sign < 0;
  const hadMateAgainstMe = evalBefore.mate !== null && evalBefore.mate * sign < 0;

  // 1. Walked into forced checkmate
  if (nowMateAgainstMe && !hadMateAgainstMe) {
    const mateIn = Math.abs(evalAfter.mate!);
    tags.push('Allowed Checkmate', 'King Safety');
    headline = `${playedSan} allows forced mate in ${mateIn}`;
    reasons.push(
      `After ${moveLabel}, ${oppName} has a forced checkmate in ${mateIn} move${mateIn === 1 ? '' : 's'}.`
    );
    if (bestLabel && bestLabel !== playedSan) {
      reasons.push(`Playing ${bestLabel} instead would have defended the king and kept you in the game.`);
    }
    takeaway = 'Always scan your opponent’s checks and mating threats before committing to a move.';
  }
  // 2. Missed forced checkmate
  else if (hadMateForMe && (evalAfter.mate === null || evalAfter.mate * sign <= 0)) {
    const mateIn = Math.abs(evalBefore.mate!);
    tags.push('Missed Mate', 'Tactics');
    headline = `Missed checkmate in ${mateIn} with ${bestLabel}`;
    reasons.push(
      `You had a forced mate in ${mateIn} starting with ${bestLabel}, but ${moveLabel} lets ${oppName} escape (${formatEval(evalAfter)}).`
    );
    takeaway = 'When the opponent’s king is exposed, calculate forcing checks all the way to the end.';
  } else {
    // Inspect board details using chess.js
    const chessBefore = new Chess(fenBefore);
    const chessAfter = new Chess(fenAfter);

    // Check if our played move left a piece hanging
    const hangingBefore = getHangingPieces(chessBefore, color);
    const hangingAfter = getHangingPieces(chessAfter, color);
    const newlyHanging = hangingAfter.filter(
      (h) => !hangingBefore.some((b) => b.square === h.square && b.type === h.type)
    );

    // Check if best move was a capture or fork
    let bestCaptured: string | null = null;
    if (bestMoveUci && bestMoveUci.length >= 4) {
      try {
        const simBest = new Chess(fenBefore);
        const bm = simBest.move({
          from: bestMoveUci.slice(0, 2) as Square,
          to: bestMoveUci.slice(2, 4) as Square,
          promotion: bestMoveUci.length === 5 ? bestMoveUci[4] : undefined,
        });
        if (bm?.captured) {
          bestCaptured = PIECE_NAMES[bm.captured];
        }
      } catch {
        // ignore invalid sim
      }
    }

    const bestForkTargets = bestMoveUci ? detectForkOnMove(fenBefore, bestMoveUci) : [];

    // Check if played move moved onto an attacked square with fewer defenders
    const toSq = playedUci.slice(2, 4) as Square;
    const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
    const movedPiece = chessAfter.get(toSq);
    const attackersOnDest = chessAfter.attackers(toSq, oppColor);
    const defendersOnDest = chessAfter.attackers(toSq, color);

    const matBefore = countMaterial(chessBefore, color) - countMaterial(chessBefore, oppColor);
    const matAfter = countMaterial(chessAfter, color) - countMaterial(chessAfter, oppColor);

    if (movedPiece && movedPiece.type !== 'p' && attackersOnDest.length > defendersOnDest.length) {
      const pName = PIECE_NAMES[movedPiece.type];
      tags.push('Hanging Piece');
      headline = `${playedSan} leaves your ${pName} vulnerable on ${toSq}`;
      reasons.push(
        `Moving the ${pName} to ${toSq} puts it in reach of ${oppName}'s pieces with insufficient defense.`
      );
      takeaway = `Before placing a ${pName} on an active square, count attackers versus defenders.`;
    } else if (newlyHanging.length > 0) {
      const target = newlyHanging[0];
      tags.push('Undefended Piece');
      headline = `${playedSan} leaves the ${PIECE_NAMES[target.type]} on ${target.square} undefended`;
      reasons.push(
        `After ${moveLabel}, your ${PIECE_NAMES[target.type]} on ${target.square} is attacked without protection.`
      );
      takeaway = 'Check whether your move removes a defender from another piece on the board.';
    } else if (bestForkTargets.length >= 2) {
      tags.push('Missed Fork', 'Tactics');
      headline = `Missed double attack with ${bestLabel}`;
      reasons.push(
        `Instead of ${playedSan}, ${bestLabel} simultaneously attacks ${bestForkTargets.slice(0, 2).join(' and ')}.`
      );
      takeaway = 'Look for squares where a single piece can target two undefended or high-value enemy pieces.';
    } else if (classification === 'missed_win' || (bestCaptured && winPctLoss >= 12)) {
      tags.push(bestCaptured ? 'Missed Capture' : 'Missed Opportunity');
      headline = bestCaptured
        ? `Missed winning the ${bestCaptured} with ${bestLabel}`
        : `Missed a decisive advantage with ${bestLabel}`;
      reasons.push(
        `You had a strong chance with ${bestLabel}${bestCaptured ? ` (winning the ${bestCaptured})` : ''}, whereas ${moveLabel} lets the evaluation slip from ${formatEval(evalBefore)} to ${formatEval(evalAfter)}.`
      );
      takeaway = 'Always check all captures and forcing moves first — they often hide tactical wins.';
    } else if (moveNumber <= 10 && !playedSan.includes('O-O') && (bestLabel === 'O-O' || bestLabel === 'O-O-O')) {
      tags.push('King Safety', 'Opening');
      headline = `Delaying castling gave ${oppName} counterplay`;
      reasons.push(
        `Castling (${bestLabel}) would have safeguarded your king before opening the center. After ${moveLabel}, the evaluation drops to ${formatEval(evalAfter)}.`
      );
      takeaway = 'Prioritize king safety and piece development before launching side attacks.';
    } else if (matAfter < matBefore && winPctLoss >= 10) {
      tags.push('Material Loss');
      headline = `${playedSan} gives up material unnecessarily`;
      reasons.push(
        `${moveLabel} swings the evaluation from ${formatEval(evalBefore)} to ${formatEval(evalAfter)}. ${bestLabel} kept the balance intact.`
      );
      takeaway = 'Double-check recaptures and intermediate moves before trading pieces.';
    } else {
      const severityLabel =
        classification === 'blunder'
          ? 'Critical blunder'
          : classification === 'mistake'
            ? 'Costly mistake'
            : 'Subtle inaccuracy';
      tags.push(classification === 'blunder' ? 'Turning Point' : 'Positional Slip');
      headline = `${severityLabel}: ${bestLabel} was much stronger than ${playedSan}`;
      reasons.push(
        `${moveLabel} shifts the evaluation from ${formatEval(evalBefore)} to ${formatEval(evalAfter)} (-${Math.round(winPctLoss)}% win chance for ${sideName}).`
      );
      takeaway = `Look at the engine line starting with ${bestLabel} to see how ${sideName} keeps the initiative.`;
    }

    if (bestPvSan.length >= 2 && !reasons.some((r) => r.includes(bestLabel))) {
      reasons.push(`Stockfish recommends ${bestLabel}, continuing ${bestPvSan.slice(0, 4).join(' ')}.`);
    }
  }

  return {
    headline,
    body: reasons.join(' '),
    takeaway,
    tags: tags.slice(0, 3),
  };
}

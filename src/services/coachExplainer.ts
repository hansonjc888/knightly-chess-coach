import { Chess, type Square } from 'chess.js';
import type {
  CoachingExplanation,
  EvalScore,
  MoveClassification,
  PieceColor,
} from '../types/chess';
import { mapConceptToWeakness } from '../data/weaknessPuzzles';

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

const CENTER_SQUARES = new Set(['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f4', 'f5']);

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

function inspectMove(fen: string, uci: string) {
  if (!uci || uci.length < 4) return null;
  const chess = new Chess(fen);
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promotion = uci.length === 5 ? uci[4] : undefined;
  try {
    const move = chess.move({ from, to, promotion });
    if (!move) return null;
    return {
      move,
      inCheck: chess.inCheck(),
      isCheckmate: chess.isCheckmate(),
      fenAfter: chess.fen(),
    };
  } catch {
    return null;
  }
}

function detectForkOnMove(fenBefore: string, moveUci: string): string[] {
  const res = inspectMove(fenBefore, moveUci);
  if (!res) return [];

  const chess = new Chess(res.fenAfter);
  const moved = res.move;
  const to = moved.to;
  const moverColor = moved.color;
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const movedValue = PIECE_VALUES[moved.piece] ?? 1;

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

function describeBestMoveIdea(
  fenBefore: string,
  bestMoveUci: string,
  bestMoveSan: string,
  bestPvSan: string[],
  sideName: string
): string {
  const bestInfo = inspectMove(fenBefore, bestMoveUci);
  const lineText = bestPvSan.length > 1 ? ` (${bestPvSan.slice(0, 4).join(' ')})` : '';
  if (!bestInfo) {
    return `${bestMoveSan} keeps ${sideName} in a much stronger position${lineText}.`;
  }

  const m = bestInfo.move;
  const pName = PIECE_NAMES[m.piece];
  const forkTargets = detectForkOnMove(fenBefore, bestMoveUci);

  if (bestInfo.isCheckmate) {
    return `${bestMoveSan} delivers immediate checkmate!`;
  }
  if (forkTargets.length >= 2) {
    return `${bestMoveSan} creates a double attack against the ${forkTargets[0]} and ${forkTargets[1]}${lineText}.`;
  }
  if (m.san === 'O-O' || m.san === 'O-O-O') {
    return `Castling (${bestMoveSan}) gets your king out of the center and activates the rook${lineText}.`;
  }
  if (m.captured && bestInfo.inCheck) {
    return `${bestMoveSan} wins the ${PIECE_NAMES[m.captured]} with check, keeping the initiative so the opponent cannot counterattack${lineText}.`;
  }
  if (m.captured) {
    return `${bestMoveSan} cleanly captures the ${PIECE_NAMES[m.captured]} on ${m.to}${lineText}.`;
  }
  if (bestInfo.inCheck) {
    return `${bestMoveSan} gives a forcing check that disrupts the opponent's coordination${lineText}.`;
  }
  if (CENTER_SQUARES.has(m.to) && (m.piece === 'p' || m.piece === 'n' || m.piece === 'b')) {
    return `${bestMoveSan} places the ${pName} on an active central square (${m.to}), controlling key lines${lineText}.`;
  }

  // Check if best move rescues a piece that was attacked
  const beforeChess = new Chess(fenBefore);
  const oppColor: PieceColor = m.color === 'w' ? 'b' : 'w';
  const attackersBefore = beforeChess.attackers(m.from, oppColor);
  if (attackersBefore.length > 0 && m.piece !== 'p') {
    return `${bestMoveSan} moves your attacked ${pName} off ${m.from} to safety on ${m.to}${lineText}.`;
  }

  return `${bestMoveSan} improves piece coordination and keeps control of the position${lineText}.`;
}

function describeRefutation(
  fenAfter: string,
  refutationPvUci: string[],
  refutationPvSan: string[],
  oppName: string
): string | null {
  if (refutationPvUci.length === 0 || refutationPvSan.length === 0) return null;
  const firstUci = refutationPvUci[0];
  const firstSan = refutationPvSan[0];
  const info = inspectMove(fenAfter, firstUci);
  const seq = refutationPvSan.slice(0, 3).join(' ');

  if (!info) return `${oppName} can punish with ${seq}.`;
  if (info.isCheckmate) {
    return `${oppName} punishes immediately with ${firstSan} (checkmate).`;
  }
  if (info.move.captured && info.inCheck) {
    return `${oppName} hits back with ${firstSan} — capturing your ${PIECE_NAMES[info.move.captured]} with check (${seq}).`;
  }
  if (info.move.captured) {
    return `${oppName} punishes with ${firstSan}, winning your ${PIECE_NAMES[info.move.captured]} on ${info.move.to} (${seq}).`;
  }
  if (info.inCheck) {
    return `${oppName} seizes the initiative with the check ${firstSan} (${seq}).`;
  }
  const oppFork = detectForkOnMove(fenAfter, firstUci);
  if (oppFork.length >= 2) {
    return `${oppName} replies with ${firstSan}, forking your ${oppFork[0]} and ${oppFork[1]}.`;
  }
  return `${oppName} takes over with ${seq}.`;
}

export function generateCoachingExplanation(params: {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  bestMoveSan: string;
  bestMoveUci: string;
  bestPvSan: string[];
  refutationPvUci: string[];
  refutationPvSan: string[];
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
    refutationPvUci,
    refutationPvSan,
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

  // Positive / neutral moves
  if (classification === 'best') {
    const info = inspectMove(fenBefore, playedUci);
    let whatWentWrong = `${moveLabel} matches Stockfish's top choice (${formatEval(evalAfter)}).`;
    let concept = 'Top Engine Move';
    if (info?.isCheckmate) {
      concept = 'Checkmate';
      whatWentWrong = `Clinical finish — ${moveLabel} delivers checkmate.`;
    } else if (info?.move.captured) {
      concept = 'Accurate Capture';
      whatWentWrong = `${moveLabel} captures the ${PIECE_NAMES[info.move.captured]} cleanly and keeps the best evaluation (${formatEval(evalAfter)}).`;
    } else if (info?.move.san === 'O-O' || info?.move.san === 'O-O-O') {
      concept = 'King Safety';
      whatWentWrong = `${moveLabel} tucks your king to safety and brings the rook into play.`;
    }
    return {
      concept,
      weaknessId: mapConceptToWeakness(concept),
      headline: `Strongest move: ${playedSan}`,
      whatWentWrong,
      whyBestWorks: 'No stronger continuation was available in this position.',
      takeaway: 'Great judgment — this was the most accurate move on the board.',
      checklist: [],
      tags: [concept],
    };
  }

  if (classification === 'good') {
    return {
      concept: 'Solid Move',
      weaknessId: 'calculation_endgame',
      headline: `Solid choice: ${playedSan}`,
      whatWentWrong: `${moveLabel} keeps the position stable (${formatEval(evalAfter)}).`,
      whyBestWorks:
        bestLabel && bestLabel !== playedSan
          ? describeBestMoveIdea(fenBefore, bestMoveUci, bestLabel, bestPvSan, sideName)
          : 'Keeps solid piece coordination.',
      takeaway: 'Playable and safe — no major downside here.',
      checklist: [],
      tags: ['Playable'],
    };
  }

  // Critical / suboptimal moves: build a rich, concrete lesson
  const sign = color === 'w' ? 1 : -1;
  const hadMateForMe = evalBefore.mate !== null && evalBefore.mate * sign > 0;
  const nowMateAgainstMe = evalAfter.mate !== null && evalAfter.mate * sign < 0;
  const hadMateAgainstMe = evalBefore.mate !== null && evalBefore.mate * sign < 0;

  const refutationSentence = describeRefutation(
    fenAfter,
    refutationPvUci,
    refutationPvSan,
    oppName
  );
  const whyBestWorks = bestLabel
    ? describeBestMoveIdea(fenBefore, bestMoveUci, bestLabel, bestPvSan, sideName)
    : 'Look for a safer, more active continuation.';

  let concept = 'Tactical Slip';
  let headline = '';
  let whatWentWrong = '';
  let takeaway = '';
  let checklist: string[] = [];

  if (nowMateAgainstMe && !hadMateAgainstMe) {
    const mateIn = Math.abs(evalAfter.mate!);
    concept = 'Allowed Checkmate';
    headline = `${playedSan} walks into forced mate in ${mateIn}`;
    whatWentWrong = `${moveLabel} leaves your king exposed to a forced mate in ${mateIn}. ${refutationSentence ?? ''}`.trim();
    takeaway = 'Always check your opponent’s checks and mating squares before moving.';
    checklist = [
      'Scan every check your opponent could play on the very next turn.',
      'Protect weak squares around your king (especially f2/f7, g2/g7, and the back rank).',
    ];
  } else if (hadMateForMe && (evalAfter.mate === null || evalAfter.mate * sign <= 0)) {
    const mateIn = Math.abs(evalBefore.mate!);
    concept = 'Missed Checkmate';
    headline = `You had forced mate in ${mateIn} with ${bestLabel}`;
    whatWentWrong = `${moveLabel} lets ${oppName}'s king slip out of a mating net (${formatEval(evalBefore)} → ${formatEval(evalAfter)}).`;
    takeaway = 'When the enemy king is boxed in, calculate forcing checks all the way to mate.';
    checklist = [
      'List all forcing checks before settling for a quiet move.',
      'Check if your queen, rook, or knight can cut off the king’s last escape square.',
    ];
  } else {
    const chessBefore = new Chess(fenBefore);
    const chessAfter = new Chess(fenAfter);

    const hangingBefore = getHangingPieces(chessBefore, color);
    const hangingAfter = getHangingPieces(chessAfter, color);
    const newlyHanging = hangingAfter.filter(
      (h) => !hangingBefore.some((b) => b.square === h.square && b.type === h.type)
    );

    const bestInfo = inspectMove(fenBefore, bestMoveUci);
    const bestCaptured = bestInfo?.move.captured ? PIECE_NAMES[bestInfo.move.captured] : null;
    const bestForkTargets = bestMoveUci ? detectForkOnMove(fenBefore, bestMoveUci) : [];

    const toSq = playedUci.slice(2, 4) as Square;
    const oppColor: PieceColor = color === 'w' ? 'b' : 'w';
    const movedPiece = chessAfter.get(toSq);
    const attackersOnDest = chessAfter.attackers(toSq, oppColor);
    const defendersOnDest = chessAfter.attackers(toSq, color);

    const matBefore = countMaterial(chessBefore, color) - countMaterial(chessBefore, oppColor);
    const matAfter = countMaterial(chessAfter, color) - countMaterial(chessAfter, oppColor);

    if (movedPiece && movedPiece.type !== 'p' && attackersOnDest.length > defendersOnDest.length) {
      const pName = PIECE_NAMES[movedPiece.type];
      concept = 'Hanging Piece';
      headline = `${playedSan} steps your ${pName} into an attack on ${toSq}`;
      whatWentWrong = `${moveLabel} puts your ${pName} on ${toSq}, where ${oppName} has ${attackersOnDest.length} attacker${attackersOnDest.length > 1 ? 's' : ''} against your ${defendersOnDest.length} defender${defendersOnDest.length === 1 ? '' : 's'}. ${refutationSentence ?? ''}`.trim();
      takeaway = `Count attackers vs. defenders before placing your ${pName} on an active square.`;
      checklist = [
        `Before moving to ${toSq}, ask: "Can my opponent just take this piece?"`,
        'Check both direct captures and pawn attacks on the destination square.',
      ];
    } else if (newlyHanging.length > 0) {
      const target = newlyHanging[0];
      concept = 'Undefended Piece';
      headline = `${playedSan} leaves the ${PIECE_NAMES[target.type]} on ${target.square} unprotected`;
      whatWentWrong = `By playing ${moveLabel}, your ${PIECE_NAMES[target.type]} on ${target.square} is left undefended and vulnerable. ${refutationSentence ?? ''}`.trim();
      takeaway = 'Check whether your move abandons a defender or leaves a piece loose.';
      checklist = [
        'Before moving a piece, check what squares or teammates it was defending.',
        'Scan your own pieces for any "loose" (undefended) pieces after each opponent move.',
      ];
    } else if (bestForkTargets.length >= 2) {
      concept = 'Missed Double Attack';
      headline = `Missed a fork with ${bestLabel}`;
      whatWentWrong = `${moveLabel} misses a tactical shot that won material immediately (${formatEval(evalBefore)} → ${formatEval(evalAfter)}).`;
      takeaway = 'Always look for squares that attack two valuable or undefended targets at once.';
      checklist = [
        'Spot undefended enemy pieces and the enemy king — they are prime fork targets.',
        'Check knight jumps and queen checks that hit two targets simultaneously.',
      ];
    } else if (classification === 'missed_win' || (bestCaptured && winPctLoss >= 12)) {
      concept = bestCaptured ? 'Missed Winning Capture' : 'Missed Winning Chance';
      headline = bestCaptured
        ? `Missed winning the ${bestCaptured} with ${bestLabel}`
        : `Let a winning advantage slip (${formatEval(evalBefore)} → ${formatEval(evalAfter)})`;
      whatWentWrong = `${moveLabel} gives ${oppName} a way back into the game instead of cashing in on your advantage. ${refutationSentence ?? ''}`.trim();
      takeaway = 'Check all Checks, Captures, and Threats (CCT) before making a quiet move.';
      checklist = [
        'Run the CCT checklist on every turn: Checks → Captures → Threats.',
        'When you are ahead, look for forcing moves that simplify or win material cleanly.',
      ];
    } else if (moveNumber <= 10 && !playedSan.includes('O-O') && (bestLabel === 'O-O' || bestLabel === 'O-O-O')) {
      concept = 'King Safety';
      headline = `Delaying castling gave ${oppName} counterplay`;
      whatWentWrong = `${moveLabel} leaves your king in the center while the position opens up. ${refutationSentence ?? ''}`.trim();
      takeaway = 'Castle early before launching side attacks or opening central files.';
      checklist = [
        'In the opening, aim to develop knights & bishops and castle by move 8–10.',
        'Avoid moving the same piece twice before your king is safe.',
      ];
    } else if (matAfter < matBefore && winPctLoss >= 10) {
      concept = 'Material Loss';
      headline = `${playedSan} loses material unnecessarily`;
      whatWentWrong = `${moveLabel} swings the evaluation from ${formatEval(evalBefore)} to ${formatEval(evalAfter)}. ${refutationSentence ?? ''}`.trim();
      takeaway = 'Calculate recaptures one move deeper before initiating a trade.';
      checklist = [
        'Count the full capture sequence — including any in-between checks (zwischenzug).',
        'Ask if the trade helps your opponent activate a rook or queen.',
      ];
    } else {
      concept =
        classification === 'blunder'
          ? 'Critical Turning Point'
          : classification === 'mistake'
            ? 'Positional Mistake'
            : 'Inaccuracy';
      headline = `${bestLabel} was much stronger than ${playedSan}`;
      whatWentWrong = `${moveLabel} drops your winning chances by ${Math.round(winPctLoss)}% (${formatEval(evalBefore)} → ${formatEval(evalAfter)}). ${refutationSentence ?? ''}`.trim();
      takeaway = `Step through ${bestLabel} on the board to see how ${sideName} keeps the initiative.`;
      checklist = [
        'Before committing, ask: "What is my opponent’s best reply to this move?"',
        'Compare your candidate move against one forcing alternative (check, capture, or threat).',
      ];
    }
  }

  return {
    concept,
    weaknessId: mapConceptToWeakness(concept),
    headline,
    whatWentWrong,
    whyBestWorks,
    takeaway,
    checklist,
    tags: [concept],
  };
}

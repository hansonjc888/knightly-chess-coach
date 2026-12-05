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

const PIECE_CAPS: Record<string, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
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

interface SimulatedLineOutcome {
  endChess: Chess;
  movesPlayed: {
    san: string;
    from: Square;
    to: Square;
    piece: string;
    captured?: string;
    color: PieceColor;
    inCheck: boolean;
    isCheckmate: boolean;
  }[];
}

function simulateUciLine(startFen: string, uciMoves: string[], maxPlies = 5): SimulatedLineOutcome {
  const chess = new Chess(startFen);
  const movesPlayed: SimulatedLineOutcome['movesPlayed'] = [];

  for (const uci of uciMoves.slice(0, maxPlies)) {
    if (!uci || uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      if (!m) break;
      movesPlayed.push({
        san: m.san,
        from: m.from,
        to: m.to,
        piece: m.piece,
        captured: m.captured,
        color: m.color,
        inCheck: chess.inCheck(),
        isCheckmate: chess.isCheckmate(),
      });
    } catch {
      break;
    }
  }

  return { endChess: chess, movesPlayed };
}

function inspectMove(fen: string, uci: string) {
  if (!uci || uci.length < 4) return null;
  const sim = simulateUciLine(fen, [uci], 1);
  if (sim.movesPlayed.length === 0) return null;
  return {
    move: sim.movesPlayed[0],
    endChess: sim.endChess,
  };
}

function detectForkOnMove(fenBefore: string, moveUci: string): string[] {
  const res = inspectMove(fenBefore, moveUci);
  if (!res) return [];

  const chess = res.endChess;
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

/**
 * Translates Stockfish's refutation PV (after the user's mistake) into plain, intuitive human English
 * explaining HOW the mistake actually ends on the board.
 */
function summarizeMistakeEnding(params: {
  fenBefore: string;
  fenAfter: string;
  moverColor: PieceColor;
  oppName: string;
  refutationPvUci: string[];
  refutationPvSan: string[];
  evalAfter: EvalScore;
}): { shortOutcome: string; detailedNarrative: string } {
  const { fenBefore, fenAfter, moverColor, oppName, refutationPvUci, refutationPvSan, evalAfter } =
    params;
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';
  const sign = moverColor === 'w' ? 1 : -1;

  // Check if opponent has forced mate
  if (evalAfter.mate !== null && evalAfter.mate * sign < 0) {
    const mateIn = Math.abs(evalAfter.mate);
    const seq = refutationPvSan.slice(0, 4).join(' ');
    return {
      shortOutcome:
        mateIn === 1
          ? `getting checkmated on the spot by ${refutationPvSan[0] ?? 'the next move'}`
          : `walking straight into a forced checkmate in ${mateIn} (${seq})`,
      detailedNarrative: `Wait a second — look at your king! ${oppName} has ${
        refutationPvSan[0] ? `${refutationPvSan[0]}` : 'a forcing attack'
      }${seq ? ` (${seq})` : ''}, and there is no way out of the mating net.`,
    };
  }

  if (refutationPvUci.length === 0) {
    return {
      shortOutcome: `handing ${oppName} full control of the position`,
      detailedNarrative: `${oppName} seizes the initiative immediately while your pieces lose coordination.`,
    };
  }

  const startChess = new Chess(fenBefore);
  const afterMistakeChess = new Chess(fenAfter);
  const sim = simulateUciLine(fenAfter, refutationPvUci, 4);
  const firstReply = sim.movesPlayed[0];
  const seqText = refutationPvSan.slice(0, 3).join(' → ');

  // Net material change from BEFORE our mistake to the end of Stockfish's 4-ply punishment
  const myNetBefore = countMaterial(startChess, moverColor) - countMaterial(startChess, oppColor);
  const myNetEnd = countMaterial(sim.endChess, moverColor) - countMaterial(sim.endChess, oppColor);
  const pointsLost = myNetBefore - myNetEnd;

  // Check what the opponent's very first reply does!
  if (firstReply) {
    if (firstReply.isCheckmate) {
      return {
        shortOutcome: `immediate checkmate after ${firstReply.san}!`,
        detailedNarrative: `Boom — ${firstReply.san} is checkmate on the spot! Lights out.`,
      };
    }

    const oppFork = detectForkOnMove(fenAfter, refutationPvUci[0]);
    if (oppFork.length >= 2) {
      return {
        shortOutcome: `${oppName} playing ${firstReply.san}, forking your ${oppFork[0]} and ${oppFork[1]}`,
        detailedNarrative: `The second you play that, BAM — ${firstReply.san}! ${oppName} hits your ${oppFork[0]} and ${oppFork[1]} at the exact same time (${seqText}). Something is dropping.`,
      };
    }

    if (firstReply.captured && firstReply.inCheck) {
      const victim = PIECE_NAMES[firstReply.captured];
      return {
        shortOutcome: `${oppName} snapping off your ${victim} WITH CHECK (${firstReply.san}!)`,
        detailedNarrative: `And boom — ${firstReply.san}! ${oppName} takes your ${victim} on ${firstReply.to} with check, so you don't even get time to breathe (${seqText}).`,
      };
    }

    if (firstReply.captured && (PIECE_VALUES[firstReply.captured] ?? 1) >= 3 && pointsLost >= 2) {
      const victim = PIECE_NAMES[firstReply.captured];
      return {
        shortOutcome: `losing your ${victim} on ${firstReply.to} for free to ${firstReply.san}`,
        detailedNarrative: `That leaves your ${victim} on ${firstReply.to} completely hanging! ${oppName} just plays ${firstReply.san} — thank you very much — and pockets ${pointsLost >= 5 ? 'massive material' : `a clean ${victim}`} (${seqText}).`,
      };
    }

    if (firstReply.inCheck) {
      return {
        shortOutcome: `${oppName} crashing in with ${firstReply.san} and ${
          pointsLost >= 2 ? `winning ${pointsLost} points of material` : 'ripping open your king'
        }`,
        detailedNarrative: `Look at ${firstReply.san}! Checking your king with tempo forces you onto the back foot, continuing ${seqText}.`,
      };
    }
  }

  // Check if material drops on the 2nd/3rd move of the punishment (e.g. trapped piece, pin, tactic)
  const bigCaptureLater = sim.movesPlayed.find(
    (m) => m.color === oppColor && m.captured && (PIECE_VALUES[m.captured] ?? 0) >= 3
  );
  if (pointsLost >= 3 && bigCaptureLater && bigCaptureLater.captured) {
    const victim = PIECE_NAMES[bigCaptureLater.captured];
    return {
      shortOutcome: `losing your ${victim} after the tactical sequence ${seqText}`,
      detailedNarrative: `At first glance it looks safe, right? Nope! Follow Stockfish’s punishment: ${seqText} — and at the end of the smoke, your ${victim} on ${bigCaptureLater.to} falls and you’re down ${pointsLost} points of material.`,
    };
  }

  if (pointsLost >= 1) {
    return {
      shortOutcome: `dropping ${pointsLost === 1 ? 'a clean pawn' : `${pointsLost} points of material`} after ${seqText}`,
      detailedNarrative: `After ${seqText}, ${oppName} comes out ahead in material and takes over the board.`,
    };
  }

  // Positional collapse (king stuck in center, passive pieces)
  const myKingExposed =
    !afterMistakeChess.fen().includes(' - ') &&
    firstReply &&
    CENTER_SQUARES.has(firstReply.to);

  if (myKingExposed) {
    return {
      shortOutcome: `${oppName} blowing open the center with ${firstReply.san} while your king is still stuck in the middle`,
      detailedNarrative: `Your king hasn't even castled yet, and ${oppName} immediately punishes you with ${seqText}, seizing central files straight at your king.`,
    };
  }

  return {
    shortOutcome: `${oppName} taking complete control of the board with ${seqText}`,
    detailedNarrative: `That hands the initiative straight over to ${oppName}. After ${seqText}, their pieces swarm into active squares while yours are stuck defending.`,
  };
}

/**
 * Translates Stockfish's best PV (from fenBefore) into intuitive human coaching
 * explaining WHY the engine move works and what plan it sets up.
 */
function summarizeBestPlan(params: {
  fenBefore: string;
  bestMoveUci: string;
  bestMoveSan: string;
  bestPvUci: string[];
  bestPvSan: string[];
  moverColor: PieceColor;
}): { shortBetter: string; detailedWhy: string } {
  const { fenBefore, bestMoveUci, bestMoveSan, bestPvUci, bestPvSan, moverColor } = params;
  const oppColor: PieceColor = moverColor === 'w' ? 'b' : 'w';

  const bestInfo = inspectMove(fenBefore, bestMoveUci);
  const simBest = simulateUciLine(fenBefore, bestPvUci, 4);
  const pvText = bestPvSan.slice(0, 4).join(' → ');

  if (!bestInfo) {
    return {
      shortBetter: `${bestMoveSan} to keep your position rock solid`,
      detailedWhy: `${bestMoveSan} keeps all your pieces coordinated and denies your opponent any free targets.`,
    };
  }

  const m = bestInfo.move;
  const pName = PIECE_NAMES[m.piece];
  const pCap = PIECE_CAPS[m.piece];
  const forkTargets = detectForkOnMove(fenBefore, bestMoveUci);

  // 1. Immediate checkmate!
  if (m.isCheckmate) {
    return {
      shortBetter: `${bestMoveSan} — checkmate on the spot!`,
      detailedWhy: `You literally had ${bestMoveSan} — BOOM, checkmate! Game over, shake hands, collect the rating points.`,
    };
  }

  // 2. Check if best move is a Rook/Queen sacrifice or "THE ROOOOOOK" style forcing tactic!
  const destAttackers = bestInfo.endChess.attackers(m.to, oppColor);
  const destDefenders = bestInfo.endChess.attackers(m.to, moverColor);
  const startChess = new Chess(fenBefore);
  const netBefore = countMaterial(startChess, moverColor) - countMaterial(startChess, oppColor);
  const netAfterPv =
    countMaterial(simBest.endChess, moverColor) - countMaterial(simBest.endChess, oppColor);

  if (
    (m.piece === 'r' || m.piece === 'n' || m.piece === 'b') &&
    destAttackers.length > destDefenders.length &&
    (netAfterPv > netBefore || simBest.movesPlayed.some((x) => x.isCheckmate))
  ) {
    const shout = m.piece === 'r' ? 'THE ROOOOOOK!!' : `A brilliant ${pName} sacrifice!`;
    return {
      shortBetter: `${bestMoveSan}!! sacrificing the ${pName} to unleash ${pvText}`,
      detailedWhy: `${shout} ${bestMoveSan} looks like it hangs a ${pName}, right? Nope — if they take it, follow the sequence: ${pvText}, and you crash through decisively!`,
    };
  }

  // 3. Double attack / Fork
  if (forkTargets.length >= 2) {
    return {
      shortBetter: `${bestMoveSan}, hitting the ${forkTargets[0]} and ${forkTargets[1]} at the same time`,
      detailedWhy: `${bestMoveSan} is a nasty double attack! Your ${pName} lands on ${m.to} and simultaneously targets the ${forkTargets[0]} and ${forkTargets[1]} (${pvText}). They can't save both!`,
    };
  }

  // 4. Rescuing a piece that was attacked on its starting square
  const wasAttackedBefore = startChess.attackers(m.from, oppColor).length > 0;
  if (wasAttackedBefore && m.piece !== 'p' && !m.captured) {
    return {
      shortBetter: `${bestMoveSan} to pull your attacked ${pName} off ${m.from} to safety`,
      detailedWhy: `Danger levels! Your ${pName} on ${m.from} was under fire. Simply playing ${bestMoveSan} steps it to safety on ${m.to} while keeping active control (${pvText}).`,
    };
  }

  // 5. Castling
  if (m.san === 'O-O' || m.san === 'O-O-O') {
    return {
      shortBetter: `${bestMoveSan} to tuck your king to safety and activate your rook`,
      detailedWhy: `Just castle! ${bestMoveSan} gets your king out of the dangerous center in one move and brings your rook straight into the game (${pvText}). Never leave your king in the kitchen when tactics are flying.`,
    };
  }

  // 6. Capture with check
  if (m.captured && m.inCheck) {
    const capName = PIECE_NAMES[m.captured];
    return {
      shortBetter: `${bestMoveSan}, snapping off the ${capName} WITH CHECK`,
      detailedWhy: `${bestMoveSan} wins the ${capName} on ${m.to} with check! Because it's check, your opponent has zero time to counterattack while you keep full control (${pvText}).`,
    };
  }

  // 7. Clean winning capture
  if (m.captured) {
    const capName = PIECE_NAMES[m.captured];
    return {
      shortBetter: `${bestMoveSan}, cleanly winning the ${capName} on ${m.to}`,
      detailedWhy: `${bestMoveSan} simply takes the ${capName} on ${m.to}! Always scan all captures first — Stockfish follows up with ${pvText} and keeps a clean edge.`,
    };
  }

  // 8. Forcing check
  if (m.inCheck) {
    return {
      shortBetter: `${bestMoveSan}, throwing in an immediate check to seize the initiative`,
      detailedWhy: `${bestMoveSan} checks the enemy king right away, forcing them onto the defensive and setting up ${pvText}.`,
    };
  }

  // 9. Centralization / active development
  if (CENTER_SQUARES.has(m.to) && (m.piece === 'p' || m.piece === 'n' || m.piece === 'b')) {
    return {
      shortBetter: `${bestMoveSan}, planting your ${pName} on the strong central ${m.to} square`,
      detailedWhy: `${pCap} to ${m.to} (${bestMoveSan}) claims key central territory, shuts down your opponent's counterplay, and continues smoothly with ${pvText}.`,
    };
  }

  return {
    shortBetter: `${bestMoveSan}, coordinating your pieces with ${pvText}`,
    detailedWhy: `Instead of rushing, ${bestMoveSan} improves your worst-placed piece, keeps everything defended, and sets up the clean plan ${pvText}.`,
  };
}

export function generateCoachingExplanation(params: {
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  bestMoveSan: string;
  bestMoveUci: string;
  bestPvUci?: string[];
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
    bestPvUci = bestMoveUci ? [bestMoveUci] : [],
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

  const oppName = color === 'w' ? 'Black' : 'White';
  const moveLabel = color === 'w' ? `${moveNumber}. ${playedSan}` : `${moveNumber}... ${playedSan}`;
  const bestLabel = bestMoveSan || bestMoveUci;

  // 1. TOP ENGINE MOVE — Gotham "100% Accuracy" energy!
  if (classification === 'best') {
    const info = inspectMove(fenBefore, playedUci);
    let concept = 'Top Engine Move';
    let headline = `Top Engine Choice: ${playedSan}!`;
    let levyCallout = `100% Stockfish approved! ${moveLabel} is the exact top move on the board (${formatEval(evalAfter)}).`;
    let whatWentWrong = `Zero complaints here — ${moveLabel} keeps maximum pressure and gives ${oppName} nothing.`;

    if (info?.move.isCheckmate) {
      concept = 'Checkmate';
      headline = `BOOM! ${playedSan} — Checkmate!`;
      levyCallout = `LIGHTS OUT!! ${moveLabel} ends the game on the spot!`;
      whatWentWrong = `Clinical finish. You spotted the mating net and closed the door completely.`;
    } else if (info?.move.captured) {
      const cap = PIECE_NAMES[info.move.captured];
      concept = 'Accurate Capture';
      headline = `Cleanly snapping off the ${cap}: ${playedSan}!`;
      levyCallout = `Thank you very much! ${moveLabel} grabs the ${cap} and matches Stockfish's #1 move (${formatEval(evalAfter)}).`;
      whatWentWrong = `Accurate calculation — you took the material without allowing any counter-tricks.`;
    } else if (info?.move.san === 'O-O' || info?.move.san === 'O-O-O') {
      concept = 'King Safety';
      headline = `Smart & Safe: ${playedSan}`;
      levyCallout = `Tuck the king away, bring the rook to the party! ${moveLabel} is textbook chess.`;
      whatWentWrong = `Your king is safe and your rook is ready to enter the central files.`;
    }

    return {
      concept,
      weaknessId: mapConceptToWeakness(concept),
      headline,
      levyCallout,
      whatWentWrong,
      whyBestWorks: 'You already found the strongest move in the position!',
      takeaway: 'Keep stacking accurate moves like this — you’re playing like an engine.',
      checklist: [],
      tags: [concept],
    };
  }

  // 2. GOOD MOVE
  if (classification === 'good') {
    const betterSummary = bestLabel
      ? summarizeBestPlan({
          fenBefore,
          bestMoveUci,
          bestMoveSan: bestLabel,
          bestPvUci,
          bestPvSan,
          moverColor: color,
        })
      : null;

    return {
      concept: 'Solid Move',
      weaknessId: 'calculation_endgame',
      headline: `Solid & Playable: ${playedSan}`,
      levyCallout:
        bestLabel && bestLabel !== playedSan
          ? `${moveLabel} is totally fine (${formatEval(evalAfter)}), though Stockfish slightly preferred ${betterSummary?.shortBetter ?? bestLabel}.`
          : `${moveLabel} keeps everything solid and under control (${formatEval(evalAfter)}).`,
      whatWentWrong: `Nothing dramatic went wrong — ${moveLabel} is a healthy human move that keeps your structure intact.`,
      whyBestWorks: betterSummary?.detailedWhy ?? 'Maintains solid piece coordination.',
      takeaway: 'Solid move! Compare it with the engine’s nuance if you want to squeeze extra pressure.',
      checklist: [],
      tags: ['Playable'],
    };
  }

  // 3. MISTAKES, BLUNDERS, MISSED WINS, INACCURACIES — Levy-style intuitive storytelling!
  const ending = summarizeMistakeEnding({
    fenBefore,
    fenAfter,
    moverColor: color,
    oppName,
    refutationPvUci,
    refutationPvSan,
    evalAfter,
  });

  const better = summarizeBestPlan({
    fenBefore,
    bestMoveUci,
    bestMoveSan: bestLabel,
    bestPvUci,
    bestPvSan,
    moverColor: color,
  });

  // Core user-requested formula in Levy's punchy voice:
  // "This mistake ends with XXXXX, and it's much better to play XXXXX!"
  const opener =
    classification === 'blunder'
      ? `Oh no, not ${playedSan}!!`
      : classification === 'missed_win'
        ? `You had them on the ropes!`
        : classification === 'mistake'
          ? `Hold the phone on ${playedSan}!`
          : `Careful with ${playedSan} —`;

  const levyCallout = `${opener} This move ends with ${ending.shortOutcome} — it’s much better to play ${better.shortBetter}!`;

  const sign = color === 'w' ? 1 : -1;
  const hadMateForMe = evalBefore.mate !== null && evalBefore.mate * sign > 0;
  const nowMateAgainstMe = evalAfter.mate !== null && evalAfter.mate * sign < 0;
  const hadMateAgainstMe = evalBefore.mate !== null && evalBefore.mate * sign < 0;

  let concept = 'Tactical Slip';
  let headline = '';
  let checklist: string[] = [];

  if (nowMateAgainstMe && !hadMateAgainstMe) {
    const mateIn = Math.abs(evalAfter.mate!);
    concept = 'Allowed Checkmate';
    headline = ` Danger Alert: ${playedSan} walks into Mate in ${mateIn}!`;
    checklist = [
      'Before touching a piece, ask: "Does my opponent have a check or mate threat right now?"',
      'Guard key squares around your king (f2/f7, g2/g7, and your back rank).',
    ];
  } else if (hadMateForMe && (evalAfter.mate === null || evalAfter.mate * sign <= 0)) {
    const mateIn = Math.abs(evalBefore.mate!);
    concept = 'Missed Checkmate';
    headline = `You missed Forced Mate in ${mateIn} (${bestLabel}!)`;
    checklist = [
      'Always scan ALL checks first when the enemy king looks boxed in!',
      'Look for Queen + Helper batteries or back-rank checks before playing a quiet move.',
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
      headline = `One-Move Blunder: ${playedSan} hangs your ${pName} on ${toSq}!`;
      checklist = [
        `Count attackers vs. defenders on ${toSq} BEFORE letting go of your ${pName}.`,
        'Watch out for sneaky long-range bishops, queens, and pawn captures.',
      ];
    } else if (newlyHanging.length > 0) {
      const target = newlyHanging[0];
      concept = 'Undefended Piece';
      headline = `Wait — ${playedSan} abandons your ${PIECE_NAMES[target.type]} on ${target.square}!`;
      checklist = [
        'Before moving a piece, ask: "What job was this piece doing on Defense?"',
        'Loose pieces drop off (LPDO) — keep your minor pieces protected!',
      ];
    } else if (bestForkTargets.length >= 2) {
      concept = 'Missed Double Attack';
      headline = `Missed Tactical Shot: ${bestLabel} forks two targets!`;
      checklist = [
        'Look for undefended pieces and the enemy king — they are magnets for forks.',
        'Always check knight jumps and queen checks that hit two targets at once.',
      ];
    } else if (classification === 'missed_win' || (bestCaptured && winPctLoss >= 12)) {
      concept = bestCaptured ? 'Missed Winning Capture' : 'Missed Winning Chance';
      headline = bestCaptured
        ? `Free ${PIECE_CAPS[bestInfo!.move.captured!]} Missed: ${bestLabel} was right there!`
        : `Missed Knockout Punch: ${bestLabel} was crushing!`;
      checklist = [
        'Use the Gotham Checklist every single turn: Checks → Captures → Attacks!',
        'When your opponent makes a weird move, pause and ask what they just left undefended.',
      ];
    } else if (
      moveNumber <= 10 &&
      !playedSan.includes('O-O') &&
      (bestLabel === 'O-O' || bestLabel === 'O-O-O')
    ) {
      concept = 'King Safety';
      headline = `Get Your King Out of the Center! (${bestLabel} instead of ${playedSan})`;
      checklist = [
        'Develop knights & bishops and castle BEFORE starting a fight on the side of the board.',
        'An uncastled king on e1/e8 is a tactical magnet for pins and checks.',
      ];
    } else if (matAfter < matBefore && winPctLoss >= 10) {
      concept = 'Material Loss';
      headline = `Bad Trade Alert: ${playedSan} bleeds material!`;
      checklist = [
        'Calculate one move deeper at the end of every capture chain.',
        'Watch for "Danger Levels" — can your opponent counter-attack something worth even more?',
      ];
    } else {
      concept =
        classification === 'blunder'
          ? 'Critical Turning Point'
          : classification === 'mistake'
            ? 'Positional Mistake'
            : 'Inaccuracy';
      headline = `${bestLabel} outclasses ${playedSan} (${formatEval(evalBefore)} → ${formatEval(evalAfter)})`;
      checklist = [
        'Always ask: "What does my opponent WANT to play on their next move?"',
        'Run Checks → Captures → Attacks before settling on a passive move.',
      ];
    }
  }

  return {
    concept,
    weaknessId: mapConceptToWeakness(concept),
    headline,
    levyCallout,
    whatWentWrong: ending.detailedNarrative,
    whyBestWorks: better.detailedWhy,
    takeaway: `Checks, Captures, Attacks! Spot why ${bestLabel} works and drill the 5 matching pattern puzzles below.`,
    checklist,
    tags: [concept],
  };
}

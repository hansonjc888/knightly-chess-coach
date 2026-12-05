import { Chess, type Square } from 'chess.js';
import type { CoachingExplanation, EvalScore, MoveClassification, PieceColor } from '../types/chess';
import { generateCoachingExplanation } from './coachExplainer';
import { cpToWhiteWinPct } from './stockfishEngine';

export interface WhyOption {
  id: string;
  label: string;
  isCorrect: boolean;
  feedback: string;
}

export interface MoveOption {
  id: string;
  uci: string;
  san: string;
  isCorrect: boolean;
  feedback: string;
}

export interface MistakeQuiz {
  fenBefore: string;
  fenAfterMistake: string;
  playedSan: string;
  playedUci: string;
  bestMoveSan: string;
  bestMoveUci: string;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  winPctLoss: number;
  classification: MoveClassification;
  coaching: CoachingExplanation;
  whyOptions: WhyOption[];
  moveOptions: MoveOption[];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uciToSan(fen: string, uci: string): string {
  if (!uci || uci.length < 4) return uci;
  try {
    const c = new Chess(fen);
    const m = c.move({
      from: uci.slice(0, 2) as Square,
      to: uci.slice(2, 4) as Square,
      promotion: uci.length === 5 ? uci[4] : undefined,
    });
    return m?.san ?? uci;
  } catch {
    return uci;
  }
}

function uciLineToSan(fen: string, ucis: string[], maxLen = 5): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const uci of ucis.slice(0, maxLen)) {
    if (!uci || uci.length < 4) break;
    try {
      const m = c.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      if (!m) break;
      out.push(m.san);
    } catch {
      break;
    }
  }
  return out;
}

const DISTRACTOR_REASONS: { conceptKey: string; text: string }[] = [
  {
    conceptKey: 'Hanging Piece',
    text: 'It steps a piece onto an attacked square with too few defenders.',
  },
  {
    conceptKey: 'Undefended Piece',
    text: 'It leaves one of your pieces undefended and ready to be captured.',
  },
  {
    conceptKey: 'Allowed Checkmate',
    text: 'It exposes your king to a forced checkmate sequence.',
  },
  {
    conceptKey: 'Missed Checkmate',
    text: 'It misses a forced checkmate against the opponent’s king.',
  },
  {
    conceptKey: 'Missed Winning Capture',
    text: 'It misses an immediate winning capture or tactical gain.',
  },
  {
    conceptKey: 'Missed Double Attack',
    text: 'It overlooks a fork that attacks two enemy targets at once.',
  },
  {
    conceptKey: 'King Safety',
    text: 'It delays king safety and lets the opponent open lines against your king.',
  },
  {
    conceptKey: 'Material Loss',
    text: 'It gives up material unnecessarily in the upcoming exchanges.',
  },
  {
    conceptKey: 'Endgame',
    text: 'It creates an isolated backward pawn on the queenside.',
  },
  {
    conceptKey: 'Stalemate',
    text: 'It accidentally allows the opponent to force a stalemate.',
  },
];

function buildWhyOptions(coaching: CoachingExplanation): WhyOption[] {
  const correctSummary =
    coaching.headline.length <= 86 ? coaching.headline : coaching.whatWentWrong.slice(0, 86) + '…';

  const correct: WhyOption = {
    id: 'why-correct',
    label: correctSummary,
    isCorrect: true,
    feedback: coaching.whatWentWrong,
  };

  // Pick 2 distinct distractors whose conceptKey does not match coaching.concept
  const candidates = shuffle(
    DISTRACTOR_REASONS.filter(
      (d) =>
        d.conceptKey.toLowerCase() !== coaching.concept.toLowerCase() &&
        !coaching.headline.toLowerCase().includes(d.conceptKey.toLowerCase())
    )
  ).slice(0, 2);

  const distractors: WhyOption[] = candidates.map((d, idx) => ({
    id: `why-dist-${idx}`,
    label: d.text,
    isCorrect: false,
    feedback: `Not quite — look closer at the board: the key issue here is "${coaching.concept}".`,
  }));

  return shuffle([correct, ...distractors]);
}

function buildMoveOptions(params: {
  fenBefore: string;
  playedUci: string;
  bestMoveUci: string;
  bestMoveSan: string;
  multiPvLines: { cp: number; mate: number | null; moveUci: string }[];
  userColor: PieceColor;
  whyBestWorks: string;
}): MoveOption[] {
  const { fenBefore, playedUci, bestMoveUci, bestMoveSan, multiPvLines, userColor, whyBestWorks } =
    params;

  const chess = new Chess(fenBefore);
  const allLegal = chess.moves({ verbose: true });

  const bestLine = multiPvLines[0];
  const bestWinPct = bestLine
    ? userColor === 'w'
      ? cpToWhiteWinPct(bestLine.cp, bestLine.mate)
      : 100 - cpToWhiteWinPct(bestLine.cp, bestLine.mate)
    : 50;

  // Exclude the played mistake AND any top move that's virtually tied with the best move (< 2.5% diff)
  const nearEqualUcis = new Set<string>([bestMoveUci.slice(0, 4), playedUci.slice(0, 4)]);
  for (const line of multiPvLines.slice(1)) {
    const wp =
      userColor === 'w'
        ? cpToWhiteWinPct(line.cp, line.mate)
        : 100 - cpToWhiteWinPct(line.cp, line.mate);
    if (Math.abs(bestWinPct - wp) < 2.5) {
      nearEqualUcis.add(line.moveUci.slice(0, 4));
    }
  }

  // Prefer plausible distractors: other MultiPV moves that are clearly worse, then other legal moves
  const distractorPool: { uci: string; san: string }[] = [];
  const seen = new Set<string>(nearEqualUcis);

  for (const line of multiPvLines.slice(1)) {
    const base = line.moveUci.slice(0, 4);
    if (!seen.has(base)) {
      seen.add(base);
      distractorPool.push({ uci: line.moveUci, san: uciToSan(fenBefore, line.moveUci) });
    }
  }

  for (const m of shuffle(allLegal)) {
    if (distractorPool.length >= 6) break;
    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    const base = uci.slice(0, 4);
    if (!seen.has(base)) {
      seen.add(base);
      distractorPool.push({ uci, san: m.san });
    }
  }

  const chosenDistractors = distractorPool.slice(0, 3);

  const options: MoveOption[] = [
    {
      id: 'move-best',
      uci: bestMoveUci,
      san: bestMoveSan,
      isCorrect: true,
      feedback: `Spot on! ${whyBestWorks}`,
    },
    ...chosenDistractors.map((d, idx) => ({
      id: `move-dist-${idx}`,
      uci: d.uci,
      san: d.san,
      isCorrect: false,
      feedback: `${d.san} is legal, but there is a stronger move that directly addresses the position.`,
    })),
  ];

  return shuffle(options);
}

export function createMistakeQuiz(params: {
  fenBefore: string;
  fenAfterMistake: string;
  playedSan: string;
  playedUci: string;
  userColor: PieceColor;
  moveNumber: number;
  multiPvBefore: { cp: number; mate: number | null; moveUci: string; pvUci: string[] }[];
  evalAfterRaw: { cp: number; mate: number | null; bestMoveUci: string; pvUci: string[] };
}): MistakeQuiz | null {
  const {
    fenBefore,
    fenAfterMistake,
    playedSan,
    playedUci,
    userColor,
    moveNumber,
    multiPvBefore,
    evalAfterRaw,
  } = params;

  const topBefore = multiPvBefore[0];
  if (!topBefore || !topBefore.moveUci) return null;

  const evalBefore: EvalScore = {
    cp: topBefore.cp,
    mate: topBefore.mate,
    whiteWinPct: cpToWhiteWinPct(topBefore.cp, topBefore.mate),
  };
  const evalAfter: EvalScore = {
    cp: evalAfterRaw.cp,
    mate: evalAfterRaw.mate,
    whiteWinPct: cpToWhiteWinPct(evalAfterRaw.cp, evalAfterRaw.mate),
  };

  const moverWinBefore =
    userColor === 'w' ? evalBefore.whiteWinPct : 100 - evalBefore.whiteWinPct;
  const moverWinAfter =
    userColor === 'w' ? evalAfter.whiteWinPct : 100 - evalAfter.whiteWinPct;
  const winPctLoss = Math.max(0, moverWinBefore - moverWinAfter);

  const sign = userColor === 'w' ? 1 : -1;
  const walkedIntoMate =
    evalAfter.mate !== null &&
    evalAfter.mate * sign < 0 &&
    !(evalBefore.mate !== null && evalBefore.mate * sign < 0);

  // Only interrupt on key mistakes: Blunder (>=20%), Missed Win, Mistake (>=10%), or walking into mate
  if (playedUci.slice(0, 4) === topBefore.moveUci.slice(0, 4)) return null;
  if (!walkedIntoMate && winPctLoss < 10) return null;

  let classification: MoveClassification = 'mistake';
  if (walkedIntoMate || winPctLoss >= 20) classification = 'blunder';
  else if (moverWinBefore >= 78 && moverWinAfter <= 62 && winPctLoss >= 14) {
    classification = 'missed_win';
  }

  const bestMoveUci = topBefore.moveUci;
  const bestPvSan = uciLineToSan(fenBefore, topBefore.pvUci, 5);
  const bestMoveSan = bestPvSan[0] ?? uciToSan(fenBefore, bestMoveUci);

  const refutationPvUci =
    evalAfterRaw.pvUci.length > 0
      ? evalAfterRaw.pvUci.slice(0, 5)
      : evalAfterRaw.bestMoveUci
        ? [evalAfterRaw.bestMoveUci]
        : [];
  const refutationPvSan = uciLineToSan(fenAfterMistake, refutationPvUci, 5);

  const coaching = generateCoachingExplanation({
    fenBefore,
    fenAfter: fenAfterMistake,
    playedSan,
    playedUci,
    bestMoveSan,
    bestMoveUci,
    bestPvUci: topBefore.pvUci,
    bestPvSan,
    refutationPvUci,
    refutationPvSan,
    color: userColor,
    moveNumber,
    evalBefore,
    evalAfter,
    winPctLoss,
    classification,
  });

  const whyOptions = buildWhyOptions(coaching);
  const moveOptions = buildMoveOptions({
    fenBefore,
    playedUci,
    bestMoveUci,
    bestMoveSan,
    multiPvLines: multiPvBefore,
    userColor,
    whyBestWorks: coaching.whyBestWorks,
  });

  return {
    fenBefore,
    fenAfterMistake,
    playedSan,
    playedUci,
    bestMoveSan,
    bestMoveUci,
    evalBefore,
    evalAfter,
    winPctLoss,
    classification,
    coaching,
    whyOptions,
    moveOptions,
  };
}

import type { WeaknessCategory } from '../data/weaknessPuzzles';

export type PieceColor = 'w' | 'b';

export type MoveClassification =
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'missed_win';

export interface EvalScore {
  /** Centipawns from White's perspective (+ favors White, - favors Black) */
  cp: number;
  /** Mate in N moves from White's perspective (+ White mates, - Black mates) */
  mate: number | null;
  /** White winning probability from 0 to 100 */
  whiteWinPct: number;
}

export interface CoachingExplanation {
  concept: string;
  weaknessId: WeaknessCategory;
  headline: string;
  levyCallout: string;
  whatWentWrong: string;
  whyBestWorks: string;
  takeaway: string;
  checklist: string[];
  tags: string[];
}

export interface AnalyzedMove {
  /** 1-indexed ply (half-move) number */
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  /** Win probability lost by the moving player (0 to 100) */
  winPctLoss: number;
  /** Best move in UCI from fenBefore */
  bestMoveUci: string;
  /** Best move in SAN from fenBefore */
  bestMoveSan: string;
  /** Principal variation in UCI from fenBefore */
  bestPvUci: string[];
  /** Principal variation in SAN from fenBefore */
  bestPvSan: string[];
  /** Opponent's best refutation line in UCI from fenAfter */
  refutationPvUci: string[];
  /** Opponent's best refutation line in SAN from fenAfter */
  refutationPvSan: string[];
  classification: MoveClassification;
  isCritical: boolean;
  coaching: CoachingExplanation;
}

export interface GamePlayerInfo {
  username: string;
  rating: number | null;
  result: string;
}

export interface ChessComGame {
  id: string;
  url: string;
  pgn: string;
  timeClass: 'rapid' | 'blitz' | 'bullet' | 'daily' | 'other';
  timeControl: string;
  endTime: number;
  white: GamePlayerInfo;
  black: GamePlayerInfo;
  userColor: PieceColor | null;
  openingName: string;
  source: 'chess.com' | 'pgn' | 'sample';
}

export interface GameSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  counts: Record<PieceColor, Record<MoveClassification, number>>;
}

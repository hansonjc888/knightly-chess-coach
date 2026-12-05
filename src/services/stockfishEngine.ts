import { Chess, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  EvalScore,
  GameSummary,
  MoveClassification,
  PieceColor,
} from '../types/chess';
import { generateCoachingExplanation } from './coachExplainer';

interface RawPositionEval {
  cp: number;
  mate: number | null;
  bestMoveUci: string;
  pvUci: string[];
}

export function cpToWhiteWinPct(cp: number, mate: number | null): number {
  if (mate !== null) {
    return mate > 0 ? 100 : 0;
  }
  const clamped = Math.max(-1500, Math.min(1500, cp));
  const winPct = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(0, Math.min(100, winPct));
}

function uciLineToSan(fen: string, uciMoves: string[], maxLen = 6): string[] {
  const chess = new Chess(fen);
  const result: string[] = [];
  for (const uci of uciMoves.slice(0, maxLen)) {
    if (!uci || uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length === 5 ? uci[4] : undefined,
      });
      if (!m) break;
      result.push(m.san);
    } catch {
      break;
    }
  }
  return result;
}

function classifyMove(params: {
  playedUci: string;
  bestMoveUci: string;
  moverWinBefore: number;
  moverWinAfter: number;
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  color: PieceColor;
}): { classification: MoveClassification; isCritical: boolean; winPctLoss: number } {
  const { playedUci, bestMoveUci, moverWinBefore, moverWinAfter, evalBefore, evalAfter, color } =
    params;
  const winPctLoss = Math.max(0, moverWinBefore - moverWinAfter);
  const sign = color === 'w' ? 1 : -1;

  const walkedIntoMate =
    evalAfter.mate !== null &&
    evalAfter.mate * sign < 0 &&
    !(evalBefore.mate !== null && evalBefore.mate * sign < 0);

  if (playedUci === bestMoveUci || winPctLoss < 1.2) {
    return { classification: 'best', isCritical: false, winPctLoss };
  }
  if (walkedIntoMate || winPctLoss >= 20) {
    return { classification: 'blunder', isCritical: true, winPctLoss };
  }
  if (moverWinBefore >= 78 && moverWinAfter <= 62 && winPctLoss >= 14) {
    return { classification: 'missed_win', isCritical: true, winPctLoss };
  }
  if (winPctLoss >= 10) {
    return { classification: 'mistake', isCritical: true, winPctLoss };
  }
  if (winPctLoss >= 5) {
    return { classification: 'inaccuracy', isCritical: false, winPctLoss };
  }
  return { classification: 'good', isCritical: false, winPctLoss };
}

export function computeGameSummary(moves: AnalyzedMove[]): GameSummary {
  const counts: GameSummary['counts'] = {
    w: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, missed_win: 0 },
    b: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, missed_win: 0 },
  };
  const accScores: Record<PieceColor, number[]> = { w: [], b: [] };

  for (const m of moves) {
    counts[m.color][m.classification] += 1;
    const moveAcc = Math.max(
      0,
      Math.min(100, 103.1668 * Math.exp(-0.04354 * m.winPctLoss) - 3.1669)
    );
    accScores[m.color].push(moveAcc);
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 0 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  return {
    whiteAccuracy: avg(accScores.w),
    blackAccuracy: avg(accScores.b),
    counts,
  };
}

class StockfishWorkerClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;

  private ensureWorker(): Promise<void> {
    if (this.worker && this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const w = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = w;

        const onInit = (e: MessageEvent) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');
          if (line.includes('uciok')) {
            w.postMessage('setoption name Hash value 32');
            w.postMessage('isready');
          } else if (line.includes('readyok')) {
            w.removeEventListener('message', onInit);
            resolve();
          }
        };

        w.addEventListener('message', onInit);
        w.addEventListener('error', (err) => {
          reject(new Error(`Stockfish worker failed: ${err.message}`));
        });
        w.postMessage('uci');
      } catch (err) {
        reject(err);
      }
    });

    return this.readyPromise;
  }

  public stop(): void {
    this.worker?.postMessage('stop');
  }

  public async evaluateFen(fen: string, depth = 12): Promise<RawPositionEval> {
    await this.ensureWorker();
    const w = this.worker!;

    return new Promise<RawPositionEval>((resolve) => {
      let lastCp = 0;
      let lastMate: number | null = null;
      let lastPv: string[] = [];

      const onMsg = (e: MessageEvent) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');

        if (line.startsWith('info ') && line.includes(' score ')) {
          const cpMatch = line.match(/score cp (-?\d+)/);
          const mateMatch = line.match(/score mate (-?\d+)/);
          const pvMatch = line.match(/\spv\s+(.+)$/);

          if (mateMatch) {
            lastMate = parseInt(mateMatch[1], 10);
            lastCp = lastMate > 0 ? 10000 : -10000;
          } else if (cpMatch) {
            lastMate = null;
            lastCp = parseInt(cpMatch[1], 10);
          }

          if (pvMatch?.[1]) {
            lastPv = pvMatch[1].trim().split(/\s+/);
          }
        } else if (line.startsWith('bestmove ')) {
          w.removeEventListener('message', onMsg);
          const parts = line.split(/\s+/);
          const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : '';

          const sideToMove = fen.split(' ')[1];
          const flip = sideToMove === 'b' ? -1 : 1;

          resolve({
            cp: lastCp * flip,
            mate: lastMate !== null ? lastMate * flip : null,
            bestMoveUci,
            pvUci: lastPv,
          });
        }
      };

      w.addEventListener('message', onMsg);
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${depth}`);
    });
  }

  public async evaluateMultiPv(
    fen: string,
    depth = 11,
    multiPv = 3
  ): Promise<{ cp: number; mate: number | null; moveUci: string; pvUci: string[] }[]> {
    await this.ensureWorker();
    const w = this.worker!;

    return new Promise((resolve) => {
      const lines = new Map<number, { cp: number; mate: number | null; pvUci: string[] }>();

      const onMsg = (e: MessageEvent) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');

        if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
          const mpvMatch = line.match(/multipv (\d+)/);
          const idx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
          const cpMatch = line.match(/score cp (-?\d+)/);
          const mateMatch = line.match(/score mate (-?\d+)/);
          const pvMatch = line.match(/\spv\s+(.+)$/);

          let cp = 0;
          let mate: number | null = null;
          if (mateMatch) {
            mate = parseInt(mateMatch[1], 10);
            cp = mate > 0 ? 10000 : -10000;
          } else if (cpMatch) {
            cp = parseInt(cpMatch[1], 10);
          }

          if (pvMatch?.[1]) {
            lines.set(idx, { cp, mate, pvUci: pvMatch[1].trim().split(/\s+/) });
          }
        } else if (line.startsWith('bestmove ')) {
          w.removeEventListener('message', onMsg);
          w.postMessage('setoption name MultiPV value 1');

          const sideToMove = fen.split(' ')[1];
          const flip = sideToMove === 'b' ? -1 : 1;

          const sorted = Array.from(lines.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([, val]) => ({
              cp: val.cp * flip,
              mate: val.mate !== null ? val.mate * flip : null,
              moveUci: val.pvUci[0] ?? '',
              pvUci: val.pvUci,
            }))
            .filter((item) => item.moveUci.length >= 4);

          resolve(sorted);
        }
      };

      w.addEventListener('message', onMsg);
      w.postMessage(`setoption name Skill Level value 20`);
      w.postMessage(`setoption name MultiPV value ${multiPv}`);
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${depth}`);
    });
  }

  public async getBotMove(fen: string, skillLevel: number, depth: number): Promise<string> {
    await this.ensureWorker();
    const w = this.worker!;

    return new Promise<string>((resolve) => {
      const onMsg = (e: MessageEvent) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');
        if (line.startsWith('bestmove ')) {
          w.removeEventListener('message', onMsg);
          w.postMessage('setoption name Skill Level value 20');
          const parts = line.split(/\s+/);
          resolve(parts[1] && parts[1] !== '(none)' ? parts[1] : '');
        }
      };

      w.addEventListener('message', onMsg);
      w.postMessage('setoption name MultiPV value 1');
      w.postMessage(`setoption name Skill Level value ${skillLevel}`);
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${depth}`);
    });
  }

  public terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
  }
}

export const stockfishClient = new StockfishWorkerClient();

export interface ParsedGameState {
  fens: string[];
  moves: {
    ply: number;
    moveNumber: number;
    color: PieceColor;
    san: string;
    uci: string;
    from: string;
    to: string;
    fenBefore: string;
    fenAfter: string;
  }[];
}

export function parsePgnMoves(pgn: string): ParsedGameState {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const history = chess.history({ verbose: true });

  const replay = new Chess();
  const fens: string[] = [replay.fen()];
  const moves: ParsedGameState['moves'] = [];

  history.forEach((m, idx) => {
    const fenBefore = replay.fen();
    replay.move(m.san);
    const fenAfter = replay.fen();
    fens.push(fenAfter);

    moves.push({
      ply: idx + 1,
      moveNumber: Math.floor(idx / 2) + 1,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion ?? ''}`,
      from: m.from,
      to: m.to,
      fenBefore,
      fenAfter,
    });
  });

  return { fens, moves };
}

export async function analyzeGameWithStockfish(
  parsed: ParsedGameState,
  options: {
    depth: number;
    signal: AbortSignal;
    onProgress: (completed: number, total: number, analyzedSoFar: AnalyzedMove[]) => void;
  }
): Promise<AnalyzedMove[]> {
  const { depth, signal, onProgress } = options;
  const totalPositions = parsed.fens.length;
  const evals: RawPositionEval[] = [];
  const analyzed: AnalyzedMove[] = [];

  for (let i = 0; i < totalPositions; i++) {
    if (signal.aborted) {
      stockfishClient.stop();
      throw new DOMException('Analysis aborted', 'AbortError');
    }

    const fen = parsed.fens[i];
    const checkChess = new Chess(fen);

    let posEval: RawPositionEval;
    if (checkChess.isCheckmate()) {
      const winnerSign = checkChess.turn() === 'w' ? -1 : 1;
      posEval = { cp: winnerSign * 10000, mate: winnerSign * 0, bestMoveUci: '', pvUci: [] };
    } else if (checkChess.isDraw()) {
      posEval = { cp: 0, mate: null, bestMoveUci: '', pvUci: [] };
    } else {
      posEval = await stockfishClient.evaluateFen(fen, depth);
    }

    evals.push(posEval);

    if (i > 0) {
      const move = parsed.moves[i - 1];
      const beforeRaw = evals[i - 1];
      const afterRaw = evals[i];

      const evalBefore: EvalScore = {
        cp: beforeRaw.cp,
        mate: beforeRaw.mate,
        whiteWinPct: cpToWhiteWinPct(beforeRaw.cp, beforeRaw.mate),
      };
      const evalAfter: EvalScore = {
        cp: afterRaw.cp,
        mate: afterRaw.mate,
        whiteWinPct: cpToWhiteWinPct(afterRaw.cp, afterRaw.mate),
      };

      const moverWinBefore =
        move.color === 'w' ? evalBefore.whiteWinPct : 100 - evalBefore.whiteWinPct;
      const moverWinAfter =
        move.color === 'w' ? evalAfter.whiteWinPct : 100 - evalAfter.whiteWinPct;

      const bestPvUci = (
        beforeRaw.pvUci.length > 0 ? beforeRaw.pvUci : beforeRaw.bestMoveUci ? [beforeRaw.bestMoveUci] : []
      ).slice(0, 6);
      const bestPvSan = uciLineToSan(move.fenBefore, bestPvUci, 6);
      const bestMoveSan = bestPvSan[0] ?? beforeRaw.bestMoveUci;

      const refutationPvUci = (
        afterRaw.pvUci.length > 0 ? afterRaw.pvUci : afterRaw.bestMoveUci ? [afterRaw.bestMoveUci] : []
      ).slice(0, 6);
      const refutationPvSan = uciLineToSan(move.fenAfter, refutationPvUci, 6);

      const { classification, isCritical, winPctLoss } = classifyMove({
        playedUci: move.uci,
        bestMoveUci: beforeRaw.bestMoveUci,
        moverWinBefore,
        moverWinAfter,
        evalBefore,
        evalAfter,
        color: move.color,
      });

      const coaching = generateCoachingExplanation({
        fenBefore: move.fenBefore,
        fenAfter: move.fenAfter,
        playedSan: move.san,
        playedUci: move.uci,
        bestMoveSan,
        bestMoveUci: beforeRaw.bestMoveUci,
        bestPvUci,
        bestPvSan,
        refutationPvUci,
        refutationPvSan,
        color: move.color,
        moveNumber: move.moveNumber,
        evalBefore,
        evalAfter,
        winPctLoss,
        classification,
      });

      analyzed.push({
        ...move,
        evalBefore,
        evalAfter,
        winPctLoss,
        bestMoveUci: beforeRaw.bestMoveUci,
        bestMoveSan,
        bestPvUci,
        bestPvSan,
        refutationPvUci,
        refutationPvSan,
        classification,
        isCritical,
        coaching,
      });
    }

    onProgress(i + 1, totalPositions, [...analyzed]);
  }

  return analyzed;
}

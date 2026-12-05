import type { PieceColor } from '../types/chess';

export type WeaknessCategory =
  | 'hanging_piece'
  | 'mating_attack'
  | 'fork_double_attack'
  | 'tactical_capture'
  | 'opening_king_safety'
  | 'calculation_endgame';

export interface ChessPuzzle {
  id: string;
  title: string;
  fen: string;
  sideToMove: PieceColor;
  /** Solution move in UCI (e.g. 'd1d8') */
  solutionUci: string;
  /** Solution move in SAN (e.g. 'Rd8#') */
  solutionSan: string;
  hint: string;
  explanation: string;
}

export interface WeaknessProfile {
  id: WeaknessCategory;
  title: string;
  weaknessSummary: string;
  trainingGoal: string;
  puzzles: ChessPuzzle[];
}

export const WEAKNESS_PROFILES: Record<WeaknessCategory, WeaknessProfile> = {
  hanging_piece: {
    id: 'hanging_piece',
    title: 'Hanging & Undefended Pieces',
    weaknessSummary:
      'You dropped a piece to a direct capture or left a piece undefended after shifting its protector. Training board-wide defender awareness immediately cuts down one-move blunders.',
    trainingGoal: 'Spot undefended targets and punish loose pieces cleanly.',
    puzzles: [
      {
        id: 'hp-1',
        title: 'Punish the Undefended Queen',
        fen: 'r1b2rk1/ppp2ppp/2n5/3q4/3P4/2N2N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'c3d5',
        solutionSan: 'Nxd5',
        hint: 'Black placed their queen in the center without checking your knight.',
        explanation: 'Nxd5 snaps up the undefended Black queen on d5 immediately.',
      },
      {
        id: 'hp-2',
        title: 'Snatch the Loose Central Knight',
        fen: 'r1bq1rk1/ppp2ppp/8/4n3/2B1P3/5N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'f3e5',
        solutionSan: 'Nxe5',
        hint: 'Look at the Black knight sitting undefended on e5.',
        explanation: 'Nxe5 wins the completely undefended knight on e5 cleanly.',
      },
      {
        id: 'hp-3',
        title: 'Capture the Hanging Back-Rank Rook',
        fen: '4r1k1/5ppp/8/8/8/8/5PPP/4Q1K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'e1e8',
        solutionSan: 'Qxe8#',
        hint: 'Black’s rook on e8 has zero defenders.',
        explanation: 'Qxe8# captures the hanging rook on e8 and delivers back-rank checkmate.',
      },
      {
        id: 'hp-4',
        title: 'Win the Undefended Bishop as Black',
        fen: 'r1b2rk1/ppp2ppp/2n5/3q4/2B5/5N2/PPP2PPP/R1BQ1RK1 b - - 0 1',
        sideToMove: 'b',
        solutionUci: 'd5c4',
        solutionSan: 'Qxc4',
        hint: 'White’s bishop on c4 is completely unprotected.',
        explanation: 'Qxc4 captures the loose bishop on c4 for free.',
      },
      {
        id: 'hp-5',
        title: 'Pawn Takes the Loose Bishop',
        fen: 'r2q1rk1/ppp2ppp/2n5/4b3/3P4/8/PPPNBPPP/R1BQ1RK1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd4e5',
        solutionSan: 'dxe5',
        hint: 'A humble pawn can capture a loose minor piece in the center.',
        explanation: 'dxe5 wins the undefended bishop on e5 with a pawn.',
      },
    ],
  },

  mating_attack: {
    id: 'mating_attack',
    title: 'Mating Patterns & King Threats',
    weaknessSummary:
      'You missed a forced checkmate or walked into a mating net against your own king. Drilling classic mating patterns (back-rank, smothered, Arabian, queen support) makes lethal threats jump off the board.',
    trainingGoal: 'Calculate forcing checks and spot checkmate patterns immediately.',
    puzzles: [
      {
        id: 'ma-1',
        title: 'Classic Back-Rank Mate',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd1d8',
        solutionSan: 'Rd8#',
        hint: 'Black’s king is boxed in behind its own f7, g7, and h7 pawns.',
        explanation: 'Rd8# is a textbook back-rank checkmate — the king has no escape squares.',
      },
      {
        id: 'ma-2',
        title: 'Smothered Mate in One',
        fen: '6rk/6pp/7N/8/8/8/6PP/6K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'h6f7',
        solutionSan: 'Nf7#',
        hint: 'Black’s own rook and pawns trap the king in the corner.',
        explanation: 'Nf7# is a classic smothered checkmate — the king is surrounded by its own pieces.',
      },
      {
        id: 'ma-3',
        title: 'Arabian Rook & Knight Mate',
        fen: '7k/8/5N2/8/8/8/PP6/6RK w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'g1g8',
        solutionSan: 'Rg8#',
        hint: 'Your knight on f6 guards both g8 and h7.',
        explanation: 'Rg8# is a classic Arabian checkmate — the f6 knight protects the rook and seals h7.',
      },
      {
        id: 'ma-4',
        title: 'Queen & Pawn Support Mate',
        fen: '5rk1/5p1p/5PpQ/8/8/8/5PPP/6K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'h6g7',
        solutionSan: 'Qg7#',
        hint: 'Your advanced f6 pawn defends the g7 square right next to Black’s king.',
        explanation: 'Qg7# is checkmate — the pawn on f6 supports the queen and takes away escape squares.',
      },
      {
        id: 'ma-5',
        title: 'Black Back-Rank Checkmate',
        fen: '6k1/5ppp/8/8/2r5/8/5PPP/6K1 b - - 0 1',
        sideToMove: 'b',
        solutionUci: 'c4c1',
        solutionSan: 'Rc1#',
        hint: 'Drop your rook down to the first rank to trap White’s king.',
        explanation: 'Rc1# delivers a clean back-rank checkmate against White’s trapped king.',
      },
    ],
  },

  fork_double_attack: {
    id: 'fork_double_attack',
    title: 'Forks & Double Attacks',
    weaknessSummary:
      'You missed a chance to attack two targets at once (or walked into an opponent’s fork). Recognizing fork geometry — knight jumps, queen checks, and central pawn forks — wins material cleanly.',
    trainingGoal: 'Spot squares that simultaneously hit the king and a loose or higher-value piece.',
    puzzles: [
      {
        id: 'fd-1',
        title: 'Royal Knight Fork (King + Queen)',
        fen: '4k3/8/q7/3N4/8/8/8/4K3 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd5c7',
        solutionSan: 'Nc7+',
        hint: 'Jump your knight to check the king and attack the a6 queen at the same time.',
        explanation: 'Nc7+ is a royal fork hitting both the Black king on e8 and the queen on a6.',
      },
      {
        id: 'fd-2',
        title: 'Knight Fork (King + Rook)',
        fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd5c7',
        solutionSan: 'Nc7+',
        hint: 'Check the king while aiming at the corner rook on a8.',
        explanation: 'Nc7+ forks the king on e8 and the rook on a8, winning the rook next move.',
      },
      {
        id: 'fd-3',
        title: 'Central Pawn Fork',
        fen: 'r2q1rk1/ppp2ppp/2n1b3/8/3P4/5N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd4d5',
        solutionSan: 'd5',
        hint: 'Push a central pawn forward to attack two Black minor pieces at once.',
        explanation: 'd5 forks the knight on c6 and the bishop on e6, guaranteeing material gain.',
      },
      {
        id: 'fd-4',
        title: 'Queen Fork (King + Loose Rook)',
        fen: '8/5pkp/6p1/8/r7/8/5PPP/3Q2K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd1d4',
        solutionSan: 'Qd4+',
        hint: 'Find a central square where your queen checks the king and attacks the a4 rook.',
        explanation: 'Qd4+ checks the king on g7 along the diagonal while simultaneously attacking the loose rook on a4.',
      },
      {
        id: 'fd-5',
        title: 'Black Royal Knight Fork',
        fen: '6k1/5ppp/8/8/5n2/2Q5/5PPP/6K1 b - - 0 1',
        sideToMove: 'b',
        solutionUci: 'f4e2',
        solutionSan: 'Ne2+',
        hint: 'Use your knight to check White’s king and hit the c3 queen.',
        explanation: 'Ne2+ forks the White king on g1 and the queen on c3, winning the queen.',
      },
    ],
  },

  tactical_capture: {
    id: 'tactical_capture',
    title: 'Missed Captures, Pins & Skewers',
    weaknessSummary:
      'You passed up winning captures or tactical pins and skewers. Running the "Checks → Captures → Threats" scan every turn helps you cash in on tactical wins immediately.',
    trainingGoal: 'Calculate forcing captures, pins, and skewers before playing quiet moves.',
    puzzles: [
      {
        id: 'tc-1',
        title: 'Absolute Pin on the Queen',
        fen: '4k3/4q3/8/8/8/8/8/R5K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'a1e1',
        solutionSan: 'Re1',
        hint: 'Line up your rook on the same file as Black’s queen and king.',
        explanation: 'Re1 pins the Black queen on e7 to the king on e8 — the queen cannot move off the e-file.',
      },
      {
        id: 'tc-2',
        title: 'Back-Rank Rook Skewer',
        fen: '3k3q/R7/8/8/8/8/8/6K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'a7a8',
        solutionSan: 'Ra8+',
        hint: 'Check the king along the 8th rank to expose the queen behind it.',
        explanation: 'Ra8+ skewers the Black king on d8 and the queen on h8, winning the queen next move.',
      },
      {
        id: 'tc-3',
        title: 'Diagonal Bishop Skewer',
        fen: '7r/8/5k2/8/8/8/3B4/6K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd2c3',
        solutionSan: 'Bc3+',
        hint: 'Place your bishop on the long a1–h8 diagonal to check the king.',
        explanation: 'Bc3+ skewers the king on f6 and the rook on h8, winning the rook cleanly.',
      },
      {
        id: 'tc-4',
        title: 'Pinning the Rook to the King',
        fen: '6k1/5rpp/8/8/8/8/4BPPP/6K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'e2c4',
        solutionSan: 'Bc4',
        hint: 'Use your bishop to pin the f7 rook against Black’s king on g8.',
        explanation: 'Bc4 pins the f7 rook to the g8 king, winning the rook for the bishop.',
      },
      {
        id: 'tc-5',
        title: 'Win Material on the Open File',
        fen: '3r2k1/5ppp/8/8/3n4/8/3R1PPP/3Q2K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'd2d4',
        solutionSan: 'Rxd4',
        hint: 'Count attackers versus defenders on the d4 knight.',
        explanation: 'Rxd4 wins the knight — if Black recaptures with Rxd4, Qxd4 leaves White a full piece ahead.',
      },
    ],
  },

  opening_king_safety: {
    id: 'opening_king_safety',
    title: 'Opening & King Safety',
    weaknessSummary:
      'Delaying castling or neglecting piece development left your king exposed to central counterattacks. Developing rapidly and tucking your king away early prevents opening collapses.',
    trainingGoal: 'Castle on time, punish uncastled kings, and defend the f2/f7 weak points.',
    puzzles: [
      {
        id: 'ok-1',
        title: 'Tuck Your King to Safety',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        sideToMove: 'w',
        solutionUci: 'e1g1',
        solutionSan: 'O-O',
        hint: 'Both kingside minor pieces are developed — secure your king now.',
        explanation: 'O-O gets your king out of the center and activates the h1 rook immediately.',
      },
      {
        id: 'ok-2',
        title: 'Punish the Uncastled King on the e-File',
        fen: 'r1b1k2r/ppp2ppp/2n5/4q3/8/8/PPP2PPP/R1BQR1K1 w kq - 0 1',
        sideToMove: 'w',
        solutionUci: 'e1e5',
        solutionSan: 'Rxe5+',
        hint: 'Black’s king is still stuck on e8 behind their queen.',
        explanation: 'Rxe5+ wins the Black queen with check on the open e-file because Black never castled.',
      },
      {
        id: 'ok-3',
        title: 'Strike the Weak f7 Square',
        fen: 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6',
        sideToMove: 'w',
        solutionUci: 'g5f7',
        solutionSan: 'Nxf7',
        hint: 'Your knight and bishop both target f7 — fork Black’s queen and rook!',
        explanation: 'Nxf7 forks the queen on d8 and rook on h8 while ripping open Black’s uncastled king.',
      },
      {
        id: 'ok-4',
        title: 'Punish Neglect of f7 (Mate in 1)',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
        sideToMove: 'w',
        solutionUci: 'h5f7',
        solutionSan: 'Qxf7#',
        hint: 'Target the vulnerable f7 pawn with your queen and bishop.',
        explanation: 'Qxf7# delivers Scholar’s Mate because Black left f7 undefended.',
      },
      {
        id: 'ok-5',
        title: 'Defend Scholar’s Mate as Black',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
        sideToMove: 'b',
        solutionUci: 'g7g6',
        solutionSan: 'g6',
        hint: 'Block White’s queen from hitting f7 while attacking the queen.',
        explanation: 'g6 stops Qxf7# cold and forces White’s queen to retreat, gaining time for Black.',
      },
    ],
  },

  calculation_endgame: {
    id: 'calculation_endgame',
    title: 'Calculation & Turning Points',
    weaknessSummary:
      'In a sharp turning point, you missed a forcing tactical resource or opponent reply. Practicing 1-to-2-move calculation (passed pawns, overloaded defenders, active rooks) sharpens your accuracy.',
    trainingGoal: 'Calculate forcing moves and spot tactical resources in critical positions.',
    puzzles: [
      {
        id: 'ce-1',
        title: 'Promote the Passed Pawn',
        fen: '8/4P1k1/8/8/8/8/5K2/8 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'e7e8q',
        solutionSan: 'e8=Q',
        hint: 'Push the passed pawn all the way to the 8th rank.',
        explanation: 'e8=Q promotes to a brand-new queen and converts the endgame immediately.',
      },
      {
        id: 'ce-2',
        title: 'Exploit the Safe King (Win the Queen)',
        fen: '3r2k1/2q2ppp/8/8/8/7P/5PP1/2QR2K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'c1c7',
        solutionSan: 'Qxc7',
        hint: 'Because your king has an escape square on h2, Black’s back-rank threat isn’t mate!',
        explanation: 'Qxc7 wins the Black queen cleanly — Rxd1+ is just a harmless check after Kh2.',
      },
      {
        id: 'ce-3',
        title: 'Promote Behind the Rook',
        fen: 'r7/1P4k1/8/8/8/8/6K1/1R6 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'b7b8q',
        solutionSan: 'b8=Q',
        hint: 'Your rook on b1 backs up the promotion square!',
        explanation: 'b8=Q promotes with support from the b1 rook — after Rxb8 Rxb8, White is up a full rook.',
      },
      {
        id: 'ce-4',
        title: 'Invade the 7th Rank',
        fen: '6k1/1p3ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'b1b7',
        solutionSan: 'Rxb7',
        hint: 'Put your rook on the active 7th rank to start sweeping pawns.',
        explanation: 'Rxb7 wins the undefended b7 pawn and places the rook on the dominant 7th rank.',
      },
      {
        id: 'ce-5',
        title: 'Forcing Pawn Check to Promote',
        fen: '7k/5K2/6P1/8/8/8/8/8 w - - 0 1',
        sideToMove: 'w',
        solutionUci: 'g6g7',
        solutionSan: 'g7+',
        hint: 'Push the pawn with check — your king covers the promotion square.',
        explanation: 'g7+ forces Kh7, after which g8=Q# delivers checkmate on the very next move.',
      },
    ],
  },
};

export function mapConceptToWeakness(concept: string): WeaknessCategory {
  const c = concept.toLowerCase();
  if (c.includes('hanging') || c.includes('undefended')) return 'hanging_piece';
  if (c.includes('checkmate') || c.includes('mate')) return 'mating_attack';
  if (c.includes('fork') || c.includes('double attack')) return 'fork_double_attack';
  if (c.includes('capture') || c.includes('winning chance') || c.includes('material')) {
    return 'tactical_capture';
  }
  if (c.includes('king safety') || c.includes('opening') || c.includes('castling')) {
    return 'opening_king_safety';
  }
  return 'calculation_endgame';
}

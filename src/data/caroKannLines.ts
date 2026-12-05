export interface OpeningStep {
  san: string;
  title: string;
  why: string;
  keyIdea: string;
}

export interface CaroKannLine {
  id: string;
  name: string;
  shortName: string;
  eco: string;
  tagline: string;
  strategicOverview: string;
  blackPlan: string[];
  steps: OpeningStep[];
}

export const CARO_KANN_LINES: CaroKannLine[] = [
  {
    id: 'advance',
    name: 'Advance Variation',
    shortName: 'Advance (3. e5)',
    eco: 'B12',
    tagline: 'White grabs space early; Black frees the light-squared bishop and strikes with ...c5.',
    strategicOverview:
      'When White pushes 3. e5 to lock the center, Black gets the dream version of the French Defense: you develop your light-squared bishop OUTSIDE the pawn chain (3... Bf5!) before playing ...e6, then undermine White’s center with ...c5.',
    blackPlan: [
      'Play 3... Bf5 immediately before closing the diagonal with ...e6.',
      'Attack White’s d4 pawn chain with ...c5 to open lines and win central control.',
      'Develop the knight via e7 (or c6) and castle kingside safely.',
    ],
    steps: [
      {
        san: 'e4',
        title: 'White claims the center',
        why: 'White opens with the king’s pawn to control d5 and f5 and open diagonals for the queen and bishop.',
        keyIdea: 'Standard 1. e4 opening.',
      },
      {
        san: 'c6',
        title: 'The Caro-Kann Defense',
        why: 'Instead of allowing White to keep a strong center, c6 prepares to challenge e4 with 2... d5 while keeping the c8–h3 diagonal open for your light-squared bishop.',
        keyIdea: 'Prepare ...d5 without blocking the c8 bishop.',
      },
      {
        san: 'd4',
        title: 'White builds a full pawn center',
        why: 'White takes the opportunity to place both central pawns on e4 and d4.',
        keyIdea: 'White grabs central space.',
      },
      {
        san: 'd5',
        title: 'Strike the e4 pawn immediately',
        why: 'Now Black challenges the center directly. Because c6 supports d5, Black can recapture with a pawn if White trades.',
        keyIdea: 'Challenge e4 with solid pawn support.',
      },
      {
        san: 'e5',
        title: 'The Advance Variation',
        why: 'White avoids trading and pushes past d5 to gain kingside space and take away the f6 square from Black’s knight.',
        keyIdea: 'White chooses space over open lines.',
      },
      {
        san: 'Bf5',
        title: 'Free the light-squared bishop!',
        why: 'This is the #1 secret of the Caro-Kann. Unlike the French Defense (where ...e6 traps the c8 bishop behind pawns), Black brings the bishop out FIRST to an active diagonal.',
        keyIdea: 'Always get the c8 bishop outside the pawn chain before ...e6.',
      },
      {
        san: 'Nf3',
        title: 'White develops naturally',
        why: 'White develops the kingside knight to support the d4 pawn and prepare castling.',
        keyIdea: 'White reinforces the d4 base.',
      },
      {
        san: 'e6',
        title: 'Lock in a rock-solid pawn chain',
        why: 'Now that the light-squared bishop is already outside on f5, ...e6 safely supports d5 and opens the diagonal for Black’s dark-squared bishop.',
        keyIdea: 'Solidify d5 and prepare ...c5.',
      },
      {
        san: 'Be2',
        title: 'White prepares to castle',
        why: 'White develops calmly so they can castle kingside on the next turn.',
        keyIdea: 'Calm kingside development.',
      },
      {
        san: 'c5',
        title: 'The thematic pawn break!',
        why: 'Never let White keep an unchallenged pawn chain. Pushing ...c5 immediately attacks White’s d4 pawn and creates counterplay on the queenside.',
        keyIdea: 'Always undermine White’s d4–e5 chain with ...c5.',
      },
      {
        san: 'Be3',
        title: 'White defends d4',
        why: 'White adds a defender to d4 and develops the dark-squared bishop.',
        keyIdea: 'White fights to keep the center intact.',
      },
      {
        san: 'cxd4',
        title: 'Open the c-file',
        why: 'Trading on d4 removes White’s central pawn support and opens the c-file for Black’s queen and rook.',
        keyIdea: 'Break up White’s center and open the c-file.',
      },
      {
        san: 'Nxd4',
        title: 'White recaptures actively',
        why: 'White recaptures with the knight, attacking Black’s f5 bishop.',
        keyIdea: 'White eyes the f5 bishop.',
      },
      {
        san: 'Ne7',
        title: 'Flexible knight development',
        why: 'Because e5 blocks f6, the knight develops smoothly to e7! From e7 it can hop to c6 (attacking e5) and prepares ...Bg6 or ...Nbc6 with a great game for Black.',
        keyIdea: 'Route the g8 knight to e7 → c6 when e5 is on the board.',
      },
    ],
  },

  {
    id: 'classical',
    name: 'Classical Variation',
    shortName: 'Classical (4... Bf5)',
    eco: 'B18',
    tagline: 'The gold-standard main line: trade light-squared bishops for a rock-solid structure.',
    strategicOverview:
      'After 3. Nc3 dxe4 4. Nxe4, Black develops the bishop with tempo (4... Bf5). White chases it with Ng3 and h4–h5, so Black creates the essential ...h6 escape square, trades off White’s dangerous light-squared bishop on d3, and enjoys a super-reliable structure.',
    blackPlan: [
      'Play 4... Bf5 to develop with tempo against the e4 knight.',
      'Always answer h4 with ...h6 so your bishop can tuck safely onto h7!',
      'Trade off light-squared bishops (...Bxd3) and castle cleanly.',
    ],
    steps: [
      {
        san: 'e4',
        title: 'White opens centrally',
        why: 'White claims central space and opens lines for the pieces.',
        keyIdea: 'Standard 1. e4.',
      },
      {
        san: 'c6',
        title: 'Caro-Kann setup',
        why: 'Prepares ...d5 while keeping the light-squared bishop’s diagonal open.',
        keyIdea: 'Support ...d5 with the c-pawn.',
      },
      {
        san: 'd4',
        title: 'White occupies the center',
        why: 'White stakes out both central squares.',
        keyIdea: 'Full pawn center.',
      },
      {
        san: 'd5',
        title: 'Challenge e4',
        why: 'Black immediately attacks White’s e4 pawn.',
        keyIdea: 'Counter-strike in the center.',
      },
      {
        san: 'Nc3',
        title: 'White defends e4 with a piece',
        why: 'Instead of pushing e5, White develops a knight to defend e4 and keep central tension.',
        keyIdea: 'Classical main-line response.',
      },
      {
        san: 'dxe4',
        title: 'Release the tension',
        why: 'Capturing on e4 forces White’s knight into the center, where Black can gain a tempo developing the bishop.',
        keyIdea: 'Clear the center and prepare ...Bf5.',
      },
      {
        san: 'Nxe4',
        title: 'White centralizes the knight',
        why: 'White recaptures with a centralized knight.',
        keyIdea: 'Active central knight.',
      },
      {
        san: 'Bf5',
        title: 'The Classical move!',
        why: 'Black develops the light-squared bishop immediately with tempo, attacking the knight on e4.',
        keyIdea: 'Develop the c8 bishop with tempo.',
      },
      {
        san: 'Ng3',
        title: 'White counter-attacks the bishop',
        why: 'White saves the knight while gaining tempo on Black’s bishop.',
        keyIdea: 'White tries to harass the f5 bishop.',
      },
      {
        san: 'Bg6',
        title: 'Keep control of the h7–b1 diagonal',
        why: 'The bishop retreats to g6, where it still slices across the board and eyes White’s queenside.',
        keyIdea: 'Stay active on the h7–b1 diagonal.',
      },
      {
        san: 'h4',
        title: 'White threatens to trap the bishop!',
        why: 'White threatens h5, which would trap the bishop on g6 if Black isn’t paying attention.',
        keyIdea: 'Watch out for the h4–h5 trap!',
      },
      {
        san: 'h6',
        title: 'The crucial escape hatch',
        why: 'Essential Caro-Kann know-how: ...h6 creates the h7 retreat square so h5 can never trap your bishop.',
        keyIdea: 'Always play ...h6 against h4 to save your g6 bishop.',
      },
      {
        san: 'Nf3',
        title: 'White develops the kingside',
        why: 'White brings the knight to its best square, eyeing e5.',
        keyIdea: 'Control e5 and develop.',
      },
      {
        san: 'Nd7',
        title: 'Prevent Ne5 and prepare ...Ngf6',
        why: 'Developing the knight to d7 covers the e5 square and supports ...Ngf6 without blocking the c-pawn.',
        keyIdea: 'Nd7 controls e5 and keeps ...e6 / ...Ngf6 flexible.',
      },
      {
        san: 'h5',
        title: 'White kicks the bishop back',
        why: 'White grabs kingside space and pushes the bishop to h7.',
        keyIdea: 'White gains space on the h-file.',
      },
      {
        san: 'Bh7',
        title: 'Safe retreat on h7',
        why: 'Thanks to ...h6, the bishop tucks safely onto h7 and still pressures the d3 square.',
        keyIdea: 'Safe, active perch on h7.',
      },
      {
        san: 'Bd3',
        title: 'White challenges the h7 bishop',
        why: 'White offers a trade of light-squared bishops to neutralize Black’s best minor piece.',
        keyIdea: 'White contests the diagonal.',
      },
      {
        san: 'Bxd3',
        title: 'Trade off the light-squared bishops',
        why: 'Black gladly trades! White’s bishop was a strong attacking piece, and trading relieves all pressure.',
        keyIdea: 'Trade bishops to neutralize White’s attack.',
      },
      {
        san: 'Qxd3',
        title: 'White recaptures with the queen',
        why: 'White keeps the queen active on d3.',
        keyIdea: 'White prepares castling.',
      },
      {
        san: 'e6',
        title: 'Rock-solid fortress achieved',
        why: 'Now Black plays ...e6, prepares ...Ngf6 and ...Be7/O-O, and reaches a virtually bulletproof middlegame with zero pawn weaknesses.',
        keyIdea: 'Complete development cleanly with zero weaknesses.',
      },
    ],
  },

  {
    id: 'exchange',
    name: 'Exchange Variation',
    shortName: 'Exchange (3. exd5)',
    eco: 'B13',
    tagline: 'Simple, clean development with an open c-file and a queenside minority attack.',
    strategicOverview:
      'When White trades pawns on d5 (3. exd5 cxd5), the center becomes symmetrical and open. Black gets effortless development (...Nc6, ...Nf6, ...Bg4, ...e6), neutralizes White’s bishops, and plans a classic queenside minority attack (...b5–b4) later.',
    blackPlan: [
      'Develop knights to c6 and f6 cleanly — both squares are now open!',
      'Bring the light-squared bishop to g4 or f5 before playing ...e6.',
      'Use the open c-file and plan a ...b5–b4 minority attack in the middlegame.',
    ],
    steps: [
      {
        san: 'e4',
        title: 'White opens centrally',
        why: 'Standard king’s pawn opening.',
        keyIdea: 'Central control.',
      },
      {
        san: 'c6',
        title: 'Caro-Kann Defense',
        why: 'Prepares ...d5 with pawn support.',
        keyIdea: 'Prepare ...d5.',
      },
      {
        san: 'd4',
        title: 'White builds the center',
        why: 'Claims central space.',
        keyIdea: 'Two pawns in the center.',
      },
      {
        san: 'd5',
        title: 'Challenge the e4 pawn',
        why: 'Black contests the center immediately.',
        keyIdea: 'Attack e4.',
      },
      {
        san: 'exd5',
        title: 'The Exchange Variation',
        why: 'White clarifies the center immediately to get a clean, easy-to-play Carlsbad pawn structure.',
        keyIdea: 'White simplifies the center early.',
      },
      {
        san: 'cxd5',
        title: 'Recapture toward the center',
        why: 'Recapturing with the c-pawn opens the c-file for Black’s rook and frees the c6 square for Black’s knight!',
        keyIdea: 'Open the c-file and free c6 for the knight.',
      },
      {
        san: 'Bd3',
        title: 'White activates the bishop',
        why: 'White puts the bishop on its best attacking diagonal aimed at h7.',
        keyIdea: 'Control the b1–h7 diagonal.',
      },
      {
        san: 'Nc6',
        title: 'Develop with a threat on d4!',
        why: 'Because the c-pawn is gone, the knight jumps to its natural c6 square and immediately pressures White’s d4 pawn.',
        keyIdea: 'Pressure d4 right away.',
      },
      {
        san: 'c3',
        title: 'White reinforces d4',
        why: 'White defends d4 solidly with the c-pawn.',
        keyIdea: 'White locks down d4.',
      },
      {
        san: 'Nf6',
        title: 'Develop the kingside knight',
        why: 'Black develops smoothly toward the center and controls e4.',
        keyIdea: 'Rapid, harmonious development.',
      },
      {
        san: 'Bf4',
        title: 'White controls e5',
        why: 'White develops the dark-squared bishop to a strong diagonal.',
        keyIdea: 'White fights for the e5 square.',
      },
      {
        san: 'Bg4',
        title: 'Active bishop development',
        why: 'Once again, Black gets the light-squared bishop OUTSIDE the pawn chain before playing ...e6, pinning or pressuring the kingside.',
        keyIdea: 'Develop the c8 bishop actively before ...e6.',
      },
      {
        san: 'Qb3',
        title: 'White hits the b7 pawn',
        why: 'Because Black’s c8 bishop left the queenside, White’s queen immediately tests b7.',
        keyIdea: 'Classic Exchange motif: watch b7 when moving the c8 bishop.',
      },
      {
        san: 'Qd7',
        title: 'Calmly defend b7 and connect rooks',
        why: 'Qd7 defends b7 cleanly without creating pawn weaknesses, prepares ...e6 and ...Be7/O-O, and leaves Black completely comfortable.',
        keyIdea: 'Defend b7 with ...Qd7 (or ...Na5) without weakening pawns.',
      },
    ],
  },

  {
    id: 'two-knights',
    name: 'Two Knights Attack',
    shortName: 'Two Knights (2. Nc3 / 3. Nf3)',
    eco: 'B11',
    tagline: 'Pin and trade the f3 knight to build an unbreakable dark-square fortress.',
    strategicOverview:
      'White develops both knights first (2. Nc3 and 3. Nf3) to steer clear of the main lines. Black responds cleanly with 3... Bg4, trading off the f3 knight on move 4 to weaken White’s control of d4 and e5, then sets up a solid dark-square structure.',
    blackPlan: [
      'Pin the f3 knight immediately with 3... Bg4.',
      'Trade 4... Bxf3 when challenged — giving up the bishop pair is totally fine here because your pawns control the light squares!',
      'Play ...e6, ...Nf6, and challenge White’s center cleanly.',
    ],
    steps: [
      {
        san: 'e4',
        title: 'White opens centrally',
        why: 'Standard king’s pawn opening.',
        keyIdea: 'Central control.',
      },
      {
        san: 'c6',
        title: 'Caro-Kann Defense',
        why: 'Prepares ...d5.',
        keyIdea: 'Prepare ...d5.',
      },
      {
        san: 'Nc3',
        title: 'White develops a knight first',
        why: 'White delays d4 to keep flexible options like the Two Knights Attack.',
        keyIdea: 'Flexible knight development.',
      },
      {
        san: 'd5',
        title: 'Claim the center anyway',
        why: 'Black sticks to the plan and strikes e4 immediately.',
        keyIdea: 'Always play ...d5 on move 2.',
      },
      {
        san: 'Nf3',
        title: 'The Two Knights Attack',
        why: 'White develops both knights rapidly and invites Black to clarify the bishop’s placement.',
        keyIdea: 'Fast piece development.',
      },
      {
        san: 'Bg4',
        title: 'Pin the f3 knight!',
        why: 'Since White hasn’t played d4 yet, Black pins the f3 knight immediately, putting pressure on White’s center.',
        keyIdea: 'Pin the f3 knight before White gets comfortable.',
      },
      {
        san: 'h3',
        title: 'White asks the bishop a question',
        why: 'White forces Black to decide whether to retreat or trade.',
        keyIdea: 'White challenges the pin.',
      },
      {
        san: 'Bxf3',
        title: 'Trade bishop for knight',
        why: 'Don’t retreat passively! Taking on f3 removes White’s key central defender and lets Black build a rock-solid pawn setup on light squares (c6, d5, e6).',
        keyIdea: 'Trade on f3 willingly — your pawns cover the light squares.',
      },
      {
        san: 'Qxf3',
        title: 'White recaptures with the queen',
        why: 'White avoids doubled pawns by recapturing with the queen.',
        keyIdea: 'White keeps healthy pawns.',
      },
      {
        san: 'e6',
        title: 'Solidify d5 and open the f8 bishop',
        why: 'Since the light-squared bishop is already traded, ...e6 has zero downside — it locks down d5 and frees the dark-squared bishop.',
        keyIdea: 'Build an unbreakable central pawn shield.',
      },
      {
        san: 'd4',
        title: 'White finally claims the center',
        why: 'White puts a pawn on d4 to open the c1 bishop.',
        keyIdea: 'White completes central setup.',
      },
      {
        san: 'Nf6',
        title: 'Develop and pressure e4',
        why: 'Black develops the knight to its best square, immediately eyeing e4 and preparing ...Bb4 or ...Be7.',
        keyIdea: 'Active development with pressure on e4.',
      },
      {
        san: 'Bd3',
        title: 'White prepares castling',
        why: 'White develops the bishop and defends e4.',
        keyIdea: 'Defend e4 and prepare O-O.',
      },
      {
        san: 'dxe4',
        title: 'Open the center and win a tempo',
        why: 'Capturing on e4 forces White’s pieces to recapture while Black prepares ...Nbd7 and ...Be7/O-O with an easy, equal game.',
        keyIdea: 'Clarify the center once your pieces are ready.',
      },
    ],
  },

  {
    id: 'fantasy',
    name: 'Fantasy Variation',
    shortName: 'Fantasy (3. f3)',
    eco: 'B12',
    tagline: 'Punish White’s aggressive 3. f3 by striking back immediately with ...dxe4 and ...e5!',
    strategicOverview:
      'The Fantasy Variation (3. f3) is a sharp, aggressive attempt by White to keep both pawns in the center. The catch? Moving the f-pawn weakens White’s king and the e1–h4 diagonal! Black’s best antidote is 3... dxe4 4. fxe4 e5!, immediately blowing open the center against White’s exposed king.',
    blackPlan: [
      'Do NOT play passively against 3. f3 — strike back with 3... dxe4 and 4... e5!',
      'Exploit White’s weakened kingside and e1–h4 diagonal with ...Bg4 and ...Bc5 / ...Bd6.',
      'Develop rapidly (...Nd7, ...Ngf6) and castle before White can consolidate.',
    ],
    steps: [
      {
        san: 'e4',
        title: 'White opens centrally',
        why: 'Standard king’s pawn opening.',
        keyIdea: 'Central control.',
      },
      {
        san: 'c6',
        title: 'Caro-Kann Defense',
        why: 'Prepares ...d5.',
        keyIdea: 'Support ...d5.',
      },
      {
        san: 'd4',
        title: 'White occupies the center',
        why: 'Builds a two-pawn center.',
        keyIdea: 'Full center.',
      },
      {
        san: 'd5',
        title: 'Challenge e4',
        why: 'Attacks White’s e4 pawn.',
        keyIdea: 'Counter-strike.',
      },
      {
        san: 'f3',
        title: 'The Fantasy Variation!',
        why: 'White defends e4 with a pawn to build a massive center — but weakens the e1–h4 diagonal and takes away the f3 square from the knight.',
        keyIdea: 'Aggressive space grab, but weakens king safety.',
      },
      {
        san: 'dxe4',
        title: 'Open the position immediately',
        why: 'Trading on e4 forces White to recapture with the f-pawn, leaving White’s kingside permanently airy.',
        keyIdea: 'Force fxe4 to expose White’s king.',
      },
      {
        san: 'fxe4',
        title: 'White recaptures with the f-pawn',
        why: 'White now has a big e4+d4 center, but the e1–h4 diagonal is wide open.',
        keyIdea: 'Big center, vulnerable king.',
      },
      {
        san: 'e5',
        title: 'The crushing counter-strike!',
        why: 'This is the key move to remember against the Fantasy! 4... e5 immediately attacks d4 and threatens ...Qh4+! If White plays 5. dxe5??, then 5... Qh4+! wins material on the spot.',
        keyIdea: 'Always strike back with 4... e5! to punish 3. f3.',
      },
      {
        san: 'Nf3',
        title: 'White blocks ...Qh4+ and develops',
        why: 'White cannot take on e5 safely, so White develops the knight to cover h4 and pressure e5.',
        keyIdea: 'White defends h4.',
      },
      {
        san: 'Bg4',
        title: 'Pin the f3 knight immediately',
        why: 'Black develops with a nasty pin on the f3 knight, increasing pressure on d4.',
        keyIdea: 'Pin the defender of d4.',
      },
      {
        san: 'Bc4',
        title: 'White aims at f7',
        why: 'White develops actively toward f7 and prepares to castle.',
        keyIdea: 'White seeks kingside counterplay.',
      },
      {
        san: 'Nd7',
        title: 'Defend e5 and cover f6',
        why: 'Nd7 solidly protects the e5 pawn and prepares ...Ngf6 without allowing any f7 tricks.',
        keyIdea: 'Keep e5 rock solid and develop cleanly.',
      },
      {
        san: 'O-O',
        title: 'White castles into safety',
        why: 'White tucks the king away and brings the rook to the half-open f-file.',
        keyIdea: 'White completes kingside safety.',
      },
      {
        san: 'Ngf6',
        title: 'Complete development with an active game',
        why: 'Black develops the last knight, pressures e4, and is ready for ...Bd6 and ...O-O with an awesome, dynamic position.',
        keyIdea: 'Rapid development neutralizes White’s aggression.',
      },
    ],
  },
];

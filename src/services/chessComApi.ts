import type { ChessComGame, PieceColor } from '../types/chess';

interface RawChessComPlayer {
  username: string;
  rating: number;
  result: string;
}

interface RawChessComGame {
  url: string;
  pgn?: string;
  time_class?: string;
  time_control?: string;
  end_time?: number;
  rules?: string;
  white: RawChessComPlayer;
  black: RawChessComPlayer;
}

function extractOpeningFromPgn(pgn: string): string {
  const ecoUrlMatch = pgn.match(/\[ECOUrl\s+"https?:\/\/www\.chess\.com\/openings\/([^"]+)"\]/i);
  if (ecoUrlMatch?.[1]) {
    return ecoUrlMatch[1]
      .replace(/\.\.\..*$/, '')
      .replace(/-\d+\..*$/, '')
      .replace(/-/g, ' ')
      .trim();
  }
  const openingMatch = pgn.match(/\[Opening\s+"([^"]+)"\]/i);
  if (openingMatch?.[1]) return openingMatch[1];
  const ecoMatch = pgn.match(/\[ECO\s+"([^"]+)"\]/i);
  return ecoMatch?.[1] ? `ECO ${ecoMatch[1]}` : 'Standard Game';
}

function normalizeTimeClass(tc?: string): ChessComGame['timeClass'] {
  if (tc === 'rapid' || tc === 'blitz' || tc === 'bullet' || tc === 'daily') {
    return tc;
  }
  return 'other';
}

export async function fetchChessComGames(
  rawUsername: string,
  maxGames = 40
): Promise<{ games: ChessComGame[]; username: string }> {
  const username = rawUsername.trim().toLowerCase();
  if (!username) {
    throw new Error('Please enter a Chess.com username.');
  }

  const archivesRes = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`,
    { headers: { Accept: 'application/json' } }
  );

  if (archivesRes.status === 404) {
    throw new Error(`Player "${rawUsername.trim()}" was not found on Chess.com.`);
  }
  if (!archivesRes.ok) {
    throw new Error(`Chess.com API returned ${archivesRes.status}. Please try again in a moment.`);
  }

  const archivesData = (await archivesRes.json()) as { archives?: string[] };
  const archives = archivesData.archives ?? [];
  if (archives.length === 0) {
    throw new Error(`No public game archives found for "${rawUsername.trim()}".`);
  }

  // Pull from most recent monthly archives (up to last 3 months until we hit maxGames)
  const recentArchives = archives.slice(-3).reverse();
  const collected: ChessComGame[] = [];

  for (const archiveUrl of recentArchives) {
    const res = await fetch(archiveUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) continue;
    const data = (await res.json()) as { games?: RawChessComGame[] };
    const monthGames = (data.games ?? []).slice().reverse();

    for (const g of monthGames) {
      if (g.rules && g.rules !== 'chess') continue;
      if (!g.pgn) continue;

      const isWhite = g.white.username.toLowerCase() === username;
      const isBlack = g.black.username.toLowerCase() === username;
      const userColor: PieceColor | null = isWhite ? 'w' : isBlack ? 'b' : null;

      collected.push({
        id: g.url,
        url: g.url,
        pgn: g.pgn,
        timeClass: normalizeTimeClass(g.time_class),
        timeControl: g.time_control ?? '',
        endTime: g.end_time ?? Math.floor(Date.now() / 1000),
        white: {
          username: g.white.username,
          rating: g.white.rating ?? null,
          result: g.white.result ?? '',
        },
        black: {
          username: g.black.username,
          rating: g.black.rating ?? null,
          result: g.black.result ?? '',
        },
        userColor,
        openingName: extractOpeningFromPgn(g.pgn),
        source: 'chess.com',
      });

      if (collected.length >= maxGames) break;
    }

    if (collected.length >= maxGames) break;
  }

  if (collected.length === 0) {
    throw new Error(`No standard chess games with PGN found in recent archives for "${rawUsername.trim()}".`);
  }

  return { games: collected, username: rawUsername.trim() };
}

export function createGameFromPgn(pgn: string): ChessComGame {
  const getHeader = (name: string, fallback: string) => {
    const m = pgn.match(new RegExp(`\\[${name}\\s+"([^"]+)"\\]`, 'i'));
    return m?.[1] ?? fallback;
  };
  const whiteElo = parseInt(getHeader('WhiteElo', ''), 10);
  const blackElo = parseInt(getHeader('BlackElo', ''), 10);
  const result = getHeader('Result', '*');

  return {
    id: `pgn-${Date.now()}`,
    url: '',
    pgn: pgn.trim(),
    timeClass: 'rapid',
    timeControl: getHeader('TimeControl', '600'),
    endTime: Math.floor(Date.now() / 1000),
    white: {
      username: getHeader('White', 'White'),
      rating: Number.isFinite(whiteElo) ? whiteElo : null,
      result: result === '1-0' ? 'win' : result === '0-1' ? 'checkmated' : 'agreed',
    },
    black: {
      username: getHeader('Black', 'Black'),
      rating: Number.isFinite(blackElo) ? blackElo : null,
      result: result === '0-1' ? 'win' : result === '1-0' ? 'checkmated' : 'agreed',
    },
    userColor: 'w',
    openingName: extractOpeningFromPgn(pgn),
    source: 'pgn',
  };
}

/** Realistic club-level sample game packed with instructive critical moments */
export const SAMPLE_GAMES: ChessComGame[] = [
  {
    id: 'sample-italian-tactics',
    url: '',
    timeClass: 'rapid',
    timeControl: '600',
    endTime: Math.floor(Date.now() / 1000) - 3600,
    white: { username: 'ClubOpponent', rating: 1365, result: 'win' },
    black: { username: 'You (Sample)', rating: 1340, result: 'checkmated' },
    userColor: 'b',
    openingName: 'Italian Game: Two Knights Defense',
    source: 'sample',
    pgn: `[Event "Live Chess"]
[Site "Chess.com"]
[White "ClubOpponent"]
[Black "You (Sample)"]
[WhiteElo "1365"]
[BlackElo "1340"]
[Result "1-0"]
[Opening "Italian Game: Two Knights Defense"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 5. O-O d6 6. c3 O-O 7. Bg5 h6 8. Bh4 g5 9. Bg3 Bg4 10. Nbd2 Nh5 11. h3 Nxg3 12. hxg4 Nxf1 13. Qxf1 Kg7 14. Qe2 Qd7 15. Nh2 Rh8 16. Ndf1 h5 17. gxh5 Rxh5 18. Qxh5 Rh8 19. Qxg5+ Kf8 20. Ng4 Rg8 21. Qh6+ Ke7 22. Qf6+ Ke8 23. Nh6 Rg6 24. Qh8+ Ke7 25. Nf5+ Qxf5 26. exf5 Rg5 27. f6+ Kd7 28. Bxf7 Rf5 29. Qe8# 1-0`,
  },
  {
    id: 'sample-queens-gambit',
    url: '',
    timeClass: 'rapid',
    timeControl: '900+10',
    endTime: Math.floor(Date.now() / 1000) - 86400,
    white: { username: 'ClubOpponent', rating: 1480, result: 'win' },
    black: { username: 'You (Sample)', rating: 1455, result: 'resigned' },
    userColor: 'b',
    openingName: "Queen's Gambit Declined",
    source: 'sample',
    pgn: `[Event "Live Chess"]
[Site "Chess.com"]
[White "ClubOpponent"]
[Black "You (Sample)"]
[WhiteElo "1480"]
[BlackElo "1455"]
[Result "1-0"]
[Opening "Queen's Gambit Declined"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 c6 8. Bd3 dxc4 9. Bxc4 Nd5 10. Bxe7 Qxe7 11. O-O Nxc3 12. Rxc3 e5 13. dxe5 Nxe5 14. Nxe5 Qxe5 15. f4 Qe7 16. Qh5 Be6 17. Bd3 g6 18. Qh6 Rfd8 19. f5 Bxa2 20. f6 Qf8 21. Qh4 Rd5 22. e4 Rh5 23. Qf4 Rd8 24. Be2 Rb5 25. Bxb5 cxb5 26. Rh3 1-0`,
  },
];

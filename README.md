# Knightly — Chess.com Game Coach

Retrieve your Chess.com games, analyze every move in the browser with **Stockfish 19 WASM**, pinpoint critical turning points, and practice finding better moves interactively.

## Features
- **Chess.com Game Importer**: Fetch recent games by Chess.com username with time-control filters (`Rapid`, `Blitz`, `Bullet`, `Daily`), or paste any PGN.
- **Client-Side Stockfish 19**: Runs single-threaded Stockfish 19 Lite WASM in a Web Worker — zero API keys or backend required.
- **Critical Moment Detection**: Highlights blunders (`??`), mistakes (`?`), missed wins (`!`), and inaccuracies (`?!`) with accuracy scores and a clickable evaluation timeline.
- **Plain-English Coaching & Retry Mode**: Explains tactical/positional reasons behind mistakes and lets you rewind to retry finding the best move on the board.

## Local Development

```bash
npm install
npm run dev
```

## Deploy to Vercel
Import this repository at [vercel.com/new](https://vercel.com/new). Vercel automatically detects the Vite configuration via `vercel.json`.

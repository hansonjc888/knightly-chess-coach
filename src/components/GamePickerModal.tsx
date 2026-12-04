import React, { useState } from 'react';
import { X, Clock, Calendar, ExternalLink, FileText, Sparkles } from 'lucide-react';
import type { ChessComGame } from '../types/chess';
import { createGameFromPgn, SAMPLE_GAMES } from '../services/chessComApi';

interface GamePickerModalProps {
  open: boolean;
  initialTab: 'chesscom' | 'pgn';
  username: string;
  games: ChessComGame[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onSelectGame: (game: ChessComGame) => void;
  onSearchUsername: (username: string) => void;
}

function formatDate(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getUserOutcome(game: ChessComGame): 'win' | 'loss' | 'draw' {
  if (!game.userColor) return 'draw';
  const player = game.userColor === 'w' ? game.white : game.black;
  if (player.result === 'win') return 'win';
  if (
    ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(
      player.result
    )
  ) {
    return 'draw';
  }
  return 'loss';
}

export const GamePickerModal: React.FC<GamePickerModalProps> = ({
  open,
  initialTab,
  username,
  games,
  loading,
  error,
  onClose,
  onSelectGame,
  onSearchUsername,
}) => {
  const [tab, setTab] = useState<'chesscom' | 'pgn'>(initialTab);
  const [timeFilter, setTimeFilter] = useState<'all' | 'rapid' | 'blitz' | 'bullet' | 'daily'>('all');
  const [pgnText, setPgnText] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  if (!open) return null;

  const filteredGames =
    timeFilter === 'all' ? games : games.filter((g) => g.timeClass === timeFilter);

  const handleLoadPgn = () => {
    setPgnError(null);
    if (!pgnText.trim()) {
      setPgnError('Paste a valid PGN to analyze.');
      return;
    }
    try {
      const game = createGameFromPgn(pgnText);
      onSelectGame(game);
      onClose();
    } catch {
      setPgnError('Could not parse that PGN. Please check the notation and try again.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2 className="panel-title">
              {tab === 'chesscom'
                ? username
                  ? `${username}'s Chess.com Games`
                  : 'Retrieve Chess.com Games'
                : 'Import Game via PGN'}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${tab === 'chesscom' ? 'active' : ''}`}
            onClick={() => setTab('chesscom')}
          >
            Chess.com Games
            {games.length > 0 && <span className="tab-count">{games.length}</span>}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === 'pgn' ? 'active' : ''}`}
            onClick={() => setTab('pgn')}
          >
            <FileText size={14} />
            Paste PGN / Samples
          </button>
        </div>

        <div className="modal-body">
          {tab === 'chesscom' ? (
            <>
              {error && <div className="error-box">{error}</div>}

              {games.length > 0 && (
                <div className="filter-pills">
                  {(['all', 'rapid', 'blitz', 'bullet', 'daily'] as const).map((tc) => (
                    <button
                      key={tc}
                      type="button"
                      className={`filter-pill ${timeFilter === tc ? 'active' : ''}`}
                      onClick={() => setTimeFilter(tc)}
                    >
                      {tc === 'all' ? 'All Controls' : tc[0].toUpperCase() + tc.slice(1)}
                    </button>
                  ))}
                </div>
              )}

              {loading ? (
                <div className="empty-state">Fetching recent games from Chess.com…</div>
              ) : filteredGames.length === 0 ? (
                <div className="empty-state">
                  <p style={{ marginTop: 0 }}>
                    {games.length === 0
                      ? 'Search your Chess.com username in the top bar, or try a popular player:'
                      : `No ${timeFilter} games in the recent archives.`}
                  </p>
                  {games.length === 0 && (
                    <div className="quick-chips" style={{ justifyContent: 'center', marginTop: 10 }}>
                      {['Hikaru', 'GothamChess', 'MagnusCarlsen', 'DanielNaroditsky'].map((u) => (
                        <button
                          key={u}
                          type="button"
                          className="chip-btn"
                          onClick={() => onSearchUsername(u)}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="game-list">
                  {filteredGames.map((g) => {
                    const outcome = getUserOutcome(g);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className="game-row"
                        onClick={() => {
                          onSelectGame(g);
                          onClose();
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 3 }}>
                            {g.white.username}{' '}
                            <span className="player-rating">({g.white.rating ?? '?'})</span> vs{' '}
                            {g.black.username}{' '}
                            <span className="player-rating">({g.black.rating ?? '?'})</span>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              fontSize: 12,
                              color: 'var(--text-muted)',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>{g.openingName}</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Clock size={12} /> {g.timeClass}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Calendar size={12} /> {formatDate(g.endTime)}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          <span className={`game-result-pill ${outcome}`}>{outcome}</span>
                          {g.url && (
                            <span
                              title="View on Chess.com"
                              onClick={(e) => {
                                e.stopPropagation();
                                window.open(g.url, '_blank', 'noopener,noreferrer');
                              }}
                              style={{ color: 'var(--text-muted)', display: 'inline-flex' }}
                            >
                              <ExternalLink size={14} />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                  Paste any Chess.com PGN
                </div>
                <textarea
                  className="pgn-textarea"
                  placeholder='[Event "Live Chess"]&#10;1. e4 e5 2. Nf3 Nc6 3. Bc4 ...'
                  value={pgnText}
                  onChange={(e) => setPgnText(e.target.value)}
                />
                {pgnError && (
                  <div className="error-box" style={{ marginTop: 8 }}>
                    {pgnError}
                  </div>
                )}
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-primary" onClick={handleLoadPgn}>
                    Analyze PGN
                  </button>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    marginBottom: 8,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Sparkles size={14} /> Sample Coaching Games
                </div>
                <div className="game-list">
                  {SAMPLE_GAMES.map((sg) => (
                    <button
                      key={sg.id}
                      type="button"
                      className="game-row"
                      onClick={() => {
                        onSelectGame(sg);
                        onClose();
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{sg.openingName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {sg.white.username} ({sg.white.rating}) vs {sg.black.username} (
                          {sg.black.rating})
                        </div>
                      </div>
                      <span className="player-badge">Load</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

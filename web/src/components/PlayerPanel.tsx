import { memo } from 'react';
import { useGameStore } from '../store/gameStore';
import type { GameColor, Piece } from '../engine/types';

// ── Color utilities ─────────────────────────────────────────

const colorClasses: Record<GameColor, { bg: string; ring: string; text: string; glow: string }> = {
  red:    { bg: 'bg-red-500',    ring: 'ring-red-400',    text: 'text-red-400',    glow: 'shadow-red-500/60' },
  celeste:{ bg: 'bg-sky-400',    ring: 'ring-sky-300',    text: 'text-sky-300',    glow: 'shadow-sky-400/60' },
  blue:   { bg: 'bg-blue-500',   ring: 'ring-blue-400',   text: 'text-blue-400',   glow: 'shadow-blue-500/60' },
  gold:   { bg: 'bg-yellow-500', ring: 'ring-yellow-400', text: 'text-yellow-400', glow: 'shadow-yellow-500/60' },
  purple: { bg: 'bg-purple-500',ring: 'ring-purple-400', text: 'text-purple-400', glow: 'shadow-purple-500/60' },
  green:  { bg: 'bg-green-500',  ring: 'ring-green-400',  text: 'text-green-400',  glow: 'shadow-green-500/60' },
};

const HOME_POS = -1;
const FINISH_POS = -3;

function pieceCountLabel(pieces: Piece[]): { home: number; board: number; finished: number } {
  let home = 0;
  let board = 0;
  let finished = 0;
  for (const p of pieces) {
    if (p.position === HOME_POS) home++;
    else if (p.position <= FINISH_POS) finished++;
    else board++;
  }
  return { home, board, finished };
}

// ── Single player card ──────────────────────────────────────

interface PlayerCardProps {
  name: string;
  color: GameColor;
  isBot: boolean;
  isCurrentTurn: boolean;
  pieces: Piece[];
  rank?: number;
  compact?: boolean;
}

const PlayerCard = memo(function PlayerCard({
  name,
  color,
  isBot,
  isCurrentTurn,
  pieces,
  rank,
  compact = false,
}: PlayerCardProps) {
  const cls = colorClasses[color];
  const counts = pieceCountLabel(pieces);

  return (
    <div
      className={`
        relative flex items-center gap-2 rounded-lg px-3 py-2 transition-all duration-300
        ${isCurrentTurn
          ? `${cls.bg}/20 ring-2 ${cls.ring} shadow-lg ${cls.glow}`
          : 'bg-slate-800/60 hover:bg-slate-700/60'
        }
        ${compact ? 'px-2 py-1.5' : ''}
      `}
    >
      {/* Avatar circle */}
      <div
        className={`
          flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold
          ${cls.bg} text-white
          ${compact ? 'w-6 h-6 text-xs' : ''}
        `}
      >
        {rank ? `#${rank}` : name.charAt(0).toUpperCase()}
      </div>

      {/* Name + bot badge */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className={`text-sm font-medium truncate ${isCurrentTurn ? 'text-white' : 'text-slate-300'} ${compact ? 'text-xs' : ''}`}>
            {name}
          </span>
          {isBot && (
            <span className="flex-shrink-0 text-[10px] leading-none px-1.5 py-0.5 rounded bg-slate-600/80 text-slate-400">
              🤖
            </span>
          )}
          {rank && (
            <span className="flex-shrink-0 text-[10px] leading-none px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-400">
              🏆
            </span>
          )}
        </div>
        {!compact && (
          <div className="flex gap-2 mt-0.5">
            <span className={`text-[11px] ${cls.text}`}>🏠{counts.home}</span>
            <span className="text-[11px] text-slate-500">🎲{counts.board}</span>
            <span className="text-[11px] text-emerald-400">✅{counts.finished}</span>
          </div>
        )}
      </div>

      {/* Current turn indicator */}
      {isCurrentTurn && (
        <div className="flex-shrink-0 w-2 h-2 rounded-full bg-white animate-pulse" />
      )}
    </div>
  );
});

// ── Player Panel ─────────────────────────────────────────────

export default function PlayerPanel() {
  const state = useGameStore((s) => s.state);
  if (!state) return null;

  return (
    <div className="flex flex-col gap-1.5">
      {/* Header */}
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-1 hidden sm:block">
        Jugadores
      </h3>

      {/* Player list */}
      <div className="flex flex-col gap-1.5">
        {state.players.map((player, i) => {
          const isCurrentTurn = i === state.current_player_index;
          return (
            <PlayerCard
              key={i}
              name={player.name}
              color={player.color}
              isBot={player.is_bot}
              isCurrentTurn={isCurrentTurn}
              pieces={player.pieces}
              rank={undefined}
              compact
            />
          );
        })}
      </div>
    </div>
  );
}

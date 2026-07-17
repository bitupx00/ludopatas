import { useEffect, useMemo } from 'react';
import Board from './Board';
import DiceDisplay from './DiceDisplay';
import { useGameStore } from '../store/gameStore';
import { useUIStore } from '../store/uiStore';
import type { Difficulty } from '../engine/ai';
import type { GameColor } from '../engine/types';

export default function GameShell() {
  const phase = useGameStore(s => s.phase);
  const winner = useGameStore(s => s.winner);
  const state = useGameStore(s => s.state);
  const topology = useGameStore(s => s.topology);
  const goHome = useGameStore(s => s.goHome);
  const playAgain = useGameStore(s => s.playAgain);
  const startLocalGame = useGameStore(s => s.startLocalGame);
  const selectPiece = useGameStore(s => s.selectPiece);
  const playerSlots = useUIStore(s => s.playerSlots);

  // Start game when entering this screen
  useEffect(() => {
    if (state) return;
    const names = playerSlots.map(s => s.name);
    const bots = playerSlots.map(s => s.isBot);
    const diffs: Difficulty[] = playerSlots.map(s => s.botDifficulty ?? 'medium');
    if (names.length >= 2) {
      startLocalGame(names, bots, diffs);
    }
  }, []);

  // Build augmented pieces array for Board component
  const movableIndices = useGameStore(s => s.movablePieceIndices)();
  const boardPieces = useMemo(() => {
    if (!state) return [];
    return state.players.flatMap((player, pIdx) =>
      player.pieces.map((piece, pieceIdx) => ({
        ...piece,
        _color: player.color as GameColor,
        _playerId: player.id,
        _isMovable: pIdx === state.current_player_index && movableIndices.includes(pieceIdx),
      }))
    );
  }, [state, movableIndices]);

  const handlePieceClick = (pieceId: string) => {
    if (!state) return;
    // Find which player and which piece index
    for (let pIdx = 0; pIdx < state.players.length; pIdx++) {
      for (let pieceIdx = 0; pieceIdx < state.players[pIdx].pieces.length; pieceIdx++) {
        if (state.players[pIdx].pieces[pieceIdx].id === pieceId) {
          selectPiece(pieceIdx);
          return;
        }
      }
    }
  };

  if (!state) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-slate-400">Cargando...</p>
      </div>
    );
  }

  const perspective = state.players[state.current_player_index]?.color ?? ('red' as GameColor);

  return (
    <div className="flex flex-col items-center min-h-screen bg-slate-950 p-2 gap-2">
      {/* Top bar */}
      <div className="flex items-center justify-between w-full max-w-2xl px-2">
        <button
          onClick={goHome}
          className="text-slate-400 hover:text-white text-sm px-3 py-1 rounded-lg hover:bg-slate-800 transition"
        >
          ← Salir
        </button>
        <h2 className="text-lg font-bold bg-gradient-to-r from-yellow-400 via-red-500 to-purple-500 bg-clip-text text-transparent">
          🎲 Ludopatas
        </h2>
        <span className="text-slate-500 text-sm">Turno {state.turn_count}</span>
      </div>

      {/* Winner overlay */}
      {phase === 'finished' && winner && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="text-center p-8 rounded-2xl bg-slate-800 border border-slate-600 shadow-2xl">
            <div className="text-6xl mb-4">🏆</div>
            <h2 className="text-3xl font-bold text-white mb-2">¡{state.players.find(p => p.color === winner)?.name ?? '???'} GANA!</h2>
            <p className="text-slate-400 mb-6">¡Felicidades por la victoria!</p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={playAgain}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white font-bold hover:from-purple-500 hover:to-pink-400 transition"
              >
                🔄 Jugar de nuevo
              </button>
              <button
                onClick={goHome}
                className="px-6 py-3 rounded-xl bg-slate-700 text-slate-300 font-bold hover:bg-slate-600 transition"
              >
                🏠 Inicio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Player panels */}
      <div className="flex flex-wrap justify-center gap-2 w-full max-w-2xl">
        {state.players.map((player, idx) => (
          <div key={player.id} className={`px-3 py-2 rounded-lg border transition ${
            idx === state.current_player_index
              ? 'border-yellow-400 bg-yellow-400/10'
              : 'border-slate-700 bg-slate-800/50'
          }`}>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full" style={{ backgroundColor: `var(--color-${player.color}, #888)` }} />
              <span className="text-sm text-slate-200 font-medium">{player.name}</span>
              {player.is_bot && <span className="text-xs text-slate-500">🤖</span>}
            </div>
            <div className="flex gap-1 mt-1">
              {player.pieces.map((p, i) => (
                <span key={i} className="text-xs px-1.5 py-0.5 rounded" style={{
                  backgroundColor: p.position === -1 ? '#334155' : p.position >= 0 && p.position >= (state.players.length <= 4 ? 52 : 78) ? '#22c55e' : `var(--color-${player.color}, #888)`,
                  color: '#fff',
                }}>
                  {p.position === -1 ? '🏠' : p.position >= 0 && p.position >= (state.players.length <= 4 ? 57 : 83) ? '🏁' : '♟️'}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Board */}
      <div className="w-full flex justify-center" style={{ maxWidth: 'min(100vw - 8px, 58svh, 560px)' }}>
        <Board
          pieces={boardPieces}
          onPieceClick={handlePieceClick}
          perspective={perspective}
          topology={topology!}
        />
      </div>

      {/* Dice + controls */}
      <DiceDisplay />
    </div>
  );
}

/**
 * GameBoard.tsx — Wrapper that selects the correct board based on player count.
 * 4 players → CSS Grid cross board (Board.tsx)
 * 6 players → SVG hexagonal board (HexBoard.tsx)
 */
import { useMemo } from 'react';
import { useGameStore } from '../store/gameStore';
import Board from './Board';
import HexBoard from './HexBoard';
import { getMovablePieces } from '../engine';

export default function GameBoard() {
  const state = useGameStore(s => s.state);
  const topology = useGameStore(s => s.topology);
  const selectPiece = useGameStore(s => s.selectPiece);
  const diceValue = useGameStore(s => s.diceValue);
  const phase = useGameStore(s => s.phase);

  // Derive movable indices reactively
  const movableIndices = useMemo(() => {
    if (!state || !topology || !diceValue || phase !== 'moving') return [];
    try {
      return getMovablePieces(state, diceValue, topology);
    } catch {
      return [];
    }
  }, [state, topology, diceValue, phase]);

  if (!state || !topology) return null;

  const { current_player_index, players } = state;
  const is6P = topology.config.player_count >= 6;

  const handlePieceClick = (pieceId: string) => {
    const pieces = players[current_player_index].pieces;
    const idx = pieces.findIndex(p => p.id === pieceId);
    if (idx >= 0) selectPiece(idx);
  };

  if (is6P) {
    const movableSet = new Set(
      players[current_player_index].pieces
        .filter((_, i) => movableIndices.includes(i))
        .map(p => p.id)
    );

    return (
      <HexBoard
        topology={topology}
        playerPieces={players.map((p, idx) => ({
          playerIdx: idx,
          color: p.color,
          pieces: p.pieces,
        }))}
        currentPlayerIdx={current_player_index}
        movablePieceIds={movableSet}
        onPieceClick={handlePieceClick}
      />
    );
  }

  // 4-player: use the CSS Grid cross board
  const augmentedPieces = players.flatMap((player, pIdx) =>
    player.pieces.map(piece => ({
      ...piece,
      _color: player.color,
      _playerId: player.id,
      _isMovable: pIdx === current_player_index && movableIndices.includes(player.pieces.indexOf(piece)),
    }))
  );

  return (
    <Board
      pieces={augmentedPieces}
      onPieceClick={handlePieceClick}
      perspective={players[current_player_index].color}
      topology={topology}
    />
  );
}

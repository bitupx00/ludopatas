/**
 * GameBoard.tsx — Wrapper that selects the correct board based on player count.
 * 4 players → CSS Grid cross board (Board.tsx)
 * 6 players → SVG hexagonal board (HexBoard.tsx)
 */
import { useGameStore } from '../store/gameStore';
import Board from './Board';
import HexBoard from './HexBoard';

export default function GameBoard() {
  const state = useGameStore(s => s.state);
  const topology = useGameStore(s => s.topology);
  const selectPiece = useGameStore(s => s.selectPiece);
  const movableIndices = useGameStore(s => s.movablePieceIndices)();

  if (!state || !topology) return null;

  const { current_player_index, players } = state;
  const is6P = topology.config.player_count >= 6;

  if (is6P) {
    // Build playerPieces array for HexBoard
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
        onPieceClick={(pieceId: string) => {
          const pieces = players[current_player_index].pieces;
          const idx = pieces.findIndex(p => p.id === pieceId);
          if (idx >= 0) selectPiece(idx);
        }}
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
      onPieceClick={(pieceId: string) => {
        const pieces = players[current_player_index].pieces;
        const idx = pieces.findIndex(p => p.id === pieceId);
        if (idx >= 0) selectPiece(idx);
      }}
      perspective={players[current_player_index].color}
      topology={topology}
    />
  );
}

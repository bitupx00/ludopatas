// ── engine.ts ──
// Pure TypeScript game logic — mirrors Rust ludopatas-core algorithms exactly.
//
// Position encoding:
//   HOME_POS   (-1)  = piece in home base
//   0..ext_len       = exterior ring
//   ext_len..ext+5   = home stretch (per-color corridor)
//   FINISH_POS (ext+5)= reached goal

import {
  HOME_POS,
  ILLEGAL_POS,
  type BoardTopology,
  type GameColor,
  type GameState,
  type Piece,
  type Player,
} from './types';

// ── Dice ────────────────────────────────────────────────────────────

export function rollDice(): number {
  return ((Math.random() * 6) | 0) + 1;
}

// ── Position calculation ─────────────────────────────────────────────

export function calculateNewPosition(
  current: number,
  dice: number,
  colorIdx: number,
  topo: BoardTopology,
): number {
  const { exterior_len, home_stretch_len } = topo.config;

  // ── From HOME, dice 5 or 6 -> entry square ───────────────────────
  if (current === HOME_POS) {
    if (dice === 5 || dice === 6) {
      return topo.entry_index[colorIdx];
    }
    return ILLEGAL_POS;
  }

  const hsStart = exterior_len + colorIdx * home_stretch_len;
  const finishPos = hsStart + home_stretch_len;

  // ── Already at finish — cannot move ───────────────────────────────
  if (current === finishPos) {
    return ILLEGAL_POS;
  }

  // ── On the exterior ring ──────────────────────────────────────────
  if (current >= 0 && current < exterior_len) {
    const entry = topo.entry_index[colorIdx];
    const travelFromEntry = (current - entry + exterior_len) % exterior_len;

    // After exterior_len - 2 squares from entry, piece turns into home stretch
    if (travelFromEntry + dice >= exterior_len - 1) {
      // Entering / moving within home stretch
      const hsSteps = travelFromEntry + dice - (exterior_len - 2);
      // hsSteps is 1-based: first HS square is step 1
      if (hsSteps <= home_stretch_len) {
        return hsStart + (hsSteps - 1);
      }
      // Overshoot — bounce back
      const overshoot = hsSteps - home_stretch_len;
      const bounced = home_stretch_len - 1 - overshoot;
      if (bounced < 0) return ILLEGAL_POS;
      return hsStart + bounced;
    }

    // Normal advance on the ring
    return (current + dice) % exterior_len;
  }

  // ── In home stretch ───────────────────────────────────────────────
  if (current >= hsStart && current < hsStart + home_stretch_len) {
    const step = current - hsStart; // 0-based step in HS
    const newStep = step + dice;

    if (newStep === home_stretch_len) {
      // Exact landing on finish
      return finishPos;
    }
    if (newStep < home_stretch_len) {
      // Still in HS
      return hsStart + newStep;
    }
    // Overshoot — bounce back from the end
    const overshoot = newStep - home_stretch_len;
    const bounced = home_stretch_len - 1 - overshoot;
    if (bounced < 0) return ILLEGAL_POS;
    return hsStart + bounced;
  }

  return ILLEGAL_POS;
}

// ── Move validation ──────────────────────────────────────────────────

export function canPieceMove(
  piece: Piece,
  dice: number,
  colorIdx: number,
  topo: BoardTopology,
): boolean {
  // Already finished
  const { exterior_len, home_stretch_len } = topo.config;
  const finishPos = exterior_len + colorIdx * home_stretch_len + home_stretch_len;
  if (piece.position === finishPos) return false;
  if (piece.position === ILLEGAL_POS) return false;

  const newPos = calculateNewPosition(piece.position, dice, colorIdx, topo);
  return newPos !== ILLEGAL_POS;
}

export function getMovablePieces(
  state: GameState,
  dice: number,
  topo: BoardTopology,
): number[] {
  const ci = state.current_player_index;
  const player = state.players[ci];
  const movable: number[] = [];
  for (let i = 0; i < player.pieces.length; i++) {
    if (canPieceMove(player.pieces[i], dice, ci, topo)) {
      movable.push(i);
    }
  }
  return movable;
}

// ── Capture detection ───────────────────────────────────────────────

export function findCapturedPieces(
  state: GameState,
  movedColorIdx: number,
  newPos: number,
  topo: BoardTopology,
): { playerIdx: number; pieceIdx: number }[] {
  const { exterior_len } = topo.config;
  const captured: { playerIdx: number; pieceIdx: number }[] = [];

  // Captures only happen on the exterior ring
  if (newPos < 0 || newPos >= exterior_len) return captured;

  // Cannot capture on safe squares
  if (topo.safe_squares.includes(newPos)) return captured;

  for (let pi = 0; pi < state.players.length; pi++) {
    if (pi === movedColorIdx) continue;
    const player = state.players[pi];
    for (let pci = 0; pci < player.pieces.length; pci++) {
      const piece = player.pieces[pci];
      if (piece.position === newPos && !piece.is_safe) {
        captured.push({ playerIdx: pi, pieceIdx: pci });
      }
    }
  }

  return captured;
}

// ── Win detection ────────────────────────────────────────────────────

export function checkWin(state: GameState, colorIdx: number, topo: BoardTopology): boolean {
  const player = state.players[colorIdx];
  const { exterior_len, home_stretch_len } = topo.config;
  const finishPos = exterior_len + colorIdx * home_stretch_len + home_stretch_len;
  return player.pieces.every((p) => p.position === finishPos);
}

// ── Turn rules ───────────────────────────────────────────────────────

export function shouldForfeitTurn(consecutiveSixes: number): boolean {
  return consecutiveSixes >= 3;
}

export function isBonusRoll(dice: number): boolean {
  return dice === 6;
}

// ── Game creation ───────────────────────────────────────────────────

export function createInitialState(
  playerCount: number,
  names: string[],
  bots: boolean[],
): GameState {
  if (names.length !== playerCount) throw new Error('names length must match playerCount');
  if (bots.length !== playerCount) throw new Error('bots length must match playerCount');

  const colors: GameColor[] = playerCount === 4
    ? ['red', 'blue', 'gold', 'green']
    : ['red', 'celeste', 'blue', 'gold', 'purple', 'green'];

  const players: Player[] = colors.map((color, i) => ({
    id: `player-${i}`,
    name: names[i],
    color,
    pieces: Array.from({ length: 4 }, (_, pi) => ({
      id: `${color}-${pi}`,
      position: HOME_POS,
      is_safe: false,
      captured_count: 0,
    })),
    is_bot: bots[i],
  }));

  return {
    players,
    current_player_index: 0,
    dice_value: null,
    phase: 'lobby',
    winner: null,
    consecutive_sixes: 0,
    turn_count: 0,
  };
}

// ── Turn advancement ────────────────────────────────────────────────

export function advanceTurn(state: GameState): void {
  state.turn_count++;
  state.current_player_index =
    (state.current_player_index + 1) % state.players.length;
  state.dice_value = null;
  state.consecutive_sixes = 0;
}

// ── Execute a move (mutates state) ──────────────────────────────────

export function executeMove(
  state: GameState,
  pieceIdx: number,
  dice: number,
  topo: BoardTopology,
): { captured: { playerIdx: number; pieceIdx: number }[]; won: boolean } {
  const ci = state.current_player_index;
  const player = state.players[ci];
  const piece = player.pieces[pieceIdx];
  const newPos = calculateNewPosition(piece.position, dice, ci, topo);

  piece.position = newPos;

  // Check if piece is on a safe square (exterior only)
  const { exterior_len } = topo.config;
  piece.is_safe = newPos >= 0 && newPos < exterior_len && topo.safe_squares.includes(newPos);

  // Detect captures
  const captured = findCapturedPieces(state, ci, newPos, topo);
  for (const cap of captured) {
    const capturedPiece = state.players[cap.playerIdx].pieces[cap.pieceIdx];
    capturedPiece.position = HOME_POS;
    capturedPiece.captured_count++;
    piece.captured_count++;
  }

  // Check win
  const won = checkWin(state, ci, topo);
  if (won) {
    state.winner = player.color;
    state.phase = 'finished';
  }

  return { captured, won };
}

// ── Convenience: full turn flow ──────────────────────────────────────

export function startGame(state: GameState): void {
  state.phase = 'rolling';
}

export interface TurnResult {
  dice: number;
  movablePieces: number[];
  bonus: boolean;
  forfeit: boolean;
  movedPiece: number | null;
  captured: { playerIdx: number; pieceIdx: number }[];
  won: boolean;
}

export function processTurn(
  state: GameState,
  topo: BoardTopology,
  chosenPieceIdx: number | null,
): TurnResult {
  // Ensure we have a dice value (set by UI or auto-rolled)
  const dice = state.dice_value ?? rollDice();
  state.dice_value = dice;

  // Check forfeit (3 consecutive sixes)
  if (shouldForfeitTurn(state.consecutive_sixes)) {
    advanceTurn(state);
    return { dice, movablePieces: [], bonus: false, forfeit: true, movedPiece: null, captured: [], won: false };
  }

  // Find movable pieces
  const movable = getMovablePieces(state, dice, topo);
  if (movable.length === 0) {
    advanceTurn(state);
    return { dice, movablePieces: movable, bonus: false, forfeit: false, movedPiece: null, captured: [], won: false };
  }

  // If auto-selected piece (or only one option)
  let pieceIdx = chosenPieceIdx;
  if (pieceIdx === null && movable.length === 1) {
    pieceIdx = movable[0];
  }
  if (pieceIdx !== null && !movable.includes(pieceIdx)) {
    // Invalid choice — return without moving
    return { dice, movablePieces: movable, bonus: isBonusRoll(dice), forfeit: false, movedPiece: null, captured: [], won: false };
  }

  if (pieceIdx !== null) {
    const result = executeMove(state, pieceIdx, dice, topo);

    // Bonus roll on 6
    const bonus = isBonusRoll(dice) && !result.won;
    if (bonus) {
      state.consecutive_sixes++;
      state.dice_value = null;
      state.phase = 'rolling';
    } else if (!result.won) {
      advanceTurn(state);
      state.phase = 'rolling';
    }

    return { dice, movablePieces: movable, bonus, forfeit: false, movedPiece: pieceIdx, captured: result.captured, won: result.won };
  }

  // No piece chosen yet — UI needs to prompt
  state.phase = 'moving';
  return { dice, movablePieces: movable, bonus: isBonusRoll(dice), forfeit: false, movedPiece: null, captured: [], won: false };
}

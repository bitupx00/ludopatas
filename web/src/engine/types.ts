// ── types.ts ──
// Exact TypeScript mirror of Rust ludopatas-core types.
// Position encoding:
//   HOME_POS   (-1) = piece is in home base
//   0..ext     = exterior ring squares (0-indexed from player 0 entry)
//   ext..ext+5 = home stretch (color-specific)
//   FINISH_POS (ext + hs_len) = piece has reached the goal

export type GameColor = 'red' | 'celeste' | 'blue' | 'gold' | 'purple' | 'green';
export type GamePhase = 'lobby' | 'rolling' | 'moving' | 'finished';

// ── Color constants ──────────────────────────────────────────────────

export const COLORS_ORDER: GameColor[] = ['red', 'celeste', 'blue', 'gold', 'purple', 'green'];
export const CLASSIC_4P: GameColor[] = ['red', 'blue', 'gold', 'green'];

export const COLOR_HEX: Record<GameColor, string> = {
  red: '#f0405c',
  celeste: '#38bdf8',
  blue: '#3d7bfa',
  gold: '#f5a415',
  purple: '#a855f7',
  green: '#26c165',
};

export const COLOR_LIGHT: Record<GameColor, string> = {
  red: '#fb7185',
  celeste: '#7dd3fc',
  blue: '#60a5fa',
  gold: '#fcd34d',
  purple: '#c084fc',
  green: '#4ade80',
};

export const COLOR_EMOJI: Record<GameColor, string> = {
  red: '🔴',
  celeste: '🩵',
  blue: '🔵',
  gold: '🟡',
  purple: '🟣',
  green: '🟢',
};

export const COLOR_NAMES: Record<GameColor, string> = {
  red: 'Rojo',
  celeste: 'Celeste',
  blue: 'Azul',
  gold: 'Dorado',
  purple: 'Morado',
  green: 'Verde',
};

// ── Board types ──────────────────────────────────────────────────────

export interface BoardConfig {
  player_count: number;
  exterior_len: number;
  home_stretch_len: number;
}

export interface BoardTopology {
  config: BoardConfig;
  exterior_path: number[];
  entry_index: number[];
  home_stretch_entry: number[];
  home_stretch_path: number[][];
  safe_squares: number[];
}

// ── Piece & Player ───────────────────────────────────────────────────

export interface Piece {
  id: string;
  position: number; // -1=home, 0..exterior=board, exterior..exterior+hs=HS, finish=exterior+hs
  is_safe: boolean;
  captured_count: number;
}

export interface Player {
  id: string;
  name: string;
  color: GameColor;
  pieces: Piece[];
  is_bot: boolean;
}

// ── Game state ─────────────────────────────────────────────────────

export interface GameState {
  players: Player[];
  current_player_index: number;
  dice_value: number | null;
  phase: GamePhase;
  winner: GameColor | null;
  consecutive_sixes: number;
  turn_count: number;
}

// ── Position sentinels ──────────────────────────────────────────────

export const HOME_POS = -1;
export const ILLEGAL_POS = -2;
export const FINISH_POS = -3;

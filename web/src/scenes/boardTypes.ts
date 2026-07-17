/**
 * Shared board types for Ludopatas Phaser scenes.
 */

export type GameColor = 'red' | 'celeste' | 'blue' | 'gold' | 'purple' | 'green';

export const COLOR_MAP: Record<GameColor, { hex: string; light: string; emoji: string }> = {
  red: { hex: '#f0405c', light: '#fb7185', emoji: '🔴' },
  celeste: { hex: '#38bdf8', light: '#7dd3fc', emoji: '🩵' },
  blue: { hex: '#3d7bfa', light: '#60a5fa', emoji: '🔵' },
  gold: { hex: '#f5a415', light: '#fcd34d', emoji: '🟡' },
  purple: { hex: '#a855f7', light: '#c084fc', emoji: '🟣' },
  green: { hex: '#26c165', light: '#4ade80', emoji: '🟢' },
};

export const COLORS_ORDER: GameColor[] = ['red', 'celeste', 'blue', 'gold', 'purple', 'green'];
export const CLASSIC_4P: GameColor[] = ['red', 'blue', 'gold', 'green'];

/** A single square on the board in normalised 0..1 space */
export interface BoardSquare {
  /** Unique index (exterior=0..exterior_len-1, or homeStretch id) */
  id: number;
  /** Normalised x position 0..1 */
  nx: number;
  /** Normalised y position 0..1 */
  ny: number;
  /** What kind of square this is */
  kind: 'exterior' | 'home_stretch' | 'safe' | 'center';
  /** Which player owns this square (for home_stretch/bases) */
  playerIndex?: number;
  /** Player color for this square */
  color?: GameColor;
  /** The exterior ring index (0-based) for home_stretch entry calculation */
  exteriorIndex?: number;
}

/** A base slot where a player's piece sits before entering the board */
export interface BaseSlot {
  nx: number;
  ny: number;
  playerIndex: number;
  pieceIndex: number; // 0..3
}

/** Complete board geometry */
export interface BoardGeometry {
  playerCount: number;
  colors: GameColor[];
  exteriorPath: BoardSquare[];
  homeStretches: BoardSquare[][]; // per-player
  safeSquares: number[]; // exterior indices that are safe
  bases: BaseSlot[]; // all base slots
  center: { nx: number; ny: number };
  entryIndices: number[]; // exterior index where each player enters
  homeStretchEntryOffset: number; // how far past entry the home stretch starts
}

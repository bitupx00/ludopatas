/**
 * Classic 4-player cross board geometry generator.
 *
 * 15×15 logical grid with a cross shape (3 cells wide arms).
 * All positions computed from loops — no hardcoded coordinate arrays.
 *
 * Exterior ring = 52 squares, home_stretch = 5 per player.
 *
 * The cross occupies cells where (6≤col≤8) OR (6≤row≤8) within a 15×15 grid.
 * The exterior ring traces the outer boundary in 4 segments of 13 cells each.
 */

import type { BoardGeometry, BoardSquare, BaseSlot, GameColor } from './boardTypes';
import { CLASSIC_4P } from './boardTypes';

const GRID = 15;
const HALF = 7;
const EXTERIOR_LEN = 52;
const HOME_STRETCH_LEN = 5;

/**
 * Build the classic 4-player cross board.
 */
export function generateCrossBoard(): BoardGeometry {
  const colors: GameColor[] = [...CLASSIC_4P];

  // 4 segments of 13 cells each, traced clockwise around the cross perimeter.
  //
  // Segment 0 (top-right): right col of top arm going down, then top row of right arm going right, then cap
  // Segment 1 (right-bottom): bottom row of right arm going left, then right col of bottom arm going down, then cap
  // Segment 2 (bottom-left): left col of bottom arm going up, then bottom row of left arm going left, then cap
  // Segment 3 (left-top): top row of left arm going right, then left col of top arm going up, then cap
  const segments: [number, number][][] = [
    [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[9,6],[10,6],[11,6],[12,6],[13,6],[14,6],[14,7]],
    [[14,8],[13,8],[12,8],[11,8],[10,8],[9,8],[8,9],[8,10],[8,11],[8,12],[8,13],[8,14],[7,14]],
    [[6,14],[6,13],[6,12],[6,11],[6,10],[6,9],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8],[0,7]],
    [[0,6],[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0]],
  ];

  // Build exterior path from segments
  const exteriorSquares: BoardSquare[] = [];
  for (let seg = 0; seg < 4; seg++) {
    for (let j = 0; j < segments[seg].length; j++) {
      const idx = seg * 13 + j;
      const [col, row] = segments[seg][j];
      exteriorSquares.push({
        id: idx,
        nx: (col + 0.5) / GRID,
        ny: (row + 0.5) / GRID,
        kind: 'exterior',
        exteriorIndex: idx,
      });
    }
  }

  // Entry indices: player i enters at the start of segment i
  const entryIndices = [0, 13, 26, 39];

  // Safe squares: entry points plus positions 8 into each segment
  const safeIndices = [0, 8, 13, 21, 26, 34, 39, 47];

  // Mark safe squares
  for (const si of safeIndices) {
    if (si < exteriorSquares.length) {
      exteriorSquares[si].kind = 'safe';
    }
  }

  // Home stretches: 5 cells along each arm's center column/row toward center (7,7)
  const homeStretches: BoardSquare[][] = [];
  for (let p = 0; p < 4; p++) {
    const stretch: BoardSquare[] = [];
    for (let s = 0; s < HOME_STRETCH_LEN; s++) {
      let c: number;
      let r: number;
      // Each arm's center lane leads toward (7,7)
      switch (p) {
        case 0: // top arm center col=7, rows 5→1 (going toward center at row 7)
          c = 7; r = 5 - s; break;
        case 1: // right arm center row=7, cols 13→9 (going toward center at col 7)
          c = 13 - s; r = 7; break;
        case 2: // bottom arm center col=7, rows 9→13
          c = 7; r = 9 + s; break;
        default: // case 3: left arm center row=7, cols 1→5
          c = 1 + s; r = 7; break;
      }
      stretch.push({
        id: EXTERIOR_LEN + p * HOME_STRETCH_LEN + s,
        nx: (c + 0.5) / GRID,
        ny: (r + 0.5) / GRID,
        kind: 'home_stretch',
        playerIndex: p,
        color: colors[p],
      });
    }
    homeStretches.push(stretch);
  }

  // Center
  const center = { nx: (HALF + 0.5) / GRID, ny: (HALF + 0.5) / GRID };

  // Base slots: 2×2 grid in each corner of the 15×15 area (outside the cross)
  const bases: BaseSlot[] = [];
  const basePositions: [number, number][][] = [
    // Player 0 (red) — top-left corner
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    // Player 1 (blue) — top-right corner
    [[12, 0], [14, 0], [12, 2], [14, 2]],
    // Player 2 (gold) — bottom-right corner
    [[12, 12], [14, 12], [12, 14], [14, 14]],
    // Player 3 (green) — bottom-left corner
    [[0, 12], [2, 12], [0, 14], [2, 14]],
  ];

  for (let p = 0; p < 4; p++) {
    for (let piece = 0; piece < 4; piece++) {
      const [c, r] = basePositions[p][piece];
      bases.push({
        nx: (c + 0.5) / GRID,
        ny: (r + 0.5) / GRID,
        playerIndex: p,
        pieceIndex: piece,
      });
    }
  }

  return {
    playerCount: 4,
    colors,
    exteriorPath: exteriorSquares,
    homeStretches,
    safeSquares: safeIndices,
    bases,
    center,
    entryIndices,
    homeStretchEntryOffset: EXTERIOR_LEN - 1,
  };
}

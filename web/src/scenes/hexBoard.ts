/**
 * Hexagonal board geometry generator for 6-player Ludopatas.
 *
 * Uses trigonometry to place 6 sides at 60° intervals.
 * Each side has 13 exterior squares along the edge.
 * Exterior ring = 78 squares total.
 * Home stretches radiate from each side's midpoint toward the hex center.
 */

import type { BoardGeometry, BoardSquare, BaseSlot, GameColor } from './boardTypes';
import { COLORS_ORDER } from './boardTypes';

const SIDES = 6;
const SQUARES_PER_SIDE = 13;
const EXTERIOR_LEN = SIDES * SQUARES_PER_SIDE; // 78
const HOME_STRETCH_LEN = 5;

/**
 * Generate a 6-player hexagonal board geometry.
 * All positions returned in normalised 0..1 space.
 */
export function generateHexBoard(): BoardGeometry {
  const colors: GameColor[] = [...COLORS_ORDER];

  const exteriorSquares: BoardSquare[] = [];

  // Hex parameters: center at (0.5, 0.5), radius = 0.42 (leaving margin for bases)
  const cx = 0.5;
  const cy = 0.5;
  const outerR = 0.42; // outer radius of hexagon

  // Each side i goes from vertex i to vertex (i+1)%6.
  // Vertex i is at angle: (i * 60° - 90°) so that vertex 0 is at the top.
  // Actually let's start with vertex 0 at top (-90° = -π/2).
  // Player i's base is near vertex i.

  // For each side, place SQUARES_PER_SIDE squares along the edge.
  // The edge goes from vertex[i] to vertex[i+1].

  for (let side = 0; side < SIDES; side++) {
    const angle1 = (side * 60 - 90) * Math.PI / 180; // start vertex angle
    const angle2 = ((side + 1) * 60 - 90) * Math.PI / 180; // end vertex angle

    const v1x = cx + outerR * Math.cos(angle1);
    const v1y = cy + outerR * Math.sin(angle1);
    const v2x = cx + outerR * Math.cos(angle2);
    const v2y = cy + outerR * Math.sin(angle2);

    // Place squares along the outer edge from v1 to v2
    for (let s = 0; s < SQUARES_PER_SIDE; s++) {
      const t = (s + 0.5) / SQUARES_PER_SIDE; // 0..1 along the side
      const idx = side * SQUARES_PER_SIDE + s;

      // Position on the outer edge
      const nx = v1x + t * (v2x - v1x);
      const ny = v1y + t * (v2y - v1y);

      exteriorSquares.push({
        id: idx,
        nx,
        ny,
        kind: 'exterior',
        exteriorIndex: idx,
      });
    }
  }

  // Entry indices: player i enters at the start of their side's segment
  const entryIndices: number[] = [];
  for (let i = 0; i < SIDES; i++) {
    entryIndices.push(i * SQUARES_PER_SIDE);
  }

  // Safe squares: every 13th (entry points) and 6 cells into each side
  const safeIndices: number[] = [];
  for (let side = 0; side < SIDES; side++) {
    safeIndices.push(side * SQUARES_PER_SIDE); // entry point
    safeIndices.push(side * SQUARES_PER_SIDE + 6); // midpoint safe
  }

  // Mark safe squares
  for (const si of safeIndices) {
    if (si < exteriorSquares.length) {
      exteriorSquares[si].kind = 'safe';
    }
  }

  // Home stretches: 5 cells from each side's midpoint toward center
  const homeStretches: BoardSquare[][] = [];
  for (let p = 0; p < SIDES; p++) {
    const stretch: BoardSquare[] = [];

    // Midpoint of the side, but on the inner edge (closer to center)
    const sideAngle = (p * 60 - 90 + 30) * Math.PI / 180; // midpoint angle of side
    // Direction from midpoint of side toward center
    const midX = cx + outerR * Math.cos(sideAngle);
    const midY = cy + outerR * Math.sin(sideAngle);

    // Direction toward center
    const dx = cx - midX;
    const dy = cy - midY;

    for (let s = 0; s < HOME_STRETCH_LEN; s++) {
      const t = (s + 1) / (HOME_STRETCH_LEN + 1); // fraction from edge toward center
      const nx = midX + t * dx;
      const ny = midY + t * dy;

      stretch.push({
        id: EXTERIOR_LEN + p * HOME_STRETCH_LEN + s,
        nx,
        ny,
        kind: 'home_stretch',
        playerIndex: p,
        color: colors[p],
      });
    }
    homeStretches.push(stretch);
  }

  // Center
  const center = { nx: cx, ny: cy };

  // Base slots: triangular areas near each vertex, 4 pieces per player
  const bases: BaseSlot[] = [];
  for (let p = 0; p < SIDES; p++) {
    const vertAngle = (p * 60 - 90) * Math.PI / 180;

    // Base center is further out from the vertex, along the bisector
    const baseR = outerR + 0.08;
    const baseCx = cx + baseR * Math.cos(vertAngle);
    const baseCy = cy + baseR * Math.sin(vertAngle);

    // 2×2 arrangement around the base center
    const offsets: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (let piece = 0; piece < 4; piece++) {
      const spread = 0.025;
      bases.push({
        nx: baseCx + offsets[piece][0] * spread,
        ny: baseCy + offsets[piece][1] * spread,
        playerIndex: p,
        pieceIndex: piece,
      });
    }
  }

  return {
    playerCount: SIDES,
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

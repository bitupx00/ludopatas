// ── boardPath.ts ──
// 15×15 CSS Grid board path for Ludopatas v2.
// Exact copy of v1's proven Ludo Club geometry.
//
// The board is a cross with 4 arms on a 15×15 logical grid.
// Bases: red = top-left, blue = top-right, green = bottom-left, yellow = bottom-right.
//
// Ludo Club geometry (counterclockwise travel):
//  - Each color EXITS onto the arm beside its base and walks around the ring.
//  - Each color's HOME LANE is the center column/row of that same arm.
//
//  Entries:  red (1,6) → east   | blue (8,1) → south
//            yellow (13,8) → west | green (6,13) → north
//  Home-lane entrances:
//            red (0,7)=idx 50 | blue (7,0)=idx 11
//            yellow (14,7)=idx 24 | green (7,14)=idx 37

import type { GameColor } from '../engine/types';
import { CLASSIC_4P } from '../engine/types';

/** Safe squares on the 52-square ring (Ludo Club: all entries + midpoint stars). */
export const SAFE_SQUARES = [0, 8, 13, 21, 26, 34, 39, 47];

/** Entry square index per color (matches v1 boardPath.ts). */
export const ENTRY_POINTS: Record<GameColor, number> = {
  red: 0,
  blue: 13,
  gold: 26,
  green: 39,
  celeste: 13, // fallback: maps to same slot as blue for 4-player
  purple: 26,  // fallback: maps to same slot as gold for 4-player
};

/** Number of home stretch squares per color. */
export const HOME_STRETCH_LENGTH = 5;

const BOARD_PATH: { col: number; row: number }[] = [];

// 0–4: red entry — east along left arm's top row: (1,6) → (5,6)
for (let c = 1; c <= 5; c++) BOARD_PATH.push({ col: c, row: 6 });
// 5–10: north up the top arm's left column: (6,5) → (6,0)
for (let r = 5; r >= 0; r--) BOARD_PATH.push({ col: 6, row: r });
// 11: (7,0) — top tip (BLUE home-lane entrance)
BOARD_PATH.push({ col: 7, row: 0 });
// 12: (8,0)
BOARD_PATH.push({ col: 8, row: 0 });
// 13–17: blue entry — south down the top arm's right column: (8,1) → (8,5)
for (let r = 1; r <= 5; r++) BOARD_PATH.push({ col: 8, row: r });
// 18–23: east along right arm's top row: (9,6) → (14,6)
for (let c = 9; c <= 14; c++) BOARD_PATH.push({ col: c, row: 6 });
// 24: (14,7) — right tip (GOLD home-lane entrance)
BOARD_PATH.push({ col: 14, row: 7 });
// 25: (14,8)
BOARD_PATH.push({ col: 14, row: 8 });
// 26–30: gold entry — west along right arm's bottom row: (13,8) → (9,8)
for (let c = 13; c >= 9; c--) BOARD_PATH.push({ col: c, row: 8 });
// 31–36: south down the bottom arm's right column: (8,9) → (8,14)
for (let r = 9; r <= 14; r++) BOARD_PATH.push({ col: 8, row: r });
// 37: (7,14) — bottom tip (GREEN home-lane entrance)
BOARD_PATH.push({ col: 7, row: 14 });
// 38: (6,14)
BOARD_PATH.push({ col: 6, row: 14 });
// 39–43: green entry — north up the bottom arm's left column: (6,13) → (6,9)
for (let r = 13; r >= 9; r--) BOARD_PATH.push({ col: 6, row: r });
// 44–49: west along left arm's bottom row: (5,8) → (0,8)
for (let c = 5; c >= 0; c--) BOARD_PATH.push({ col: c, row: 8 });
// 50: (0,7) — left tip (RED home-lane entrance)
BOARD_PATH.push({ col: 0, row: 7 });
// 51: (0,6)
BOARD_PATH.push({ col: 0, row: 6 });

if (BOARD_PATH.length !== 52) {
  throw new Error(`Board path has ${BOARD_PATH.length} squares, expected 52`);
}

/** Get the raw grid coordinates for a main path square (0–51). */
export function getSquareGridCoord(index: number): { col: number; row: number } {
  return BOARD_PATH[((index % 52) + 52) % 52];
}

/**
 * Home stretch positions — 5 squares along the CENTER lane of each color's
 * own arm, from the arm tip toward the board center (Ludo Club).
 * For 4-player classic mode only (red, blue, gold, green).
 */
const HOME_STRETCH_PATHS: Record<GameColor, { col: number; row: number }[]> = {
  red: [
    { col: 1, row: 7 }, { col: 2, row: 7 }, { col: 3, row: 7 },
    { col: 4, row: 7 }, { col: 5, row: 7 },
  ],
  blue: [
    { col: 7, row: 1 }, { col: 7, row: 2 }, { col: 7, row: 3 },
    { col: 7, row: 4 }, { col: 7, row: 5 },
  ],
  gold: [
    { col: 13, row: 7 }, { col: 12, row: 7 }, { col: 11, row: 7 },
    { col: 10, row: 7 }, { col: 9, row: 7 },
  ],
  green: [
    { col: 7, row: 13 }, { col: 7, row: 12 }, { col: 7, row: 11 },
    { col: 7, row: 10 }, { col: 7, row: 9 },
  ],
  celeste: [
    // 6-player fallback (not used for 4-player rendering)
    { col: 7, row: 1 }, { col: 7, row: 2 }, { col: 7, row: 3 },
    { col: 7, row: 4 }, { col: 7, row: 5 },
  ],
  purple: [
    // 6-player fallback (not used for 4-player rendering)
    { col: 13, row: 7 }, { col: 12, row: 7 }, { col: 11, row: 7 },
    { col: 10, row: 7 }, { col: 9, row: 7 },
  ],
};

/** Raw grid coordinates of a home stretch square (0–4). */
export function getHomeStretchGridCoord(color: GameColor, index: number): { col: number; row: number } {
  return HOME_STRETCH_PATHS[color][index];
}

/** Check if a board square (0–51) is a safe square. */
export function isSafeSquare(index: number): boolean {
  return SAFE_SQUARES.includes(((index % 52) + 52) % 52);
}

/** Last ring square before a color's home stretch (v1 convention). */
export const HOME_STRETCH_ENTRY: Record<GameColor, number> = {
  red: 50,
  blue: 11,
  gold: 24,
  green: 37,
  celeste: 11,
  purple: 24,
};

/** Colors used for the 4-player board rendering. */
export const BOARD_COLORS_4P: GameColor[] = CLASSIC_4P;

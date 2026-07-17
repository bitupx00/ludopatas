// ── board.ts ──
// Board topology generator — exact same math as Rust ludopatas-core.
//
// Key invariants:
//   - 4 players: exterior_len = 52, home_stretch_len = 5
//   - 6 players: exterior_len = 78, home_stretch_len = 5
//   - Entry spacing = exterior_len / player_count  (13 for both)
//   - Home stretch entry = (entry_index + exterior_len - 2) % exterior_len
//   - Safe squares = all entry indices + midpoint stars (entry + spacing/2)

import type { BoardConfig, BoardTopology } from './types';

// ── BoardConfig factory ──────────────────────────────────────────────

export function standardBoardConfig(player_count: number): BoardConfig {
  switch (player_count) {
    case 4:
      return { player_count, exterior_len: 52, home_stretch_len: 5 };
    case 6:
      return { player_count, exterior_len: 78, home_stretch_len: 5 };
    default:
      throw new Error(`Unsupported player count: ${player_count}. Must be 4 or 6.`);
  }
}

// ── Topology generation ─────────────────────────────────────────────

export function generateBoardTopology(player_count: number): BoardTopology {
  const config = standardBoardConfig(player_count);
  const { exterior_len, home_stretch_len } = config;
  const spacing = exterior_len / player_count; // always 13

  // Exterior ring: 0 .. exterior_len-1
  const exterior_path = Array.from({ length: exterior_len }, (_, i) => i);

  // Entry indices — one per player, evenly spaced
  const entry_index: number[] = Array.from(
    { length: player_count },
    (_, i) => (i * spacing) | 0,
  );

  // Home stretch entry — the last square before a piece turns into its home stretch.
  // A piece enters the home stretch after traveling (exterior_len - 2) squares
  // from its own entry index.
  const home_stretch_entry: number[] = entry_index.map(
    (e) => (e + exterior_len - 2) % exterior_len,
  );

  // Home stretch paths — each color gets its own ascending corridor.
  // Squares are encoded as: exterior_len + colorIdx * home_stretch_len + step
  const home_stretch_path: number[][] = Array.from({ length: player_count }, (_, ci) =>
    Array.from({ length: home_stretch_len }, (_, step) => exterior_len + ci * home_stretch_len + step),
  );

  // Safe squares — all entry indices + midpoint stars
  const safe_squares: number[] = [...entry_index];
  for (let i = 0; i < player_count; i++) {
    const star = (entry_index[i] + (spacing / 2) | 0) % exterior_len;
    if (!safe_squares.includes(star)) {
      safe_squares.push(star);
    }
  }

  return { config, exterior_path, entry_index, home_stretch_entry, home_stretch_path, safe_squares };
}

//! Ludopatas Core — Board topology generator.
//!
//! Generates the [`BoardTopology`] for an N-player game. The topology
//! encapsulates all geometric information about the board: exterior ring,
//! entry points, home stretch lanes, and safe squares.
//!
//! For 4 players: classic cross-shaped board (52 exterior squares).
//! For 6 players: hexagonal board (78 exterior squares).
//! For 2–3 players: 4-player board subset (same 52-square ring, fewer
//! active colors).
//!
//! The exterior ring is numbered 0..N-1 in clockwise order. Each color
//! enters at `entry_index[color]` and its home stretch is entered after
//! passing `home_stretch_entry[color]` — the last exterior square before
//! turning inward.

use crate::types::*;

// ─── Public API ───────────────────────────────────────────────────────────

/// Generate the complete board topology for a game with the given number
/// of players.
///
/// The topology is deterministic for a given player count: the same
/// configuration always produces the same board layout.
pub fn generate_board_topology(player_count: u8) -> BoardTopology {
    assert!(
        (2..=6).contains(&player_count),
        "player_count must be 2..=6, got {player_count}"
    );

    let config = BoardConfig::standard(player_count);
    let exterior_len = config.exterior_len as i16;
    let home_stretch_len = config.home_stretch_len as i16;
    let n = player_count as usize;

    // ── Exterior ring path (0, 1, 2, …) ────────────────────────────────
    let exterior_path: Vec<i16> = (0..exterior_len).collect();

    // ── Entry indices (evenly spaced around the ring) ───────────────────
    // In the 4-player classic game:
    //   Red=0, Blue=13, Yellow=26, Green=39 (each 13 apart = 52/4)
    // Generalized: entry[color_i] = i * (exterior_len / player_count)
    let spacing = exterior_len / player_count as i16;
    let entry_index: Vec<i16> = (0..n).map(|i| i as i16 * spacing).collect();

    // ── Home stretch entries (one square before the entry, going
    //    clockwise = entry_index - 1, wrapping) ─────────────────────────
    // In the 4-player game:
    //   Red: entry=0  → HS_entry = 50 (the square before wrapping back)
    //   Blue: entry=13 → HS_entry = 11
    //   Yellow: entry=26 → HS_entry = 24
    //   Green: entry=39 → HS_entry = 37
    // Generalized: HS_entry = (entry_index + exterior_len - 2) % exterior_len
    // (entry - 2 because the piece travels the full ring from its entry
    //  before turning: entry → … → entry-1 → entry-2 → HS)
    //
    // Actually in the v1 reference, each color travels 50 squares on the
    // exterior ring (from its entry) before entering the home stretch.
    // So HS_entry = (entry_index + 50) % 52 = entry_index - 2 (mod 52).
    // Generalized for N players: each color travels (exterior_len - 2)
    // squares before entering the home stretch.
    let home_stretch_entry: Vec<i16> = entry_index
        .iter()
        .map(|&entry| (entry + exterior_len - 2) % exterior_len)
        .collect();

    // ── Home stretch paths ──────────────────────────────────────────────
    // Home stretch squares are numbered exterior_len .. exterior_len + hs_len - 1
    // These are "virtual" positions — not part of the exterior ring.
    let home_stretch_path: Vec<Vec<i16>> = (0..n)
        .map(|color_idx| {
            let base = exterior_len + color_idx as i16 * home_stretch_len;
            (0..home_stretch_len).map(|j| base + j).collect()
        })
        .collect();

    // ── Safe squares ────────────────────────────────────────────────────
    // Safe squares = all entry points (where pieces enter the board)
    let mut safe_squares: Vec<i16> = entry_index.clone();

    // Star squares: midway between consecutive entries
    // In the 4-player game: 8, 21, 34, 47
    // Generalized: (entry_i + spacing/2) % exterior_len
    if spacing >= 4 {
        let star_offset = spacing / 2;
        for &entry in &entry_index {
            let star = (entry + star_offset) % exterior_len;
            if !safe_squares.contains(&star) {
                safe_squares.push(star);
            }
        }
    }
    safe_squares.sort();

    // ── Color-to-player-index mapping ────────────────────────────────────
    let color_to_player_index: Vec<usize> = (0..n).collect();

    BoardTopology {
        config,
        exterior_path,
        entry_index,
        home_stretch_entry,
        home_stretch_path,
        safe_squares,
        color_to_player_index,
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generate_4player_matches_v1() {
        let topo = generate_board_topology(4);
        assert_eq!(topo.config.exterior_len, 52);
        assert_eq!(topo.entry_index.len(), 4);
        assert_eq!(topo.entry_index[0], 0);  // Red
        assert_eq!(topo.entry_index[1], 13); // Blue
        assert_eq!(topo.entry_index[2], 26); // Gold
        assert_eq!(topo.entry_index[3], 39); // Green

        // Home stretch entries must match v1
        assert_eq!(topo.home_stretch_entry[0], 50); // Red
        assert_eq!(topo.home_stretch_entry[1], 11); // Blue
        assert_eq!(topo.home_stretch_entry[2], 24); // Gold
        assert_eq!(topo.home_stretch_entry[3], 37); // Green

        // Home stretch paths start at exterior_len + color_idx * hs_len
        assert_eq!(topo.home_stretch_path[0][0], 52);
        assert_eq!(topo.home_stretch_path[0][4], 56);
        assert_eq!(topo.home_stretch_path[1][0], 57);
        assert_eq!(topo.home_stretch_path[2][0], 62);
        assert_eq!(topo.home_stretch_path[3][0], 67);

        // Safe squares include all 4 entry points
        for entry in &topo.entry_index {
            assert!(topo.safe_squares.contains(entry));
        }
        // Star squares are at entry + spacing/2
        assert_eq!(topo.safe_squares.len(), 8); // 4 entries + 4 stars
    }

    #[test]
    fn generate_6player_hexagonal() {
        let topo = generate_board_topology(6);
        assert_eq!(topo.config.exterior_len, 78);
        assert_eq!(topo.entry_index.len(), 6);
        // 78 / 6 = 13 spacing
        assert_eq!(topo.entry_index[0], 0);
        assert_eq!(topo.entry_index[1], 13);
        assert_eq!(topo.entry_index[2], 26);
        assert_eq!(topo.entry_index[3], 39);
        assert_eq!(topo.entry_index[4], 52);
        assert_eq!(topo.entry_index[5], 65);
    }

    #[test]
    fn generate_2player() {
        let topo = generate_board_topology(2);
        assert_eq!(topo.config.exterior_len, 52);
        assert_eq!(topo.entry_index.len(), 2);
        assert_eq!(topo.entry_index[0], 0);
        assert_eq!(topo.entry_index[1], 26);
    }

    #[test]
    fn exterior_path_is_sequential() {
        let topo = generate_board_topology(4);
        for (i, &pos) in topo.exterior_path.iter().enumerate() {
            assert_eq!(pos, i as i16);
        }
    }

    #[test]
    #[should_panic(expected = "player_count must be 2")]
    fn invalid_player_count_1() {
        generate_board_topology(1);
    }

    #[test]
    #[should_panic(expected = "player_count must be 2")]
    fn invalid_player_count_7() {
        generate_board_topology(7);
    }
}

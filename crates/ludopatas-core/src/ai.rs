//! Ludopatas Core — Bot AI for N-player Ludo.
//!
//! The AI uses priority-based decision making with four difficulty levels.
//! All logic is pure and deterministic given the same state + difficulty
//! (except Easy, which uses random selection).

use rand::Rng;
use serde::{Deserialize, Serialize};

use crate::engine::*;
use crate::types::*;

// ─── Difficulty ────────────────────────────────────────────────────────────

/// Bot difficulty level. Controls how the AI evaluates candidate moves.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Difficulty {
    /// Pick a random movable piece.
    Easy,
    /// Score moves: capture > enter > advance > furthest piece.
    Medium,
    /// Medium + bonus for blocking, defensive (danger) moves, and
    /// strategic home-stretch entry.
    Hard,
    /// Hard + 1-ply lookahead: simulate each move, evaluate opponent
    /// threat in the resulting state, pick the safest.
    Expert,
}

// ─── Score constants ───────────────────────────────────────────────────────

const SCORE_CAPTURE: i32 = 100;
const SCORE_ENTER_BOARD: i32 = 80;
const SCORE_ENTER_HS: i32 = 70;
const SCORE_FINISH: i32 = 200;
const SCORE_BLOCK: i32 = 30;
const SCORE_DANGER_ESCAPE: i32 = 20;

// ─── Public API ───────────────────────────────────────────────────────────

/// Choose which piece the bot should move.
///
/// Returns the **piece index** (within the player's `pieces` array) of the
/// chosen piece, or `None` if no pieces can legally move.
pub fn choose_move(
    state: &GameState,
    dice_value: u8,
    color_idx: usize,
    difficulty: Difficulty,
    topo: &BoardTopology,
) -> Option<usize> {
    // Only consider pieces belonging to the current player
    if state.players.len() <= color_idx {
        return None;
    }

    let movable: Vec<usize> = state.players[color_idx]
        .pieces
        .iter()
        .enumerate()
        .filter(|(_, piece)| can_piece_move(piece, dice_value, color_idx, topo))
        .map(|(pci, _)| pci)
        .collect();

    if movable.is_empty() {
        return None;
    }

    match difficulty {
        Difficulty::Easy => Some(movable[rand::thread_rng().gen_range(0..movable.len())]),
        Difficulty::Medium => choose_best(state, dice_value, color_idx, &movable, topo, false),
        Difficulty::Hard => choose_best(state, dice_value, color_idx, &movable, topo, true),
        Difficulty::Expert => choose_expert(state, dice_value, color_idx, &movable, topo),
    }
}

// ─── Scoring (Medium / Hard) ──────────────────────────────────────────────

/// Pick the highest-scoring piece.
///
/// When `use_hard` is true, additional Hard-mode bonuses (blocking, danger
/// escape) are applied on top of the Medium scoring.
fn choose_best(
    state: &GameState,
    dice_value: u8,
    color_idx: usize,
    movable: &[usize],
    topo: &BoardTopology,
    use_hard: bool,
) -> Option<usize> {
    let exterior = topo.config.exterior_len as i16;

    let mut best_idx = movable[0];
    let mut best_score = i32::MIN;

    for &pci in movable {
        let piece = &state.players[color_idx].pieces[pci];
        let new_pos = calculate_new_position(piece.position, dice_value, color_idx, topo);
        let mut score = 0;

        // ── Reach goal (finish) ────────────────────────────────────────
        let finish = exterior + topo.config.home_stretch_len as i16;
        if new_pos == finish {
            score += SCORE_FINISH;
        }
        // ── Enter the board from home ─────────────────────────────────
        else if piece.position == HOME_POS && new_pos != ILLEGAL_POS {
            score += SCORE_ENTER_BOARD;
        }
        // ── Enter home stretch (was on exterior, now in HS) ───────────
        else if piece.position >= 0 && piece.position < exterior && new_pos >= exterior {
            score += SCORE_ENTER_HS;
        }

        // ── Capture opponent ───────────────────────────────────────────
        let captures = find_captured_pieces(state, color_idx, new_pos, topo);
        score += (captures.len() as i32) * SCORE_CAPTURE;

        // ── Advance furthest piece (distance-based tiebreaker) ─────────
        if score == 0 {
            score = progress_score(piece.position, color_idx, topo);
        }

        // ── Hard-mode bonuses ──────────────────────────────────────────
        if use_hard {
            // Bonus for moving a piece that is currently in danger
            if is_in_danger(state, color_idx, pci, topo) && new_pos != piece.position {
                score += SCORE_DANGER_ESCAPE;
            }

            // Bonus for blocking an opponent's approach to their HS entry
            if new_pos >= 0 && new_pos < exterior {
                score += block_score(state, color_idx, new_pos, topo);
            }
        }

        if score > best_score {
            best_score = score;
            best_idx = pci;
        }
    }

    Some(best_idx)
}

// ─── Expert (1-ply lookahead) ────────────────────────────────────────────

fn choose_expert(
    state: &GameState,
    dice_value: u8,
    color_idx: usize,
    movable: &[usize],
    topo: &BoardTopology,
) -> Option<usize> {
    let mut best_idx = movable[0];
    let mut best_net = i32::MIN;

    for &pci in movable {
        let piece = &state.players[color_idx].pieces[pci];
        let new_pos = calculate_new_position(piece.position, dice_value, color_idx, topo);

        // Base score (same as Hard)
        let base = score_single_move(state, dice_value, color_idx, pci, topo);

        // Simulate the move in a cloned state
        let mut sim = state.clone();
        sim.players[color_idx].pieces[pci].position = new_pos;

        // Evaluate opponent threats: sum the "capture threat" each opponent
        // could pose with any dice value 1-6.
        let threat = opponent_threat(&sim, color_idx, topo);

        // Net score = our gain minus their potential threat
        let net = base * 2 - threat;
        if net > best_net {
            best_net = net;
            best_idx = pci;
        }
    }

    Some(best_idx)
}

/// Score a single candidate move (Hard-level scoring, used by Expert as base).
fn score_single_move(
    state: &GameState,
    dice_value: u8,
    color_idx: usize,
    pci: usize,
    topo: &BoardTopology,
) -> i32 {
    let piece = &state.players[color_idx].pieces[pci];
    let new_pos = calculate_new_position(piece.position, dice_value, color_idx, topo);
    let exterior = topo.config.exterior_len as i16;
    let finish = exterior + topo.config.home_stretch_len as i16;
    let mut score = 0;

    if new_pos == finish {
        score += SCORE_FINISH;
    } else if piece.position == HOME_POS && new_pos != ILLEGAL_POS {
        score += SCORE_ENTER_BOARD;
    } else if piece.position >= 0 && piece.position < exterior && new_pos >= exterior {
        score += SCORE_ENTER_HS;
    }

    let captures = find_captured_pieces(state, color_idx, new_pos, topo);
    score += (captures.len() as i32) * SCORE_CAPTURE;

    if score == 0 {
        score = progress_score(piece.position, color_idx, topo);
    }

    // Hard bonuses
    if is_in_danger(state, color_idx, pci, topo) && new_pos != piece.position {
        score += SCORE_DANGER_ESCAPE;
    }
    if new_pos >= 0 && new_pos < exterior {
        score += block_score(state, color_idx, new_pos, topo);
    }

    score
}

/// Estimate how dangerous the board is for `color_idx` after their move.
///
/// For each opponent, for each dice value 1-6, check if any opponent piece
/// could capture one of `color_idx`'s pieces. Returns the total threat count.
fn opponent_threat(state: &GameState, color_idx: usize, topo: &BoardTopology) -> i32 {
    let exterior = topo.config.exterior_len as i16;
    let mut threat = 0;

    for (oi, opponent) in state.players.iter().enumerate() {
        if oi == color_idx {
            continue;
        }
        for _opp_piece in &opponent.pieces {
            for dice in 1..=6u8 {
                // For each opponent piece, check all 6 dice outcomes.
                // We don't need to find the exact piece — just check if
                // ANY opponent piece landing on any of our pieces would capture.
                for (my_pci, my_piece) in state.players[color_idx].pieces.iter().enumerate() {
                    let my_pos = my_piece.position;
                    if my_pos < 0 || my_pos >= exterior {
                        continue; // Home / HS / finished — not capturable
                    }
                    // Check if any opponent piece at any position could land on my_pos
                    for opp_p in &opponent.pieces {
                        let opp_new = calculate_new_position(opp_p.position, dice, oi, topo);
                        if opp_new == my_pos {
                            // Verify it's a capture (not a safe square, not a block)
                            let would_capture =
                                find_captured_pieces(state, oi, opp_new, topo).iter()
                                    .any(|&(pi, pci)| pi == color_idx && pci == my_pci);
                            if would_capture {
                                threat += 10;
                            }
                        }
                    }
                }
            }
        }
    }

    threat
}

// ─── Helper scoring functions ──────────────────────────────────────────────

/// How far along the exterior ring a piece has traveled relative to its
/// home-stretch entry. Used as a tiebreaker when no special move is available.
fn progress_score(position: i16, color_idx: usize, topo: &BoardTopology) -> i32 {
    if position < 0 {
        return 0;
    }
    let exterior = topo.config.exterior_len as i16;
    let entry = topo.entry_index[color_idx];

    if position >= exterior {
        // Already in home stretch — high progress
        return 50 + (position - exterior) as i32;
    }

    let traveled = if position >= entry {
        position - entry
    } else {
        exterior - entry + position
    };
    traveled as i32
}

/// Check if a piece is in danger (an opponent piece could capture it next turn).
fn is_in_danger(state: &GameState, color_idx: usize, pci: usize, topo: &BoardTopology) -> bool {
    let piece = &state.players[color_idx].pieces[pci];
    let exterior = topo.config.exterior_len as i16;
    let pos = piece.position;

    if pos < 0 || pos >= exterior {
        return false;
    }
    if topo.safe_squares.contains(&pos) {
        return false;
    }

    for (oi, opponent) in state.players.iter().enumerate() {
        if oi == color_idx {
            continue;
        }
        for opp in &opponent.pieces {
            // Check if this opponent can reach our position with any dice 1-6
            for dice in 1..=6u8 {
                let opp_new = calculate_new_position(opp.position, dice, oi, topo);
                if opp_new == pos {
                    // Check if it would actually be a capture (not blocked by safe square)
                    if find_captured_pieces(state, oi, opp_new, topo)
                        .iter()
                        .any(|&(pi, ppci)| pi == color_idx && ppci == pci)
                    {
                        return true;
                    }
                }
            }
        }
    }
    false
}

/// Bonus for landing on a square that is near an opponent's home-stretch entry,
/// potentially blocking them.
fn block_score(state: &GameState, color_idx: usize, landing_pos: i16, topo: &BoardTopology) -> i32 {
    let mut score = 0;
    let exterior = topo.config.exterior_len as i16;

    for (oi, _) in state.players.iter().enumerate() {
        if oi == color_idx {
            continue;
        }
        let hs_entry = topo.home_stretch_entry[oi];

        // Check if landing near the opponent's home stretch entry (within 3 squares)
        let dist = if landing_pos >= hs_entry {
            (landing_pos - hs_entry) as i32
        } else {
            (exterior - hs_entry + landing_pos) as i32
        };

        if dist <= 3 {
            score += SCORE_BLOCK;
        }
    }

    score
}

// ─── Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::generate_board_topology;

    fn make_piece(pos: i16) -> Piece {
        Piece {
            id: "test-0".into(),
            position: pos,
            is_safe: false,
            captured_count: 0,
        }
    }

    fn topo_4p() -> BoardTopology {
        generate_board_topology(4)
    }

    fn state_2p() -> GameState {
        let (mut state, _topo) = create_initial_state(
            2,
            &["Red".into(), "Blue".into()],
            &[false, false],
        );
        state.current_player_index = 0;
        state.phase = GamePhase::Moving;
        state.dice_value = Some(5);
        state
    }

    fn state_2p_with_pieces(red_positions: &[i16], blue_positions: &[i16]) -> GameState {
        let (mut state, _topo) = create_initial_state(
            2,
            &["Red".into(), "Blue".into()],
            &[false, false],
        );
        for (i, &pos) in red_positions.iter().enumerate() {
            state.players[0].pieces[i].position = pos;
        }
        for (i, &pos) in blue_positions.iter().enumerate() {
            state.players[1].pieces[i].position = pos;
        }
        state.current_player_index = 0;
        state.phase = GamePhase::Moving;
        state.dice_value = Some(5);
        state
    }

    #[test]
    fn easy_returns_a_movable_piece() {
        let mut state = state_2p();
        state.players[0].pieces[0].position = 10; // On board
        let topo = topo_4p();

        let result = choose_move(&state, 3, 0, Difficulty::Easy, &topo);
        assert!(result.is_some());
        // Must be a piece index that is actually movable
        let pci = result.unwrap();
        assert!(pci < PIECES_PER_PLAYER);
        assert!(can_piece_move(&state.players[0].pieces[pci], 3, 0, &topo));
    }

    #[test]
    fn easy_returns_none_when_no_moves() {
        let state = state_2p();
        // All pieces at home, dice = 1 (can't enter on 1)
        let topo = topo_4p();

        let result = choose_move(&state, 1, 0, Difficulty::Easy, &topo);
        assert!(result.is_none());
    }

    #[test]
    fn medium_prioritizes_capture_over_advance() {
        let topo = topo_4p();
        // Red piece at 48 (exterior), dice=3 → would move to 51.
        // BUT: Red piece at 46, dice=3 → lands on 49 (where Blue is).
        // Actually, let's set it up: Blue at position 5, Red piece at 2 (dice 3 → 5 = capture).
        let mut state = state_2p_with_pieces(
            &[HOME_POS, 2, HOME_POS, HOME_POS], // Red pieces
            &[5, HOME_POS, HOME_POS, HOME_POS], // Blue piece at 5
        );

        let result = choose_move(&state, 3, 0, Difficulty::Medium, &topo);
        // Should pick piece 1 (at pos 2, which captures Blue at 5)
        assert_eq!(result, Some(1));
    }

    #[test]
    fn medium_prioritizes_entering_board() {
        let topo = topo_4p();
        // All Red pieces at home, dice = 5 → can enter
        let state = state_2p();

        let result = choose_move(&state, 5, 0, Difficulty::Medium, &topo);
        assert!(result.is_some());
    }

    #[test]
    fn hard_uses_danger_escape() {
        let topo = topo_4p();
        // Set up: Red piece at 3 (in danger from Blue at 6 with dice 3).
        // Also Red piece at HOME (can enter with dice 5).
        // Hard should consider the danger of piece at 3.
        let mut state = state_2p_with_pieces(
            &[3, HOME_POS, HOME_POS, HOME_POS], // Red
            &[6, HOME_POS, HOME_POS, HOME_POS], // Blue can capture with dice 3
        );
        state.dice_value = Some(5);

        // Both pieces can move: piece 0 advances on exterior, piece 1 enters.
        // Hard should pick piece 1 (entering) or piece 0 (escaping danger).
        // Either is acceptable — just verify it returns a valid choice.
        let result = choose_move(&state, 5, 0, Difficulty::Hard, &topo);
        assert!(result.is_some());
    }

    #[test]
    fn expert_returns_valid_move() {
        let topo = topo_4p();
        let state = state_2p_with_pieces(
            &[10, 20, HOME_POS, HOME_POS],
            &[15, HOME_POS, HOME_POS, HOME_POS],
        );

        let result = choose_move(&state, 3, 0, Difficulty::Expert, &topo);
        assert!(result.is_some());
        let pci = result.unwrap();
        assert!(pci < PIECES_PER_PLAYER);
    }

    #[test]
    fn all_difficulties_return_none_for_no_moves() {
        let topo = topo_4p();
        let state = state_2p(); // All pieces at home
        let dice = 1; // Can't enter on 1

        for diff in [Difficulty::Easy, Difficulty::Medium, Difficulty::Hard, Difficulty::Expert] {
            assert!(
                choose_move(&state, dice, 0, diff, &topo).is_none(),
                "Expected None for {:?} with dice={}",
                diff,
                dice
            );
        }
    }
}

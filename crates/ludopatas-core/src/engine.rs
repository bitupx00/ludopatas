//! Ludopatas Core — Game engine.
//!
//! Pure functions for all game logic: rolling dice, calculating moves,
//! detecting captures, checking win conditions, and managing turns.
//!
//! Every function is side-effect-free and deterministic (except `roll_dice`
//! which uses `rand`). The server calls these to compute new states; the
//! client receives the resulting state over WebSocket.

use rand::Rng;
use crate::types::*;
use crate::board::generate_board_topology;

// ─── Dice ──────────────────────────────────────────────────────────────────

/// Roll a fair six-sided die. Returns 1–6.
pub fn roll_dice() -> u8 {
    rand::thread_rng().gen_range(1..=6)
}

// ─── Movement ──────────────────────────────────────────────────────────────

/// Check whether a piece at home can enter the board.
/// Parchís rules: pieces enter on a roll of 5 or 6.
pub fn can_enter_board(piece: &Piece, dice_value: u8) -> bool {
    piece.position == HOME_POS && (dice_value == 5 || dice_value == 6)
}

/// Calculate the new absolute position after moving a piece by `dice` steps.
///
/// Returns:
/// - `ILLEGAL_POS` (-2) if the move is not legal
/// - The new position otherwise (exterior ring, home stretch, or FINISH_POS)
pub fn calculate_new_position(
    current: i16,
    dice: u8,
    color_idx: usize,
    topo: &BoardTopology,
) -> i16 {
    let exterior = topo.config.exterior_len as i16;
    let hs_len = topo.config.home_stretch_len as i16;
    let entry = topo.entry_index[color_idx];
    let _hs_entry = topo.home_stretch_entry[color_idx];
    let finish = exterior + hs_len; // virtual finish position

    if current == HOME_POS {
        // Entering the board: must roll 5 or 6, place at entry
        if dice == 5 || dice == 6 {
            entry
        } else {
            return ILLEGAL_POS;
        }
    } else if current >= exterior {
        // Already in the home stretch — advance toward goal
        let hs_pos = current - exterior; // 0-based within home stretch
        let new_hs_pos = hs_pos + dice as i16;

        if new_hs_pos == hs_len {
            // Exact landing on the goal
            finish
        } else if new_hs_pos < hs_len {
            // Still in home stretch
            current + dice as i16
        } else {
            // Overshot: bounce back
            let overshoot = new_hs_pos - hs_len;
            let bounced = hs_len - overshoot;
            if bounced < 0 {
                ILLEGAL_POS // Would bounce past the start of home stretch
            } else {
                exterior + bounced
            }
        }
    } else {
        // On the exterior ring — advance clockwise
        let new_pos = current + dice as i16;

        // Determine how far the piece has traveled on the exterior ring
        // since its entry point. A piece enters HS only after completing
        // nearly a full loop (exterior - 2 squares from entry).
        let entry = topo.entry_index[color_idx];
        let _hs_entry = topo.home_stretch_entry[color_idx];

        // Calculate ring distance from entry to current position (0-based)
        let traveled = if current >= entry {
            current - entry
        } else {
            exterior - entry + current
        };

        // The piece enters the home stretch after traveling
        // (exterior - 2) squares (one full loop minus 2, matching v1).
        let hs_trigger_dist = exterior - 2;

        if traveled + dice as i16 > hs_trigger_dist {
            // The piece is crossing into the home stretch this turn.
            let steps_into_hs = (traveled + dice as i16) - hs_trigger_dist - 1;

            if steps_into_hs == hs_len {
                finish
            } else if steps_into_hs < hs_len {
                exterior + steps_into_hs
            } else {
                // Overshot through home stretch: bounce
                let overshoot = steps_into_hs - hs_len;
                let bounced = hs_len - overshoot;
                if bounced < 0 {
                    ILLEGAL_POS
                } else {
                    exterior + bounced
                }
            }
        } else {
            // Still on exterior ring (wrap around)
            ((new_pos % exterior) + exterior) % exterior
        }
    }
}

/// Check whether a specific piece can legally move with the given dice value.
pub fn can_piece_move(
    piece: &Piece,
    dice_value: u8,
    color_idx: usize,
    topo: &BoardTopology,
) -> bool {
    // Already at the goal
    let finish = topo.config.exterior_len as i16 + topo.config.home_stretch_len as i16;
    if piece.position == finish {
        return false;
    }
    calculate_new_position(piece.position, dice_value, color_idx, topo) != ILLEGAL_POS
}

// ─── Captures ─────────────────────────────────────────────────────────────

/// Find opponent pieces that would be captured when a piece lands on `new_position`.
///
/// Returns `(player_index, piece_index)` tuples for each captured piece.
/// Capture rules:
/// - Safe squares: no captures
/// - Blocks (2+ same-player pieces): no captures
/// - Lone opponent pieces: captured (sent home)
pub fn find_captured_pieces(
    state: &GameState,
    moved_color_idx: usize,
    new_position: i16,
    topo: &BoardTopology,
) -> Vec<(usize, usize)> {
    // Can't capture in the home stretch or at home
    let exterior = topo.config.exterior_len as i16;
    if new_position < 0 || new_position >= exterior {
        return Vec::new();
    }

    // Safe squares: no captures
    if topo.safe_squares.contains(&new_position) {
        return Vec::new();
    }

    let mut captured = Vec::new();

    // Group opponent pieces at the target position
    let mut groups: Vec<Vec<(usize, usize)>> = Vec::new();
    for (pi, player) in state.players.iter().enumerate() {
        if pi == moved_color_idx {
            continue; // Skip the mover
        }
        for (pci, piece) in player.pieces.iter().enumerate() {
            if piece.position == new_position {
                // Find or create a group for this player
                if let Some(group) = groups.iter_mut().find(|g| g.first().map_or(false, |(gp, _)| *gp == pi)) {
                    group.push((pi, pci));
                } else {
                    groups.push(vec![(pi, pci)]);
                }
            }
        }
    }

    // Blocks (2+ pieces from same player) can't be captured
    for group in &groups {
        if group.len() == 1 {
            captured.push(group[0]);
        }
        // 2+ = block = immune
    }

    captured
}

// ─── Win Check ─────────────────────────────────────────────────────────────

/// Check if a player has won (all 4 pieces at the goal).
pub fn check_win(state: &GameState, color_idx: usize, topo: &BoardTopology) -> bool {
    let finish = topo.config.exterior_len as i16 + topo.config.home_stretch_len as i16;
    state.players[color_idx]
        .pieces
        .iter()
        .all(|p| p.position == finish)
}

// ─── Turn Logic ───────────────────────────────────────────────────────────

/// Whether three consecutive 6s means the turn is forfeited.
pub fn should_forfeit_turn(consecutive_sixes: u8) -> bool {
    consecutive_sixes >= 3
}

/// Rolling a 6 grants a bonus roll.
pub fn is_bonus_roll(dice_value: u8) -> bool {
    dice_value == 6
}

/// Get all (player_index, piece_index) pairs for pieces that can move.
pub fn get_movable_pieces(
    state: &GameState,
    dice_value: u8,
    topo: &BoardTopology,
) -> Vec<(usize, usize)> {
    let mut movable = Vec::new();
    let cpi = state.current_player_index;
    for (pci, piece) in state.players[cpi].pieces.iter().enumerate() {
        if can_piece_move(piece, dice_value, cpi, topo) {
            movable.push((cpi, pci));
        }
    }
    movable
}

/// Create the initial game state and board topology for a new game.
pub fn create_initial_state(
    player_count: u8,
    player_names: &[String],
    bots: &[bool],
) -> (GameState, BoardTopology) {
    assert_eq!(player_names.len(), player_count as usize);
    assert_eq!(bots.len(), player_count as usize);

    let topo = generate_board_topology(player_count);
    let colors = GameColor::first_n(player_count);

    let players: Vec<Player> = player_names
        .iter()
        .zip(bots.iter())
        .zip(colors.iter())
        .map(|((name, is_bot), color)| {
            Player::new(
                uuid::Uuid::new_v4().to_string(),
                name.clone(),
                *color,
                *is_bot,
            )
        })
        .collect();

    let state = GameState {
        players,
        current_player_index: 0,
        dice_value: None,
        phase: GamePhase::Lobby,
        winner: None,
        consecutive_sixes: 0,
        turn_count: 0,
    };

    (state, topo)
}

/// Advance to the next player's turn (circular).
pub fn advance_turn(state: &GameState) -> GameState {
    let next = (state.current_player_index + 1) % state.players.len();
    let mut s = state.clone();
    s.current_player_index = next;
    s.consecutive_sixes = 0; // Reset for the new player
    s.turn_count += 1;
    s.dice_value = None;
    s
}

// ─── Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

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

    fn topo_6p() -> BoardTopology {
        generate_board_topology(6)
    }

    #[test]
    fn roll_dice_in_range() {
        for _ in 0..100 {
            let d = roll_dice();
            assert!((1..=6).contains(&d));
        }
    }

    #[test]
    fn can_enter_board_on_5_or_6() {
        let piece = make_piece(HOME_POS);
        assert!(can_enter_board(&piece, 5));
        assert!(can_enter_board(&piece, 6));
        assert!(!can_enter_board(&piece, 1));
        assert!(!can_enter_board(&piece, 4));
    }

    #[test]
    fn enter_board_places_at_entry() {
        let topo = topo_4p();
        let new_pos = calculate_new_position(HOME_POS, 6, 0, &topo);
        assert_eq!(new_pos, 0); // Red entry = 0
    }

    #[test]
    fn move_on_exterior_ring() {
        let topo = topo_4p();
        let new_pos = calculate_new_position(0, 3, 0, &topo);
        assert_eq!(new_pos, 3);
    }

    #[test]
    fn wrap_around_exterior() {
        let topo = topo_4p();
        // Blue (idx=1, entry=13): at position 14 (just entered), rolls 3 → 17
        // Traveled = 1, hs_trigger = 50. 1+3=4 << 50. Stays on ring.
        let new_pos = calculate_new_position(14, 3, 1, &topo);
        assert_eq!(new_pos, 17);
    }

    #[test]
    fn home_stretch_entry_4p() {
        let topo = topo_4p();
        // Red at 49, rolls 2 → 51, but 50 is hs_entry for red.
        // 49 + 2 = 51 > hs_entry(50), enters home stretch at position 52+0=52
        let new_pos = calculate_new_position(49, 2, 0, &topo);
        assert_eq!(new_pos, 52); // First home stretch cell
    }

    #[test]
    fn home_stretch_advance() {
        let topo = topo_4p();
        // Red at 52 (first HS cell), rolls 3 → 55
        let new_pos = calculate_new_position(52, 3, 0, &topo);
        assert_eq!(new_pos, 55);
    }

    #[test]
    fn exact_goal_landing() {
        let topo = topo_4p();
        // Red at 55 (HS[3]), rolls 2 → HS[5] = goal
        let new_pos = calculate_new_position(55, 2, 0, &topo);
        let finish = topo.config.exterior_len as i16 + topo.config.home_stretch_len as i16;
        assert_eq!(new_pos, finish); // 57 = goal
    }

    #[test]
    fn overshoot_bounces_back() {
        let topo = topo_4p();
        // Red at 55 (HS[3]), rolls 4 → would go to HS[7], bounce back to HS[3]=55
        let new_pos = calculate_new_position(55, 4, 0, &topo);
        assert_eq!(new_pos, 55);
    }

    #[test]
    fn capture_on_normal_square() {
        let (mut state, topo) = create_initial_state(
            2,
            &["Red".into(), "Blue".into()],
            &[false, false],
        );
        // Move Blue's piece to position 2 (a non-safe square)
        state.players[1].pieces[0].position = 2;

        let captured = find_captured_pieces(&state, 0, 2, &topo);
        assert_eq!(captured.len(), 1);
        assert_eq!(captured[0], (1, 0));
    }

    #[test]
    fn no_capture_on_safe_square() {
        let (state, topo) = create_initial_state(2, &["Red".into(), "Blue".into()], &[false, false]);
        // Entry square 0 is always safe
        let captured = find_captured_pieces(&state, 1, 0, &topo);
        assert!(captured.is_empty());
    }

    #[test]
    fn block_prevents_capture() {
        let (mut state, topo) = create_initial_state(
            2,
            &["Red".into(), "Blue".into()],
            &[false, false],
        );
        // Move both of Blue's pieces to position 2 → forms a block
        state.players[1].pieces[0].position = 2;
        state.players[1].pieces[1].position = 2;

        let captured = find_captured_pieces(&state, 0, 2, &topo);
        assert!(captured.is_empty()); // Block is immune
    }

    #[test]
    fn win_check_all_at_goal() {
        let (mut state, topo) = create_initial_state(2, &["Red".into(), "Blue".into()], &[false, false]);
        let finish = topo.config.exterior_len as i16 + topo.config.home_stretch_len as i16;
        for piece in &mut state.players[0].pieces {
            piece.position = finish;
        }
        assert!(check_win(&state, 0, &topo));
    }

    #[test]
    fn win_check_not_all_at_goal() {
        let (state, topo) = create_initial_state(2, &["Red".into(), "Blue".into()], &[false, false]);
        assert!(!check_win(&state, 0, &topo));
    }

    #[test]
    fn forfeit_on_three_sixes() {
        assert!(!should_forfeit_turn(0));
        assert!(!should_forfeit_turn(2));
        assert!(should_forfeit_turn(3));
    }

    #[test]
    fn advance_turn_wraps() {
        let (state, _) = create_initial_state(2, &["Red".into(), "Blue".into()], &[false, false]);
        let next = advance_turn(&state);
        assert_eq!(next.current_player_index, 1);
        assert_eq!(next.turn_count, 1);
    }

    #[test]
    fn create_initial_state_6p() {
        let (state, topo) = create_initial_state(
            6,
            &["P1".into(), "P2".into(), "P3".into(), "P4".into(), "P5".into(), "P6".into()],
            &[false, true, false, true, false, true],
        );
        assert_eq!(state.players.len(), 6);
        assert_eq!(topo.config.exterior_len, 78);
        assert_eq!(state.players[1].is_bot, true);
        assert!(state.players[0].pieces.iter().all(|p| p.position == HOME_POS));
    }
}

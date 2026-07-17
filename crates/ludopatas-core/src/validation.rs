//! Ludopatas Core — Move validation for authoritative server.
//!
//! All moves MUST be validated server-side before being applied.
//! The client never calculates positions — it only renders.
//!
//! This module provides the canonical validation pipeline:
//! 1. `validate_dice_roll`   — check the roll is legal for the current phase
//! 2. `validate_piece_selection` — check the chosen piece can legally move
//! 3. `validate_has_movable_pieces` — check the player has at least one valid move

use thiserror::Error;

use crate::engine::*;
use crate::types::*;

// ─── Validation Errors ─────────────────────────────────────────────────────

/// Errors that can occur during move validation.
#[derive(Debug, Error)]
pub enum ValidationError {
    #[error("Not your turn")]
    NotYourTurn,
    #[error("Invalid dice value: expected {expected}, got {got}")]
    InvalidDice { expected: u8, got: u8 },
    #[error("No movable pieces with dice value {dice}")]
    NoMovablePieces { dice: u8 },
    #[error("Piece {piece_idx} cannot move with dice value {dice}")]
    PieceCannotMove { piece_idx: usize, dice: u8 },
    #[error("Game is already finished")]
    GameFinished,
    #[error("Invalid game phase: expected {expected:?}, got {got:?}")]
    InvalidPhase { expected: GamePhase, got: GamePhase },
    #[error("Piece not found: player {player_idx} piece {piece_idx}")]
    PieceNotFound { player_idx: usize, piece_idx: usize },
}

// ─── Dice Roll Validation ──────────────────────────────────────────────────

/// Validate that a dice roll is legitimate for the current game phase.
///
/// The server calls this before accepting a dice value from the client.
pub fn validate_dice_roll(state: &GameState, dice_value: u8) -> Result<(), ValidationError> {
    if state.phase == GamePhase::Finished {
        return Err(ValidationError::GameFinished);
    }
    if state.phase != GamePhase::Rolling {
        return Err(ValidationError::InvalidPhase {
            expected: GamePhase::Rolling,
            got: state.phase,
        });
    }
    if !(1..=6).contains(&dice_value) {
        return Err(ValidationError::InvalidDice {
            expected: 0, // 0 means "any valid 1-6"
            got: dice_value,
        });
    }
    Ok(())
}

// ─── Piece Selection Validation ────────────────────────────────────────────

/// Validate that selecting a specific piece to move is legal.
///
/// Returns `Ok(new_position)` — the absolute position the piece would move to
/// — if the selection is valid. Returns an error otherwise.
///
/// The server uses the returned position to apply the move authoritatively.
pub fn validate_piece_selection(
    state: &GameState,
    dice_value: u8,
    color_idx: usize,
    piece_idx: usize,
    topo: &BoardTopology,
) -> Result<i16, ValidationError> {
    if state.phase == GamePhase::Finished {
        return Err(ValidationError::GameFinished);
    }
    if state.phase != GamePhase::Moving {
        return Err(ValidationError::InvalidPhase {
            expected: GamePhase::Moving,
            got: state.phase,
        });
    }
    if state.current_player_index != color_idx {
        return Err(ValidationError::NotYourTurn);
    }

    let player = &state.players[color_idx];
    let piece = player.pieces.get(piece_idx).ok_or(ValidationError::PieceNotFound {
        player_idx: color_idx,
        piece_idx,
    })?;

    if !can_piece_move(piece, dice_value, color_idx, topo) {
        return Err(ValidationError::PieceCannotMove { piece_idx, dice: dice_value });
    }

    Ok(calculate_new_position(piece.position, dice_value, color_idx, topo))
}

// ─── Movable Pieces Check ──────────────────────────────────────────────────

/// Check whether the current player has any movable pieces with the given
/// dice value.
///
/// Returns `Ok(())` if at least one piece can move, or
/// `Err(NoMovablePieces)` otherwise.
pub fn validate_has_movable_pieces(
    state: &GameState,
    dice_value: u8,
    topo: &BoardTopology,
) -> Result<(), ValidationError> {
    let movable = get_movable_pieces(state, dice_value, topo);
    if movable.is_empty() {
        Err(ValidationError::NoMovablePieces { dice: dice_value })
    } else {
        Ok(())
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::generate_board_topology;

    fn topo_4p() -> BoardTopology {
        generate_board_topology(4)
    }

    fn rolling_state() -> GameState {
        let (mut state, _) = create_initial_state(
            2,
            &["Red".into(), "Blue".into()],
            &[false, false],
        );
        state.phase = GamePhase::Rolling;
        state.current_player_index = 0;
        state
    }

    fn moving_state(dice: u8) -> GameState {
        let mut state = rolling_state();
        state.phase = GamePhase::Moving;
        state.dice_value = Some(dice);
        state
    }

    fn moving_state_with_piece(dice: u8, player_idx: usize, piece_idx: usize, pos: i16) -> GameState {
        let mut state = moving_state(dice);
        state.players[player_idx].pieces[piece_idx].position = pos;
        state
    }

    // ── Dice roll validation ───────────────────────────────────────────

    #[test]
    fn valid_dice_roll_accepted() {
        let state = rolling_state();
        assert!(validate_dice_roll(&state, 3).is_ok());
        assert!(validate_dice_roll(&state, 1).is_ok());
        assert!(validate_dice_roll(&state, 6).is_ok());
    }

    #[test]
    fn dice_roll_rejected_in_wrong_phase() {
        let mut state = rolling_state();
        state.phase = GamePhase::Lobby;
        assert!(matches!(
            validate_dice_roll(&state, 3),
            Err(ValidationError::InvalidPhase { .. })
        ));
    }

    #[test]
    fn dice_roll_rejected_when_finished() {
        let mut state = rolling_state();
        state.phase = GamePhase::Finished;
        assert!(matches!(
            validate_dice_roll(&state, 3),
            Err(ValidationError::GameFinished)
        ));
    }

    #[test]
    fn dice_roll_rejected_out_of_range() {
        let state = rolling_state();
        assert!(matches!(
            validate_dice_roll(&state, 0),
            Err(ValidationError::InvalidDice { .. })
        ));
        assert!(matches!(
            validate_dice_roll(&state, 7),
            Err(ValidationError::InvalidDice { .. })
        ));
    }

    // ── Piece selection validation ───────────────────────────────────────

    #[test]
    fn valid_piece_selection_returns_new_position() {
        let topo = topo_4p();
        // Red piece at position 10, dice 3 → 13
        let state = moving_state_with_piece(3, 0, 0, 10);
        let result = validate_piece_selection(&state, 3, 0, 0, &topo);
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), 13);
    }

    #[test]
    fn piece_selection_rejected_when_not_your_turn() {
        let topo = topo_4p();
        let state = moving_state_with_piece(3, 0, 0, 10);
        // Try to move player 1's piece when it's player 0's turn
        let result = validate_piece_selection(&state, 3, 1, 0, &topo);
        assert!(matches!(result, Err(ValidationError::NotYourTurn)));
    }

    #[test]
    fn piece_selection_rejected_when_piece_cannot_move() {
        let topo = topo_4p();
        // Piece at home, dice 1 → can't enter on 1
        let state = moving_state(1);
        let result = validate_piece_selection(&state, 1, 0, 0, &topo);
        assert!(matches!(
            result,
            Err(ValidationError::PieceCannotMove { .. })
        ));
    }

    #[test]
    fn piece_selection_rejected_for_invalid_piece_index() {
        let topo = topo_4p();
        let state = moving_state(5);
        let result = validate_piece_selection(&state, 5, 0, 99, &topo);
        assert!(matches!(
            result,
            Err(ValidationError::PieceNotFound { .. })
        ));
    }

    #[test]
    fn piece_selection_rejected_in_wrong_phase() {
        let topo = topo_4p();
        let state = rolling_state(); // Still in Rolling, not Moving
        let result = validate_piece_selection(&state, 5, 0, 0, &topo);
        assert!(matches!(
            result,
            Err(ValidationError::InvalidPhase { .. })
        ));
    }

    // ── Movable pieces check ─────────────────────────────────────────────

    #[test]
    fn has_movable_pieces_when_entering() {
        let topo = topo_4p();
        let state = moving_state(5); // Can enter board on 5
        assert!(validate_has_movable_pieces(&state, 5, &topo).is_ok());
    }

    #[test]
    fn no_movable_pieces_when_all_stuck() {
        let topo = topo_4p();
        let state = moving_state(1); // All at home, can't enter on 1
        assert!(matches!(
            validate_has_movable_pieces(&state, 1, &topo),
            Err(ValidationError::NoMovablePieces { .. })
        ));
    }
}

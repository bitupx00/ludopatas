//! Per-room game state machine.
//!
//! All game logic delegates to ludopatas-core pure functions.
//! NOTE: Rust engine functions are IMMUTABLE — they take &self and return new values.

use ludopatas_core::{
    create_initial_state, advance_turn, roll_dice as core_roll_dice,
    calculate_new_position, can_piece_move, find_captured_pieces,
    check_win, should_forfeit_turn, is_bonus_roll, HOME_POS,
    GamePhase, GameState, BoardTopology,
};
use crate::ws::room::{RoomHandle, ServerMessage};

/// Start a new game in the room.
pub fn start_game(room: &mut RoomHandle) {
    let count = room.player_count() as u8;
    if !(2..=6).contains(&count) {
        return;
    }

    let names: Vec<String> = room.player_names();
    let bots: Vec<bool> = vec![false; count as usize];
    let (state, topology) = create_initial_state(count, &names, &bots);

    room.topology = Some(topology);
    room.game_state = Some(state);
}

/// Process a dice roll from a player.
pub fn roll_dice(room: &mut RoomHandle, player_idx: usize) -> Option<ServerMessage> {
    let state = room.game_state.as_mut()?;
    let topo = room.topology.as_ref()?;

    if state.current_player_index != player_idx {
        return Some(ServerMessage::Error { message: "Not your turn".into() });
    }
    if state.phase != GamePhase::Rolling {
        return Some(ServerMessage::Error { message: "Not in rolling phase".into() });
    }

    let value = core_roll_dice();
    state.dice_value = Some(value);

    if value == 6 {
        state.consecutive_sixes += 1;
    } else {
        state.consecutive_sixes = 0;
    }

    // Check forfeit (3 consecutive 6s)
    if should_forfeit_turn(state.consecutive_sixes) {
        *state = advance_turn(state);
        return Some(ServerMessage::TurnChanged {
            player_idx: state.current_player_index,
        });
    }

    let msg = ServerMessage::DiceRolled { value, player_idx };
    Some(msg)
}

/// Process a piece selection (move).
pub fn select_piece(
    room: &mut RoomHandle,
    player_idx: usize,
    piece_idx: usize,
) -> Option<ServerMessage> {
    let topo = room.topology.clone()?; // clone to satisfy borrow checker
    let state = room.game_state.as_mut()?;

    if state.current_player_index != player_idx {
        return Some(ServerMessage::Error { message: "Not your turn".into() });
    }
    if state.phase != GamePhase::Moving {
        return Some(ServerMessage::Error { message: "Not in moving phase".into() });
    }

    let dice = state.dice_value?;
    let piece = &state.players[player_idx].pieces[piece_idx];

    if !can_piece_move(piece, dice, player_idx, &topo) {
        return Some(ServerMessage::Error { message: "Piece cannot move".into() });
    }

    let new_pos = calculate_new_position(piece.position, dice, player_idx, &topo);
    state.players[player_idx].pieces[piece_idx].position = new_pos;

    let msg = ServerMessage::Moved {
        player_idx,
        piece_idx,
        new_position: new_pos,
    };

    // Check captures
    let captured = find_captured_pieces(state, player_idx, new_pos, &topo);
    for (pi, pci) in &captured {
        state.players[*pi].pieces[*pci].position = HOME_POS;
    }

    // Check win
    if check_win(state, player_idx, &topo) {
        state.phase = GamePhase::Finished;
        state.winner = Some(state.players[player_idx].color);
        return Some(ServerMessage::GameFinished {
            winner: state.players[player_idx].name.clone(),
        });
    }

    // Bonus roll on 6, or advance turn
    if is_bonus_roll(dice) {
        state.phase = GamePhase::Rolling;
        state.dice_value = None;
    } else {
        *state = advance_turn(state);
    }

    Some(msg)
}

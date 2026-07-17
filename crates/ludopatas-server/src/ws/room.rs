//! Room lifecycle: create, join, leave, game events, broadcast.

use serde::{Deserialize, Serialize};
use ludopatas_core::*;
use tokio::sync::mpsc;

/// A connected WebSocket peer.
pub struct Peer {
    pub player_name: String,
    pub player_color_idx: usize,
    pub tx: mpsc::UnboundedSender<String>,
}

/// A game room.
pub struct RoomHandle {
    pub code: String,
    pub host_name: String,
    pub peers: Vec<Peer>,
    pub game_state: Option<GameState>,
    pub topology: Option<BoardTopology>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ClientMessage {
    Join { name: String },
    StartGame { player_count: u8 },
    RollDice,
    SelectPiece { piece_idx: usize },
    Chat { text: String },
    Leave,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ServerMessage {
    Joined { player_idx: usize, players: Vec<String> },
    GameStarted { state: GameState },
    DiceRolled { value: u8, player_idx: usize },
    Moved { player_idx: usize, piece_idx: usize, new_position: i16 },
    Captured { capturer: usize, captured_player: usize, captured_piece: usize },
    TurnChanged { player_idx: usize },
    GameFinished { winner: String },
    Chat { from: String, text: String },
    Error { message: String },
}

impl RoomHandle {
    pub fn new(code: String, host_name: String) -> Self {
        Self {
            code,
            host_name,
            peers: Vec::new(),
            game_state: None,
            topology: None,
        }
    }

    pub fn player_count(&self) -> usize {
        self.peers.len()
    }

    pub fn add_peer(&mut self, mut peer: Peer) -> usize {
        let idx = self.peers.len();
        peer.player_color_idx = idx;
        self.peers.push(peer);
        idx
    }

    pub fn broadcast(&self, msg: &ServerMessage) {
        let json = serde_json::to_string(msg).unwrap_or_default();
        for peer in &self.peers {
            let _ = peer.tx.send(json.clone());
        }
    }

    pub fn player_names(&self) -> Vec<String> {
        self.peers.iter().map(|p| p.player_name.clone()).collect()
    }
}

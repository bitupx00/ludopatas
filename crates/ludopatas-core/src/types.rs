//! Ludopatas Core — Type definitions for the N-player Ludo game engine.
//!
//! All board geometry is data-driven: [`BoardTopology`] is generated at runtime
//! from [`BoardConfig`], so no positions are hardcoded. This supports 2–6
//! players with dynamically sized boards (e.g. 52 exterior squares for 4
//! players, 78 for 6 players).

use serde::{Deserialize, Serialize};

// ─── Constants ────────────────────────────────────────────────────────────

/// Number of pieces each player controls.
pub const PIECES_PER_PLAYER: usize = 4;

/// Goal position sentinel — a piece at this position has finished.
/// This is the last home-stretch cell + 1 (the "center" of the board).
pub const FINISH_POS: i16 = -3;

/// Home position sentinel — piece has not yet entered the board.
pub const HOME_POS: i16 = -1;

/// Illegal move sentinel — returned by `calculate_new_position` when the
/// piece cannot legally move (e.g. would overshoot the goal or is at home
/// without a 5/6 roll).
pub const ILLEGAL_POS: i16 = -2;

// ─── Enums ────────────────────────────────────────────────────────────────

/// Player color in the game. Supports up to 6 players.
///
/// **6-player (hexagonal) order** — clockwise seating:
/// Red, Celeste, Blue, Gold, Purple, Green.
///
/// **4-player (classic) order** — uses [`GameColor::classic_4p()`]:
/// Red, Blue, Gold, Green.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "wasm", wasm_bindgen)]
pub enum GameColor {
    Red,
    Celeste,
    Blue,
    Gold,
    Purple,
    Green,
}

impl GameColor {
    /// All 6 colors in hexagonal seating order.
    pub fn all() -> [GameColor; 6] {
        [
            GameColor::Red,
            GameColor::Celeste,
            GameColor::Blue,
            GameColor::Gold,
            GameColor::Purple,
            GameColor::Green,
        ]
    }

    /// Return the first N colors in hexagonal order.
    /// For 6p: all 6. For 2-5p: subset of the hexagonal layout.
    pub fn first_n(n: u8) -> Vec<GameColor> {
        Self::all().into_iter().take(n as usize).collect()
    }

    /// Classic 4-player order: Red, Blue, Gold, Green.
    /// Matches the v1 cross-shaped board convention.
    pub fn classic_4p() -> [GameColor; 4] {
        [
            GameColor::Red,
            GameColor::Blue,
            GameColor::Gold,
            GameColor::Green,
        ]
    }

    /// Convert to a player-count-aware index.
    /// For classic 4p: Red=0, Blue=1, Gold=2, Green=3
    /// For 6p: Red=0, Celeste=1, Blue=2, Gold=3, Purple=4, Green=5
    pub fn index(&self, mode_player_count: u8) -> usize {
        if mode_player_count <= 4 {
            match self {
                GameColor::Red => 0,
                GameColor::Blue => 1,
                GameColor::Gold => 2,
                GameColor::Green => 3,
                _ => panic!("Color {:?} not used in 4-player mode", self),
            }
        } else {
            Self::all().iter().position(|&c| c == *self).expect("color must be in all()")
        }
    }

    /// Display name (Spanish).
    pub fn display_name(&self) -> &'static str {
        match self {
            GameColor::Red => "Rojo",
            GameColor::Celeste => "Celeste",
            GameColor::Blue => "Azul",
            GameColor::Gold => "Dorado",
            GameColor::Purple => "Morado",
            GameColor::Green => "Verde",
        }
    }

    /// Emoji representation of this color.
    pub fn emoji(&self) -> &'static str {
        match self {
            GameColor::Red => "🔴",
            GameColor::Celeste => "🩵",
            GameColor::Blue => "🔵",
            GameColor::Gold => "🟡",
            GameColor::Purple => "🟣",
            GameColor::Green => "🟢",
        }
    }

    /// CSS color hex for UI rendering.
    pub fn css_color(&self) -> &'static str {
        match self {
            GameColor::Red => "#f0405c",
            GameColor::Celeste => "#38bdf8",
            GameColor::Blue => "#3d7bfa",
            GameColor::Gold => "#f5a415",
            GameColor::Purple => "#a855f7",
            GameColor::Green => "#26c165",
        }
    }

    /// Lighter CSS variant for highlights.
    pub fn css_light(&self) -> &'static str {
        match self {
            GameColor::Red => "#fb7185",
            GameColor::Celeste => "#7dd3fc",
            GameColor::Blue => "#60a5fa",
            GameColor::Gold => "#fcd34d",
            GameColor::Purple => "#c084fc",
            GameColor::Green => "#4ade80",
        }
    }

    /// CSS class name for styling.
    pub fn css_class(&self) -> &'static str {
        match self {
            GameColor::Red => "player-red",
            GameColor::Celeste => "player-celeste",
            GameColor::Blue => "player-blue",
            GameColor::Gold => "player-gold",
            GameColor::Purple => "player-purple",
            GameColor::Green => "player-green",
        }
    }
}

/// Current phase of the game.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "wasm", wasm_bindgen)]
pub enum GamePhase {
    /// Waiting for players to join before starting.
    Lobby,
    /// Current player is rolling the dice.
    Rolling,
    /// Current player is selecting which piece to move.
    Moving,
    /// Game is over; a winner has been declared.
    Finished,
}

// ─── Piece ────────────────────────────────────────────────────────────────

/// A single game piece owned by a player.
///
/// Position encoding:
/// - `-1` (HOME_POS) — in the home base, not yet on the board
/// - `0 .. exterior_len-1` — on the main exterior ring
/// - `exterior_len .. exterior_len + home_stretch_len - 1` — in the player's
///   home stretch lane
/// - `FINISH_POS` (-3) — reached the goal (finished)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "wasm", wasm_bindgen)]
pub struct Piece {
    /// Unique identifier for this piece.
    pub id: String,
    /// Current position on the board (see encoding above).
    pub position: i16,
    /// Whether this piece is currently on a safe square.
    #[serde(default)]
    pub is_safe: bool,
    /// Number of times this piece has been captured (sent home).
    #[serde(default)]
    pub captured_count: u32,
}

impl Piece {
    /// Create a new piece for the given player.
    pub fn new(player_id: &str, color: GameColor, index: usize) -> Self {
        Piece {
            id: format!("{}-{}-{}", player_id, color.emoji(), index),
            position: HOME_POS,
            is_safe: false,
            captured_count: 0,
        }
    }
}

// ─── Player ──────────────────────────────────────────────────────────────

/// A game participant (human or bot).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "wasm", wasm_bindgen)]
pub struct Player {
    /// Unique identifier.
    pub id: String,
    /// Display name.
    pub name: String,
    /// Assigned color.
    pub color: GameColor,
    /// The player's 4 pieces.
    pub pieces: Vec<Piece>,
    /// Whether this player is AI-controlled.
    #[serde(default)]
    pub is_bot: bool,
}

impl Player {
    /// Create a new player with 4 pieces all at home.
    pub fn new(id: String, name: String, color: GameColor, is_bot: bool) -> Self {
        let pieces = (0..PIECES_PER_PLAYER)
            .map(|i| Piece::new(&id, color, i))
            .collect();
        Player {
            id,
            name,
            color,
            pieces,
            is_bot,
        }
    }
}

// ─── Game State ────────────────────────────────────────────────────────────

/// The complete, serializable game state.
///
/// All game logic is pure: functions take `&GameState` (or parts of it) and
/// return new values — the state is never mutated in place.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "wasm", wasm_bindgen)]
pub struct GameState {
    /// All players in seating order.
    pub players: Vec<Player>,
    /// Index into `players` for the current turn.
    pub current_player_index: usize,
    /// The dice value just rolled (set during `Rolling` → `Moving` transition).
    pub dice_value: Option<u8>,
    /// Current phase of the game.
    pub phase: GamePhase,
    /// Winning color, set when `phase == Finished`.
    pub winner: Option<GameColor>,
    /// Count of consecutive 6s rolled by the current player.
    /// Three consecutive 6s forfeit the turn.
    pub consecutive_sixes: u8,
    /// Total number of completed turns (incremented when control passes
    /// to the next player).
    pub turn_count: u32,
}

// ─── Board Configuration ──────────────────────────────────────────────────

/// Static configuration for the board layout. Used to generate the runtime
/// [`BoardTopology`].
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoardConfig {
    /// Number of players (2–6).
    pub player_count: u8,
    /// Length of the exterior ring (e.g. 52 for 4 players, 78 for 6).
    pub exterior_len: u16,
    /// Length of each player's home stretch lane (number of squares).
    pub home_stretch_len: u16,
}

impl BoardConfig {
    /// Create a standard board config for the given number of players.
    ///
    /// - 2–4 players: cross-shaped board, 52 exterior squares, 5 home stretch
    /// - 5–6 players: hexagonal board, 78 exterior squares, 5 home stretch
    pub fn standard(player_count: u8) -> Self {
        let (exterior_len, home_stretch_len) = if player_count <= 4 {
            (52, 5)
        } else {
            (78, 5)
        };
        BoardConfig {
            player_count,
            exterior_len,
            home_stretch_len,
        }
    }
}

// ─── Board Topology ──────────────────────────────────────────────────────

/// Runtime-generated board topology — the complete set of paths and special
/// squares for an N-player board. Created once per game by
/// `board::generate_board_topology()`.
///
/// All positions use **absolute indices** into the exterior ring
/// (0 .. exterior_len - 1) or home stretch (exterior_len .. exterior_len +
/// home_stretch_len - 1). The goal is `FINISH_POS` (-3).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BoardTopology {
    /// Board configuration used to generate this topology.
    pub config: BoardConfig,

    /// Ordered list of exterior ring square indices (0, 1, 2, …,
    /// exterior_len - 1). Stored explicitly so engine code can index
    /// into it without arithmetic.
    pub exterior_path: Vec<i16>,

    /// For each color, the index into the exterior ring where pieces
    /// enter the board from home.
    pub entry_index: Vec<i16>,

    /// For each color, the index into the exterior ring that is the **last**
    /// square before entering the home stretch. One step past this (going
    /// clockwise) enters the home stretch lane.
    pub home_stretch_entry: Vec<i16>,

    /// For each color, the ordered list of home stretch lane positions.
    /// `home_stretch[color][0]` is the first cell after the entry,
    /// `home_stretch[color][last]` is the cell just before the goal.
    pub home_stretch_path: Vec<Vec<i16>>,

    /// Set of safe squares (indices into the exterior ring). Pieces on
    /// these squares cannot be captured. Typically includes all entry
    /// squares and star squares.
    pub safe_squares: Vec<i16>,

    /// For each color, maps color index → index in the `players` array
    /// (they are the same for standard configurations, but kept explicit
    /// for flexibility).
    pub color_to_player_index: Vec<usize>,
}

// ─── Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn piece_new_starts_at_home() {
        let p = Piece::new("p1", GameColor::Red, 0);
        assert_eq!(p.position, HOME_POS);
        assert_eq!(p.captured_count, 0);
        assert!(!p.is_safe);
    }

    #[test]
    fn player_new_has_four_pieces() {
        let player = Player::new("id".into(), "Test".into(), GameColor::Blue, false);
        assert_eq!(player.pieces.len(), PIECES_PER_PLAYER);
        assert!(player.pieces.iter().all(|p| p.position == HOME_POS));
    }

    #[test]
    fn game_color_first_n() {
        let colors = GameColor::first_n(4);
        assert_eq!(colors.len(), 4);
        assert_eq!(colors[0], GameColor::Red);
        assert_eq!(colors[1], GameColor::Celeste);
        assert_eq!(colors[2], GameColor::Blue);
        assert_eq!(colors[3], GameColor::Gold);
    }

    #[test]
    fn game_color_classic_4p() {
        let colors = GameColor::classic_4p();
        assert_eq!(colors, [GameColor::Red, GameColor::Blue, GameColor::Gold, GameColor::Green]);
    }

    #[test]
    fn game_color_hex_6p_order() {
        let all = GameColor::all();
        assert_eq!(all[1], GameColor::Celeste);
        assert_eq!(all[4], GameColor::Purple);
    }

    #[test]
    fn board_config_standard() {
        let c4 = BoardConfig::standard(4);
        assert_eq!(c4.exterior_len, 52);
        assert_eq!(c4.home_stretch_len, 5);

        let c6 = BoardConfig::standard(6);
        assert_eq!(c6.exterior_len, 78);
    }

    #[test]
    fn sentinel_values() {
        assert_eq!(HOME_POS, -1);
        assert_eq!(ILLEGAL_POS, -2);
        assert_eq!(FINISH_POS, -3);
    }
}

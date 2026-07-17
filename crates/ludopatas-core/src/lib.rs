//! Ludopatas Core — Game engine for N-player Ludo
//!
//! Supports 2–6 players with dynamically generated boards:
//! - 4 players: classic cross-shaped board (52 exterior squares)
//! - 6 players: hexagonal board (78 exterior squares)
//!
//! Can be compiled to:
//! - `rlib` — native Rust (used by ludopatas-server)
//! - `cdylib` — WASM via wasm-bindgen (used by web frontend)
//!
//! # Architecture
//!
//! ```text
//! types.rs          — Color, Player, Piece, GameState, BoardConfig
//! board.rs          — Board topology generator (N-player generic)
//! engine.rs         — Game logic: roll, move, capture, win check
//! ai.rs             — Bot AI: priority-based with difficulty levels
//! validation.rs     — Move validation (anti-cheat, server-side)
//! matchmaking.rs    — ELO-based matchmaking
//! ```
//!
//! All board geometry is **data-driven** — no hardcoded positions.
//! Routes are generated from board configurations using arrays/graphs.

#![cfg_attr(feature = "wasm", allow(clippy::needless_return))]

#[cfg(feature = "wasm")]
use wasm_bindgen::prelude::*;

// Re-export main types
mod types;
mod board;
mod engine;
mod ai;
mod validation;

pub use types::*;
pub use board::*;
pub use engine::*;
pub use ai::*;
pub use validation::*;

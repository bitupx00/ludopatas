//! Shared application state.

use std::sync::Arc;
use sqlx::PgPool;
use std::collections::HashMap;
use tokio::sync::RwLock;

use crate::ws::room::RoomHandle;

pub type Rooms = Arc<RwLock<HashMap<String, RoomHandle>>>;

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub rooms: Rooms,
    pub jwt_secret: String,
}

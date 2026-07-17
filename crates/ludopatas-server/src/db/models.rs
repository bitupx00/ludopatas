//! SQLx database models.

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: uuid::Uuid,
    pub username: String,
    pub password_hash: String,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

#[derive(Debug, Serialize, Deserialize, sqlx::FromRow)]
pub struct GameRecord {
    pub id: uuid::Uuid,
    pub player_id: uuid::Uuid,
    pub player_count: i16,
    pub is_bot: bool,
    pub won: bool,
    pub moves_count: i32,
    pub captures_count: i32,
    pub duration_secs: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

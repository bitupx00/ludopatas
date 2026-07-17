//! Authentication endpoints: register + login.

use axum::{extract::State, Json, http::StatusCode};
use serde::{Deserialize, Serialize};
use crate::state::AppState;

#[derive(Deserialize)]
pub struct RegisterRequest {
    pub username: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub username: String,
}

pub async fn register(
    State(state): State<AppState>,
    Json(req): Json<RegisterRequest>,
) -> Result<(StatusCode, Json<AuthResponse>), (StatusCode, String)> {
    if req.username.len() < 3 {
        return Err((StatusCode::BAD_REQUEST, "Username must be at least 3 characters".into()));
    }
    if req.password.len() < 6 {
        return Err((StatusCode::BAD_REQUEST, "Password must be at least 6 characters".into()));
    }

    use argon2::{Argon2, PasswordHasher, PasswordVerifier};
    use argon2::password_hash::{SaltString, rand_core::OsRng};

    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let hash = argon2.hash_password(req.password.as_bytes(), &salt)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Hash error: {e}")))?;

    let id = uuid::Uuid::new_v4();
    let result = sqlx::query(
        "INSERT INTO users (id, username, password_hash) VALUES ($1, $2, $3) RETURNING id"
    )
    .bind(id)
    .bind(&req.username)
    .bind(hash.to_string())
    .fetch_one(&state.db)
    .await;

    match result {
        Ok(_) => {
            let token = create_token(&req.username, &state.jwt_secret)?;
            Ok((StatusCode::CREATED, Json(AuthResponse {
                token,
                username: req.username,
            })))
        }
        Err(sqlx::Error::Database(db_err)) if db_err.is_unique_violation() => {
            Err((StatusCode::CONFLICT, "Username already taken".into()))
        }
        Err(e) => Err((StatusCode::INTERNAL_SERVER_ERROR, format!("DB error: {e}"))),
    }
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, String)> {
    use argon2::{Argon2, PasswordVerifier};
    use argon2::password_hash::PasswordHashString;

    let row = sqlx::query_as::<_, (String,)>(
        "SELECT password_hash FROM users WHERE username = $1"
    )
    .bind(&req.username)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("DB error: {e}")))?;

    let (hash_str,) = row.ok_or((StatusCode::UNAUTHORIZED, "Invalid credentials".into()))?;

    use argon2::password_hash::PasswordHash;

    let parsed_hash_str = PasswordHashString::new(&hash_str)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Hash parse error: {e}")))?;
    let parsed_hash: PasswordHash<'_> = parsed_hash_str.password_hash();

    let argon2 = Argon2::default();
    let valid = argon2.verify_password(req.password.as_bytes(), &parsed_hash)
        .is_ok();

    if !valid {
        return Err((StatusCode::UNAUTHORIZED, "Invalid credentials".into()));
    }

    let token = create_token(&req.username, &state.jwt_secret)?;
    Ok(Json(AuthResponse {
        token,
        username: req.username,
    }))
}

fn create_token(username: &str, secret: &str) -> Result<String, (StatusCode, String)> {
    use jsonwebtoken::{encode, Header, EncodingKey};

    let claims = serde_json::json!({
        "sub": username,
        "exp": chrono::Utc::now() + chrono::Duration::hours(24),
    });

    encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("JWT error: {e}")))
}

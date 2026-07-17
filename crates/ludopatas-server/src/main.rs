//! Ludopatas Server — axum HTTP + WebSocket + PostgreSQL.

mod state;
mod api;
mod ws;
mod game;

use axum::{
    Router,
    routing::{get, post},
    extract::ws::{WebSocket, WebSocketUpgrade, Message},
    extract::Path,
    extract::State,
    response::IntoResponse,
};
use tower_http::cors::{CorsLayer, Any};
use tower_http::trace::TraceLayer;
use tracing_subscriber::EnvFilter;

use state::AppState;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("ludopatas_server=debug".parse().unwrap()))
        .init();

    tracing::info!("Ludopatas server starting...");

    let database_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://ludopatas:ludopatas@localhost:5432/ludopatas".into());
    let jwt_secret = std::env::var("JWT_SECRET")
        .unwrap_or_else(|_| "dev-secret-change-me".into());

    let db = sqlx::postgres::PgPoolOptions::new()
        .max_connections(5)
        .connect_lazy(&database_url)
        .expect("Failed to create database pool");

    let state = AppState {
        db,
        rooms: std::sync::Arc::new(tokio::sync::RwLock::new(std::collections::HashMap::new())),
        jwt_secret,
    };

    let app = Router::new()
        .route("/api/health", get(api::health::health))
        .route("/api/auth/register", post(api::auth::register))
        .route("/api/auth/login", post(api::auth::login))
        .route("/api/ws/{room_code}", get(ws_handler))
        .layer(CorsLayer::new().allow_origin(Any).allow_methods(Any).allow_headers(Any))
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let addr = std::net::SocketAddr::from(([0, 0, 0, 0], 8080));
    tracing::info!("Listening on http://{addr}");

    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn ws_handler(
    State(state): State<AppState>,
    Path(room_code): Path<String>,
    ws: WebSocketUpgrade,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws(socket, state, room_code))
}

async fn handle_ws(mut socket: WebSocket, state: AppState, room_code: String) {
    let ack = serde_json::json!({"type": "connected", "room": room_code});
    if socket.send(Message::Text(ack.to_string().into())).await.is_err() {
        return;
    }

    {
        let mut rooms = state.rooms.write().await;
        if !rooms.contains_key(&room_code) {
            rooms.insert(room_code.clone(), ws::room::RoomHandle::new(
                room_code.clone(),
                "host".into(),
            ));
        }
    }

    while let Some(Ok(msg)) = socket.recv().await {
        if let Message::Text(text) = msg {
            tracing::debug!("WS msg: {}", text);
            let _ = process_ws_message(&text, &state, &room_code).await;
        } else if let Message::Close(_) = msg {
            break;
        }
    }

    tracing::info!("Peer disconnected from room {}", room_code);
}

async fn process_ws_message(
    text: &str,
    state: &AppState,
    room_code: &str,
) -> Result<(), ()> {
    let msg: serde_json::Value = serde_json::from_str(text).map_err(|_| ())?;
    let msg_type = msg.get("type").and_then(|t| t.as_str()).unwrap_or("");

    if msg_type == "Chat" {
        let chat_text = msg.get("text").and_then(|t| t.as_str()).unwrap_or("");
        let from = msg.get("from").and_then(|f| f.as_str()).unwrap_or("?");
        let rooms = state.rooms.read().await;
        if let Some(room) = rooms.get(room_code) {
            room.broadcast(&ws::room::ServerMessage::Chat {
                from: from.into(),
                text: chat_text.into(),
            });
        }
    }

    Ok(())
}

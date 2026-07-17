// WASM Bridge — placeholder for ludopatas-core WASM integration
//
// When the Rust crate at ../crates/ludopatas-core is built to WASM,
// generate TypeScript bindings (e.g., via wasm-bindgen or ts-bindgen)
// and import them here.
//
// Example expected API:
//
//   import init, { GameState, roll_dice, advance_player } from 'ludopatas-core'
//
//   export async function initWasm(): Promise<void> {
//     await init() // loads the .wasm binary
//   }
//
//   export function createGame(config: GameConfig): GameState {
//     return GameState.new(config)
//   }

export interface GameConfig {
  playerCount: number
  boardSize: number
  seed?: number
}

export interface GameState {
  readonly current_player: number
  readonly phase: 'rolling' | 'moving' | 'event' | 'finished'
}

/**
 * Placeholder — initializes the WASM module.
 * Replace the body with the actual wasm-bindgen init call.
 */
export async function initWasm(): Promise<void> {
  // TODO: await init() from ludopatas-core
  console.info('[wasm:bridge] WASM placeholder — no real module loaded')
}

/**
 * Placeholder — creates a new game state in WASM.
 */
export function createGame(_config: GameConfig): GameState {
  return {
    current_player: 0,
    phase: 'rolling',
  }
}

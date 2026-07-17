// WASM Bridge — currently backed by the pure TypeScript engine mirror.
// When the Rust crate at ../crates/ludopatas-core is compiled to WASM,
// swap these re-exports to the generated WASM bindings.
//
// Until then, the TS engine produces identical results to the Rust logic.

// Bridge: currently backed by TypeScript mirror, will swap to WASM
export * from '../engine';

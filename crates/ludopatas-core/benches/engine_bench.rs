use criterion::{criterion_group, criterion_main, Criterion};

// Placeholder — benchmarks will be added once engine.rs has real logic.
fn bench_placeholder(_c: &mut Criterion) {}

criterion_group!(benches, bench_placeholder);
criterion_main!(benches);

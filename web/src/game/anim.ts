// ── anim.ts ──
// Shared animation timing for piece movement.

/** Seconds per cell for a piece's forward cell-by-cell travel. */
export const STEP_DURATION = 0.17;

/** Seconds per cell for a CAPTURED piece's fast backward run around the
 *  board to its base (Ludo Club style). */
export const RETURN_STEP_DURATION = 0.05;

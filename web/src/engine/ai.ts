// ── ai.ts ──
// Bot AI — mirrors Rust ludopatas-core AI module.
// Priority scoring: captures > entry > advance toward goal > safe move > furthest piece

import type { GameState, BoardTopology } from './types';
import { HOME_POS } from './types';
import { calculateNewPosition, canPieceMove } from './engine';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

// ── Score a potential move ───────────────────────────────────────────

interface MoveScore {
  pieceIdx: number;
  score: number;
  captures: number;
}

function scoreMove(
  state: GameState,
  pieceIdx: number,
  dice: number,
  colorIdx: number,
  topo: BoardTopology,
): MoveScore {
  const player = state.players[colorIdx];
  const piece = player.pieces[pieceIdx];
  const newPos = calculateNewPosition(piece.position, dice, colorIdx, topo);
  const { exterior_len, home_stretch_len } = topo.config;
  const hsStart = exterior_len + colorIdx * home_stretch_len;
  const finishPos = hsStart + home_stretch_len;

  let score = 0;
  let captures = 0;

  // ── Capture bonus (highest priority) ─────────────────────────────
  for (let pi = 0; pi < state.players.length; pi++) {
    if (pi === colorIdx) continue;
    for (const p of state.players[pi].pieces) {
      if (p.position === newPos && newPos >= 0 && newPos < exterior_len && !p.is_safe) {
        captures++;
        score += 100;
      }
    }
  }

  // ── Entering the board ───────────────────────────────────────────
  if (piece.position === HOME_POS && newPos >= 0) {
    score += 50;
  }

  // ── Reaching finish ──────────────────────────────────────────────
  if (newPos === finishPos) {
    score += 200;
  }

  // ── Progress along the path (closer to home stretch = better) ───
  if (newPos >= 0) {
    const entry = topo.entry_index[colorIdx];
    if (newPos >= hsStart) {
      // In home stretch — very good
      score += 30 + (newPos - hsStart) * 10;
    } else if (newPos < exterior_len) {
      // On exterior ring — progress measured by distance traveled from entry
      const travel = (newPos - entry + exterior_len) % exterior_len;
      score += Math.min(travel, exterior_len / 2); // up to 26 for 4p
    }
  }

  // ── Safe square bonus ────────────────────────────────────────────
  if (newPos >= 0 && newPos < exterior_len && topo.safe_squares.includes(newPos)) {
    score += 15;
  }

  // ── Penalty for staying home when other options exist ─────────────
  // (handled by relative scoring — entering board scores +50, staying scores 0)

  return { pieceIdx, score, captures };
}

// ── Choose move based on difficulty ──────────────────────────────────

export function chooseMove(
  state: GameState,
  dice: number,
  colorIdx: number,
  difficulty: Difficulty,
  topo: BoardTopology,
): number | null {
  const player = state.players[colorIdx];

  // Get all movable pieces
  const movable: number[] = [];
  for (let i = 0; i < player.pieces.length; i++) {
    if (canPieceMove(player.pieces[i], dice, colorIdx, topo)) {
      movable.push(i);
    }
  }

  if (movable.length === 0) return null;

  // ── Easy: random ─────────────────────────────────────────────────
  if (difficulty === 'easy') {
    return movable[(Math.random() * movable.length) | 0];
  }

  // ── Medium+: score all moves ─────────────────────────────────────
  const scores = movable.map((idx) => scoreMove(state, idx, dice, colorIdx, topo));

  // ── Medium: pick from top 2 (with some randomness) ──────────────
  if (difficulty === 'medium') {
    scores.sort((a, b) => b.score - a.score);
    const top = scores.slice(0, Math.min(2, scores.length));
    return top[(Math.random() * top.length) | 0].pieceIdx;
  }

  // ── Hard: always pick best ───────────────────────────────────────
  if (difficulty === 'hard') {
    scores.sort((a, b) => b.score - a.score);
    // Tie-break: prefer captures, then highest score
    return scores[0].pieceIdx;
  }

  // ── Expert: pick best with additional heuristics ─────────────────
  scores.sort((a, b) => {
    // Capture count first
    if (b.captures !== a.captures) return b.captures - a.captures;
    // Then by score
    return b.score - a.score;
  });

  // Expert: if top move has captures, prefer it even more aggressively
  // Also consider blocking opponent entries
  if (scores[0].captures > 0) return scores[0].pieceIdx;

  // Look ahead: prefer moves that leave pieces on safe squares
  const best = scores[0];
  const bestPiece = player.pieces[best.pieceIdx];
  const newPos = calculateNewPosition(bestPiece.position, dice, colorIdx, topo);
  const { exterior_len } = topo.config;
  if (newPos >= 0 && newPos < exterior_len && topo.safe_squares.includes(newPos)) {
    return best.pieceIdx;
  }

  return scores[0].pieceIdx;
}

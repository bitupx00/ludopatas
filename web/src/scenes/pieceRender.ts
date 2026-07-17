/**
 * Piece rendering utilities for Ludopatas Phaser board.
 *
 * Handles drawing circular player pieces with shadows, glow effects,
 * smooth tween animations, and stack offsets for multiple pieces on one square.
 */

import Phaser from 'phaser';
import type { GameColor } from './boardTypes';
import { COLOR_MAP } from './boardTypes';

const PIECE_RADIUS_RATIO = 0.6; // piece radius relative to square size
const STACK_OFFSET = 4; // pixel offset when stacking pieces
const INNER_CIRCLE_RATIO = 0.45; // white inner circle relative to piece radius
const SHADOW_OFFSET_X = 2;
const SHADOW_OFFSET_Y = 3;

/** Managed piece representation */
export interface PieceSprite {
  /** The shadow graphics (rendered behind) */
  shadow: Phaser.GameObjects.Arc;
  /** The main colored circle */
  circle: Phaser.GameObjects.Arc;
  /** The inner white circle */
  inner: Phaser.GameObjects.Arc;
  /** Container holding all three elements */
  container: Phaser.GameObjects.Container;
  /** Current player color */
  color: GameColor;
  /** Tween for animation */
  activeTween?: Phaser.Tweens.Tween;
}

/**
 * Create a piece sprite at a given position.
 */
export function createPiece(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: GameColor,
  squareSize: number,
): PieceSprite {
  const r = Math.max(4, squareSize * PIECE_RADIUS_RATIO);
  const ir = Math.max(2, r * INNER_CIRCLE_RATIO);
  const colorData = COLOR_MAP[color];
  const hexNum = parseInt(colorData.hex.replace('#', ''), 16);

  // Shadow
  const shadow = scene.add.arc(
    SHADOW_OFFSET_X, SHADOW_OFFSET_Y, r,
    0x000000, 0.4,
  );
  shadow.setStrokeStyle(0);

  // Main circle
  const circle = scene.add.arc(0, 0, r, hexNum, 1);
  circle.setStrokeStyle(2, 0xffffff, 0.3);

  // Inner circle
  const inner = scene.add.arc(0, 0, ir, 0xffffff, 0.9);
  inner.setStrokeStyle(0);

  const container = scene.add.container(x, y, [shadow, circle, inner]);
  container.setDepth(10);

  return { shadow, circle, inner, container, color };
}

/**
 * Animate a piece from its current position to a target position.
 * Returns a promise that resolves when the animation completes.
 */
export function animatePieceMove(
  piece: PieceSprite,
  targetX: number,
  targetY: number,
  duration = 300,
): Promise<void> {
  return new Promise((resolve) => {
    if (piece.activeTween) {
      piece.activeTween.stop();
    }

    piece.activeTween = piece.container.scene.tweens.add({
      targets: piece.container,
      x: targetX,
      y: targetY,
      duration,
      ease: 'Power2',
      onComplete: () => {
        piece.activeTween = undefined;
        resolve();
      },
    });
  });
}

/**
 * Apply a glow/pulse effect to a piece (for highlighting movable pieces).
 */
export function setPieceGlow(
  piece: PieceSprite,
  glowing: boolean,
  _squareSize: number,
): void {
  if (glowing) {
    piece.circle.setStrokeStyle(3, 0xffffff, 0.9);
    piece.container.setScale(1.15);
    if (!piece.container.getData('glowTween')) {
      const tween = piece.container.scene.tweens.add({
        targets: piece.container,
        scaleX: 1.15,
        scaleY: 1.15,
        alpha: 1,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      piece.container.setData('glowTween', tween);
    }
  } else {
    piece.circle.setStrokeStyle(2, 0xffffff, 0.3);
    piece.container.setScale(1);
    const gt = piece.container.getData('glowTween') as Phaser.Tweens.Tween | undefined;
    if (gt) {
      gt.stop();
      piece.container.setData('glowTween', null);
    }
  }
}

/**
 * Remove the glow from a piece.
 */
export function clearPieceGlow(piece: PieceSprite, squareSize: number): void {
  setPieceGlow(piece, false, squareSize);
}

/**
 * Calculate stack offset for multiple pieces on the same square.
 * Returns (offsetX, offsetY) for the given piece index in the stack.
 */
export function getStackOffset(index: number, total: number): { x: number; y: number } {
  if (total <= 1) return { x: 0, y: 0 };

  // Arrange in a 2×2 grid for 2-4 pieces
  const cols = total <= 2 ? 2 : 2;
  const rows = total <= 2 ? 1 : 2;

  const col = index % cols;
  const row = Math.floor(index / cols);

  return {
    x: (col - (cols - 1) / 2) * STACK_OFFSET,
    y: (row - (rows - 1) / 2) * STACK_OFFSET,
  };
}

/**
 * Capture animation: flash + scale bounce on the captured piece.
 * Returns a promise that resolves when done.
 */
export function animateCapture(
  piece: PieceSprite,
  duration = 400,
): Promise<void> {
  return new Promise((resolve) => {
    const scene = piece.container.scene;

    // Flash white
    piece.circle.setFillStyle(0xffffff);
    piece.container.setScale(1.3);

    scene.tweens.add({
      targets: piece.container,
      scaleX: 1,
      scaleY: 1,
      alpha: 0,
      duration,
      ease: 'Power2',
      onComplete: () => {
        const cd = COLOR_MAP[piece.color];
        piece.circle.setFillStyle(parseInt(cd.hex.replace('#', ''), 16));
        piece.container.setAlpha(1);
        resolve();
      },
    });
  });
}

/**
 * Destroy a piece sprite and clean up tweens.
 */
export function destroyPiece(piece: PieceSprite): void {
  const gt = piece.container.getData('glowTween') as Phaser.Tweens.Tween | undefined;
  if (gt) gt.stop();
  if (piece.activeTween) piece.activeTween.stop();
  piece.container.destroy(true);
}

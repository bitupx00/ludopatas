/**
 * Main Phaser board rendering scene.
 *
 * Draws the board background, exterior path, safe squares, home stretches,
 * home bases, center goal, and entry arrows. Renders and animates pieces.
 *
 * Supports both 4-player (cross) and 6-player (hexagonal) boards.
 */

import Phaser from 'phaser';
import type { BoardGeometry } from './boardTypes';
import { COLOR_MAP } from './boardTypes';
import type { PieceSprite } from './pieceRender';
import {
  createPiece,
  animatePieceMove,
  setPieceGlow,
  clearPieceGlow,
  getStackOffset,
  animateCapture,
  destroyPiece,
} from './pieceRender';

// Board design constants
const BG_COLOR = 0x1a1a2e;
const EXTERIOR_COLOR = 0x2a2a4a;
const EXTERIOR_STROKE = 0x3a3a5a;
const CENTER_COLOR = 0xf5a415; // gold
const SQUARE_SIZE_RATIO = 0.045; // square size relative to board pixel size
const STAR_FONT_SIZE = 14;

// Types for game state that this scene receives
export interface PieceState {
  playerIndex: number;
  pieceIndex: number;
  /** -1 = in base, 0..exterior_len-1 = on exterior ring,
   *  exterior_len..exterior_len+home_stretch_len-1 = in home stretch,
   *  exterior_len + home_stretch_len = finished/goal */
  position: number;
}

export interface BoardSceneData {
  geometry: BoardGeometry;
  pieces: PieceState[];
  currentPlayerIndex: number;
  diceValue: number;
  movablePieces: number[]; // indices into pieces array
  phase: 'lobby' | 'rolling' | 'moving' | 'finished';
  winner?: number;
  playerNames?: string[];
}

export class BoardScene extends Phaser.Scene {
  private geometry!: BoardGeometry;
  private boardPixelSize = 600;
  private squareSize = 20;
  private offsetX = 0;
  private offsetY = 0;
  private pieceSprites: Map<string, PieceSprite> = new Map();
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private state: BoardSceneData | null = null;

  constructor() {
    super({ key: 'BoardScene' });
  }

  init(data: BoardSceneData): void {
    this.geometry = data.geometry;
    this.state = data;
  }

  create(): void {
    this.calculateLayout();

    // Background
    const bg = this.add.graphics();
    bg.fillStyle(BG_COLOR, 1);
    bg.fillRect(
      this.offsetX - 20,
      this.offsetY - 20,
      this.boardPixelSize + 40,
      this.boardPixelSize + 40,
    );

    // Board graphics layer
    this.boardGraphics = this.add.graphics();
    this.boardGraphics.setDepth(1);

    // Draw the board
    this.drawExteriorPath();
    this.drawHomeStretches();
    this.drawCenterGoal();
    this.drawEntryArrows();

    // Text layer
    const textLayer = this.add.graphics();
    textLayer.setDepth(2);
    this.drawSafeStars(textLayer);

    // Piece layer at depth 10+
    this.renderAllPieces();
  }

  update(): void {
    if (!this.state) return;

    // Check if we need to highlight movable pieces
    for (const [key, piece] of this.pieceSprites) {
      const [pi, pci] = key.split('-').map(Number);
      const pieceIdx = this.state.pieces.findIndex(
        (p) => p.playerIndex === pi && p.pieceIndex === pci,
      );
      if (pieceIdx === -1) continue;

      const isMovable = this.state.movablePieces.includes(pieceIdx);
      if (isMovable && this.state.currentPlayerIndex === pi) {
        setPieceGlow(piece, true, this.squareSize);
      } else {
        clearPieceGlow(piece, this.squareSize);
      }
    }
  }

  /**
   * Called externally to update the game state and re-render pieces.
   */
  updateState(data: BoardSceneData): void {
    const prevState = this.state;
    this.state = data;
    this.geometry = data.geometry;

    if (!prevState || prevState.geometry !== data.geometry) {
      // Full board rebuild needed
      this.scene.restart(data);
      return;
    }

    // Animate piece movements
    this.updatePieces(prevState.pieces, data.pieces);
  }

  /**
   * Calculate responsive board layout.
   */
  private calculateLayout(): void {
    const maxBoardSize = Math.min(
      this.cameras.main.width,
      this.cameras.main.height,
    ) * 0.85;

    this.boardPixelSize = Math.floor(maxBoardSize);
    this.squareSize = Math.floor(this.boardPixelSize * SQUARE_SIZE_RATIO);
    this.offsetX = (this.cameras.main.width - this.boardPixelSize) / 2;
    this.offsetY = (this.cameras.main.height - this.boardPixelSize) / 2;
  }

  /**
   * Convert normalised (0..1) coordinates to pixel coordinates on the board.
   */
  private toPixel(nx: number, ny: number): { x: number; y: number } {
    return {
      x: this.offsetX + nx * this.boardPixelSize,
      y: this.offsetY + ny * this.boardPixelSize,
    };
  }

  /**
   * Draw all exterior path squares.
   */
  private drawExteriorPath(): void {
    const g = this.boardGraphics;
    const hs = this.squareSize / 2;

    for (const sq of this.geometry.exteriorPath) {
      const { x, y } = this.toPixel(sq.nx, sq.ny);

      // Safe squares get a special background
      if (sq.kind === 'safe') {
        g.fillStyle(0x2a3a4a, 1);
      } else {
        g.fillStyle(EXTERIOR_COLOR, 1);
      }
      g.fillRoundedRect(x - hs, y - hs, this.squareSize, this.squareSize, 3);
      g.lineStyle(1, EXTERIOR_STROKE, 0.5);
      g.strokeRoundedRect(x - hs, y - hs, this.squareSize, this.squareSize, 3);
    }
  }

  /**
   * Draw safe square ⭐ markers.
   */
  private drawSafeStars(_g: Phaser.GameObjects.Graphics): void {
    for (const sq of this.geometry.exteriorPath) {
      if (sq.kind !== 'safe') continue;
      const { x, y } = this.toPixel(sq.nx, sq.ny);
      const star = this.add.text(x, y, '⭐', {
        fontSize: `${STAR_FONT_SIZE}px`,
        fontFamily: 'Inter, sans-serif',
      });
      star.setOrigin(0.5, 0.5);
      star.setDepth(2);
    }
  }

  /**
   * Draw home stretch lanes for each player.
   */
  private drawHomeStretches(): void {
    const g = this.boardGraphics;
    const hs = this.squareSize / 2;

    for (let p = 0; p < this.geometry.playerCount; p++) {
      const stretch = this.geometry.homeStretches[p];
      if (!stretch) continue;
      const colorData = COLOR_MAP[this.geometry.colors[p]];
      const hex = parseInt(colorData.hex.replace('#', ''), 16);

      for (const sq of stretch) {
        const { x, y } = this.toPixel(sq.nx, sq.ny);
        g.fillStyle(hex, 0.5);
        g.fillRoundedRect(x - hs, y - hs, this.squareSize, this.squareSize, 3);
        g.lineStyle(1, hex, 0.7);
        g.strokeRoundedRect(x - hs, y - hs, this.squareSize, this.squareSize, 3);
      }
    }
  }

  /**
   * Draw the center goal area (golden circle).
   */
  private drawCenterGoal(): void {
    const g = this.boardGraphics;
    const { x, y } = this.toPixel(this.geometry.center.nx, this.geometry.center.ny);
    const r = this.squareSize * 1.2;

    // Outer glow
    g.fillStyle(CENTER_COLOR, 0.15);
    g.fillCircle(x, y, r * 1.5);

    // Main circle
    g.fillStyle(CENTER_COLOR, 0.8);
    g.fillCircle(x, y, r);

    // Inner circle
    g.fillStyle(0xffffff, 0.3);
    g.fillCircle(x, y, r * 0.5);

    // Border
    g.lineStyle(2, CENTER_COLOR, 1);
    g.strokeCircle(x, y, r);
  }

  /**
   * Draw entry arrows for each player at their entry point on the exterior ring.
   */
  private drawEntryArrows(): void {
    const g = this.boardGraphics;

    for (let p = 0; p < this.geometry.playerCount; p++) {
      const entryIdx = this.geometry.entryIndices[p];
      const sq = this.geometry.exteriorPath[entryIdx];
      if (!sq) continue;

      const colorData = COLOR_MAP[this.geometry.colors[p]];
      const hex = parseInt(colorData.hex.replace('#', ''), 16);
      const { x, y } = this.toPixel(sq.nx, sq.ny);

      // Draw a small colored triangle (arrow) at the entry point
      const arrowSize = this.squareSize * 0.4;
      g.fillStyle(hex, 0.9);
      g.fillTriangle(
        x, y - arrowSize,
        x - arrowSize * 0.7, y + arrowSize * 0.5,
        x + arrowSize * 0.7, y + arrowSize * 0.5,
      );
    }
  }

  /**
   * Render all pieces based on current state.
   */
  private renderAllPieces(): void {
    if (!this.state) return;

    // Destroy old piece sprites
    for (const piece of this.pieceSprites.values()) {
      destroyPiece(piece);
    }
    this.pieceSprites.clear();

    // Draw base areas (colored rectangles behind base slots)
    this.drawBases();

    // Group pieces by position for stacking
    const positionGroups = new Map<string, PieceState[]>();

    for (const ps of this.state.pieces) {
      const posKey = `p${ps.playerIndex}_${ps.position}`;
      if (!positionGroups.has(posKey)) {
        positionGroups.set(posKey, []);
      }
      positionGroups.get(posKey)!.push(ps);
    }

    // Create piece sprites
    for (const [, group] of positionGroups) {
      for (let i = 0; i < group.length; i++) {
        const ps = group[i];
        const { x, y } = this.getPiecePixelPosition(ps);
        const offset = getStackOffset(i, group.length);
        const color = this.geometry.colors[ps.playerIndex];

        const piece = createPiece(
          this,
          x + offset.x,
          y + offset.y,
          color,
          this.squareSize,
        );
        this.pieceSprites.set(`${ps.playerIndex}-${ps.pieceIndex}`, piece);
      }
    }
  }

  /**
   * Get the pixel position for a piece based on its game position.
   */
  private getPiecePixelPosition(ps: PieceState): { x: number; y: number } {
    if (ps.position === -1) {
      // In base
      const base = this.geometry.bases.find(
        (b) => b.playerIndex === ps.playerIndex && b.pieceIndex === ps.pieceIndex,
      );
      if (base) return this.toPixel(base.nx, base.ny);
      return this.toPixel(0.5, 0.5);
    }

    const exteriorLen = this.geometry.exteriorPath.length;
    const hsLen = this.geometry.homeStretches[0]?.length ?? 5;

    if (ps.position >= exteriorLen && ps.position < exteriorLen + hsLen) {
      // In home stretch
      const hsIdx = ps.position - exteriorLen;
      const stretch = this.geometry.homeStretches[ps.playerIndex];
      if (stretch && hsIdx < stretch.length) {
        const sq = stretch[hsIdx];
        return this.toPixel(sq.nx, sq.ny);
      }
    } else if (ps.position >= exteriorLen + hsLen) {
      // Finished — at center
      return this.toPixel(this.geometry.center.nx, this.geometry.center.ny);
    } else if (ps.position >= 0 && ps.position < exteriorLen) {
      // On exterior ring
      const sq = this.geometry.exteriorPath[ps.position];
      return this.toPixel(sq.nx, sq.ny);
    }

    return this.toPixel(0.5, 0.5);
  }

  /**
   * Draw home base areas for each player.
   */
  private drawBases(): void {
    const g = this.boardGraphics;
    const basesByPlayer = new Map<number, typeof this.geometry.bases>();

    for (const base of this.geometry.bases) {
      if (!basesByPlayer.has(base.playerIndex)) {
        basesByPlayer.set(base.playerIndex, []);
      }
      basesByPlayer.get(base.playerIndex)!.push(base);
    }

    for (const [playerIdx, bases] of basesByPlayer) {
      const color = this.geometry.colors[playerIdx];
      const colorData = COLOR_MAP[color];
      const hex = parseInt(colorData.hex.replace('#', ''), 16);

      // Find bounding box of base slots
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const b of bases) {
        const { x, y } = this.toPixel(b.nx, b.ny);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }

      const padding = this.squareSize * 0.7;
      g.fillStyle(hex, 0.2);
      g.fillRoundedRect(
        minX - padding, minY - padding,
        maxX - minX + padding * 2,
        maxY - minY + padding * 2,
        8,
      );
      g.lineStyle(1.5, hex, 0.5);
      g.strokeRoundedRect(
        minX - padding, minY - padding,
        maxX - minX + padding * 2,
        maxY - minY + padding * 2,
        8,
      );
    }
  }

  /**
   * Update pieces with animation from old to new positions.
   */
  private updatePieces(oldPieces: PieceState[], newPieces: PieceState[]): void {
    // Rebuild piece map from new state
    for (const ps of newPieces) {
      const key = `${ps.playerIndex}-${ps.pieceIndex}`;
      const oldPs = oldPieces.find(
        (op) => op.playerIndex === ps.playerIndex && op.pieceIndex === ps.pieceIndex,
      );

      if (!oldPs) {
        // New piece — just place it
        const { x, y } = this.getPiecePixelPosition(ps);
        const color = this.geometry.colors[ps.playerIndex];
        const piece = createPiece(this, x, y, color, this.squareSize);
        this.pieceSprites.set(key, piece);
      } else if (oldPs.position !== ps.position) {
        // Piece moved — animate
        const piece = this.pieceSprites.get(key);
        if (piece) {
          const target = this.getPiecePixelPosition(ps);
          animatePieceMove(piece, target.x, target.y, 300).catch(() => { /* ignore */ });
        }
      }
    }

    // Handle captures: pieces that were on the exterior and are now back in base
    for (const oldPs of oldPieces) {
      const newPs = newPieces.find(
        (np) => np.playerIndex === oldPs.playerIndex && np.pieceIndex === oldPs.pieceIndex,
      );
      if (newPs && oldPs.position >= 0 && newPs.position === -1) {
        // Captured! — animate capture
        const key = `${oldPs.playerIndex}-${oldPs.pieceIndex}`;
        const piece = this.pieceSprites.get(key);
        if (piece) {
          animateCapture(piece, 400).then(() => {
            const { x, y } = this.getPiecePixelPosition(newPs);
            animatePieceMove(piece, x, y, 200).catch(() => { /* ignore */ });
          }).catch(() => { /* ignore */ });
        }
      }
    }

    // Remove pieces that no longer exist (shouldn't happen in normal play)
    for (const [key, piece] of this.pieceSprites) {
      const [pi, pci] = key.split('-').map(Number);
      const exists = newPieces.some(
        (np) => np.playerIndex === pi && np.pieceIndex === pci,
      );
      if (!exists) {
        destroyPiece(piece);
        this.pieceSprites.delete(key);
      }
    }
  }
}

import { memo, useMemo, useRef, useReducer, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { Piece as PieceType, GameColor, BoardTopology } from '../engine/types';
import { COLOR_HEX } from '../engine/types';
import { HOME_POS } from '../engine/types';
import { isSafeSquare, getSquareGridCoord, getHomeStretchGridCoord, HOME_STRETCH_ENTRY, ENTRY_POINTS, BOARD_COLORS_4P } from '../game/boardPath.ts';
import {
  ROTATION_FOR_COLOR,
  rotateCell,
  cornerForColor,
  CORNER_ORIGIN,
  arrowFor,
  centerSideColors,
} from '../game/boardRotation.ts';
import Piece from './Piece.tsx';
import { STEP_DURATION, RETURN_STEP_DURATION } from '../game/anim.ts';
import './Board.css';

interface BoardProps {
  pieces: (PieceType & { _color: GameColor; _playerId: string; _isMovable: boolean })[];
  onPieceClick: (pieceId: string) => void;
  /** The color whose corner is shown bottom-left (this device's player). */
  perspective: GameColor;
  /** Board topology from the engine (used for finish detection). */
  topology: BoardTopology;
}

/** Waiting slots inside each base, in UNROTATED grid units. */
const BASE_SLOTS: Record<GameColor, Array<{ x: number; y: number }>> = {
  red:    [{ x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 }, { x: 1.5, y: 3.5 }, { x: 3.5, y: 3.5 }],
  blue:   [{ x: 10.5, y: 1.5 }, { x: 12.5, y: 1.5 }, { x: 10.5, y: 3.5 }, { x: 12.5, y: 3.5 }],
  green:  [{ x: 1.5, y: 10.5 }, { x: 3.5, y: 10.5 }, { x: 1.5, y: 12.5 }, { x: 3.5, y: 12.5 }],
  gold:   [{ x: 10.5, y: 10.5 }, { x: 12.5, y: 10.5 }, { x: 10.5, y: 12.5 }, { x: 12.5, y: 12.5 }],
  celeste: [{ x: 10.5, y: 1.5 }, { x: 12.5, y: 1.5 }, { x: 10.5, y: 3.5 }, { x: 12.5, y: 3.5 }],
  purple:  [{ x: 10.5, y: 10.5 }, { x: 12.5, y: 10.5 }, { x: 10.5, y: 12.5 }, { x: 12.5, y: 12.5 }],
};

/** Ludo Club-style grouping for pieces sharing a square. */
function groupLayout(n: number, idx: number): { fx: number; fy: number; scale: number } {
  if (n <= 1) return { fx: 0, fy: 0, scale: 1 };
  if (n === 2) {
    const spots = [{ fx: -0.3, fy: 0.08 }, { fx: 0.3, fy: 0.08 }];
    return { ...spots[idx % 2], scale: 0.72 };
  }
  if (n === 3) {
    const spots = [{ fx: -0.34, fy: -0.12 }, { fx: 0.34, fy: -0.12 }, { fx: 0, fy: 0.24 }];
    return { ...spots[idx % 3], scale: 0.62 };
  }
  if (n === 4) {
    const spots = [
      { fx: -0.33, fy: -0.2 }, { fx: 0.33, fy: -0.2 },
      { fx: -0.33, fy: 0.24 }, { fx: 0.33, fy: 0.24 },
    ];
    return { ...spots[idx % 4], scale: 0.56 };
  }
  // 5+ (center goal): ring
  const angle = (idx / n) * Math.PI * 2 - Math.PI / 2;
  return { fx: Math.cos(angle) * 0.55, fy: Math.sin(angle) * 0.45 + 0.05, scale: 0.5 };
}

const CELL = 100 / 15;

/** Grid coords for every main-path square, from the single source of truth. */
const PATH_CELLS = Array.from({ length: 52 }, (_, i) => getSquareGridCoord(i));

/** Successor of a logical position along a color's route (for step animation). */
function nextLogical(pos: number, color: GameColor): number {
  if (pos >= 52) return pos + 1;
  if (pos === HOME_STRETCH_ENTRY[color]) return 52;
  return (pos + 1) % 52;
}

/** Number of cell-hops walking a color's route from `from` to `to` (0 if unreachable within 8 hops). */
function stepsBetween(from: number, to: number, color: GameColor): number {
  let p = from;
  for (let steps = 1; steps <= 8; steps++) {
    p = nextLogical(p, color);
    if (p === to) return steps;
  }
  return 0;
}

const CAPTURE_RELEASE_BUFFER_MS = 90;

function Board({ pieces, onPieceClick, perspective, topology }: BoardProps) {
  const k = ROTATION_FOR_COLOR[perspective];
  const rot = (x: number, y: number) => rotateCell(x, y, k);

  const { exterior_len, home_stretch_len } = topology.config;
  const finishPos = exterior_len + home_stretch_len; // simplified: all colors use same finish position concept

  /** Screen-percent center of a logical position for a given piece. */
  const coordsFor = (position: number, color: GameColor, pieceId: string): { x: number; y: number } => {
    let g: { x: number; y: number };
    if (position === HOME_POS) {
      const idx = parseInt(pieceId.slice(-1), 10) % 4;
      g = BASE_SLOTS[color][idx];
    } else if (position >= finishPos) {
      g = { x: 7, y: 7 };
    } else if (position >= exterior_len) {
      const hs = getHomeStretchGridCoord(color, position - exterior_len);
      g = { x: hs.col, y: hs.row };
    } else {
      const c = PATH_CELLS[position];
      g = { x: c.col, y: c.row };
    }
    const r = rot(g.x, g.y);
    return { x: r.x * CELL + CELL / 2, y: r.y * CELL + CELL / 2 };
  };

  // Previous logical positions (for cell-by-cell travel animation)
  const prevPositions = useRef<Map<string, number>>(new Map());

  const captureHolds = useRef<Map<string, number>>(new Map());
  const captureReturns = useRef<Map<string, number>>(new Map());
  const [, releaseTick] = useReducer((c: number) => c + 1, 0);

  for (const piece of pieces) {
    if (captureHolds.current.has(piece.id)) continue;
    const prevPos = prevPositions.current.get(piece.id);
    if (prevPos === undefined || prevPos < 0 || piece.position !== HOME_POS) continue;

    // Genuine capture detected
    let moverSteps = 0;
    for (const other of pieces) {
      if (other.id === piece.id) continue;
      const otherPrev = prevPositions.current.get(other.id);
      if (otherPrev === undefined || otherPrev === other.position) continue;
      if (otherPrev < 0 || other.position < 0) continue;
      const steps = stepsBetween(otherPrev, other.position, other._color);
      if (steps > moverSteps) moverSteps = steps;
    }

    captureHolds.current.set(piece.id, prevPos);
    const releaseMs = moverSteps * STEP_DURATION * 1000 + CAPTURE_RELEASE_BUFFER_MS;
    setTimeout(() => {
      captureHolds.current.delete(piece.id);
      captureReturns.current.set(piece.id, prevPos);
      prevPositions.current.set(piece.id, piece.position);
      releaseTick();
    }, releaseMs);
  }

  const effectivePieces = pieces.map((piece) => {
    const frozenAt = captureHolds.current.get(piece.id);
    return frozenAt === undefined ? piece : { ...piece, position: frozenAt };
  });

  useEffect(() => {
    const map = prevPositions.current;
    for (const p of pieces) {
      if (captureHolds.current.has(p.id)) continue;
      map.set(p.id, p.position);
      if (p.position >= 0) captureReturns.current.delete(p.id);
    }
  });

  const travelCache = useRef<Map<string, { forPosition: number; xs: string[]; ys: string[]; stepDuration: number }>>(new Map());

  const ENTRY_SQUARES: Record<GameColor, number> = ENTRY_POINTS;

  /** Build the travel waypoints (percent coords) from prev → current position. */
  const travelFor = (piece: PieceType & { _color: GameColor }): { xs: string[]; ys: string[]; stepDuration: number } => {
    const cached = travelCache.current.get(piece.id);
    if (cached && cached.forPosition === piece.position) {
      return cached;
    }

    const target = coordsFor(piece.position, piece._color, piece.id);
    const prev = prevPositions.current.get(piece.id);
    const direct = { forPosition: piece.position, xs: [`${target.x}%`], ys: [`${target.y}%`], stepDuration: STEP_DURATION };

    // Captured piece released from its hold
    if (piece.position === HOME_POS) {
      const runFrom = captureReturns.current.get(piece.id);
      if (runFrom !== undefined && runFrom >= 0 && runFrom < 52) {
        captureReturns.current.delete(piece.id);
        const entry = ENTRY_SQUARES[piece._color];
        const seq: number[] = [runFrom];
        let p = runFrom;
        for (let guard = 0; guard < 52 && p !== entry; guard++) {
          p = (p + 51) % 52;
          seq.push(p);
        }
        const points = seq.map((s) => coordsFor(s, piece._color, piece.id));
        points.push(target);
        const result = {
          forPosition: piece.position,
          xs: points.map((pt) => `${pt.x}%`),
          ys: points.map((pt) => `${pt.y}%`),
          stepDuration: RETURN_STEP_DURATION,
        };
        travelCache.current.set(piece.id, result);
        return result;
      }
    }

    if (
      prev === undefined || prev === piece.position ||
      prev < 0 || piece.position < 0
    ) {
      travelCache.current.set(piece.id, direct);
      return direct;
    }
    const seq: number[] = [];
    let p = prev;
    for (let guard = 0; guard < 8 && p !== piece.position; guard++) {
      p = nextLogical(p, piece._color);
      seq.push(p);
    }
    if (p !== piece.position || seq.length < 1) {
      travelCache.current.set(piece.id, direct);
      return direct;
    }
    const start = coordsFor(prev, piece._color, piece.id);
    const points = [start, ...seq.map((s) => coordsFor(Math.min(s, finishPos), piece._color, piece.id))];
    const result = {
      forPosition: piece.position,
      xs: points.map((pt) => `${pt.x}%`),
      ys: points.map((pt) => `${pt.y}%`),
      stepDuration: STEP_DURATION,
    };
    travelCache.current.set(piece.id, result);
    return result;
  };

  // ── Static cells ──
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pathCells = useMemo(() => PATH_CELLS.map((pos, pathIndex) => {
    const entryColor = (Object.entries(ENTRY_SQUARES) as [GameColor, number][])
      .find(([, sq]) => sq === pathIndex)?.[0];
    const safe = isSafeSquare(pathIndex);
    const r = rot(pos.col, pos.row);

    let className = 'board-square';
    if (entryColor) className += ` board-square--entry board-square--${entryColor}`;
    if (safe && !entryColor) className += ' board-square--safe';

    let arrow: string | null = null;
    if (entryColor) {
      const next = PATH_CELLS[(pathIndex + 1) % 52];
      arrow = arrowFor(r, rot(next.col, next.row));
    }

    return (
      <div
        key={`path-${pathIndex}`}
        className={className}
        style={{ gridColumn: r.x + 1, gridRow: r.y + 1 }}
      >
        {arrow && <span className="board-entry-arrow">{arrow}</span>}
        {safe && !entryColor && (
          <svg className="board-safe-star" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 1 L14.7 8.28 L22.46 8.6 L16.37 13.42 L18.47 20.9 L12 16.6 L5.53 20.9 L7.63 13.42 L1.54 8.6 L9.3 8.28 Z"
              fill="#ffffff"
              stroke="#e3a812"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [k]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const homeStretchCells = useMemo(() => BOARD_COLORS_4P.flatMap((color) =>
    Array.from({ length: 5 }, (_, idx) => {
      const c = getHomeStretchGridCoord(color, idx);
      const r = rot(c.col, c.row);
      return (
        <div
          key={`hs-${color}-${idx}`}
          className={`board-square board-square--hs board-square--hs-${color}`}
          style={{ gridColumn: r.x + 1, gridRow: r.y + 1 }}
        />
      );
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [k]);

  // Center triangles
  const [topC, rightC, bottomC, leftC] = centerSideColors(k);

  // Group pieces by final coordinate for stacking offsets
  const pieceGroups = new Map<string, typeof effectivePieces>();
  for (const piece of effectivePieces) {
    const c = coordsFor(piece.position, piece._color, piece.id);
    const key = `${c.x.toFixed(2)},${c.y.toFixed(2)}`;
    if (!pieceGroups.has(key)) pieceGroups.set(key, []);
    pieceGroups.get(key)!.push(piece);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cornerBases = useMemo(() => BOARD_COLORS_4P.map((color) => {
    const corner = cornerForColor(color, k);
    const origin = CORNER_ORIGIN[corner];
    return (
      <div
        key={`base-${color}`}
        className="home-base"
        style={{
          left: `${(origin.x / 15) * 100}%`,
          top: `${(origin.y / 15) * 100}%`,
          background: COLOR_HEX[color],
        }}
      >
        <div className="home-base-pad" />
      </div>
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [k]);

  // Base waiting slots
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const baseSlots = useMemo(() => BOARD_COLORS_4P.flatMap((color) =>
    BASE_SLOTS[color].map((slot, i) => {
      const r = rot(slot.x, slot.y);
      return (
        <span
          key={`slot-${color}-${i}`}
          className={`home-base-slot home-base-slot--${color}`}
          style={{
            left: `${r.x * CELL + CELL / 2}%`,
            top: `${r.y * CELL + CELL / 2}%`,
          }}
        />
      );
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [k]);

  return (
    <div className="board-container">
      <div className="board-grid">
        {cornerBases}
        {baseSlots}

        {/* Path + home stretch cells */}
        {pathCells}
        {homeStretchCells}

        {/* Center goal: classic 4-triangle finish */}
        <div className="board-center">
          <svg viewBox="0 0 30 30" className="board-center-svg" aria-hidden="true">
            <polygon points="0,0 30,0 15,15" fill={COLOR_HEX[topC]} stroke="#fff" strokeWidth="0.8" />
            <polygon points="30,0 30,30 15,15" fill={COLOR_HEX[rightC]} stroke="#fff" strokeWidth="0.8" />
            <polygon points="0,30 30,30 15,15" fill={COLOR_HEX[bottomC]} stroke="#fff" strokeWidth="0.8" />
            <polygon points="0,0 0,30 15,15" fill={COLOR_HEX[leftC]} stroke="#fff" strokeWidth="0.8" />
          </svg>
          <span className="board-center-trophy">🏆</span>
        </div>
      </div>

      {/* Pieces overlay */}
      <div className="pieces-overlay">
        <AnimatePresence>
          {effectivePieces.map((piece) => {
            const c = coordsFor(piece.position, piece._color, piece.id);
            const key = `${c.x.toFixed(2)},${c.y.toFixed(2)}`;
            const group = pieceGroups.get(key) ?? [piece];
            const stackIdx = group.indexOf(piece);
            const layout = groupLayout(group.length, Math.max(stackIdx, 0));
            const { xs, ys, stepDuration } = travelFor(piece);

            return (
              <Piece
                key={piece.id}
                piece={piece}
                xs={xs}
                ys={ys}
                layout={layout}
                stepDuration={stepDuration}
                onClick={onPieceClick}
              />
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default memo(Board);

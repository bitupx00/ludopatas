/**
 * HexBoard.tsx — Hexagonal board for 6-player Ludo
 * SVG-based rendering of a hexagonal ring with 78 exterior squares.
 */
import { memo } from 'react';
import type { GameColor, BoardTopology } from '../engine/types';
import { COLOR_HEX, COLOR_LIGHT, COLORS_ORDER, HOME_POS } from '../engine/types';

interface HexBoardProps {
  topology: BoardTopology;
  playerPieces: Array<{
    playerIdx: number;
    color: GameColor;
    pieces: Array<{ id: string; position: number }>;
  }>;
  currentPlayerIdx: number;
  movablePieceIds: Set<string>;
  onPieceClick: (pieceId: string) => void;
}

/** Hex corner angles (60° each, starting from top). */
const HEX_ANGLES = [270, 330, 30, 90, 150, 210]; // degrees: top, top-right, bottom-right, bottom, bottom-left, top-left

/** SVG viewBox size. */
const VIEW = 600;
const CENTER = VIEW / 2;

/** Radius of the outer hex ring. */
const OUTER_R = 260;

/** Radius where squares sit (on the hex edge midpoint ring). */
const SQUARE_R = OUTER_R * 0.78;

/** Radius of the inner hex (center goal). */
const INNER_R = 65;

/** Radius of home base triangles. */
const BASE_R = OUTER_R * 0.92;

/** Convert polar (angle°, radius) to SVG cartesian. */
function polar(angleDeg: number, r: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: CENTER + r * Math.cos(rad), y: CENTER + r * Math.sin(rad) };
}

/** Pre-compute all 78 exterior square positions in a hexagonal ring.
 *  6 sides × 13 squares per side.
 *  Side 0 starts at angle 270° (top), going clockwise.
 */
function computeExteriorPositions(): Array<{ x: number; y: number }> {
  const positions: Array<{ x: number; y: number }> = [];
  
  for (let side = 0; side < 6; side++) {
    const startAngle = HEX_ANGLES[side] + 30; // Start 30° into the side

    
    for (let i = 0; i < 13; i++) {
      const t = i / 12; // 0..1 along the side
      const angle = startAngle + t * 60;
      positions.push(polar(angle, SQUARE_R));
    }
  }
  
  return positions;
}

/** Pre-compute 6 home base triangle vertices. */
function computeBaseVertices(colorIdx: number): Array<{ x: number; y: number }> {
  const baseAngle = HEX_ANGLES[colorIdx];
  const halfAngle = 25;
  
  return [
    polar(baseAngle - halfAngle, INNER_R + 20),
    polar(baseAngle + halfAngle, INNER_R + 20),
    polar(baseAngle, BASE_R),
  ];
}

/** Pre-compute home stretch positions (5 squares from base toward center). */
function computeHomeStretchPositions(colorIdx: number): Array<{ x: number; y: number }> {
  const baseAngle = HEX_ANGLES[colorIdx];
  const positions: Array<{ x: number; y: number }> = [];
  
  for (let i = 0; i < 5; i++) {
    const t = (i + 1) / 6; // spread from near base toward center
    const r = BASE_R * (1 - t) + (INNER_R + 10) * t;
    positions.push(polar(baseAngle, r));
  }
  
  return positions;
}

/** Pre-compute base slot positions (4 piece waiting spots per player). */
function computeBaseSlots(colorIdx: number): Array<{ x: number; y: number }> {
  const baseAngle = HEX_ANGLES[colorIdx];
  const slots: Array<{ x: number; y: number }> = [];
  
  // Arrange 4 pieces in a 2×2 grid within the triangular base area
  const cx = polar(baseAngle, BASE_R * 0.65).x;
  const cy = polar(baseAngle, BASE_R * 0.65).y;
  const spread = 14;
  
  const rad = (baseAngle * Math.PI) / 180;
  const dx = Math.cos(rad) * spread * 0.5;
  const dy = Math.sin(rad) * spread * 0.5;
  const px = -Math.sin(rad) * spread * 0.5;
  const py = Math.cos(rad) * spread * 0.5;
  
  slots.push({ x: cx - dx - px, y: cy - dy - py });
  slots.push({ x: cx - dx + px, y: cy - dy + py });
  slots.push({ x: cx + dx - px, y: cy + dy - py });
  slots.push({ x: cx + dx + px, y: cy + dy + py });
  
  return slots;
}

// Pre-compute everything once
const EXT_POSITIONS = computeExteriorPositions();
const BASE_VERTICES = Array.from({ length: 6 }, (_, i) => computeBaseVertices(i));
const HS_POSITIONS = Array.from({ length: 6 }, (_, i) => computeHomeStretchPositions(i));
const BASE_SLOTS = Array.from({ length: 6 }, (_, i) => computeBaseSlots(i));

/** Get SVG position for a piece given its logical position. */
function getPieceSvgPosition(position: number, colorIdx: number, topology: BoardTopology): { x: number; y: number } {
  if (position === HOME_POS) {
    // In base
    return BASE_SLOTS[colorIdx][0]; // Default first slot
  }
  
  const ext = topology.config.exterior_len;
  const hsLen = topology.config.home_stretch_len;
  
  if (position >= 0 && position < ext) {
    // On exterior ring — account for player offset
    const entryIdx = topology.entry_index[colorIdx];
    const worldPos = (entryIdx + position) % ext;
    return EXT_POSITIONS[worldPos];
  }
  
  if (position >= ext && position < ext + hsLen) {
    // On home stretch
    const step = position - ext;
    return HS_POSITIONS[colorIdx][step];
  }
  
  // At finish (center)
  return { x: CENTER, y: CENTER };
}

const HexBoard = memo(function HexBoard({
  topology,
  playerPieces,
  currentPlayerIdx,
  movablePieceIds,
  onPieceClick,
}: HexBoardProps) {
  const colors = COLORS_ORDER.slice(0, topology.config.player_count);
  
  // Center hexagon points
  const hexPoints = HEX_ANGLES.map(a => {
    const p = polar(a, INNER_R);
    return `${p.x},${p.y}`;
  }).join(' ');
  
  return (
    <div style={{
      width: '100%',
      maxWidth: VIEW,
      aspectRatio: '1',
      margin: '0 auto',
    }}>
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} style={{ width: '100%', height: '100%' }}>
        <defs>
          {/* Gradients for each color */}
          {colors.map((c) => (
            <radialGradient key={c} id={`base-${c}`}>
              <stop offset="0%" stopColor={COLOR_LIGHT[c]} stopOpacity="0.4" />
              <stop offset="100%" stopColor={COLOR_HEX[c]} stopOpacity="0.25" />
            </radialGradient>
          ))}
          <filter id="pieceShadow">
            <feDropShadow dx="0" dy="1" stdDeviation="2" floodOpacity="0.3" />
          </filter>
        </defs>
        
        {/* Board background — outer hex ring */}
        <polygon
          points={HEX_ANGLES.map(a => {
            const p = polar(a, OUTER_R);
            return `${p.x},${p.y}`;
          }).join(' ')}
          fill="#1a1a2e"
          stroke="#334155"
          strokeWidth="2"
        />
        
        {/* Inner hex background */}
        <polygon points={hexPoints} fill="#16213e" stroke="#334155" strokeWidth="1" />
        
        {/* Center goal — 6 colored triangular sections */}
        {colors.map((c, i) => {
          const nextI = (i + 1) % colors.length;
          const a1 = HEX_ANGLES[i];
          const a2 = HEX_ANGLES[nextI];
          return (
            <polygon
              key={`center-${c}`}
              points={`${CENTER},${CENTER} ${polar(a1, INNER_R).x},${polar(a1, INNER_R).y} ${polar(a2, INNER_R).x},${polar(a2, INNER_R).y}`}
              fill={COLOR_HEX[c]}
              fillOpacity="0.35"
            />
          );
        })}
        
        {/* Trophy in center */}
        <text x={CENTER} y={CENTER + 5} textAnchor="middle" fontSize="24">🏆</text>
        
        {/* Home base triangles */}
        {colors.map((c, i) => {
          const verts = BASE_VERTICES[i];
          return (
            <polygon
              key={`base-${c}`}
              points={`${verts[0].x},${verts[0].y} ${verts[1].x},${verts[1].y} ${verts[2].x},${verts[2].y}`}
              fill={`url(#base-${c})`}
              stroke={COLOR_HEX[c]}
              strokeWidth="1.5"
              strokeOpacity="0.5"
            />
          );
        })}
        
        {/* Base slot circles */}
        {colors.map((c, i) => (
          BASE_SLOTS[i].map((slot, si) => (
            <circle
              key={`slot-${c}-${si}`}
              cx={slot.x} cy={slot.y} r={8}
              fill={COLOR_HEX[c]}
              fillOpacity="0.15"
              stroke={COLOR_HEX[c]}
              strokeWidth="1"
              strokeOpacity="0.4"
            />
          ))
        ))}
        
        {/* Home stretch squares */}
        {colors.map((c, ci) => (
          HS_POSITIONS[ci].map((pos, si) => {
            return (
              <g key={`hs-${c}-${si}`}>
                <circle
                  cx={pos.x} cy={pos.y} r={10}
                  fill={COLOR_HEX[c]}
                  fillOpacity="0.3"
                  stroke={COLOR_HEX[c]}
                  strokeWidth="1"
                  strokeOpacity="0.6"
                />
                {si === 0 && (
                  <text x={pos.x} y={pos.y + 1} textAnchor="middle" fontSize="6" fill="white" fillOpacity="0.5">▶</text>
                )}
              </g>
            );
          })
        ))}
        
        {/* Exterior squares — draw the ring */}
        {EXT_POSITIONS.map((pos, idx) => {
          // Determine if this is a safe square
          const isSafe = topology.safe_squares.includes(idx);
          // Color the entry squares
          const entryColor = topology.entry_index.findIndex(e => e === idx);
          
          return (
            <g key={`ext-${idx}`}>
              <circle
                cx={pos.x} cy={pos.y} r={9}
                fill={
                  entryColor >= 0 ? COLOR_HEX[colors[entryColor]] :
                  isSafe ? '#334155' : '#1e293b'
                }
                fillOpacity={entryColor >= 0 ? 0.5 : 0.8}
                stroke={
                  entryColor >= 0 ? COLOR_HEX[colors[entryColor]] :
                  isSafe ? '#fbbf24' : '#475569'
                }
                strokeWidth={isSafe ? 1.5 : 1}
                strokeOpacity={isSafe ? 0.7 : 0.4}
              />
              {isSafe && entryColor < 0 && (
                <text x={pos.x} y={pos.y + 1} textAnchor="middle" fontSize="7" fill="#fbbf24">★</text>
              )}
            </g>
          );
        })}
        
        {/* Pieces */}
        {playerPieces.map(({ playerIdx, color, pieces }) => (
          pieces.map((piece) => {
            let pos: { x: number; y: number };
            
            if (piece.position === HOME_POS) {
              // In base — use specific slot
              const homePieces = pieces.filter(p => p.position === HOME_POS);
              const homeIdx = homePieces.indexOf(piece);
              pos = BASE_SLOTS[playerIdx][Math.min(homeIdx, 3)];
            } else {
              pos = getPieceSvgPosition(piece.position, playerIdx, topology);
            }
            
            const isMovable = movablePieceIds.has(piece.id) && playerIdx === currentPlayerIdx;
            
            return (
              <g key={piece.id} filter="url(#pieceShadow)">
                {/* Highlight ring for movable pieces */}
                {isMovable && (
                  <circle
                    cx={pos.x} cy={pos.y} r={14}
                    fill="none"
                    stroke={COLOR_HEX[color]}
                    strokeWidth="2"
                    strokeOpacity="0.8"
                  >
                    <animate attributeName="r" values="12;16;12" dur="1s" repeatCount="indefinite" />
                    <animate attributeName="stroke-opacity" values="0.8;0.3;0.8" dur="1s" repeatCount="indefinite" />
                  </circle>
                )}
                {/* Piece body */}
                <circle
                  cx={pos.x} cy={pos.y} r={10}
                  fill={COLOR_HEX[color]}
                  stroke="white"
                  strokeWidth="1.5"
                  style={{ cursor: isMovable ? 'pointer' : 'default' }}
                  onClick={isMovable ? () => onPieceClick(piece.id) : undefined}
                />
                {/* Piece highlight */}
                <circle cx={pos.x - 2} cy={pos.y - 2} r={4} fill="white" fillOpacity="0.25" />
              </g>
            );
          })
        ))}
      </svg>
    </div>
  );
});

export default HexBoard;

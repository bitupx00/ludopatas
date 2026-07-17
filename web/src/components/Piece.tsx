import { memo, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { Piece as PieceType, GameColor } from '../engine/types';
import PawnSVG from './PawnSVG.tsx';
import { STEP_DURATION } from '../game/anim.ts';

export { STEP_DURATION };

interface PieceProps {
  piece: PieceType & { _color: GameColor; _playerId: string; _isMovable: boolean };
  /** Waypoint keyframes (percent strings). Length 1 = direct placement. */
  xs: string[];
  ys: string[];
  /** Group layout when several pieces share a square. */
  layout: { fx: number; fy: number; scale: number };
  /** Seconds per travel cell. */
  stepDuration?: number;
  onClick: (pieceId: string) => void;
}

function Piece({ piece, xs, ys, layout, stepDuration = STEP_DURATION, onClick }: PieceProps) {
  const isFinished = piece.position >= 57;
  const canMove = piece._isMovable && !isFinished;
  const [traveling, setTraveling] = useState(false);

  const steps = xs.length - 1;

  useEffect(() => {
    if (steps < 1) return;
    setTraveling(true);
    const settle = setTimeout(() => {
      setTraveling(false);
    }, steps * stepDuration * 1000 + 60);
    return () => {
      clearTimeout(settle);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece.position]);

  const handleClick = () => {
    if (canMove) {
      onClick(piece.id);
    }
  };

  const isKeyframed = steps >= 1;

  return (
    <motion.div
      className="piece-slot"
      style={{ zIndex: traveling ? 30 : canMove ? 20 : 10 }}
      initial={false}
      animate={{
        left: isKeyframed ? xs : xs[0],
        top: isKeyframed ? ys : ys[0],
      }}
      transition={
        isKeyframed
          ? { duration: steps * stepDuration, ease: stepDuration < 0.1 ? 'linear' : 'easeInOut' }
          : { type: 'spring', stiffness: 260, damping: 22, mass: 0.6 }
      }
    >
      <div
        className="piece-offset"
        style={{
          transform: `translate(calc(-50% + ${layout.fx * 100}%), calc(-${piece.position === -1 ? 58 : 80}% + ${layout.fy * 100}%)) scale(${layout.scale})`,
          transformOrigin: '50% 80%',
          transition: 'transform 180ms ease',
        }}
      >
        <motion.button
          className={[
            'piece',
            canMove && 'piece--movable',
            traveling && 'piece--traveling',
            isFinished && 'piece--finished',
          ].filter(Boolean).join(' ')}
          onClick={handleClick}
          whileTap={canMove ? { scale: 0.85 } : {}}
          animate={traveling ? {} : { scale: [1.08, 0.96, 1] }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          aria-label={`${piece._color} piece`}
        >
          <PawnSVG color={piece._color} className="piece-svg" />
        </motion.button>
      </div>
    </motion.div>
  );
}

export default memo(Piece, (a, b) =>
  a.piece.id === b.piece.id &&
  a.piece.position === b.piece.position &&
  a.piece._color === b.piece._color &&
  a.piece._isMovable === b.piece._isMovable &&
  a.xs === b.xs &&
  a.ys === b.ys &&
  a.stepDuration === b.stepDuration &&
  a.layout.fx === b.layout.fx &&
  a.layout.fy === b.layout.fy &&
  a.layout.scale === b.layout.scale &&
  a.onClick === b.onClick,
);

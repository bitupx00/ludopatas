import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Big tappable 3D CSS dice (Ludo Club style).
 * The dice value comes from the parent; this component only animates toward it.
 */

interface Dice3DProps {
  value: number | null;
  /** Increments on every roll (human or bot) — triggers the spin animation. */
  rollSeq: number;
  canRoll: boolean;
  isBot: boolean;
  onRoll: () => void;
}

/** Cube rotation that shows each face front-and-center. */
const FACE_ROTATION: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: -90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: 90, y: 0 },
  6: { x: 0, y: 180 },
};

/** Which of the 9 grid slots hold a pip for each face value. */
export const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const FACE_TRANSFORMS: Record<number, string> = {
  1: 'rotateY(0deg)',
  2: 'rotateX(90deg)',
  3: 'rotateY(90deg)',
  4: 'rotateY(-90deg)',
  5: 'rotateX(-90deg)',
  6: 'rotateY(180deg)',
};

/** Gate duration — the dice animation runs for this long before
 *  the caller should trust the displayed value. Prevents leaking
 *  the result mid-spin. */
export const DICE_SETTLE_MS = 950;

function DiceFace({ value }: { value: number }) {
  const pips = PIP_MAP[value];
  return (
    <div className="d3-face" style={{ transform: `${FACE_TRANSFORMS[value]} translateZ(var(--d3-half))` }}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={pips.includes(i) ? 'd3-pip' : 'd3-pip d3-pip--off'} />
      ))}
    </div>
  );
}

/**
 * Small flat die badge shown next to an opponent's avatar while it's their
 * turn (Ludo Club style) — the big interactive Dice3D only appears in the
 * HUD during the LOCAL player's own turn.
 */
export function MiniDice({ value, rolling }: { value: number | null; rolling: boolean }) {
  const pips = value ? PIP_MAP[value] : [];
  return (
    <div className={`mini-dice ${rolling ? 'mini-dice--rolling' : ''}`}>
      {value ? (
        <div className="mini-dice-face">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={pips.includes(i) ? 'mini-dice-pip' : 'mini-dice-pip mini-dice-pip--off'} />
          ))}
        </div>
      ) : (
        <span className="mini-dice-icon">🎲</span>
      )}
    </div>
  );
}

export default function Dice3D({ value, rollSeq, canRoll, isBot, onRoll }: Dice3DProps) {
  const [rotation, setRotation] = useState({ x: -20, y: -25 });
  const [rolling, setRolling] = useState(false);
  const spinCount = useRef(0);
  const valueRef = useRef(value);
  valueRef.current = value;

  // Animate to the rolled value whenever a new roll happens.
  // Depends ONLY on rollSeq: diceValue resets to null on turn change, and that
  // must not cancel the settle timer (it would leave the dice locked "rolling").
  useEffect(() => {
    if (rollSeq === 0) return;
    const v = valueRef.current;
    if (v == null) return;
    spinCount.current += 1;
    const target = FACE_ROTATION[v];
    const extra = 360 * (spinCount.current * 2);
    setRotation({ x: target.x + extra, y: target.y + extra });
    setRolling(true);
    const timer = setTimeout(() => {
      setRolling(false);
    }, DICE_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [rollSeq]);

  const tappable = canRoll && !isBot && !rolling;

  const handleTap = () => {
    if (tappable) onRoll();
  };

  return (
    <div className="dice3d-area">
      {/* Use motion.div + role=button instead of motion.button with disabled.
       *  iOS Safari: disabled <button> still captures touch events through
       *  framer-motion's whileTap, creating ghost taps that appear responsive
       *  but never fire onClick. A plain div with role avoids this. */}
      <motion.div
        className={`dice3d ${tappable ? 'dice3d--ready' : ''}`}
        onClick={handleTap}
        whileTap={tappable ? { scale: 0.9 } : {}}
        role="button"
        aria-label="Roll dice"
        tabIndex={tappable ? 0 : -1}
      >
        <div
          className="d3-cube"
          style={{ transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)` }}
        >
          {[1, 2, 3, 4, 5, 6].map((f) => (
            <DiceFace key={f} value={f} />
          ))}
        </div>
        {tappable && <span className="dice3d-ring" />}
      </motion.div>

      <div className="dice3d-label-slot">
        <AnimatePresence mode="wait">
          {tappable && (
            <motion.span
              key="tap"
              className="dice3d-label"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
            >
              👆 Tap to roll
            </motion.span>
          )}
          {rolling && (
            <motion.span
              key="rolling"
              className="dice3d-label dice3d-label--muted"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              🎲 Rolling…
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

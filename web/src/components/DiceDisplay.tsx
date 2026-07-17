import { memo, useCallback } from 'react';
import { useGameStore } from '../store/gameStore';

// ── Dice face display ───────────────────────────────────────

const DICE_DOTS: Record<number, string> = {
  1: '\u2680',
  2: '\u2681',
  3: '\u2682',
  4: '\u2683',
  5: '\u2684',
  6: '\u2685',
};

const DICE_LABELS: Record<number, string> = {
  1: 'Uno',
  2: 'Dos',
  3: 'Tres',
  4: 'Cuatro',
  5: 'Cinco',
  6: 'Seis',
};

// ── Color mapping for dice border ────────────────────────────

const colorBorder: Record<string, string> = {
  red: 'from-red-600 to-red-400 shadow-red-500/40',
  celeste: 'from-sky-600 to-sky-400 shadow-sky-500/40',
  blue: 'from-blue-600 to-blue-400 shadow-blue-500/40',
  gold: 'from-yellow-600 to-yellow-400 shadow-yellow-500/40',
  purple: 'from-purple-600 to-purple-400 shadow-purple-500/40',
  green: 'from-green-600 to-green-400 shadow-green-500/40',
};

// ── Component ────────────────────────────────────────────────

function DiceDisplayInner() {
  const state = useGameStore((s) => s.state);
  const phase = useGameStore((s) => s.phase);
  const lastDiceValue = useGameStore((s) => s.lastDiceValue);
  const showDiceAnimation = useGameStore((s) => s.showDiceAnimation);
  const rollDiceAction = useGameStore((s) => s.rollDiceAction);
  const isProcessingMove = useGameStore((s) => s.isProcessingMove);

  const currentPlayer = state?.players[state.current_player_index];
  const color = currentPlayer?.color ?? 'blue';
  const isHuman = currentPlayer && !currentPlayer.is_bot;
  const canRoll = phase === 'rolling' && isHuman && !isProcessingMove && !showDiceAnimation;

  const displayValue = lastDiceValue ?? 0;

  const handleClick = useCallback(() => {
    if (canRoll) rollDiceAction();
  }, [canRoll, rollDiceAction]);

  return (
    <div className="flex flex-col items-center gap-2">
      {/* Dice button */}
      <button
        onClick={handleClick}
        disabled={!canRoll}
        className={`
          relative w-18 h-18 sm:w-20 sm:h-20 rounded-2xl
          flex items-center justify-center
          transition-all duration-200 select-none
          ${showDiceAnimation ? 'animate-dice-roll' : ''}
          ${canRoll
            ? `bg-gradient-to-br ${colorBorder[color] ?? ''} shadow-xl hover:shadow-2xl hover:scale-105 active:scale-90 cursor-pointer`
            : 'bg-slate-700 shadow-lg cursor-default'
          }
          ${!currentPlayer ? 'bg-slate-800 shadow-none' : ''}
        `}
        aria-label={canRoll ? `Lanzar dado — turno de ${currentPlayer?.name}` : `Dado: ${DICE_LABELS[displayValue] ?? 'ninguno'}`}
      >
        <span className={`text-4xl sm:text-5xl ${showDiceAnimation ? 'animate-dice-face' : ''}`}>
          {displayValue > 0 ? DICE_DOTS[displayValue] : '\U0001f3b2'}
        </span>
      </button>

      {/* Label */}
      {canRoll && (
        <span className="text-xs text-slate-400 animate-pulse">
          Toca para lanzar
        </span>
      )}

      {/* Last value text */}
      {!canRoll && lastDiceValue && (
        <span className="text-xs text-slate-500">
          {DICE_LABELS[lastDiceValue]}
        </span>
      )}

      {/* Turn info */}
      {currentPlayer && (
        <span className={`text-xs font-medium ${
          color === 'red' ? 'text-red-400' :
          color === 'blue' ? 'text-blue-400' :
          color === 'gold' ? 'text-yellow-400' :
          color === 'green' ? 'text-green-400' :
          color === 'purple' ? 'text-purple-400' :
          color === 'celeste' ? 'text-sky-400' :
          'text-slate-400'
        }`}>
          {currentPlayer.is_bot ? `\U0001f916 ${currentPlayer.name}` : currentPlayer.name}
        </span>
      )}
    </div>
  );
}

export default memo(DiceDisplayInner);

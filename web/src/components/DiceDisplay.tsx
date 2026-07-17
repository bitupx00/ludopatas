import { useGameStore } from '../store/gameStore';
import Dice3D from './Dice3D';

export default function DiceDisplay() {
  const diceValue = useGameStore(s => s.diceValue);
  const phase = useGameStore(s => s.phase);
  const rollSeq = useGameStore(s => s.rollSeq);
  const roll = useGameStore(s => s.roll);
  const state = useGameStore(s => s.state);
  const current = state?.players[state.current_player_index];
  const canRoll = phase === 'rolling' && current?.is_bot === false;

  return (
    <div className="flex flex-col items-center gap-2">
      <Dice3D
        value={diceValue ?? 1}
        rollSeq={rollSeq}
        canRoll={canRoll}
        isBot={current?.is_bot ?? false}
        onRoll={roll}
      />
    </div>
  );
}

import { useUIStore } from '../store/uiStore'
import type { BotDifficulty } from '../store/uiStore'

const BOT_DIFFICULTIES: BotDifficulty[] = ['easy', 'medium', 'hard', 'expert']

const DIFFICULTY_LABELS: Record<BotDifficulty, string> = {
  easy: '🟢 Fácil',
  medium: '🟡 Normal',
  hard: '🟠 Difícil',
  expert: '🔴 Experto',
}

export default function LobbyScreen() {
  const {
    gameMode,
    playerSlots,
    toggleBot,
    setBotDifficulty,
    setSlotName,
    setScreen,
  } = useUIStore()

  const handleStart = () => {
    setScreen('game')
  }

  return (
    <div className="flex flex-col items-center min-h-screen py-8 px-4 gap-6" style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom, 0px))' }}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-3xl font-bold text-slate-100">Sala de Espera</h2>
        <p className="text-slate-400 mt-1">
          {gameMode === 'local'
            ? 'Partida Local'
            : gameMode === 'teams'
              ? 'Equipos 2v2'
              : 'En línea'}
        </p>
      </div>

      {/* Player Slots */}
      <div className="w-full max-w-lg space-y-3">
        {playerSlots.map((slot) => (
          <div
            key={slot.id}
            className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 border border-slate-700"
          >
            {/* Player number badge */}
            <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
              {slot.id + 1}
            </div>

            {/* Name input */}
            <input
              type="text"
              value={slot.name}
              onChange={(e) => setSlotName(slot.id, e.target.value)}
              disabled={slot.isBot}
              maxLength={20}
              className={`flex-1 px-3 py-2 rounded bg-slate-900 border border-slate-600 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                slot.isBot ? 'text-slate-500 cursor-not-allowed' : 'text-slate-100'
              }`}
            />

            {/* Bot toggle */}
            <button
              onClick={() => toggleBot(slot.id)}
              disabled={slot.id === 0 && gameMode !== 'online'}
              className={`px-3 py-2 rounded text-sm font-medium transition ${
                slot.isBot
                  ? 'bg-amber-600/20 text-amber-400 border border-amber-600/40'
                  : 'bg-green-600/20 text-green-400 border border-green-600/40'
              }`}
            >
              {slot.isBot ? '🤖 Bot' : '👤 Humano'}
            </button>

            {/* Bot difficulty */}
            {slot.isBot && (
              <select
                value={slot.botDifficulty ?? 'medium'}
                onChange={(e) => setBotDifficulty(slot.id, e.target.value as BotDifficulty)}
                className="px-2 py-2 rounded bg-slate-900 border border-slate-600 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {BOT_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_LABELS[d]}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-4 mt-4">
        <button
          onClick={() => setScreen('home')}
          className="px-6 py-3 rounded-lg border border-slate-600 text-slate-300 hover:bg-slate-700 transition font-medium"
        >
          ← Volver
        </button>
        <button
          onClick={handleStart}
          className="px-8 py-3 rounded-lg bg-gradient-to-r from-green-600 to-emerald-500 text-white font-bold text-lg hover:from-green-500 hover:to-emerald-400 transition-all shadow-lg shadow-green-500/25 active:scale-95"
        >
          ¡Comenzar! 🎲
        </button>
      </div>
    </div>
  )
}

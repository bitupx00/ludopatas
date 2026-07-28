import { useUIStore } from '../store/uiStore'
import type { GameMode } from '../store/uiStore'

const PLAYER_COUNTS = [2, 3, 4, 5, 6] as const

const GAME_MODES: { mode: GameMode; label: string; description: string }[] = [
  { mode: 'local', label: 'Partida Local', description: '2-6 jugadores en la misma pantalla' },
  { mode: 'teams', label: 'Equipos 2v2', description: 'Dos equipos de dos jugadores' },
  { mode: 'online', label: 'En línea', description: 'Jugar contra otros jugadores por red' },
]

export default function HomeScreen() {
  const {
    playerName,
    setPlayerName,
    gameMode,
    setGameMode,
    playerCount,
    setPlayerCount,
    setScreen,
    initPlayerSlots,
  } = useUIStore()

  const handlePlay = () => {
    initPlayerSlots()
    setScreen('lobby')
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-8 px-4" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      {/* Logo / Title */}
      <div className="text-center">
        <h1 className="text-6xl font-bold bg-gradient-to-r from-yellow-400 via-red-500 to-purple-500 bg-clip-text text-transparent">
          🎲 Ludopatas
        </h1>
        <p className="text-slate-400 mt-2 text-lg">El juego de mesa multijugador</p>
      </div>

      {/* Player Name */}
      <div className="w-full max-w-sm">
        <label className="block text-sm text-slate-400 mb-1">Tu nombre</label>
        <input
          type="text"
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          placeholder="Jugador 1"
          maxLength={20}
          className="w-full px-4 py-3 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition"
        />
      </div>

      {/* Game Mode Selection */}
      <div className="w-full max-w-md">
        <label className="block text-sm text-slate-400 mb-2">Modo de juego</label>
        <div className="grid gap-2">
          {GAME_MODES.map(({ mode, label, description }) => (
            <button
              key={mode}
              onClick={() => setGameMode(mode)}
              className={`text-left px-4 py-3 rounded-lg border transition ${
                gameMode === mode
                  ? 'border-purple-500 bg-purple-500/20 text-purple-200'
                  : 'border-slate-600 bg-slate-800 text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="font-semibold">{label}</div>
              <div className="text-sm text-slate-400">{description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Player Count (local mode only) */}
      {gameMode === 'local' && (
        <div className="w-full max-w-sm">
          <label className="block text-sm text-slate-400 mb-2">Cantidad de jugadores</label>
          <div className="flex gap-2 justify-center">
            {PLAYER_COUNTS.map((n) => (
              <button
                key={n}
                onClick={() => setPlayerCount(n)}
                className={`w-12 h-12 rounded-lg font-bold text-lg transition flex items-center justify-center ${
                  playerCount === n
                    ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/30'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {n === 6 ? '⬡' : n}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Play Button */}
      <button
        onClick={handlePlay}
        className="mt-4 px-8 py-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white font-bold text-xl hover:from-purple-500 hover:to-pink-400 transition-all shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 active:scale-95"
      >
        ¡Jugar! 🎮
      </button>
    </div>
  )
}

import { useUIStore } from '../store/uiStore'

export default function GameShell() {
  const { setScreen } = useUIStore()

  return (
    <div className="relative flex flex-col min-h-screen">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700">
        <button
          onClick={() => setScreen('home')}
          className="px-3 py-1 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition"
        >
          ← Salir
        </button>
        <span className="text-lg font-bold text-slate-200">🎲 Ludopatas</span>
        <div className="flex gap-2">
          <button className="px-3 py-1 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition">
            🔊
          </button>
        </div>
      </div>

      {/* Main game area */}
      <div className="flex-1 relative">
        {/* Phaser canvas will mount here */}
        <div className="flex items-center justify-center h-full">
          <div className="text-center text-slate-500">
            <div className="text-6xl mb-4">🎲</div>
            <p className="text-xl font-medium">Phaser board will render here</p>
            <p className="text-sm mt-2">El tablero del juego se renderizará en esta área</p>
          </div>
        </div>

        {/* Overlay: Player panel (left) */}
        <div className="absolute left-0 top-0 bottom-0 w-48 bg-slate-800/80 backdrop-blur border-r border-slate-700 p-3">
          <h3 className="text-sm font-semibold text-slate-400 mb-2">Jugadores</h3>
          {/* Player list will go here */}
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-2 px-2 py-1 rounded bg-slate-700/50">
                <div className="w-4 h-4 rounded-full bg-purple-500" />
                <span className="text-sm text-slate-300">Jugador {i}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Overlay: Chat (right) */}
        <div className="absolute right-0 top-0 bottom-0 w-56 bg-slate-800/80 backdrop-blur border-l border-slate-700 p-3 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-400 mb-2">Chat</h3>
          <div className="flex-1 overflow-y-auto space-y-1">
            <p className="text-xs text-slate-500 italic">El chat aparecerá aquí</p>
          </div>
          <input
            type="text"
            placeholder="Escribe un mensaje..."
            className="mt-2 px-2 py-1 rounded bg-slate-700 border border-slate-600 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
          />
        </div>

        {/* Overlay: Dice (bottom center) */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4">
          <button className="w-16 h-16 rounded-xl bg-gradient-to-br from-purple-600 to-pink-500 text-3xl flex items-center justify-center shadow-lg shadow-purple-500/30 hover:shadow-purple-500/50 transition active:scale-90">
            🎲
          </button>
        </div>

        {/* Overlay: Timer (top center) */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-slate-800/90 border border-slate-600">
          <span className="text-sm font-mono text-slate-300">⏱ 00:00</span>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState, useCallback, Component } from 'react'
import { useUIStore } from '../store/uiStore'
import { useGameStore } from '../store/gameStore'
import PlayerPanel from './PlayerPanel'
import DiceDisplay from './DiceDisplay'
import GameChat from './GameChat'

// ── Error boundary ───────────────────────────────────────────

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

class GameErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
          <span className="text-5xl">\u26a0\ufe0f</span>
          <h2 className="text-xl font-bold text-red-400">Error en el juego</h2>
          <p className="text-sm text-slate-400 max-w-md">{this.state.error?.message}</p>
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null })
              window.location.reload()
            }}
            className="px-4 py-2 rounded-lg bg-purple-600 text-white text-sm font-medium hover:bg-purple-500 transition"
          >
            Recargar
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

// ── Phaser mount helper ─────────────────────────────────────

type PhaserGame = { destroy: () => void }

function usePhaserGame(containerRef: React.RefObject<HTMLDivElement | null>) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const gameRef = useRef<PhaserGame | null>(null)

  useEffect(() => {
    let cancelled = false

    async function mount() {
      try {
        const Phaser = await import('phaser')
        if (cancelled || !containerRef.current) return

        // Dynamic import via variable to prevent Vite/rollup from resolving at build time
        const gameConfigModule = '../scenes/gameConfig'
        const { default: createGameConfig } = await import(/* @vite-ignore */ gameConfigModule)
        if (cancelled || !containerRef.current) return

        const config = createGameConfig()
        const game = new Phaser.Game({
          ...config,
          parent: containerRef.current,
        })

        gameRef.current = game as unknown as PhaserGame
        setLoading(false)
      } catch (err) {
        if (!cancelled) {
          console.warn('Phaser not yet available \u2014 using placeholder board:', err)
          setLoading(false)
          setError('Phaser board loading...')
        }
      }
    }

    mount()

    return () => {
      cancelled = true
      if (gameRef.current) {
        gameRef.current.destroy()
        gameRef.current = null
      }
    }
  }, [containerRef])

  return { loading, error }
}

// ── Game Shell ───────────────────────────────────────────────

function GameShellInner() {
  const { setScreen } = useUIStore()
  const gameState = useGameStore((s) => s.state)
  const phase = useGameStore((s) => s.phase)
  const startLocalGame = useGameStore((s) => s.startLocalGame)
  const phaserContainerRef = useRef<HTMLDivElement>(null)
  const { loading: phaserLoading, error: phaserError } = usePhaserGame(phaserContainerRef)

  // Start a default local game on mount (4 players)
  useEffect(() => {
    if (!gameState) {
      startLocalGame(4, 'Jugador 1', [
        { name: 'Bot Rojo', difficulty: 'medium' },
        { name: 'Bot Dorado', difficulty: 'medium' },
        { name: 'Bot Verde', difficulty: 'medium' },
      ])
    }
  }, [gameState, startLocalGame])

  const handleExit = useCallback(() => {
    setScreen('home')
  }, [setScreen])

  const isGameOver = phase === 'finished'

  const winnerName = gameState?.winner
    ? gameState.players.find((p) => p.color === gameState.winner)?.name ?? '?'
    : null

  return (
    <div className="relative flex flex-col min-h-screen bg-slate-900">
      {/* ── Top bar ── */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700">
        <button
          onClick={handleExit}
          className="px-3 py-1 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition"
        >
          \u2190 Salir
        </button>
        <span className="text-lg font-bold text-slate-200">\U0001f3b2 Ludopatas</span>
        <div className="flex gap-2">
          <button className="px-3 py-1 rounded text-sm text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition">
            \U0001f50a
          </button>
        </div>
      </div>

      {/* ── Main game area ── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Player panel (left sidebar) */}
        <div className="hidden sm:flex flex-col w-48 bg-slate-800/80 backdrop-blur border-r border-slate-700 p-3">
          <PlayerPanel />
        </div>

        {/* Center: Phaser board + dice */}
        <div className="flex-1 flex flex-col items-center justify-center relative">
          {/* Phaser container */}
          <div
            ref={phaserContainerRef}
            className="w-full h-full flex items-center justify-center"
          />

          {/* Phaser loading overlay */}
          {phaserLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80">
              <div className="text-6xl mb-4 animate-bounce">\U0001f3b2</div>
              <p className="text-lg font-medium text-slate-400">Cargando tablero...</p>
            </div>
          )}

          {/* Phaser fallback placeholder */}
          {phaserError && !phaserLoading && (
            <div className="flex flex-col items-center justify-center">
              <div className="text-6xl mb-4">\U0001f3b2</div>
              <p className="text-xl font-medium text-slate-500">Tablero del juego</p>
              <p className="text-sm mt-2 text-slate-600">{phaserError}</p>
            </div>
          )}

          {/* Dice overlay (bottom center) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
            <DiceDisplay />
          </div>

          {/* Timer overlay (top center) */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-slate-800/90 border border-slate-600">
            <span className="text-sm font-mono text-slate-300">\u23f1 00:00</span>
          </div>

          {/* Game over overlay */}
          {isGameOver && gameState && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
              <div className="text-center p-8 rounded-2xl bg-slate-800 border border-slate-600 shadow-2xl">
                <div className="text-6xl mb-4">\U0001f3c6</div>
                <h2 className="text-2xl font-bold text-yellow-400 mb-2">\u00a1Juego terminado!</h2>
                <p className="text-slate-300 mb-4">
                  {winnerName} gana la partida
                </p>
                <button
                  onClick={handleExit}
                  className="px-6 py-2 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-500 transition"
                >
                  Volver al inicio
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Chat panel (right sidebar) */}
        <div className="hidden sm:flex w-64 bg-slate-800/80 backdrop-blur border-l border-slate-700">
          <GameChat />
        </div>
      </div>

      {/* Mobile: compact player bar + chat toggle */}
      <div className="sm:hidden">
        {/* Compact player bar */}
        <div className="flex overflow-x-auto gap-2 px-3 py-2 bg-slate-800 border-t border-slate-700">
          <PlayerPanel />
        </div>
        {/* Mobile chat */}
        <GameChat />
      </div>
    </div>
  )
}

// ── Exported component with error boundary ───────────────────

export default function GameShell() {
  return (
    <GameErrorBoundary>
      <GameShellInner />
    </GameErrorBoundary>
  )
}

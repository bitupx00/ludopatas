import HomeScreen from './components/HomeScreen'
import LobbyScreen from './components/LobbyScreen'
import GameShell from './components/GameShell'
import { useUIStore } from './store/uiStore'

export default function App() {
  const screen = useUIStore((s) => s.screen)

  switch (screen) {
    case 'lobby':
      return <LobbyScreen />
    case 'game':
      return <GameShell />
    case 'ranking':
      return (
        <div className="flex items-center justify-center min-h-screen">
          <p className="text-slate-400">Rankings — próximamente</p>
        </div>
      )
    case 'home':
    default:
      return <HomeScreen />
  }
}

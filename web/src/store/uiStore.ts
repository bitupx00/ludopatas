import { create } from 'zustand'

export type Screen = 'home' | 'lobby' | 'game' | 'ranking'
export type GameMode = 'local' | 'teams' | 'online'

export type DiceSkin = 'classic' | 'neon' | 'gold' | 'pixel'
export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'expert'

interface PlayerSlot {
  id: number
  name: string
  isBot: boolean
  botDifficulty?: BotDifficulty
}

interface UIState {
  // Navigation
  screen: Screen
  setScreen: (screen: Screen) => void

  // Game settings
  gameMode: GameMode
  setGameMode: (mode: GameMode) => void

  playerCount: number
  setPlayerCount: (count: number) => void

  playerName: string
  setPlayerName: (name: string) => void

  // Player slots for lobby
  playerSlots: PlayerSlot[]
  initPlayerSlots: () => void
  toggleBot: (slotId: number) => void
  setBotDifficulty: (slotId: number, difficulty: BotDifficulty) => void
  setSlotName: (slotId: number, name: string) => void

  // Preferences
  lang: 'es' | 'en'
  setLang: (lang: 'es' | 'en') => void

  soundEnabled: boolean
  toggleSound: () => void

  selectedDiceSkin: DiceSkin
  setDiceSkin: (skin: DiceSkin) => void
}

const loadName = (): string => {
  try {
    return localStorage.getItem('ludopatas-player-name') ?? ''
  } catch {
    return ''
  }
}

const saveName = (name: string): void => {
  try {
    localStorage.setItem('ludopatas-player-name', name)
  } catch {
    // localStorage not available
  }
}

export const useUIStore = create<UIState>((set, get) => ({
  // Navigation
  screen: 'home',
  setScreen: (screen) => set({ screen }),

  // Game settings
  gameMode: 'local',
  setGameMode: (gameMode) => set({ gameMode }),

  playerCount: 4,
  setPlayerCount: (playerCount) => set({ playerCount }),

  playerName: loadName(),
  setPlayerName: (name) => {
    saveName(name)
    set({ playerName: name })
  },

  // Player slots
  playerSlots: [],
  initPlayerSlots: () => {
    const { playerCount, playerName } = get()
    const slots: PlayerSlot[] = Array.from({ length: playerCount }, (_, i) => ({
      id: i,
      name: i === 0 ? playerName || 'Jugador 1' : `Bot ${i}`,
      isBot: i > 0,
      botDifficulty: i > 0 ? 'medium' : undefined,
    }))
    set({ playerSlots: slots })
  },
  toggleBot: (slotId) =>
    set((state) => ({
      playerSlots: state.playerSlots.map((s) =>
        s.id === slotId
          ? { ...s, isBot: !s.isBot, botDifficulty: !s.isBot ? 'medium' : undefined }
          : s,
      ),
    })),
  setBotDifficulty: (slotId, difficulty) =>
    set((state) => ({
      playerSlots: state.playerSlots.map((s) =>
        s.id === slotId ? { ...s, botDifficulty: difficulty } : s,
      ),
    })),
  setSlotName: (slotId, name) =>
    set((state) => ({
      playerSlots: state.playerSlots.map((s) =>
        s.id === slotId ? { ...s, name } : s,
      ),
    })),

  // Preferences
  lang: 'es',
  setLang: (lang) => set({ lang }),

  soundEnabled: true,
  toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),

  selectedDiceSkin: 'classic',
  setDiceSkin: (selectedDiceSkin) => set({ selectedDiceSkin }),
}))

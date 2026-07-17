/**
 * Ludopatas v2 — Game Store (Zustand)
 * Complete playable game state machine, based on v1 ludo-party pattern.
 */
import { create } from 'zustand';
import type { GameState, GameColor, BoardTopology, Player } from '../engine/types';
import {
  rollDice, calculateNewPosition,
  getMovablePieces, findCapturedPieces, checkWin,
  isBonusRoll, createInitialState,
  advanceTurn as engineAdvanceTurn,
} from '../engine';
import { generateBoardTopology } from '../engine';
import type { Difficulty } from '../engine/ai';
import { chooseMove } from '../engine/ai';

/* ───────── Types ───────── */

interface GameMessage {
  id: string;
  playerId: string;
  text: string;
  timestamp: number;
  kind: 'system' | 'chat';
}

interface GameStore {
  // Core state
  state: GameState | null;
  topology: BoardTopology | null;
  phase: 'lobby' | 'rolling' | 'moving' | 'finished';
  diceValue: number | null;
  winner: GameColor | null;
  rollSeq: number;
  consecutiveSixes: number;
  turnCount: number;
  messages: GameMessage[];

  // Helpers for UI
  currentPlayer: () => Player | undefined;
  movablePieceIndices: () => number[];

  // Actions
  startLocalGame: (playerNames: string[], bots: boolean[], difficulties?: Difficulty[]) => void;
  roll: () => void;
  selectPiece: (pieceIndex: number) => void;
  goHome: () => void;
  playAgain: () => void;
  addMessage: (text: string) => void;
}

/* ───────── Helpers ───────── */

let autoMoveTimeout: ReturnType<typeof setTimeout> | null = null;
let botTurnTimeout: ReturnType<typeof setTimeout> | null = null;

function clearTimers() {
  if (autoMoveTimeout) { clearTimeout(autoMoveTimeout); autoMoveTimeout = null; }
  if (botTurnTimeout) { clearTimeout(botTurnTimeout); botTurnTimeout = null; }
}

let msgId = 0;
function createId() { return `msg_${++msgId}_${Date.now()}`; }

const MAX_MESSAGES = 80;
function pushMessage(existing: GameMessage[], msg: GameMessage): GameMessage[] {
  const next = [...existing, msg];
  return next.length > MAX_MESSAGES ? next.slice(-MAX_MESSAGES) : next;
}

const NO_MOVE_MSGS = [
  'Sin movimientos posibles 😅',
  'No hay fichas que mover 🚫',
  'Turno perdido...',
  'Nada que hacer esta vez',
];

const WIN_MSGS = [
  '🏆 ¡Ganaste la partida!',
  '🎉 ¡Campeón absoluto!',
  '👑 ¡Rey del Ludo!',
];

const CAPTURE_MSGS = [
  '💥 ¡Captura!',
  '⚡ ¡Eliminación!',
  '🔥 ¡Fuera de aquí!',
];

const BONUS_MSGS = [
  '🎲 ¡Turno extra por captura!',
  '⭐ ¡Tirada bonus!',
];

/* ───────── Store ───────── */

export const useGameStore = create<GameStore>((set, get) => ({
  state: null,
  topology: null,
  phase: 'lobby',
  diceValue: null,
  winner: null,
  rollSeq: 0,
  consecutiveSixes: 0,
  turnCount: 1,
  messages: [],

  currentPlayer: () => {
    const { state } = get();
    if (!state) return undefined;
    return state.players[state.current_player_index];
  },

  movablePieceIndices: () => {
    const { state, diceValue, phase } = get();
    if (!state || !diceValue || phase !== 'moving') return [];
    const { topology } = get();
    if (!topology) return [];
    return getMovablePieces(state, diceValue, topology);
  },

  startLocalGame: (playerNames: string[], bots: boolean[], difficulties?: Difficulty[]) => {
    clearTimers();
    const playerCount = playerNames.length;
    const topo = generateBoardTopology(playerCount);
    const state = createInitialState(playerCount, playerNames, bots);

    set({
      state,
      topology: topo,
      phase: 'rolling',
      diceValue: null,
      winner: null,
      rollSeq: 0,
      consecutiveSixes: 0,
      turnCount: 1,
      messages: [{
        id: createId(),
        playerId: 'system',
        text: '🎲 ¡¡¡EL JUEGO COMIENZA!!! 🔥',
        timestamp: Date.now(),
        kind: 'system',
      }],
    });

    // If first player is bot, schedule bot turn
    if (state.players[state.current_player_index]?.is_bot) {
      scheduleBotTurn(set, get, difficulties);
    }
  },

  roll: () => {
    const { phase, state } = get();
    if (phase !== 'rolling' || !state) return;

    const current = state.players[state.current_player_index];
    if (!current || current.is_bot) return;

    doRoll(set, get);
  },

  selectPiece: (pieceIndex: number) => {
    const { phase, diceValue, state } = get();
    if (phase !== 'moving' || diceValue === null || !state) return;

    const current = state.players[state.current_player_index];
    if (!current || current.is_bot) return;

    executeMove(set, get, pieceIndex);
  },

  goHome: () => {
    clearTimers();
    set({
      state: null,
      topology: null,
      phase: 'lobby',
      diceValue: null,
      winner: null,
      rollSeq: 0,
      consecutiveSixes: 0,
      turnCount: 1,
      messages: [],
    });
  },

  playAgain: () => {
    const { state } = get();
    if (!state) { get().goHome(); return; }

    // Reset all pieces to home
    const freshState: GameState = {
      ...state,
      phase: 'lobby' as any,
      dice_value: null,
      winner: null,
      consecutive_sixes: 0,
      turn_count: 1,
      current_player_index: 0,
      players: state.players.map(p => ({
        ...p,
        pieces: p.pieces.map(piece => ({
          ...piece,
          position: -1,
          is_safe: false,
          captured_count: 0,
        })),
      })),
    };

    // Start immediately with same players
    const topo = get().topology;
    if (!topo) return;

    // Re-init state properly
    const names = freshState.players.map(p => p.name);
    const botFlags = freshState.players.map(p => p.is_bot);
    const newState = createInitialState(freshState.players.length, names, botFlags);

    clearTimers();
    set({
      state: newState,
      phase: 'rolling',
      diceValue: null,
      winner: null,
      rollSeq: 0,
      consecutiveSixes: 0,
      turnCount: 1,
      messages: [{
        id: createId(),
        playerId: 'system',
        text: '🔄 ¡REVANCHA! 🔥',
        timestamp: Date.now(),
        kind: 'system',
      }],
    });

    if (newState.players[newState.current_player_index]?.is_bot) {
      scheduleBotTurn(set, get);
    }
  },

  addMessage: (text: string) => {
    const { messages, state } = get();
    const current = state?.players[state.current_player_index];
    set({
      messages: pushMessage(messages, {
        id: createId(),
        playerId: current?.id ?? 'system',
        text,
        timestamp: Date.now(),
        kind: 'chat',
      }),
    });
  },
}));

/* ───────── Internal: doRoll ───────── */

function doRoll(
  set: (partial: Partial<GameStore> | ((s: GameStore) => Partial<GameStore>)) => void,
  get: () => GameStore,
) {
  const { state } = get();
  if (!state) return;

  const value = rollDice();
  const isThirdSix = isBonusRoll(value) && get().consecutiveSixes >= 2;

  set({
    diceValue: value,
    phase: 'moving',
    rollSeq: get().rollSeq + 1,
    messages: pushMessage(get().messages, {
      id: createId(),
      playerId: state.players[state.current_player_index].id,
      text: `🎲 Salió un ${value}`,
      timestamp: Date.now(),
      kind: 'system',
    }),
  });

  if (isThirdSix) {
    // Third consecutive six — turn cancelled
    set({
      messages: pushMessage(get().messages, {
        id: createId(),
        playerId: 'system',
        text: '❌ ¡Tres seis seguidos! Turno perdido',
        timestamp: Date.now(),
        kind: 'system',
      }),
    });
    setTimeout(() => {
      const s = get();
      if (!s.state || s.phase !== 'moving') return;
      engineAdvanceTurn(s.state);
      set({
        state: { ...s.state },
        phase: 'rolling',
        diceValue: null,
        consecutiveSixes: 0,
        turnCount: s.turnCount + 1,
      });
      scheduleBotTurn(set, get);
    }, 1600);
    return;
  }

  // Check movable pieces
  const movable = getMovablePieces({ ...get().state!, dice_value: value }, value, get().topology!);

  if (movable.length === 0) {
    // No valid moves
    set({
      messages: pushMessage(get().messages, {
        id: createId(),
        playerId: 'system',
        text: NO_MOVE_MSGS[Math.floor(Math.random() * NO_MOVE_MSGS.length)],
        timestamp: Date.now(),
        kind: 'system',
      }),
    });
    setTimeout(() => {
      const s = get();
      if (!s.state || s.phase !== 'moving') return;
      engineAdvanceTurn(s.state);
      set({
        state: { ...s.state },
        phase: 'rolling',
        diceValue: null,
        consecutiveSixes: 0,
        turnCount: s.turnCount + 1,
      });
      scheduleBotTurn(set, get);
    }, 1500);
  } else if (movable.length === 1) {
    // Auto-select only movable piece
    if (autoMoveTimeout) clearTimeout(autoMoveTimeout);
    autoMoveTimeout = setTimeout(() => {
      const s = get();
      if (s.phase !== 'moving') return;
      executeMove(set, get, movable[0]);
    }, 1400);
  }
}

/* ───────── Internal: executeMove ───────── */

function executeMove(
  set: (partial: Partial<GameStore> | ((s: GameStore) => Partial<GameStore>)) => void,
  get: () => GameStore,
  pieceIndex: number,
) {
  const { state, diceValue, topology } = get();
  if (!state || !diceValue || !topology) return;

  const current = state.players[state.current_player_index];
  const colorIdx = state.current_player_index;
  const piece = current.pieces[pieceIndex];

  // Calculate new position
  const newPos = calculateNewPosition(piece.position, diceValue, colorIdx, topology);
  if (newPos === -2) return; // illegal

  // Apply the move
  piece.position = newPos;

  // Check captures
  const captured = findCapturedPieces(state, colorIdx, newPos, topology);
  for (const cap of captured) {
    const victimPiece = state.players[cap.playerIdx].pieces[cap.pieceIdx];
    victimPiece.position = -1;
    victimPiece.captured_count += 1;
  }

  const gotCapture = captured.length > 0;

  // Check win
  const won = checkWin(state, colorIdx, topology);
  if (won) {
    set({
      state: { ...state },
      phase: 'finished',
      winner: current.color,
      messages: pushMessage(get().messages, {
        id: createId(),
        playerId: current.id,
        text: WIN_MSGS[Math.floor(Math.random() * WIN_MSGS.length)],
        timestamp: Date.now(),
        kind: 'system',
      }),
    });
    clearTimers();
    return;
  }

  // Add capture message
  if (gotCapture) {
    set({
      state: { ...state },
      messages: pushMessage(get().messages, {
        id: createId(),
        playerId: current.id,
        text: CAPTURE_MSGS[Math.floor(Math.random() * CAPTURE_MSGS.length)],
        timestamp: Date.now(),
        kind: 'system',
      }),
    });
  }

  // Bonus roll on capture or 6
  const bonusRoll = isBonusRoll(diceValue) || gotCapture;

  // Advance turn
  const newConsSixes = isBonusRoll(diceValue)
    ? get().consecutiveSixes + 1
    : 0;

  if (bonusRoll) {
    // Same player rolls again
    set({
      state: { ...state },
      phase: 'rolling',
      diceValue: null,
      consecutiveSixes: newConsSixes,
      messages: gotCapture
        ? pushMessage(get().messages, {
            id: createId(),
            playerId: current.id,
            text: BONUS_MSGS[Math.floor(Math.random() * BONUS_MSGS.length)],
            timestamp: Date.now(),
            kind: 'system',
          })
        : get().messages,
    });
    scheduleBotTurn(set, get);
  } else {
    engineAdvanceTurn(state);
    set({
      state: { ...state },
      phase: 'rolling',
      diceValue: null,
      consecutiveSixes: 0,
      turnCount: get().turnCount + 1,
    });
    scheduleBotTurn(set, get);
  }
}

/* ───────── Internal: scheduleBotTurn ───────── */

function scheduleBotTurn(
  set: (partial: Partial<GameStore> | ((s: GameStore) => Partial<GameStore>)) => void,
  get: () => GameStore,
  difficulties?: Difficulty[],
) {
  if (botTurnTimeout) clearTimeout(botTurnTimeout);

  botTurnTimeout = setTimeout(() => {
    const { state, topology } = get();
    if (!state || !topology || state.phase === 'finished') return;

    const current = state.players[state.current_player_index];
    if (!current?.is_bot) return;

    const colorIdx = state.current_player_index;
    const value = rollDice();
    const isThirdSix = isBonusRoll(value) && get().consecutiveSixes >= 2;

    set({
      diceValue: value,
      phase: 'moving',
      rollSeq: get().rollSeq + 1,
      messages: pushMessage(get().messages, {
        id: createId(),
        playerId: current.id,
        text: `🎲 ${current.name} sacó un ${value}`,
        timestamp: Date.now(),
        kind: 'system',
      }),
    });

    if (isThirdSix) {
      setTimeout(() => {
        const s = get();
        if (!s.state || s.phase !== 'moving') return;
        engineAdvanceTurn(s.state);
        set({
          state: { ...s.state },
          phase: 'rolling',
          diceValue: null,
          consecutiveSixes: 0,
          turnCount: s.turnCount + 1,
        });
        scheduleBotTurn(set, get);
      }, 1600);
      return;
    }

    const movable = getMovablePieces({ ...get().state!, dice_value: value }, value, get().topology!);

    if (movable.length === 0) {
      setTimeout(() => {
        const s = get();
        if (!s.state || s.phase !== 'moving') return;
        engineAdvanceTurn(s.state);
        set({
          state: { ...s.state },
          phase: 'rolling',
          diceValue: null,
          consecutiveSixes: 0,
          turnCount: s.turnCount + 1,
        });
        scheduleBotTurn(set, get);
      }, 1200);
    } else {
      const diff = difficulties?.[colorIdx] ?? 'medium';
      const chosen = chooseMove({ ...get().state!, dice_value: value }, value, colorIdx, diff, topology);
      if (chosen !== null) {
        setTimeout(() => {
          executeMove(set, get, chosen);
        }, 1250);
      }
    }
  }, 1100 + Math.random() * 700);
}

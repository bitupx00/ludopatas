/**
 * Game Store — Zustand store bridging the TypeScript engine to the React UI.
 *
 * Owns the authoritative game state, drives turn flow, and provides
 * selectors / actions for every UI interaction.
 */
import { create } from 'zustand';
import type { GameState, GamePhase, BoardTopology } from '../engine/types';
import {
  generateBoardTopology,
  getMovablePieces,
  shouldForfeitTurn,
  createInitialState,
  advanceTurn,
  startGame,
  processTurn,
} from '../engine';
import type { Difficulty } from '../engine/ai';
import { chooseMove } from '../engine/ai';

// ── Types ────────────────────────────────────────────────────

export interface GameMessage {
  id: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
  playerId?: number;
  reaction?: string;
}

interface GameStore {
  // ── Game state ──
  state: GameState | null;
  topology: BoardTopology | null;
  phase: GamePhase;

  // ── UI state ──
  selectedPieceIndex: number | null;
  movablePieces: number[];
  lastDiceValue: number | null;
  isProcessingMove: boolean;
  showDiceAnimation: boolean;

  // ── Bot config (carried for processBotTurn) ──
  botConfigs: Array<{ name: string; difficulty: Difficulty }>;

  // ── Messages ──
  messages: GameMessage[];

  // ── Actions ──
  startLocalGame: (
    playerCount: number,
    playerName: string,
    bots: Array<{ name: string; difficulty: Difficulty }>,
  ) => void;
  rollDiceAction: () => void;
  selectPiece: (pieceIndex: number) => void;
  processBotTurn: () => Promise<void>;
  addMessage: (text: string, isSystem?: boolean, playerId?: number) => void;
  addReaction: (messageId: string, emoji: string) => void;
}

// ── Helpers ─────────────────────────────────────────────────

let msgCounter = 0;
function uid(): string {
  return `msg-${Date.now()}-${++msgCounter}`;
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ── Store ────────────────────────────────────────────────────

export const useGameStore = create<GameStore>((set, get) => ({
  // ── Initial state ──
  state: null,
  topology: null,
  phase: 'lobby',

  selectedPieceIndex: null,
  movablePieces: [],
  lastDiceValue: null,
  isProcessingMove: false,
  showDiceAnimation: false,

  botConfigs: [],

  messages: [],

  // ── Actions ─────────────────────────────────────────────────

  startLocalGame(playerCount, playerName, bots) {
    const names = [playerName, ...bots.map((b) => b.name)];
    const isBotList = [false, ...bots.map(() => true)];

    const gameState = createInitialState(playerCount, names, isBotList);
    const topology = generateBoardTopology(playerCount);

    startGame(gameState);

    set({
      state: gameState,
      topology,
      phase: 'rolling',
      selectedPieceIndex: null,
      movablePieces: [],
      lastDiceValue: null,
      isProcessingMove: false,
      showDiceAnimation: false,
      botConfigs: bots,
      messages: [
        { id: uid(), text: `\U0001f3b2 \u00a1Juego iniciado! ${playerCount} jugadores.`, timestamp: Date.now(), isSystem: true },
        { id: uid(), text: `\u25b6 Turno de ${names[0]}`, timestamp: Date.now(), isSystem: true },
      ],
    });
  },

  rollDiceAction() {
    const { state, phase, isProcessingMove, showDiceAnimation } = get();
    if (!state || phase !== 'rolling' || isProcessingMove || showDiceAnimation) return;

    const currentPlayer = state.players[state.current_player_index];
    if (!currentPlayer) return;

    // Start dice animation
    set({ showDiceAnimation: true });

    setTimeout(() => {
      const { state: currentState, topology } = get();
      if (!currentState || !topology) return;

      // Check forfeit (3 consecutive sixes)
      if (shouldForfeitTurn(currentState.consecutive_sixes)) {
        get().addMessage(`\u274c \u00a1Tres seis seguidos! Turno perdido para ${currentPlayer.name}`, true);
        advanceTurn(currentState);
        set({
          showDiceAnimation: false,
          selectedPieceIndex: null,
          movablePieces: [],
        });
        // If next player is a bot, trigger it
        setTimeout(() => {
          const s = get().state;
          if (s && s.players[s.current_player_index]?.is_bot) {
            get().processBotTurn();
          }
        }, 800);
        return;
      }

      // Roll and process the turn
      const result = processTurn(currentState, topology, null);

      set({
        lastDiceValue: result.dice,
        showDiceAnimation: false,
        selectedPieceIndex: null,
        movablePieces: result.movablePieces,
      });

      get().addMessage(`${currentPlayer.name} sac\u00f3 un ${result.dice}`, true);

      if (result.forfeit) {
        get().addMessage(`\u274c \u00a1Tres seis seguidos! Turno perdido para ${currentPlayer.name}`, true);
        // Bot check after forfeit
        setTimeout(() => {
          const s = get().state;
          if (s && s.players[s.current_player_index]?.is_bot) {
            get().processBotTurn();
          }
        }, 800);
        return;
      }

      if (result.movablePieces.length === 0) {
        get().addMessage(`\U0001f50d Sin movimientos posibles`, true);
        // Turn already advanced by processTurn
        const s = get().state;
        if (s) {
          get().addMessage(`\u25b6 Turno de ${s.players[s.current_player_index]?.name ?? '?'}`, true);
        }
        // Bot check
        setTimeout(() => {
          const s2 = get().state;
          if (s2 && s2.players[s2.current_player_index]?.is_bot) {
            get().processBotTurn();
          }
        }, 800);
      } else if (result.movablePieces.length === 1) {
        // Auto-move the only option
        setTimeout(() => get().selectPiece(result.movablePieces[0]), 400);
      }
      // Otherwise: phase is 'moving', user must select

      // If the current player is a bot, process their turn
      if (currentPlayer.is_bot) {
        setTimeout(() => get().processBotTurn(), 600);
      }
    }, 500); // Animation duration
  },

  selectPiece(pieceIndex: number) {
    const { state, topology, lastDiceValue, movablePieces, isProcessingMove } = get();
    if (!state || !topology || lastDiceValue === null || isProcessingMove) return;

    if (!movablePieces.includes(pieceIndex)) return;

    set({ isProcessingMove: true, selectedPieceIndex: pieceIndex });

    setTimeout(() => {
      const { state: currentState, topology: topo } = get();
      if (!currentState || !topo) return;

      const result = processTurn(currentState, topo, pieceIndex);

      if (result.captured.length > 0) {
        const player = currentState.players[currentState.current_player_index];
        const capturedNames = result.captured
          .map((c) => currentState.players[c.playerIdx]?.name ?? '?')
          .filter((v, i, a) => a.indexOf(v) === i);
        get().addMessage(`\U0001f4a5 \u00a1Captura! ${player.name} envi\u00f3 a casa a ${capturedNames.join(', ')}`, true);
      }

      if (result.won) {
        const player = currentState.players[currentState.current_player_index];
        get().addMessage(`\U0001f3c6 \u00a1${player.name} gana!`, true);
        set({
          isProcessingMove: false,
          selectedPieceIndex: null,
          movablePieces: [],
          lastDiceValue: null,
        });
        return;
      }

      if (result.bonus) {
        get().addMessage(`\U0001f389 \u00a1Seis! Turno extra`, true);
      }

      set({
        isProcessingMove: false,
        selectedPieceIndex: null,
        movablePieces: [],
        lastDiceValue: null,
      });

      // Check if next action needed
      const s = get().state;
      if (s) {
        if (s.phase === 'rolling') {
          get().addMessage(`\u25b6 Turno de ${s.players[s.current_player_index]?.name ?? '?'}`, true);
          // Bot check
          setTimeout(() => {
            const s2 = get().state;
            if (s2 && s2.players[s2.current_player_index]?.is_bot) {
              get().processBotTurn();
            }
          }, 800);
        } else if (s.phase === 'finished') {
          const winner = s.players.find((p) => p.color === s.winner);
          get().addMessage(`\U0001f3c6 \u00a1${winner?.name ?? 'Alguien'} gana!`, true);
        }
      }
    }, 300); // Brief delay for visual feedback
  },

  async processBotTurn() {
    const { state, topology, botConfigs, isProcessingMove, phase } = get();
    if (!state || !topology || isProcessingMove) return;
    const currentPlayer = state.players[state.current_player_index];
    if (!currentPlayer?.is_bot) return;

    const botIdx = state.current_player_index - 1; // bots are indexed from 1 (slot 0 is human)
    const difficulty = botConfigs[botIdx]?.difficulty ?? 'medium';

    // Wait for a natural-feeling delay
    await delay(800);

    // Roll dice if in rolling phase
    if (phase === 'rolling') {
      get().rollDiceAction();
      // After rolling, the bot needs to select a piece if in moving phase
      await delay(600);
    }

    // Select piece if in moving phase
    const currentState = get();
    if (currentState.phase === 'moving' && currentState.lastDiceValue !== null && currentState.state) {
      const movable = getMovablePieces(
        currentState.state,
        currentState.lastDiceValue,
        currentState.topology!,
      );
      if (movable.length > 0) {
        const move = chooseMove(
          currentState.state,
          currentState.lastDiceValue,
          currentState.state.current_player_index,
          difficulty,
          currentState.topology!,
        );
        if (move !== null) {
          get().selectPiece(move);
        }
      }
    }
  },

  addMessage(text: string, isSystem = false, playerId?: number) {
    const msg: GameMessage = {
      id: uid(),
      text,
      timestamp: Date.now(),
      isSystem,
      playerId,
    };
    set((s) => ({ messages: [...s.messages, msg] }));
  },

  addReaction(messageId: string, emoji: string) {
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId ? { ...m, reaction: emoji } : m,
      ),
    }));
  },
}));

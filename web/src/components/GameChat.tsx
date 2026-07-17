import { memo, useState, useRef, useEffect, useCallback } from 'react';
import { useGameStore } from '../store/gameStore';
import type { GameMessage } from '../store/gameStore';

// ── Reaction emojis ──────────────────────────────────────────

const REACTIONS = ['🔥', '😂', '💪', '😡'] as const;

// ── Single message row ───────────────────────────────────────

interface MessageRowProps {
  message: GameMessage;
  onReact: (id: string, emoji: string) => void;
}

const MessageRow = memo(function MessageRow({ message, onReact }: MessageRowProps) {
  const [showReactions, setShowReactions] = useState(false);
  const isSystem = message.isSystem ?? false;

  return (
    <div
      className={`group relative px-2 py-1 rounded text-sm transition-colors ${
        isSystem
          ? 'text-slate-500 italic bg-slate-800/30'
          : 'text-slate-300 bg-slate-700/40 hover:bg-slate-700/60'
      }`}
      onMouseEnter={() => setShowReactions(true)}
      onMouseLeave={() => setShowReactions(false)}
    >
      <span>{message.text}</span>
      {message.reaction && (
        <span className="ml-1">{message.reaction}</span>
      )}
      {/* Quick reactions */}
      {showReactions && !isSystem && (
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex gap-0.5 bg-slate-800 rounded-lg px-1 py-0.5 shadow-lg z-10">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => {
                onReact(message.id, emoji);
                setShowReactions(false);
              }}
              className="text-sm hover:scale-125 transition-transform p-0.5"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});

// ── Chat panel ───────────────────────────────────────────────

function GameChatInner() {
  const messages = useGameStore((s) => s.messages);
  const addMessage = useGameStore((s) => s.addMessage);
  const addReaction = useGameStore((s) => s.addReaction);
  const [input, setInput] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed) return;
    addMessage(trimmed, false);
    setInput('');
  }, [input, addMessage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  // Toggle button (mobile)
  const toggleButton = (
    <button
      onClick={() => setIsOpen((o) => !o)}
      className="fixed bottom-20 right-4 z-40 w-10 h-10 rounded-full bg-slate-700 border border-slate-600
                 flex items-center justify-center text-lg shadow-lg hover:bg-slate-600 transition sm:hidden"
      aria-label="Abrir chat"
    >
      💬
    </button>
  );

  // Collapsed state — just show the toggle on mobile
  if (!isOpen) {
    return toggleButton;
  }

  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={() => setIsOpen(false)}
        className="fixed bottom-20 right-4 z-50 w-10 h-10 rounded-full bg-slate-700 border border-slate-600
                   flex items-center justify-center text-lg shadow-lg hover:bg-slate-600 transition sm:hidden"
        aria-label="Cerrar chat"
      >
        ✕
      </button>

      {/* Chat panel */}
      <div
        className={`
          fixed sm:static z-40
          ${isOpen ? 'bottom-0 right-0 w-full sm:w-64 h-1/3 sm:h-full' : ''}
          bg-slate-800/95 backdrop-blur border-l border-slate-700
          flex flex-col
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-700">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Chat
          </h3>
          <span className="text-[10px] text-slate-600">
            {messages.length} mensajes
          </span>
        </div>

        {/* Messages */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto p-2 space-y-1 scroll-smooth"
        >
          {messages.length === 0 ? (
            <p className="text-xs text-slate-600 italic px-2">
              El chat aparecerá aquí
            </p>
          ) : (
            messages.map((msg) => (
              <MessageRow key={msg.id} message={msg} onReact={addReaction} />
            ))
          )}
        </div>

        {/* Input */}
        <div className="flex gap-1 p-2 border-t border-slate-700">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Mensaje..."
            className="flex-1 px-2 py-1 rounded bg-slate-700 border border-slate-600
                       text-sm text-slate-200 placeholder-slate-500
                       focus:outline-none focus:ring-1 focus:ring-purple-500"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="px-2 py-1 rounded bg-purple-600 text-white text-sm font-medium
                       hover:bg-purple-500 disabled:opacity-40 disabled:cursor-default transition"
          >
            ➤
          </button>
        </div>
      </div>
    </>
  );
}

export default memo(GameChatInner);

import React from 'react';
import { useGameStore } from '../store/gameStore';

export default function GameChat() {
  const messages = useGameStore(s => s.messages);
  const addMessage = useGameStore(s => s.addMessage);
  const [text, setText] = React.useState('');

  return (
    <div className="flex flex-col h-full max-h-64 bg-slate-800/50 rounded-lg border border-slate-700">
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {messages.map(msg => (
          <div key={msg.id} className={`text-sm ${msg.kind === 'system' ? 'text-slate-400 italic' : 'text-slate-200'}`}>
            {msg.text}
          </div>
        ))}
      </div>
      <div className="flex gap-2 p-2 border-t border-slate-700">
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && text.trim() && (addMessage(text.trim()), setText(''))}
          placeholder="Mensaje..."
          className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
      </div>
    </div>
  );
}

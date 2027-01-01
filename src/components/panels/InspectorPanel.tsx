'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Save } from 'lucide-react';
import toast from 'react-hot-toast';

export default function InspectorPanel() {
  const { screens, connections, selectedIds, setActivePanel, updateScreen, updateConnection, removeConnection, setActiveModal, setEditingScreenId } = useStore();
  const screen = selectedIds.length === 1 ? screens.find(s => s.id === selectedIds[0]) : null;
  const [editNote, setEditNote] = useState('');

  const handleSaveNote = () => {
    if (!screen) return;
    updateScreen(screen.id, { notes: editNote });
    toast.success('Note saved');
  };

  const outgoingConns = screen
    ? connections.filter(c => c.source === screen.id).map(c => ({ conn: c, target: screens.find(s => s.id === c.target) })).filter(item => item.target)
    : [];
  const connectedFrom = screen
    ? connections.filter(c => c.target === screen.id).map(c => screens.find(s => s.id === c.source)).filter(Boolean)
    : [];

  return (
    <div className="w-64 bg-[#141414] border-l border-[#222] flex flex-col panel-slide-in">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#222]">
        <span className="text-sm font-medium text-white">Inspector</span>
        <button onClick={() => setActivePanel('none')} className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-[#888] transition-colors">
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {!screen ? (
          <p className="text-[11px] text-[#444] leading-relaxed">
            Select a single screen to inspect its properties.
            {selectedIds.length > 1 && ` (${selectedIds.length} selected)`}
          </p>
        ) : (
          <>
            {/* Screen info */}
            <div>
              <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">Screen</div>
              <div className="space-y-2">
                <div>
                  <label className="text-[9px] text-[#555] block mb-1">Name</label>
                  <input value={screen.name} onChange={e => updateScreen(screen.id, { name: e.target.value })}
                    className="w-full bg-[#111] border border-[#2a2a2a] rounded-md px-2 py-1.5 text-xs text-[#ccc] outline-none focus:border-[#3a3a3a]" />
                </div>
                <div>
                  <label className="text-[9px] text-[#555] block mb-1">Technology</label>
                  <div className="text-xs text-violet-400 bg-violet-500/10 border border-violet-500/20 rounded-md px-2 py-1.5">{screen.tech}</div>
                </div>
                <div>
                  <label className="text-[9px] text-[#555] block mb-1">Description</label>
                  <div className="text-[11px] text-[#666] bg-[#111] border border-[#222] rounded-md px-2 py-1.5 leading-relaxed min-h-[40px]">
                    {screen.description || '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Position */}
            <div>
              <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">Position</div>
              <div className="grid grid-cols-2 gap-2">
                {[['X', screen.x], ['Y', screen.y]].map(([label, val]) => (
                  <div key={label as string}>
                    <label className="text-[9px] text-[#555] block mb-1">{label}</label>
                    <div className="text-xs text-[#888] bg-[#111] border border-[#222] rounded-md px-2 py-1.5 font-mono">
                      {Math.round(val as number)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Connections */}
            {(outgoingConns.length > 0 || connectedFrom.length > 0) && (
              <div>
                <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">Connections</div>
                {connectedFrom.length > 0 && (
                  <div className="mb-2">
                    <div className="text-[9px] text-[#444] mb-1">Incoming from:</div>
                    {connectedFrom.map(sc => sc && (
                      <div key={sc.id} className="text-[10px] text-[#888] flex items-center gap-1">
                        <span className="text-blue-500">←</span> {sc.name}
                      </div>
                    ))}
                  </div>
                )}
                {outgoingConns.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[9px] text-[#444]">Outgoing to:</div>
                    {outgoingConns.map(({ conn, target }) => target && (
                      <div key={conn.id} className="bg-[#111] border border-[#222] rounded-md p-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-[#ccc]">
                          <span className="flex items-center gap-1 truncate">
                            <span className="text-violet-500">→</span> {target.name}
                          </span>
                          <button
                            onClick={() => removeConnection(conn.id)}
                            className="text-[#555] hover:text-red-400 transition-colors"
                            title="Remove connection"
                          >
                            <X size={11} />
                          </button>
                        </div>
                        <input
                          value={conn.label || ''}
                          onChange={e => updateConnection(conn.id, { label: e.target.value })}
                          placeholder="Trigger button (e.g. Save Expense)"
                          className="w-full bg-[#161616] border border-[#2a2a2a] rounded px-2 py-1 text-[10px] text-[#ccc] placeholder-[#444] outline-none focus:border-violet-500/40"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Notes */}
            <div>
              <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">Notes</div>
              <textarea value={editNote || screen.notes || ''} onChange={e => setEditNote(e.target.value)}
                placeholder="Add notes about this screen..."
                rows={3}
                className="w-full bg-[#111] border border-[#2a2a2a] rounded-md px-2 py-1.5 text-xs text-[#ccc] placeholder-[#444] resize-none outline-none focus:border-[#3a3a3a]" />
              <button onClick={handleSaveNote}
                className="mt-1 w-full flex items-center justify-center gap-1 py-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-md text-[10px] text-[#666] hover:text-white hover:border-[#444] transition-colors">
                <Save size={10} /> Save Note
              </button>
            </div>

            {/* Actions */}
            <div>
              <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">Actions</div>
              <div className="space-y-1.5">
                <button onClick={() => { setEditingScreenId(screen.id); setActiveModal('editor'); }}
                  className="w-full py-2 bg-violet-500/10 border border-violet-500/20 rounded-lg text-[11px] text-violet-400 hover:bg-violet-500/20 transition-colors">
                  Edit with AI
                </button>
                <button onClick={() => useStore.getState().deleteScreen(screen.id)}
                  className="w-full py-2 bg-red-500/10 border border-red-500/20 rounded-lg text-[11px] text-red-400 hover:bg-red-500/20 transition-colors">
                  Delete Screen
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

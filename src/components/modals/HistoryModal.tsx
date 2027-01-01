'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Clock, RotateCcw, Layers, FolderKanban, Trash2, ArrowUpRight } from 'lucide-react';
import toast from 'react-hot-toast';

export default function HistoryModal() {
  const {
    history,
    historyIndex,
    projects,
    activeProjectId,
    loadProject,
    deleteProject,
    setActiveModal,
    screens,
    connections,
    projectName,
  } = useStore();

  const [tab, setTab] = useState<'projects' | 'versions'>('projects');

  const formatDateTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const sortedProjects = [...projects].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={() => setActiveModal('none')}>
      <div
        className="absolute top-0 right-0 h-full w-full max-w-md bg-[#111] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-[#222]">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Clock size={16} className="text-violet-400" /> History
          </h2>
          <button
            onClick={() => setActiveModal('none')}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#222] px-5 bg-[#0c0c0c]">
          <button
            type="button"
            onClick={() => setTab('projects')}
            className={`px-3 py-2.5 text-xs font-medium border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
              tab === 'projects'
                ? 'text-white border-violet-500'
                : 'text-[#666] border-transparent hover:text-[#aaa]'
            }`}
          >
            <FolderKanban size={12} />
            POPOI Projects ({sortedProjects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('versions')}
            className={`px-3 py-2.5 text-xs font-medium border-b-2 -mb-px flex items-center gap-1.5 transition-colors ${
              tab === 'versions'
                ? 'text-white border-violet-500'
                : 'text-[#666] border-transparent hover:text-[#aaa]'
            }`}
          >
            <Clock size={12} />
            Canvas Steps ({history.length})
          </button>
        </div>

        {/* Current state */}
        <div className="px-5 py-3 border-b border-[#1a1a1a] bg-[#0d0d0d]">
          <div className="text-[10px] text-[#666] uppercase tracking-wider font-semibold mb-1">Active Workspace</div>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <Layers size={13} className="text-violet-400" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-white truncate">{projectName || 'My Application'}</div>
              <div className="text-[10px] text-[#777]">
                {screens.length} screens · {connections.length} connections
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {tab === 'projects' ? (
            sortedProjects.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-center px-4">
                <FolderKanban size={24} className="text-[#333] mb-2" />
                <p className="text-xs text-[#666]">
                  No saved POPOI projects yet.
                  <br />
                  Generate a project or import a PRD/website to see it here.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {sortedProjects.map((proj) => {
                  const isActive = proj.id === activeProjectId;
                  return (
                    <div
                      key={proj.id}
                      className={`p-3 rounded-xl border transition-all ${
                        isActive
                          ? 'bg-violet-500/10 border-violet-500/40'
                          : 'bg-[#171717] border-[#242424] hover:border-[#383838]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-white truncate">{proj.name}</span>
                            {isActive && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 border border-violet-500/30">
                                Current
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#888] mt-1">
                            {proj.screens.length} screens · {proj.techStack || 'Next.js'} ·{' '}
                            {formatDateTime(proj.updatedAt || proj.createdAt)}
                          </div>
                          {proj.description && (
                            <p className="text-[10px] text-[#666] mt-1 line-clamp-2">{proj.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 mt-2.5 pt-2 border-t border-white/5">
                        <button
                          type="button"
                          onClick={() => {
                            deleteProject(proj.id);
                            toast.success(`Removed "${proj.name}" from history`);
                          }}
                          title="Delete project"
                          className="p-1.5 rounded-lg text-[#666] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            loadProject(proj.id);
                            setActiveModal('none');
                            toast.success(`Loaded "${proj.name}"`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white text-black hover:bg-[#e5e5e5] text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          Open <ArrowUpRight size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-center">
              <Clock size={24} className="text-[#333] mb-2" />
              <p className="text-xs text-[#555]">
                No canvas steps yet.
                <br />
                Make changes to see version history.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {[...history].reverse().map((entry, reverseIdx) => {
                const idx = history.length - 1 - reverseIdx;
                const isCurrent = idx === historyIndex;
                const isFuture = idx > historyIndex;
                return (
                  <div
                    key={entry.id}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-all ${
                      isCurrent
                        ? 'bg-violet-500/10 border-violet-500/30'
                        : isFuture
                          ? 'bg-transparent border-transparent opacity-40'
                          : 'bg-[#1a1a1a] border-[#222] hover:border-[#333]'
                    }`}
                  >
                    <div
                      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        isCurrent ? 'bg-violet-500' : isFuture ? 'bg-[#333]' : 'bg-[#444]'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium truncate ${isCurrent ? 'text-violet-300' : 'text-[#bbb]'}`}>
                        {entry.action}
                        {isCurrent && <span className="ml-2 text-[9px] text-violet-500/70 font-normal">● current</span>}
                      </div>
                      <div className="text-[9px] text-[#555] mt-0.5">
                        {entry.screens.length} screens · {formatTime(entry.timestamp)}
                      </div>
                    </div>
                    {!isCurrent && !isFuture && <RotateCcw size={11} className="text-[#444] flex-shrink-0" />}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#222] flex justify-end">
          <button
            onClick={() => setActiveModal('none')}
            className="px-4 py-2 text-sm text-[#888] hover:text-white transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

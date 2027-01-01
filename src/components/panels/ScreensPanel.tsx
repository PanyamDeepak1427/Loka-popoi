'use client';
import { useStore } from '@/store/useStore';
import { CheckCircle2, Layers, GitBranch, X } from 'lucide-react';

const TECH_COLORS: Record<string, string> = {
  'Next.js': '#fff',
  'React': '#61dafb',
  'Vue.js': '#42b883',
  'Nuxt.js': '#00dc82',
  'SvelteKit': '#ff3e00',
  'Node.js': '#8cc84b',
  'Express.js': '#aaa',
  'Remix': '#e8f2ff',
  'Python (FastAPI)': '#3776ab',
  'Python (Flask)': '#4B8BBE',
  'Python (Django)': '#44b78b',
};

export default function ScreensPanel() {
  const { screens, connections, selectedIds, setSelectedIds, setActivePanel } = useStore();

  const techCounts: Record<string, number> = {};
  screens.forEach((s) => {
    techCounts[s.tech] = (techCounts[s.tech] || 0) + 1;
  });

  return (
    <div className="w-56 bg-black border-r border-[#222] flex flex-col flex-shrink-0 z-30 text-white">
      {/* Header */}
      <div className="flex items-center justify-between px-3 h-10 border-b border-[#222]">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Layers size={13} className="text-violet-400" />
          <span>Pages &amp; Tech</span>
        </div>
        <button
          onClick={() => setActivePanel('none')}
          title="Close"
          className="w-6 h-6 rounded flex items-center justify-center text-white hover:bg-[#141414] transition-colors"
        >
          <X size={13} />
        </button>
      </div>

      {/* Screens list */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">
          Pages &amp; Technology
        </div>

        {screens.length === 0 ? (
          <div className="text-[11px] text-[#555] leading-relaxed">
            No screens yet. Use the prompt box to generate your application.
          </div>
        ) : (
          <div className="space-y-0.5">
            {screens.map((sc) => {
              const sel = selectedIds.includes(sc.id);
              const color = TECH_COLORS[sc.tech] || '#888';
              return (
                <button
                  key={sc.id}
                  onClick={() => setSelectedIds([sc.id])}
                  className={`w-full flex items-start gap-2 px-2 py-2 rounded-lg transition-colors text-left ${
                    sel ? 'bg-[#1e1e1e]' : 'hover:bg-[#1a1a1a]'
                  }`}
                >
                  <CheckCircle2 size={12} className="text-green-500 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[11px] truncate ${sel ? 'text-white' : 'text-[#999]'}`}>
                      {sc.name}
                    </div>
                    <div className="text-[9px] font-medium mt-0.5" style={{ color: `${color}99` }}>
                      {sc.tech}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Tech stack summary */}
        {Object.keys(techCounts).length > 0 && (
          <div className="mt-4">
            <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">
              Tech Stack
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(techCounts).map(([tech, count]) => (
                <div
                  key={tech}
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-medium"
                  style={{
                    color: TECH_COLORS[tech] || '#888',
                    background: `${TECH_COLORS[tech] || '#888'}15`,
                    border: `1px solid ${TECH_COLORS[tech] || '#888'}25`,
                  }}
                >
                  {tech} {count > 1 && <span className="opacity-60">×{count}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Connections summary */}
        {connections.length > 0 && (
          <div className="mt-4">
            <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2 flex items-center gap-1">
              <GitBranch size={10} /> Connections ({connections.length})
            </div>
            <div className="space-y-1">
              {connections.slice(0, 8).map((conn) => {
                const src = screens.find((s) => s.id === conn.source);
                const tgt = screens.find((s) => s.id === conn.target);
                if (!src || !tgt) return null;
                return (
                  <div key={conn.id} className="text-[9px] text-[#555] flex items-center gap-1">
                    <span className="text-[#888] truncate max-w-[65px]">{src.name}</span>
                    <span className="text-[#666]">→</span>
                    <span className="text-[#888] truncate max-w-[65px]">{tgt.name}</span>
                  </div>
                );
              })}
              {connections.length > 8 && (
                <div className="text-[9px] text-[#444]">+{connections.length - 8} more</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Stats footer */}
      <div className="border-t border-[#222] p-3 grid grid-cols-3 gap-2">
        {[
          { label: 'Screens', value: screens.length },
          { label: 'Links', value: connections.length },
          { label: 'Tech', value: Object.keys(techCounts).length },
        ].map((stat) => (
          <div key={stat.label} className="text-center">
            <div className="text-sm font-bold text-white">{stat.value}</div>
            <div className="text-[9px] text-[#555]">{stat.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

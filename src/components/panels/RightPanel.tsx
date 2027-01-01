'use client';
import { useState, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { SlidersHorizontal, CheckCircle2, Layers, GitBranch, ChevronRight, ChevronLeft } from 'lucide-react';

const TECH_COLORS: Record<string, string> = {
  'Next.js': '#fff', 'React': '#61dafb', 'Vue.js': '#42b883',
  'Nuxt.js': '#00dc82', 'SvelteKit': '#ff3e00', 'Node.js': '#8cc84b',
  'Express.js': '#aaa', 'Remix': '#e8f2ff',
  'Python (FastAPI)': '#3776ab', 'Python (Flask)': '#4B8BBE', 'Python (Django)': '#44b78b',
};

export default function RightPanel() {
  const { screens, connections, selectedIds, setSelectedIds, activePanel, setActivePanel, techStack } = useStore();
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('rightpanel-collapsed');
    if (saved === 'true') setIsCollapsed(true);
  }, []);

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('rightpanel-collapsed', String(next));
      return next;
    });
  };

  const techCounts: Record<string, number> = {};
  screens.forEach(s => { techCounts[s.tech] = (techCounts[s.tech] || 0) + 1; });

  if (isCollapsed) {
    return (
      <div className="w-10 bg-[#141414] border-l border-[#222] flex flex-col items-center py-2 gap-2 flex-shrink-0 z-40 transition-all duration-300 ease-in-out">
        {/* Expand button */}
        <button
          onClick={toggleCollapse}
          title="Expand sidebar"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#555] hover:text-white hover:bg-[#222] transition-colors"
        >
          <ChevronLeft size={15} />
        </button>

        <div className="w-6 h-px bg-[#222] my-0.5" />

        {/* Vertical quick tabs */}
        <button
          title="Screens"
          onClick={() => {
            setActivePanel('none');
            setIsCollapsed(false);
          }}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
            activePanel === 'none' ? 'text-white bg-white/10' : 'text-[#666] hover:text-[#bbb] hover:bg-[#1a1a1a]'
          }`}
        >
          <Layers size={14} />
        </button>

        <button
          title="Inspector"
          onClick={() => {
            setActivePanel(activePanel === 'inspector' ? 'none' : 'inspector');
          }}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
            activePanel === 'inspector' ? 'text-white bg-white/10' : 'text-[#666] hover:text-[#bbb] hover:bg-[#1a1a1a]'
          }`}
        >
          <SlidersHorizontal size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="w-52 bg-[#141414] border-l border-[#222] flex flex-col flex-shrink-0 transition-all duration-300 ease-in-out">
      {/* Panel tabs */}
      <div className="flex items-center border-b border-[#222] h-9">
        <div className="flex flex-1 h-full">
          {[
            { id: 'none', icon: <Layers size={13} />, tip: 'Screens' },
            { id: 'inspector', icon: <SlidersHorizontal size={13} />, tip: 'Inspector' },
          ].map((tab) => (
            <button key={tab.id} title={tab.tip}
              onClick={() => setActivePanel(tab.id as 'none' | 'inspector')}
              className={`flex-1 h-full flex items-center justify-center transition-colors ${
                activePanel === tab.id ? 'text-white border-b-2 border-white font-medium' : 'text-[#666] hover:text-[#bbb]'
              }`}>
              {tab.icon}
            </button>
          ))}
        </div>

        {/* Collapse icon button */}
        <button
          onClick={toggleCollapse}
          title="Collapse sidebar"
          className="w-9 h-full flex items-center justify-center text-[#555] hover:text-white hover:bg-[#1a1a1a] border-l border-[#222] transition-colors"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Screens list */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">
          Pages & Technology
        </div>

        {screens.length === 0 ? (
          <div className="text-[11px] text-[#3a3a3a] leading-relaxed">
            No screens yet. Use the prompt below to generate your application.
          </div>
        ) : (
          <div className="space-y-0.5">
            {screens.map((sc) => {
              const sel = selectedIds.includes(sc.id);
              const color = TECH_COLORS[sc.tech] || '#888';
              return (
                <button key={sc.id} onClick={() => setSelectedIds([sc.id])}
                  className={`w-full flex items-start gap-2 px-2 py-2 rounded-lg transition-colors text-left ${sel ? 'bg-[#1e1e1e]' : 'hover:bg-[#1a1a1a]'}`}>
                  <CheckCircle2 size={12} className="text-green-500 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[11px] truncate ${sel ? 'text-white' : 'text-[#999]'}`}>{sc.name}</div>
                    <div className="text-[9px] font-medium mt-0.5" style={{ color: `${color}99` }}>{sc.tech}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Tech stack summary */}
        {Object.keys(techCounts).length > 0 && (
          <div className="mt-4">
            <div className="text-[10px] font-semibold text-[#555] uppercase tracking-wider mb-2">Tech Stack</div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(techCounts).map(([tech, count]) => (
                <div key={tech} className="flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-medium"
                  style={{ color: TECH_COLORS[tech] || '#888', background: `${TECH_COLORS[tech] || '#888'}15`, border: `1px solid ${TECH_COLORS[tech] || '#888'}25` }}>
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
                const src = screens.find(s => s.id === conn.source);
                const tgt = screens.find(s => s.id === conn.target);
                if (!src || !tgt) return null;
                return (
                  <div key={conn.id} className="text-[9px] text-[#555] flex items-center gap-1">
                    <span className="text-[#888] truncate max-w-[55px]">{src.name}</span>
                    <span className="text-[#666]">→</span>
                    <span className="text-[#888] truncate max-w-[55px]">{tgt.name}</span>
                  </div>
                );
              })}
              {connections.length > 8 && <div className="text-[9px] text-[#444]">+{connections.length - 8} more</div>}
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

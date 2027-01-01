'use client';

import { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import {
  Briefcase,
  X,
  Users,
  Calendar,
  Clock,
  User,
  Layers,
  Search,
  CheckCircle2,
  Activity,
  FolderOpen,
  Trash2,
  Save,
  UserPlus,
} from 'lucide-react';
import toast from 'react-hot-toast';

interface WorkplaceCardItem {
  id: string;
  name: string;
  description: string;
  status: 'working' | 'worked';
  techStack: string;
  screensCount: number;
  createdAt: string;
  updatedAt: string;
  ownerName: string;
  teamMemberCount: number;
  isUnsaved?: boolean;
}

function formatDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return { date: '—', time: '—' };
  }
  return {
    date: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    time: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
  };
}

export default function WorkPlaceModal() {
  const {
    projects,
    activeProjectId,
    projectName,
    projectDescription,
    screens,
    techStack,
    userName,
    teamMembers,
    saveProject,
    loadProject,
    deleteProject,
    setActiveModal,
  } = useStore();

  const [filter, setFilter] = useState<'all' | 'working' | 'worked'>('all');
  const [search, setSearch] = useState('');

  const cards: WorkplaceCardItem[] = useMemo(() => {
    const items: WorkplaceCardItem[] = [];
    const activeSaved = activeProjectId ? projects.find((p) => p.id === activeProjectId) : undefined;
    const nowIso = new Date().toISOString();

    if (screens.length > 0 || activeSaved || projectName.trim()) {
      items.push({
        id: activeSaved?.id || '__active_working__',
        name: projectName || activeSaved?.name || 'Untitled Project',
        description: projectDescription || activeSaved?.description || 'Currently active project on canvas',
        status: 'working',
        techStack: techStack || activeSaved?.techStack || 'Next.js',
        screensCount: screens.length,
        createdAt: activeSaved?.createdAt || nowIso,
        updatedAt: nowIso,
        ownerName: activeSaved?.ownerName || userName || 'Developer',
        teamMemberCount: teamMembers.length,
        isUnsaved: !activeSaved,
      });
    }

    for (const p of projects) {
      if (activeProjectId && p.id === activeProjectId) continue;
      items.push({
        id: p.id,
        name: p.name,
        description: p.description || 'Saved workspace project',
        status: 'worked',
        techStack: p.techStack || 'Next.js',
        screensCount: p.screens?.length || 0,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        ownerName: p.ownerName || userName || 'Developer',
        teamMemberCount: typeof p.teamMemberCount === 'number' ? p.teamMemberCount : teamMembers.length,
      });
    }

    return items;
  }, [projects, activeProjectId, projectName, projectDescription, screens.length, techStack, userName, teamMembers.length]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter !== 'all' && c.status !== filter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q) ||
        c.techStack.toLowerCase().includes(q)
      );
    });
  }, [cards, filter, search]);

  const workingCount = cards.filter((c) => c.status === 'working').length;
  const workedCount = cards.filter((c) => c.status === 'worked').length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setActiveModal('none')}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] bg-[#111115] border border-[#262630] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#22222a] bg-[#14141a]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <Briefcase size={17} className="text-violet-400" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">My WorkPlace</h2>
              <p className="text-xs text-[#888]">
                Track working &amp; worked projects, dates, times, user ownership, and team members
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveModal('invite')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1b1b24] border border-[#2e2e3a] text-[#ddd] hover:text-white hover:border-violet-500/40 transition-colors"
            >
              <UserPlus size={13} className="text-violet-400" />
              <span>Team ({teamMembers.length})</span>
            </button>
            <button
              onClick={() => setActiveModal('none')}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#888] hover:text-white hover:bg-[#222] transition-colors"
              title="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-4 border-b border-[#1f1f27] bg-[#0e0e12]">
          <div className="bg-[#15151c] border border-[#24242f] rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] text-[#888]">
              <span>Working Now</span>
              <Activity size={13} className="text-emerald-400" />
            </div>
            <div className="text-xl font-bold text-white mt-1">{workingCount}</div>
          </div>
          <div className="bg-[#15151c] border border-[#24242f] rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] text-[#888]">
              <span>Worked Projects</span>
              <CheckCircle2 size={13} className="text-violet-400" />
            </div>
            <div className="text-xl font-bold text-white mt-1">{workedCount}</div>
          </div>
          <div className="bg-[#15151c] border border-[#24242f] rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] text-[#888]">
              <span>Added Team Members</span>
              <Users size={13} className="text-sky-400" />
            </div>
            <div className="text-xl font-bold text-white mt-1">{teamMembers.length}</div>
          </div>
          <div className="bg-[#15151c] border border-[#24242f] rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] text-[#888]">
              <span>Current User</span>
              <User size={13} className="text-amber-400" />
            </div>
            <div className="text-sm font-semibold text-white mt-1.5 truncate">{userName}</div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-[#1f1f27]">
          <div className="flex items-center gap-1.5 bg-[#16161d] border border-[#262630] p-1 rounded-xl">
            {(['all', 'working', 'worked'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                  filter === tab
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-[#888] hover:text-white'
                }`}
              >
                {tab === 'all'
                  ? `All (${cards.length})`
                  : tab === 'working'
                    ? `Working (${workingCount})`
                    : `Worked (${workedCount})`}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project or user..."
              className="w-full bg-[#16161d] border border-[#262630] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500/50"
            />
          </div>
        </div>

        {/* Card Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {filteredCards.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Briefcase size={32} className="text-[#444] mb-3" />
              <div className="text-sm font-medium text-[#ccc]">No projects match your filter</div>
              <p className="text-xs text-[#666] mt-1">
                Create or save a project to see it in My WorkPlace.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCards.map((card) => {
                const created = formatDateTime(card.createdAt);
                const updated = formatDateTime(card.updatedAt);
                const isWorking = card.status === 'working';

                return (
                  <div
                    key={card.id}
                    className={`rounded-2xl border p-4 flex flex-col gap-3 transition-all ${
                      isWorking
                        ? 'bg-gradient-to-b from-[#171722] to-[#121218] border-emerald-500/40 shadow-lg shadow-emerald-950/20'
                        : 'bg-[#15151c] border-[#252530] hover:border-[#3a3a4a]'
                    }`}
                  >
                    {/* Card Top: Status + Tech */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                          isWorking
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
                        }`}
                      >
                        {isWorking && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        )}
                        {isWorking ? 'Working' : 'Worked'}
                      </span>

                      <span className="text-[10px] font-mono text-[#999] bg-[#1e1e28] border border-[#2d2d3a] px-2 py-0.5 rounded-md">
                        {card.techStack}
                      </span>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="text-sm font-semibold text-white truncate" title={card.name}>
                        {card.name}
                      </h3>
                      <p className="text-xs text-[#777] mt-1 line-clamp-2 min-h-[32px]">
                        {card.description}
                      </p>
                    </div>

                    {/* User & Team Members Count */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#22222c]">
                      <div className="bg-[#101016] border border-[#20202a] rounded-lg px-2.5 py-2">
                        <div className="flex items-center gap-1 text-[10px] text-[#666]">
                          <User size={11} className="text-amber-400" />
                          <span>By User</span>
                        </div>
                        <div className="text-xs font-medium text-[#eee] mt-0.5 truncate" title={card.ownerName}>
                          {card.ownerName}
                        </div>
                      </div>

                      <div className="bg-[#101016] border border-[#20202a] rounded-lg px-2.5 py-2">
                        <div className="flex items-center gap-1 text-[10px] text-[#666]">
                          <Users size={11} className="text-sky-400" />
                          <span>Team Members</span>
                        </div>
                        <div className="text-xs font-semibold text-sky-300 mt-0.5">
                          {card.teamMemberCount} {card.teamMemberCount === 1 ? 'Member' : 'Members'}
                        </div>
                      </div>
                    </div>

                    {/* Dates & Time */}
                    <div className="space-y-1.5 bg-[#101016] border border-[#20202a] rounded-lg p-2.5 text-[11px]">
                      <div className="flex items-center justify-between text-[#aaa]">
                        <span className="flex items-center gap-1.5 text-[#666]">
                          <Calendar size={11} />
                          <span>Started</span>
                        </span>
                        <span className="font-mono text-[#ccc]">
                          {created.date} · {created.time}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#aaa]">
                        <span className="flex items-center gap-1.5 text-[#666]">
                          <Clock size={11} />
                          <span>{isWorking ? 'Active Time' : 'Last Worked'}</span>
                        </span>
                        <span className="font-mono text-[#ccc]">
                          {updated.date} · {updated.time}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#aaa]">
                        <span className="flex items-center gap-1.5 text-[#666]">
                          <Layers size={11} />
                          <span>Screens</span>
                        </span>
                        <span className="font-mono text-[#ccc]">{card.screensCount}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 pt-1 mt-auto">
                      {isWorking ? (
                        <>
                          <button
                            onClick={() => setActiveModal('none')}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                          >
                            <FolderOpen size={13} />
                            <span>Continue Working</span>
                          </button>
                          {card.isUnsaved && (
                            <button
                              onClick={() => {
                                saveProject();
                                toast.success('Project saved to My WorkPlace!');
                              }}
                              title="Save project"
                              className="px-3 py-2 rounded-lg text-xs font-medium bg-[#1d1d26] border border-[#2f2f3d] text-[#ddd] hover:text-white hover:border-[#4a4a5e] transition-colors flex items-center gap-1"
                            >
                              <Save size={13} />
                              <span>Save</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              loadProject(card.id);
                              toast.success(`Opened "${card.name}"`);
                            }}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-[#22222e] hover:bg-violet-600 text-white border border-[#323242] hover:border-violet-500 transition-colors"
                          >
                            <FolderOpen size={13} />
                            <span>Open Project</span>
                          </button>
                          <button
                            onClick={() => {
                              deleteProject(card.id);
                              toast.success(`Removed "${card.name}"`);
                            }}
                            title="Delete saved project"
                            className="p-2 rounded-lg bg-[#1d1d26] border border-[#2f2f3d] text-[#888] hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import {
  Briefcase,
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
  ArrowLeft,
  Plus,
  LayoutGrid,
  List,
  Sparkles,
  Monitor,
  Building2,
  X,
  Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { TeamMember } from '@/types';

const TECH_OPTIONS = ['Next.js', 'React', 'Vue.js', 'Nuxt.js', 'SvelteKit', 'Node.js', 'Express.js', 'Remix', 'Python (FastAPI)', 'Python (Flask)', 'Python (Django)'];

interface WorkplaceCardItem {
  id: string;
  name: string;
  companyName?: string;
  description: string;
  status: 'working' | 'worked';
  techStack: string;
  screensCount: number;
  previewHtml?: string;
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

type FolderStatus = 'complete' | 'incomplete' | 'running';

function ProjectFolderIcon({
  status,
  size = 64,
}: {
  status: FolderStatus;
  size?: number;
}) {
  const dotColor =
    status === 'complete'
      ? '#10b981'
      : status === 'running'
        ? '#a855f7'
        : '#ef4444';
  const dotLabel =
    status === 'complete'
      ? 'Complete'
      : status === 'running'
        ? 'Running'
        : 'Incomplete';
  const gradId = `yellowDoc_${status}_${size}`;
  const glassId = `folderGlass_${status}_${size}`;
  const glowId = `folderGlow_${status}_${size}`;

  return (
    <div
      className="relative inline-flex items-center justify-center select-none"
      style={{ width: size, height: size }}
      title={`Status: ${dotLabel}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} x1="20" y1="10" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#eab308" />
          </linearGradient>
          <linearGradient id={glassId} x1="12" y1="26" x2="68" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#94a3b8" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#1e293b" stopOpacity="0.55" />
          </linearGradient>
          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#facc15" floodOpacity="0.32" />
          </filter>
        </defs>

        {/* Yellow document inside folder with chamfered top-right corner */}
        <path
          d="M23 12C23 9.79086 24.7909 8 27 8H45L57 20V58C57 60.2091 55.2091 62 53 62H27C24.7909 62 23 60.2091 23 58V12Z"
          fill={`url(#${gradId})`}
          filter={`url(#${glowId})`}
        />

        {/* </> code symbol on top of the yellow page */}
        <text
          x="40"
          y="25"
          textAnchor="middle"
          fill="#18181b"
          fontSize="11.5"
          fontWeight="800"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          letterSpacing="-0.5"
        >
          &lt;/&gt;
        </text>

        {/* Frosted-glass folder front */}
        <path
          d="M11 30C11 26.6863 13.6863 24 17 24H30.5C32.4 24 34.1 25 35.2 26.5L37.8 30C38.6 31.1 39.9 31.8 41.3 31.8H63C66.3137 31.8 69 34.4863 69 37.8V63C69 66.3137 66.3137 69 63 69H17C13.6863 69 11 66.3137 11 63V30Z"
          fill={`url(#${glassId})`}
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.35"
        />

        {/* Bottom rim subtle highlight */}
        <path
          d="M15 68.5H65"
          stroke="rgba(250,204,21,0.45)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Status dot on folder */}
        <circle
          cx="59"
          cy="59"
          r="6.5"
          fill="#0b0b10"
        />
        <circle
          cx="59"
          cy="59"
          r="4.8"
          fill={dotColor}
        />
      </svg>
    </div>
  );
}

export default function WorkPlaceDashboard() {
  const {
    projects,
    activeProjectId,
    projectName,
    companyName,
    projectDescription,
    screens,
    generating,
    techStack,
    userName,
    teamMembers,
    saveProject,
    createProjectWithDetails,
    loadProject,
    newProject,
    deleteProject,
    setActiveModal,
    setWorkplaceMode,
  } = useStore();

  const [section, setSection] = useState<'all' | 'working' | 'worked' | 'team'>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FolderStatus>('all');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Right-side New Project Drawer state
  const [showNewProjectDrawer, setShowNewProjectDrawer] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjCompany, setNewProjCompany] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [newProjTech, setNewProjTech] = useState('Next.js');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<TeamMember['role']>('editor');
  const [pendingMembers, setPendingMembers] = useState<{ email: string; role: TeamMember['role'] }[]>([]);

  const resetNewProjectForm = () => {
    setNewProjName('');
    setNewProjCompany('');
    setNewProjDesc('');
    setNewProjTech(techStack || 'Next.js');
    setMemberEmail('');
    setMemberRole('editor');
    setPendingMembers([]);
  };

  const handleAddPendingMember = () => {
    const trimmed = memberEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error('Enter a valid member email');
      return;
    }
    if (pendingMembers.some((m) => m.email.toLowerCase() === trimmed.toLowerCase())) {
      toast.error('Member already added');
      return;
    }
    setPendingMembers((prev) => [...prev, { email: trimmed, role: memberRole }]);
    setMemberEmail('');
  };

  const handleSaveNewProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) {
      toast.error('Project name is required');
      return;
    }
    createProjectWithDetails({
      name: newProjName,
      companyName: newProjCompany,
      description: newProjDesc,
      techStack: newProjTech,
      members: pendingMembers,
    });
    toast.success(`Project "${newProjName.trim()}" saved!`);
    setShowNewProjectDrawer(false);
    resetNewProjectForm();
  };

  const cards: WorkplaceCardItem[] = useMemo(() => {
    const items: WorkplaceCardItem[] = [];
    const activeSaved = activeProjectId ? projects.find((p) => p.id === activeProjectId) : undefined;
    const nowIso = new Date().toISOString();

    if (screens.length > 0 || activeSaved) {
      items.push({
        id: activeSaved?.id || '__active_working__',
        name: projectName || activeSaved?.name || 'Untitled Project',
        companyName: companyName || activeSaved?.companyName,
        description: projectDescription || activeSaved?.description || 'Currently active project on canvas',
        status: 'working',
        techStack: techStack || activeSaved?.techStack || 'Next.js',
        screensCount: screens.length,
        previewHtml: screens[0]?.html,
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
        companyName: p.companyName,
        description: p.description || 'Saved workspace project',
        status: 'worked',
        techStack: p.techStack || 'Next.js',
        screensCount: p.screens?.length || 0,
        previewHtml: p.screens?.[0]?.html,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        ownerName: p.ownerName || userName || 'Developer',
        teamMemberCount: typeof p.teamMemberCount === 'number' ? p.teamMemberCount : teamMembers.length,
      });
    }

    return items;
  }, [projects, activeProjectId, projectName, projectDescription, screens, techStack, userName, teamMembers.length]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (section === 'working' && c.status !== 'working') return false;
      if (section === 'worked' && c.status !== 'worked') return false;
      const cStatus: FolderStatus =
        c.status === 'working' && generating
          ? 'running'
          : c.screensCount > 0
            ? 'complete'
            : 'incomplete';
      if (statusFilter !== 'all' && cStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q) ||
        c.techStack.toLowerCase().includes(q)
      );
    });
  }, [cards, section, search, statusFilter, generating]);

  const workingCount = cards.filter((c) => c.status === 'working').length;
  const workedCount = cards.filter((c) => c.status === 'worked').length;

  const sectionLabel =
    section === 'all'
      ? 'All Projects'
      : section === 'working'
        ? 'Working Projects'
        : section === 'worked'
          ? 'Worked Projects'
          : 'Team Members';

  return (
    <div className="flex h-screen w-screen bg-black text-white overflow-hidden select-none">
      {/* ── Left Sidebar (Figma-style Dashboard Nav) ───────────────────────── */}
      <aside className="w-52 flex-shrink-0 bg-black border-r border-[#222] flex flex-col">
        {/* User Profile Header */}
        <div className="px-4 py-3.5 border-b border-[#1e1e28] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
              {(userName || 'D').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">{userName}</div>
              <div className="text-[10px] text-[#777]">My WorkPlace</div>
            </div>
          </div>
        </div>

        {/* Sidebar Navigation */}
        <nav className="px-2.5 pt-3 space-y-1 flex-1 overflow-y-auto">
          <button
            onClick={() => setSection('all')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all border ${
              section === 'all'
                ? 'bg-white/[0.08] backdrop-blur-md text-white border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_14px_rgba(0,0,0,0.45)]'
                : 'border-transparent text-[#999] hover:text-white hover:bg-white/[0.04] hover:border-white/10'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Briefcase size={14} />
              <span>All Projects</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5">{cards.length}</span>
          </button>

          <button
            onClick={() => setSection('working')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all border ${
              section === 'working'
                ? 'bg-white/[0.08] backdrop-blur-md text-white border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_14px_rgba(0,0,0,0.45)]'
                : 'border-transparent text-[#999] hover:text-white hover:bg-white/[0.04] hover:border-white/10'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Activity size={14} className="text-emerald-400" />
              <span>Working</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5">{workingCount}</span>
          </button>

          <button
            onClick={() => setSection('worked')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all border ${
              section === 'worked'
                ? 'bg-white/[0.08] backdrop-blur-md text-white border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_14px_rgba(0,0,0,0.45)]'
                : 'border-transparent text-[#999] hover:text-white hover:bg-white/[0.04] hover:border-white/10'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <CheckCircle2 size={14} className="text-violet-400" />
              <span>Worked</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5">{workedCount}</span>
          </button>

          <div className="h-px bg-[#1f1f29] my-2" />

          <button
            onClick={() => setSection('team')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all border ${
              section === 'team'
                ? 'bg-white/[0.08] backdrop-blur-md text-white border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_14px_rgba(0,0,0,0.45)]'
                : 'border-transparent text-[#999] hover:text-white hover:bg-white/[0.04] hover:border-white/10'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Users size={14} className="text-sky-400" />
              <span>Team Members</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-semibold">
              {teamMembers.length}
            </span>
          </button>
        </nav>

        {/* Bottom Sidebar Actions */}
        <div className="p-3 border-t border-[#1e1e28] space-y-2">
          <button
            onClick={() => {
              resetNewProjectForm();
              setShowNewProjectDrawer(true);
            }}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 transition-colors"
          >
            <Plus size={14} />
            <span>New Project</span>
          </button>
          <button
            onClick={() => setActiveModal('invite')}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-[#181821] border border-[#2a2a36] text-[#ccc] hover:text-white hover:border-[#444] transition-colors"
          >
            <UserPlus size={13} />
            <span>Invite Team ({teamMembers.length})</span>
          </button>
        </div>
      </aside>

      {/* ── Main Dashboard Area ─────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col overflow-hidden bg-black">
        {/* Top Bar */}
        <header className="h-14 px-6 border-b border-[#222] bg-black flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (projects.length === 0 && screens.length === 0) {
                  setShowNewProjectDrawer(true);
                  toast('Create a new project first to begin');
                  return;
                }
                setWorkplaceMode(false);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#181822] border border-[#2a2a36] text-[#ccc] hover:text-white hover:border-[#444] transition-colors"
            >
              <ArrowLeft size={13} />
              <span>Back to Canvas</span>
            </button>
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <span className="text-[#666]">My WorkPlace</span>
              <span className="text-[#444]">/</span>
              <span>{sectionLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {section !== 'team' && (
              <div className="flex items-center bg-[#16161e] border border-[#262632] rounded-lg p-0.5">
                <button
                  onClick={() => setViewMode('grid')}
                  title="Card Grid View"
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-[#262634] text-white' : 'text-[#666] hover:text-white'}`}
                >
                  <LayoutGrid size={13} />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  title="List View"
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'list' ? 'bg-[#262634] text-white' : 'text-[#666] hover:text-white'}`}
                >
                  <List size={13} />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Dashboard Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {section !== 'team' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects..."
                  className="w-full h-9 pl-9 pr-8 rounded-xl bg-[#111118] border border-[#242430] text-xs text-white placeholder-[#666] outline-none focus:border-white/30 transition-colors"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#666] hover:text-white"
                    title="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: 'All', dot: null },
                    { id: 'complete', label: 'Complete', dot: 'bg-emerald-400' },
                    { id: 'incomplete', label: 'Incomplete', dot: 'bg-rose-400' },
                    { id: 'running', label: 'Running', dot: 'bg-purple-400' },
                  ] as const
                ).map((pill) => {
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setStatusFilter(pill.id)}
                      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-[11px] font-medium border transition-colors ${
                        active
                          ? 'bg-white text-black border-white'
                          : 'bg-[#111118] text-[#aaa] border-[#242430] hover:text-white hover:border-[#3a3a4a]'
                      }`}
                    >
                      {pill.dot && <span className={`w-1.5 h-1.5 rounded-full ${pill.dot}`} />}
                      {pill.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    if (selectedProjectIds.length === 0) {
                      toast('Hover a folder and click the circle to select it');
                      return;
                    }
                    let deletedCount = 0;
                    for (const id of selectedProjectIds) {
                      if (id === '__active_working__' || id === activeProjectId) {
                        if (id !== '__active_working__') deleteProject(id);
                        newProject();
                        useStore.setState({ projectName: '', workplaceMode: true });
                        deletedCount++;
                      } else {
                        deleteProject(id);
                        deletedCount++;
                      }
                    }
                    setSelectedProjectIds([]);
                    if (deletedCount > 0) {
                      toast.success(`Deleted ${deletedCount} project${deletedCount === 1 ? '' : 's'}`);
                    }
                  }}
                  title="Delete selected projects"
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-[11px] font-medium border transition-colors ${
                    selectedProjectIds.length > 0
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 hover:bg-rose-500/30'
                      : 'bg-[#111118] text-[#aaa] border-[#242430] hover:text-rose-300 hover:border-rose-500/40'
                  }`}
                >
                  <Trash2 size={12} />
                  {selectedProjectIds.length > 0 ? `Delete (${selectedProjectIds.length})` : 'Delete'}
                </button>
              </div>
            </div>
          )}

          {section === 'team' ? (
            <div className="max-w-4xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Added Team Members ({teamMembers.length})
                  </h2>
                  <p className="text-xs text-[#777] mt-0.5">
                    Collaborators added to your workspace projects
                  </p>
                </div>
                <button
                  onClick={() => setActiveModal('invite')}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors"
                >
                  <UserPlus size={13} />
                  <span>Add Team Member</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {teamMembers.map((member) => {
                  const invited = formatDateTime(member.invitedAt);
                  return (
                    <div
                      key={member.id}
                      className="bg-[#14141b] border border-[#242430] rounded-2xl p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-xs font-bold text-sky-300">
                          {member.email.charAt(0).toUpperCase()}
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-white/5 text-[#bbb] border border-white/10">
                          {member.role}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-white truncate">{member.email}</div>
                        <div className="text-[11px] text-[#777] mt-1">
                          Added {invited.date} · {invited.time}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : filteredCards.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Sparkles size={34} className="text-[#444] mb-3" />
              <div className="text-sm font-medium text-[#ccc]">No projects found</div>
              <p className="text-xs text-[#666] mt-1">
                Generate a project on the canvas or create a new project to see it here.
              </p>
            </div>
          ) : (
            <div
              className={
                viewMode === 'grid'
                  ? 'flex flex-wrap items-start gap-3'
                  : 'flex flex-col gap-2 max-w-5xl'
              }
            >
              {filteredCards.map((card) => {
                const created = formatDateTime(card.createdAt);
                const updated = formatDateTime(card.updatedAt);
                const isWorking = card.status === 'working';
                const folderStatus: FolderStatus =
                  isWorking && generating
                    ? 'running'
                    : card.screensCount > 0
                      ? 'complete'
                      : 'incomplete';
                const statusBadgeLabel =
                  folderStatus === 'running'
                    ? 'Running'
                    : folderStatus === 'complete'
                      ? 'Complete'
                      : 'Incomplete';

                const isSelected = selectedProjectIds.includes(card.id);
                return (
                  <div
                    key={card.id}
                    onClick={() => {
                      if (isWorking) {
                        setWorkplaceMode(false);
                      } else {
                        loadProject(card.id);
                        toast.success(`Opened "${card.name}"`);
                      }
                    }}
                    className={`group relative p-2 cursor-pointer transition-opacity hover:opacity-90 rounded-xl ${
                      isSelected ? 'bg-white/5' : ''
                    } ${
                      viewMode === 'list'
                        ? 'flex items-center justify-between gap-3'
                        : 'flex flex-col items-start gap-1.5 w-36'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedProjectIds((prev) =>
                          prev.includes(card.id)
                            ? prev.filter((id) => id !== card.id)
                            : [...prev, card.id]
                        );
                      }}
                      title={isSelected ? 'Deselect folder' : 'Select folder'}
                      className={`absolute top-1.5 left-1.5 z-10 w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                        isSelected
                          ? 'bg-violet-500 border-violet-400 text-white opacity-100'
                          : 'bg-black/70 border-white/40 text-transparent opacity-0 group-hover:opacity-100 hover:border-white'
                      }`}
                    >
                      <Check size={10} strokeWidth={3} />
                    </button>

                    <div className={viewMode === 'list' ? 'flex items-center gap-2.5 min-w-0' : 'flex flex-col items-center gap-1 w-full'}>
                      <ProjectFolderIcon status={folderStatus} size={viewMode === 'list' ? 48 : 76} />
                      <h3 className="text-xs font-medium text-white truncate w-full text-center" title={card.name}>
                        {card.name}
                      </h3>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* ── Right-Side New Project Drawer ──────────────────────────────────── */}
      {showNewProjectDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          onClick={() => setShowNewProjectDrawer(false)}
        >
          <div
            className="absolute top-0 right-0 h-full w-full max-w-md bg-[#111117] border-l border-[#262632] shadow-2xl flex flex-col slide-in-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#22222c]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                  <Plus size={15} className="text-violet-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">New Project</h3>
                  <p className="text-[11px] text-[#777]">Create a project in My WorkPlace</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewProjectDrawer(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#888] hover:text-white hover:bg-[#20202a] transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveNewProject} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  Project Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="e.g. Ardha Analytics Dashboard"
                  className="w-full bg-[#171720] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500/60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  Company Name
                </label>
                <input
                  type="text"
                  value={newProjCompany}
                  onChange={(e) => setNewProjCompany(e.target.value)}
                  placeholder="e.g. Cloudangles INC"
                  className="w-full bg-[#171720] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500/60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  Tech Stack
                </label>
                <select
                  value={newProjTech}
                  onChange={(e) => setNewProjTech(e.target.value)}
                  className="w-full bg-[#171720] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-violet-500/60"
                >
                  {TECH_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newProjDesc}
                  onChange={(e) => setNewProjDesc(e.target.value)}
                  placeholder="Brief summary of the project..."
                  className="w-full bg-[#171720] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500/60 resize-none"
                />
              </div>

              {/* Add Members */}
              <div className="pt-2 border-t border-[#20202a]">
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  Add Members ({pendingMembers.length})
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="email"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPendingMember();
                      }
                    }}
                    placeholder="teammate@company.com"
                    className="flex-1 bg-[#171720] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500/60"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as TeamMember['role'])}
                    className="bg-[#171720] border border-[#2a2a36] rounded-lg px-2 py-2 text-xs text-[#ddd] outline-none"
                  >
                    <option value="editor">Editor</option>
                    <option value="commenter">Commenter</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddPendingMember}
                    className="px-3 py-2 rounded-lg text-xs font-medium bg-[#22222e] hover:bg-[#2c2c3c] text-white border border-[#323244] transition-colors"
                  >
                    Add
                  </button>
                </div>

                {pendingMembers.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {pendingMembers.map((m) => (
                      <div
                        key={m.email}
                        className="flex items-center justify-between bg-[#16161f] border border-[#252532] rounded-lg px-3 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-white truncate">{m.email}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 uppercase">
                            {m.role}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingMembers((prev) => prev.filter((item) => item.email !== m.email))
                          }
                          className="text-[#777] hover:text-rose-400 transition-colors ml-2"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-4 border-t border-[#20202a]">
                <button
                  type="button"
                  onClick={() => setShowNewProjectDrawer(false)}
                  className="flex-1 py-2.5 rounded-lg text-xs font-medium bg-[#181821] border border-[#2a2a36] text-[#ccc] hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Save size={13} />
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

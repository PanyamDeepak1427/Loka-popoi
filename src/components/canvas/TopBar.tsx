'use client';
import { useState, useRef } from 'react';
import { useStore } from '@/store/useStore';
import {
  Play, Download, Settings, Clock, LayoutTemplate,
  Save, FolderOpen, FilePlus, ChevronDown, Zap, FlaskConical,
  User, LogOut, LogIn, Moon, Sun, Bell, Check,
  Smartphone, Globe, Layers, Monitor, Rocket, Palette, RefreshCw, Code
} from 'lucide-react';
import toast from 'react-hot-toast';
import { openPreviewInNewTab } from '@/lib/previewSession';
import type { TargetPlatform } from '@/types';

const PLATFORM_OPTIONS: { value: TargetPlatform; label: string; icon: React.ReactNode; description: string }[] = [
  {
    value: 'web',
    label: 'Web',
    icon: <Globe size={13} />,
    description: 'Desktop-first (1440×900). Fixed layouts optimised for large screens.',
  },
  {
    value: 'mobile',
    label: 'Mobile',
    icon: <Smartphone size={13} />,
    description: 'Mobile-first (375×812). Touch-friendly UI with bottom nav & app patterns.',
  },
  {
    value: 'all',
    label: 'All',
    icon: <Layers size={13} />,
    description: 'Fully responsive. Adapts from mobile to desktop using fluid layouts.',
  },
];

export default function TopBar() {
  const {
    projectName, screens, activeModal,
    setActiveModal, saveProject, newProject, updateProjectName,
    projects, loadProject, history, historyIndex, undo, redo,
    setProtoScreenId, activePanel, setActivePanel,
    theme, setTheme,
    targetPlatform, setTargetPlatform,
    codeMode, setCodeMode,
    setTestRunMode,
    userName, userEmail,
  } = useStore();

  const [editingName, setEditingName] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPlatformMenu, setShowPlatformMenu] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [notifications, setNotifications] = useState([
    { id: 1, read: false, iconKey: 'rocket', title: 'Generation complete', desc: 'Your app screens are ready to preview.', time: '2m ago' },
    { id: 2, read: false, iconKey: 'save', title: 'Auto-save', desc: 'Project was saved automatically.', time: '10m ago' },
    { id: 3, read: true,  iconKey: 'palette', title: 'New template available', desc: 'Check out the new SaaS dashboard template.', time: '1h ago' },
    { id: 4, read: true,  iconKey: 'zap', title: 'Export ready', desc: 'Your last export is ready to download.', time: '3h ago' },
  ]);
  const nameRef = useRef<HTMLInputElement>(null);
  const unreadCount = notifications.filter(n => !n.read).length;

  const handleSave = () => {
    saveProject();
    toast.success('Project saved!');
  };

  const handleRunProto = () => {
    if (!screens.length) { toast.error('Add screens first!'); return; }
    const opened = openPreviewInNewTab(screens[0].id);
    if (!opened) {
      setProtoScreenId(screens[0].id);
      setActiveModal('prototype');
    }
  };

  const currentPlatform = PLATFORM_OPTIONS.find(p => p.value === targetPlatform)!;

  return (
    <header className="w-full h-12 bg-black border-b border-white/10 flex items-center px-2.5 sm:px-3 gap-1.5 lg:gap-2 flex-shrink-0 z-50 text-white min-w-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 mr-1 select-none group cursor-pointer flex-shrink-0" title="POPOI">
        <img
          src="/popoi-logo.png"
          alt="POPOI"
          className="h-8 w-auto object-contain select-none flex-shrink-0 rounded-lg"
        />
      </div>

      <div className="h-4 w-px bg-white/[.09] mx-1.5 hidden sm:block flex-shrink-0" />

      {/* File menu */}
      <div className="relative flex-shrink-0">
        <button onClick={() => setShowProjects(!showProjects)}
          className="flex items-center gap-1 px-2 py-1 rounded text-xs text-white hover:bg-[#141414] transition-colors">
          File <ChevronDown size={10} />
        </button>
        {showProjects && (
          <div className="absolute top-8 left-0 w-52 bg-[#1c1c1c] border border-[#2a2a2a] rounded-lg shadow-2xl z-50 py-1 fade-in">
            <div className="px-3 py-1 text-[10px] text-[#555] uppercase tracking-wider font-semibold">File</div>
            {[
              { label: 'New Project', icon: <FilePlus size={12} />, action: newProject },
              { label: 'Save Project', icon: <Save size={12} />, action: handleSave, shortcut: '⌘S' },
              { label: 'Templates', icon: <LayoutTemplate size={12} />, action: () => setActiveModal('templates') },
            ].map((item) => (
              <button key={item.label} onClick={() => { item.action(); setShowProjects(false); }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-[#bbb] hover:bg-[#2a2a2a] hover:text-white transition-colors">
                <div className="flex items-center gap-2">{item.icon}{item.label}</div>
                {item.shortcut && <span className="text-[#555]">{item.shortcut}</span>}
              </button>
            ))}
            {projects.length > 0 && (
              <>
                <div className="h-px bg-[#222] mx-2 my-1" />
                <div className="px-3 py-1 text-[10px] text-[#555] uppercase tracking-wider font-semibold">Recent</div>
                {projects.slice(-5).reverse().map((p) => (
                  <button key={p.id} onClick={() => { loadProject(p.id); setShowProjects(false); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#888] hover:bg-[#2a2a2a] hover:text-white transition-colors">
                    <FolderOpen size={12} /><span className="truncate">{p.name}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <div className="h-5 w-px bg-[#2a2a2a] mx-1" />

      {/* Project Name */}
      <div className="flex items-center gap-2 min-w-0 flex-shrink">
        {editingName ? (
          <input ref={nameRef} autoFocus value={projectName}
            onChange={(e) => updateProjectName(e.target.value)}
            onBlur={() => setEditingName(false)}
            onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
            className="bg-[#111] border border-[#555] rounded-lg px-3 py-1 text-sm text-white text-center w-36 sm:w-48 outline-none" />
        ) : (
          <button onClick={() => setEditingName(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg text-xs sm:text-sm text-[#ddd] hover:border-[#444] hover:text-white transition-colors max-w-[110px] sm:max-w-[160px] lg:max-w-[200px] min-w-0">
            <span className="truncate">{projectName}</span>
            <span className="text-[#555] text-xs flex-shrink-0">✎</span>
          </button>
        )}
      </div>

      {/* ── Platform Switcher ── */}
      <div className="hidden md:flex items-center mx-1 lg:mx-2 flex-shrink-0">
        {/* Inline pill switcher */}
        <div className="flex items-center bg-[#0f0f0f] border border-[#2a2a2a] rounded-xl p-0.5 gap-0.5">
          {PLATFORM_OPTIONS.map((opt) => {
            const isActive = targetPlatform === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => {
                  setTargetPlatform(opt.value);
                  toast.success(`Platform: ${opt.label}`, { duration: 1500 });
                }}
                title={opt.description}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-[#262626] text-white border border-[#444] shadow-sm'
                    : 'text-[#666] hover:text-[#aaa] hover:bg-[#1a1a1a]'
                }`}
              >
                {opt.icon}
                <span className="hidden sm:block">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tooltip / description hint */}
        <div className="ml-2 hidden xl:flex items-center gap-1.5 text-[10px] text-[#666] max-w-[165px]">
          {currentPlatform.value === 'web' && <Monitor size={12} className="flex-shrink-0 text-[#888]" />}
          {currentPlatform.value === 'mobile' && <Smartphone size={12} className="flex-shrink-0 text-[#888]" />}
          {currentPlatform.value === 'all' && <RefreshCw size={12} className="flex-shrink-0 text-[#888]" />}
          <span className="truncate leading-tight">{currentPlatform.description.split('.')[0]}</span>
        </div>
      </div>

      {/* Spacer */}
      <div className="flex-1 min-w-2" />

      {/* Right side controls */}
      <div className="flex items-center gap-1.5 lg:gap-2 flex-shrink-0">

        {/* Design ↔ Code Toggle Switch */}
        <div className="flex items-center bg-[#0f0f0f] border border-[#2a2a2a] rounded-xl p-0.5 gap-0.5 flex-shrink-0">
          <button
            onClick={() => {
              setCodeMode(false);
              toast.success('Switched to Design Mode', { duration: 1500 });
            }}
            className={`flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-all duration-200 ${
              !codeMode
                ? 'bg-[#262626] text-white border border-[#444] shadow-sm'
                : 'text-[#888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            Design
          </button>
          <button
            onClick={() => {
              setCodeMode(true);
              toast.success('Switched to Code Mode', { duration: 1500 });
            }}
            className={`flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-all duration-200 ${
              codeMode
                ? 'bg-[#262626] text-white border border-[#444] shadow-sm'
                : 'text-[#888] hover:text-white hover:bg-[#1a1a1a]'
            }`}
          >
            Code
          </button>
        </div>

        <button onClick={() => setActiveModal('history')} title="History"
          className="hidden md:flex w-8 h-8 items-center justify-center rounded-lg text-white hover:bg-[#141414] transition-colors flex-shrink-0">
          <Clock size={15} />
        </button>

        <div className="hidden sm:block h-5 w-px bg-[#222] mx-0.5 flex-shrink-0" />

        <button onClick={() => setTestRunMode(true)} title="Test the Application"
          className="hidden sm:flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-white border border-[#2a2a2a] hover:border-white/30 hover:bg-[#141414] transition-colors whitespace-nowrap flex-shrink-0">
          <FlaskConical size={13} className="flex-shrink-0" />
          <span className="hidden lg:inline">Test Run</span>
        </button>

        <button onClick={() => setActiveModal('export')} title="Export Code"
          className="hidden sm:flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-white border border-[#2a2a2a] hover:border-white/30 hover:bg-[#141414] transition-colors whitespace-nowrap flex-shrink-0">
          <Download size={13} className="flex-shrink-0" />
          <span className="hidden lg:inline">Export</span>
        </button>

        <button onClick={handleRunProto} disabled={!screens.length}
          className={`flex-shrink-0 flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${screens.length ? 'bg-white text-black hover:bg-neutral-200 shadow-sm' : 'bg-[#1c1c1c] text-[#555] cursor-not-allowed'}`}>
          <Play size={13} className="flex-shrink-0" />
          <span className="hidden sm:inline">Preview</span>
        </button>

        {/* GitHub Login */}
        <a
          href="https://github.com/login"
          target="_blank"
          rel="noopener noreferrer"
          title="Sign in with GitHub"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-white border border-[#2a2a2a] hover:border-white/30 hover:bg-[#141414] transition-colors flex-shrink-0"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
          </svg>
        </a>

        {/* Notifications */}
        <div className="relative flex-shrink-0 mr-0.5">
          <button
            onClick={() => { setShowNotifications(!showNotifications); }}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-white hover:bg-[#141414] transition-colors relative"
            title="Notifications"
          >
            <Bell size={15} />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 w-4 h-4 bg-white text-black rounded-full text-[9px] font-bold flex items-center justify-center leading-none">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute top-10 right-0 w-80 bg-[#1c1c1c] border border-[#2a2a2a] rounded-xl shadow-2xl z-50 fade-in overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#2a2a2a]">
                <div className="flex items-center gap-2">
                  <Bell size={13} className="text-white" />
                  <span className="text-sm font-semibold text-white">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 bg-white/10 text-white text-[10px] font-bold rounded-full">{unreadCount} new</span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={() => setNotifications(prev => prev.map(n => ({ ...n, read: true })))}
                    className="flex items-center gap-1 text-[10px] text-[#666] hover:text-white transition-colors"
                  >
                    <Check size={10} /> Mark all read
                  </button>
                )}
              </div>

              {/* List */}
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="py-10 text-center text-[#555] text-xs">No notifications</div>
                ) : (
                  notifications.map(n => (
                    <button
                      key={n.id}
                      onClick={() => setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x))}
                      className={`w-full flex items-start gap-3 px-4 py-3 hover:bg-[#222] transition-colors text-left border-b border-[#1a1a1a] last:border-0 ${
                        !n.read ? 'bg-white/5' : ''
                      }`}
                    >
                      <span className="flex-shrink-0 mt-0.5 text-[#a1a1aa]">
                        {n.iconKey === 'rocket' && <Rocket size={15} />}
                        {n.iconKey === 'save' && <Save size={15} />}
                        {n.iconKey === 'palette' && <Palette size={15} />}
                        {n.iconKey === 'zap' && <Zap size={15} />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className={`text-xs font-medium truncate ${!n.read ? 'text-white' : 'text-[#888]'}`}>{n.title}</p>
                          {!n.read && <span className="w-1.5 h-1.5 bg-white rounded-full flex-shrink-0" />}
                        </div>
                        <p className="text-[10px] text-[#555] mt-0.5 truncate">{n.desc}</p>
                        <p className="text-[10px] text-[#444] mt-1">{n.time}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 border-t border-[#222]">
                <button
                  onClick={() => { setNotifications([]); setShowNotifications(false); }}
                  className="w-full text-[10px] text-[#555] hover:text-[#888] transition-colors text-center"
                >
                  Clear all notifications
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {(showProjects || showNotifications) && <div className="fixed inset-0 z-40" onClick={() => { setShowProjects(false); setShowNotifications(false); }} />}
    </header>
  );
}

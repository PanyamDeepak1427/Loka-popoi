'use client';
import { useState, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { MousePointer2, MessageSquare, Trash2, GitBranch, CheckSquare, UserPlus, ChevronLeft, ChevronRight, Briefcase, Layers, SlidersHorizontal, User, Settings, LogOut, LogIn, Cpu, BookOpen } from 'lucide-react';
import { Tool } from '@/types';
import toast from 'react-hot-toast';

const tools: { id: Tool; icon: React.ReactNode; label: string; shortcut: string }[] = [
  { id: 'cursor', icon: <MousePointer2 size={16} />, label: 'Select & Move', shortcut: 'V' },
  { id: 'connect', icon: <GitBranch size={16} />, label: 'Connect Screens', shortcut: 'C' },
  { id: 'comment', icon: <MessageSquare size={16} />, label: 'Add Comment', shortcut: 'M' },
  { id: 'delete', icon: <Trash2 size={16} />, label: 'Delete', shortcut: 'Del' },
];

export default function Toolbar() {
  const { activeTool, setActiveTool, setActiveModal, setWorkplaceMode, setProviderSettingsMode, setDocumentationMode, activePanel, setActivePanel, selectAll, deleteSelected, selectedIds, userName, userEmail } = useStore();
  const [isMaximized, setIsMaximized] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('toolbar-expanded');
    if (saved === 'true') {
      setIsMaximized(true);
    }
  }, []);

  const toggleMaximize = () => {
    setIsMaximized((prev) => {
      const next = !prev;
      localStorage.setItem('toolbar-expanded', String(next));
      return next;
    });
  };

  const getButtonClass = (isActive: boolean) => {
    return `h-9 rounded-lg flex items-center transition-all ${
      isMaximized ? 'w-full px-3 justify-start gap-3' : 'w-9 justify-center'
    } ${
      isActive
        ? 'bg-[#1a1a1a] text-white border border-white/25 shadow-sm'
        : 'text-white border border-transparent hover:bg-[#141414]'
    }`;
  };

  const getInviteClass = () => {
    return `h-9 rounded-lg flex items-center transition-all ${
      isMaximized ? 'w-full px-3 justify-start gap-3' : 'w-9 justify-center'
    } text-white hover:bg-[#141414] border border-transparent hover:border-[#2a2a2a]`;
  };

  const getCheckSquareClass = () => {
    return `h-9 rounded-lg flex items-center transition-all ${
      isMaximized ? 'w-full px-3 justify-start gap-3' : 'w-9 justify-center'
    } text-white hover:bg-[#141414] border border-transparent hover:border-[#2a2a2a]`;
  };

  return (
    <div className={`relative bg-black border-r border-[#222] flex flex-col pt-11 pb-3 gap-1 flex-shrink-0 transition-all duration-300 ease-in-out ${
      showProfileMenu ? 'z-[120]' : 'z-40'
    } ${
      isMaximized ? 'w-56 items-stretch px-2' : 'w-12 items-center px-1'
    }`}>
      {/* Expand/Collapse Toggle on top-right edge */}
      <button
        onClick={toggleMaximize}
        title={isMaximized ? "Collapse Toolbar" : "Expand Toolbar"}
        className="absolute -right-3 top-2.5 w-6 h-6 rounded-full bg-black border border-[#333] flex items-center justify-center text-white hover:bg-[#1a1a1a] hover:border-white/40 shadow-md z-50 transition-all"
      >
        {isMaximized ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
      </button>

      {/* My WorkPlace button on top of Select & Move */}
      <button
        onClick={() => setWorkplaceMode(true)}
        title="My WorkPlace"
        className={getInviteClass()}
      >
        <Briefcase size={16} />
        {isMaximized && (
          <span className="text-xs font-medium text-left truncate flex-1">My WorkPlace</span>
        )}
      </button>

      <div className={`bg-[#2a2a2a] transition-all ${isMaximized ? 'w-full h-px my-1' : 'w-6 h-px my-1'}`} />

      {/* Tool buttons */}
      {tools.map((tool) => (
        <button key={tool.id} onClick={() => {
          if (tool.id === 'delete' && selectedIds.length > 0) {
            deleteSelected();
            setActiveTool('cursor');
          } else {
            setActiveTool(tool.id);
          }
        }}
          title={`${tool.label} (${tool.shortcut})`}
          className={getButtonClass(activeTool === tool.id)}>
          {tool.icon}
          {isMaximized && (
            <>
              <span className="text-xs font-medium text-left truncate flex-1">{tool.label}</span>
              <span className="text-[10px] text-[#555] font-mono">{tool.shortcut}</span>
            </>
          )}
        </button>
      ))}

      {/* Collaboration buttons separator */}
      <div className={`bg-[#2a2a2a] transition-all ${isMaximized ? 'w-full h-px my-1' : 'w-6 h-px my-1'}`} />

      {/* Collaboration buttons */}
      <button
        onClick={() => setActiveModal('invite')}
        title="Invite Team Members"
        className={getInviteClass()}
      >
        <UserPlus size={14} />
        {isMaximized && (
          <span className="text-xs font-medium text-left truncate flex-1">Invite Team</span>
        )}
      </button>

      {/* Select all separator */}
      <div className={`bg-[#2a2a2a] transition-all ${isMaximized ? 'w-full h-px my-1' : 'w-6 h-px my-1'}`} />

      {/* Select All */}
      <button
        onClick={selectAll}
        title="Select All (⌘A)"
        className={getCheckSquareClass()}
      >
        <CheckSquare size={14} />
        {isMaximized && (
          <>
            <span className="text-xs font-medium text-left truncate flex-1">Select All</span>
            <span className="text-[10px] text-[#555] font-mono">⌘A</span>
          </>
        )}
      </button>

      {/* Panels moved from Right Sidebar: Screens & Inspector */}
      <div className={`bg-[#2a2a2a] transition-all ${isMaximized ? 'w-full h-px my-1' : 'w-6 h-px my-1'}`} />

      <button
        onClick={() => setActivePanel(activePanel === 'screens' ? 'none' : 'screens')}
        title="Pages & Technology"
        className={getButtonClass(activePanel === 'screens')}
      >
        <Layers size={14} />
        {isMaximized && (
          <span className="text-xs font-medium text-left truncate flex-1">Screens</span>
        )}
      </button>

      <button
        onClick={() => setActivePanel(activePanel === 'inspector' ? 'none' : 'inspector')}
        title="Inspector"
        className={getButtonClass(activePanel === 'inspector')}
      >
        <SlidersHorizontal size={14} />
        {isMaximized && (
          <span className="text-xs font-medium text-left truncate flex-1">Inspector</span>
        )}
      </button>

      <div className="flex-1" />

      <div className={`bg-[#2a2a2a] transition-all ${isMaximized ? 'w-full h-px my-1' : 'w-6 h-px my-1'}`} />

      {/* Profile Menu at bottom of left navbar */}
      <div className={`relative ${isMaximized ? 'w-full px-1' : 'flex justify-center'}`}>
        <button
          onClick={() => setShowProfileMenu(!showProfileMenu)}
          title={isLoggedIn ? (userName || 'Profile') : 'Guest User'}
          className={`h-9 rounded-lg flex items-center transition-all text-white hover:bg-[#141414] ${
            isMaximized ? 'w-full px-2 justify-start gap-2.5' : 'w-9 justify-center'
          }`}
        >
          <span className="w-7 h-7 rounded-full bg-[#1a1a1a] border border-white/25 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
            {isLoggedIn ? (userName?.trim()?.charAt(0)?.toUpperCase() || 'A') : <User size={13} />}
          </span>
          {isMaximized && (
            <span className="text-xs font-medium text-white truncate">
              {isLoggedIn ? (userName || 'Alex Developer') : 'Guest User'}
            </span>
          )}
        </button>

        {showProfileMenu && (
          <>
            <div className="fixed inset-0 z-[110]" onClick={() => setShowProfileMenu(false)} />
            <div className="absolute bottom-0 left-full ml-2 w-48 bg-[#141414] border border-[#2a2a2a] rounded-lg shadow-2xl z-[120] py-1 fade-in">
              <div className="px-3 py-2 border-b border-[#2a2a2a] mb-1">
                <div className="text-sm text-white font-medium">{isLoggedIn ? (userName || 'Alex Developer') : 'Guest User'}</div>
                <div className="text-[10px] text-[#999] truncate">{isLoggedIn ? (userEmail || 'alex@example.com') : 'Not logged in'}</div>
              </div>

              <button
                onClick={() => { setActiveModal('settings'); setShowProfileMenu(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white hover:bg-[#222] transition-colors"
              >
                <Settings size={12} /> Settings
              </button>

              <button
                onClick={() => { setProviderSettingsMode(true); setShowProfileMenu(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white hover:bg-[#222] transition-colors"
              >
                <Cpu size={12} /> Provider Settings
              </button>

              <button
                onClick={() => { setDocumentationMode(true); setShowProfileMenu(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white hover:bg-[#222] transition-colors"
              >
                <BookOpen size={12} /> Documentation
              </button>

              <button
                onClick={() => { setActiveModal('feedback'); setShowProfileMenu(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white hover:bg-[#222] transition-colors"
              >
                <MessageSquare size={12} /> Feedback
              </button>

              <div className="h-px bg-[#2a2a2a] mx-2 my-1" />

              {isLoggedIn ? (
                <button
                  onClick={() => {
                    setIsLoggedIn(false);
                    sessionStorage.removeItem('isLoggedIn');
                    localStorage.removeItem('isLoggedIn');
                    toast.success('Logged out successfully');
                    setShowProfileMenu(false);
                    window.location.replace('/login');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <LogOut size={12} /> Logout
                </button>
              ) : (
                <button
                  onClick={() => {
                    setIsLoggedIn(true);
                    sessionStorage.setItem('isLoggedIn', 'true');
                    localStorage.setItem('isLoggedIn', 'true');
                    toast.success('Logged in successfully');
                    setShowProfileMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-green-400 hover:bg-green-500/10 transition-colors"
                >
                  <LogIn size={12} /> Login
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

'use client';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '@/store/useStore';
import { generateProjectFiles, ProjectFile } from '@/lib/projectFiles';
import {
  Folder, FolderOpen, File, FileCode, FileJson,
  FileText, Copy, Check, ChevronRight, ChevronDown, Search, X, Code,
  Settings, Play, Terminal, Edit3, Eye, Save, Files, GitBranch, ShieldAlert
} from 'lucide-react';
import toast from 'react-hot-toast';
import Editor, { DiffEditor } from '@monaco-editor/react';

function getMonacoLanguage(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'tsx' || ext === 'ts') return 'typescript';
  if (ext === 'jsx' || ext === 'js' || ext === 'mjs' || ext === 'cjs') return 'javascript';
  if (ext === 'json') return 'json';
  if (ext === 'css') return 'css';
  if (ext === 'scss') return 'scss';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (ext === 'yml' || ext === 'yaml') return 'yaml';
  if (ext === 'xml') return 'xml';
  if (ext === 'py') return 'python';
  if (ext === 'java') return 'java';
  if (ext === 'c' || ext === 'h') return 'c';
  if (ext === 'cpp' || ext === 'cc' || ext === 'cxx' || ext === 'hpp') return 'cpp';
  if (ext === 'go') return 'go';
  if (ext === 'rs') return 'rust';
  if (ext === 'sql') return 'sql';
  if (ext === 'sh' || ext === 'bash' || ext === 'zsh') return 'shell';
  if (ext === 'ps1' || ext === 'psm1') return 'powershell';
  return 'plaintext';
}

interface EditorSettings {
  fontSize: number;
  fontFamily: string;
  tabSize: number;
  wordWrap: 'on' | 'off';
  minimap: boolean;
  lineNumbers: 'on' | 'off';
  autoFormat: boolean;
  theme: 'vs-dark' | 'hc-black' | 'light';
}

const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  fontSize: 13,
  fontFamily: "Consolas, 'Courier New', monospace",
  tabSize: 2,
  wordWrap: 'off',
  minimap: true,
  lineNumbers: 'on',
  autoFormat: true,
  theme: 'vs-dark',
};

interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
  content?: string;
}

export default function CodeWorkspace() {
  const {
    projectName,
    screens,
    techStack,
    customProjectFiles,
    updateCustomProjectFile,
    setCodeEditorContext,
    pendingCodeDiff,
    setPendingCodeDiff,
  } = useStore();

  const [activeSidebarTab, setActiveSidebarTab] = useState<'explorer' | 'search' | 'settings'>('explorer');

  // Load and merge default files with custom edits & AI-created files
  const projectFiles = useMemo(() => {
    const defaults = generateProjectFiles(projectName, screens, techStack);
    const defaultPaths = new Set(defaults.map((f) => f.path));
    const merged = defaults.map(file => ({
      ...file,
      content: customProjectFiles[file.path] !== undefined ? customProjectFiles[file.path] : file.content
    }));
    for (const [extraPath, extraContent] of Object.entries(customProjectFiles)) {
      if (!defaultPaths.has(extraPath)) {
        merged.push({
          name: extraPath.split('/').pop() || extraPath,
          path: extraPath,
          content: extraContent,
        });
      }
    }
    return merged;
  }, [projectName, screens, techStack, customProjectFiles]);

  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<string>('');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(['frontend', 'backend', 'backend/src', 'frontend/src', 'frontend/src/app'])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  // Per-file draft state preserves unsaved edits when switching tabs
  const [draftContents, setDraftContents] = useState<Record<string, string>>({});
  const [isEditing, setIsEditing] = useState(true);
  const [cursorPos, setCursorPos] = useState({ ln: 1, col: 1 });
  const [selectionLines, setSelectionLines] = useState(0);
  const [selectedText, setSelectedText] = useState('');
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_EDITOR_SETTINGS;
    try {
      const raw = localStorage.getItem('popoi_monaco_settings');
      return raw ? { ...DEFAULT_EDITOR_SETTINGS, ...JSON.parse(raw) } : DEFAULT_EDITOR_SETTINGS;
    } catch {
      return DEFAULT_EDITOR_SETTINGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('popoi_monaco_settings', JSON.stringify(editorSettings));
    } catch {
      // ignore storage errors
    }
  }, [editorSettings]);

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const draftContentsRef = useRef(draftContents);
  draftContentsRef.current = draftContents;

  // Initialize with README.md open
  useEffect(() => {
    if (projectFiles.length > 0 && !activeTab) {
      const readme = projectFiles.find(f => f.path === 'README.md') || projectFiles[0];
      setOpenTabs([readme.path]);
      setActiveTab(readme.path);
    }
  }, [projectFiles, activeTab]);

  const activeFile = useMemo(() => {
    const found = projectFiles.find(f => f.path === activeTab);
    if (found) return found;
    if (pendingCodeDiff && pendingCodeDiff.filePath === activeTab) {
      return {
        name: activeTab.split('/').pop() || activeTab,
        path: activeTab,
        content: pendingCodeDiff.originalContent,
      };
    }
    return null;
  }, [projectFiles, activeTab, pendingCodeDiff]);

  const currentEditorValue = useMemo(() => {
    if (!activeFile) return '';
    return draftContents[activeFile.path] !== undefined
      ? draftContents[activeFile.path]
      : activeFile.content;
  }, [activeFile, draftContents]);

  const isActiveFileDirty = useMemo(() => {
    if (!activeFile) return false;
    return draftContents[activeFile.path] !== undefined && draftContents[activeFile.path] !== activeFile.content;
  }, [activeFile, draftContents]);

  // Publish active editor context to Zustand for the POPOI AI Assistant
  useEffect(() => {
    if (!activeFile) {
      setCodeEditorContext(null);
      return;
    }
    setCodeEditorContext({
      activeFilePath: activeFile.path,
      language: getMonacoLanguage(activeFile.name),
      selectedText,
      selectionLineCount: selectionLines,
      cursorLine: cursorPos.ln,
      cursorColumn: cursorPos.col,
      fileContent: currentEditorValue,
    });
  }, [activeFile, selectedText, selectionLines, cursorPos, currentEditorValue, setCodeEditorContext]);

  // Convert flat files list to a tree structure
  const fileTree = useMemo(() => {
    const root: TreeNode = { name: projectName, path: '', type: 'folder', children: [] };

    // Filter files by search query if explorer query is active
    const filteredFiles = searchQuery
      ? projectFiles.filter(f => 
          f.path.toLowerCase().includes(searchQuery.toLowerCase()) || 
          f.content.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : projectFiles;

    for (const file of filteredFiles) {
      const parts = file.path.split('/');
      let current = root;

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const isLast = i === parts.length - 1;
        const currentPath = parts.slice(0, i + 1).join('/');

        let existing = current.children?.find((c) => c.name === part);

        if (!existing) {
          existing = {
            name: part,
            path: currentPath,
            type: isLast ? 'file' : 'folder',
            ...(isLast ? { content: file.content } : { children: [] }),
          };
          current.children?.push(existing);
          
          // Sort folders first, then files alphabetically
          current.children?.sort((a, b) => {
            if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
            return a.name.localeCompare(b.name);
          });
        }

        current = existing;
      }
    }

    return root;
  }, [projectFiles, searchQuery, projectName]);

  const toggleFolder = (path: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const openFile = (path: string) => {
    if (!openTabs.includes(path)) {
      setOpenTabs(prev => [...prev, path]);
    }
    setActiveTab(path);
  };

  // Auto-open target tab when AI proposes a diff (including new files)
  useEffect(() => {
    if (!pendingCodeDiff?.filePath) return;
    const targetPath = pendingCodeDiff.filePath;
    setOpenTabs((prev) => (prev.includes(targetPath) ? prev : [...prev, targetPath]));
    setActiveTab(targetPath);
  }, [pendingCodeDiff]);

  const closeTab = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const fileObj = projectFiles.find((f) => f.path === path);
    const hasUnsaved =
      draftContents[path] !== undefined && fileObj && draftContents[path] !== fileObj.content;
    if (hasUnsaved) {
      const discard = window.confirm(
        `"${path.split('/').pop()}" has unsaved changes. Close tab and discard changes?`
      );
      if (!discard) return;
    }
    setDraftContents((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
    const remaining = openTabs.filter(t => t !== path);
    setOpenTabs(remaining);
    
    if (activeTab === path) {
      if (remaining.length > 0) {
        setActiveTab(remaining[remaining.length - 1]);
      } else {
        setActiveTab('');
      }
    }
  };

  // Save edits back to global Zustand store (and Electron workspace if active)
  const saveFileByPath = async (targetPath: string, contentToSave: string) => {
    if (!targetPath) return;
    updateCustomProjectFile(targetPath, contentToSave);
    setDraftContents((prev) => {
      const next = { ...prev };
      delete next[targetPath];
      return next;
    });
    try {
      const desktop = (window as unknown as {
        popoiDesktop?: {
          workspace?: { writeFile: (relPath: string, content: string) => Promise<{ ok: boolean; error?: string }> };
        };
      }).popoiDesktop;
      if (desktop?.workspace?.writeFile) {
        await desktop.workspace.writeFile(targetPath, contentToSave);
      }
    } catch {
      // Browser / non-workspace mode uses Zustand project store
    }
    toast.success(`Saved ${targetPath.split('/').pop()}`);
  };

  const handleSaveEdits = () => {
    if (!activeTab) return;
    void saveFileByPath(activeTab, currentEditorValue);
  };

  const copyCode = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(currentEditorValue);
    setCopied(true);
    toast.success('Code copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  // Icon selector based on extension/type with refined gray shades
  const getFileIcon = (name: string) => {
    const ext = name.split('.').pop() || '';
    if (['tsx', 'ts', 'js', 'jsx'].includes(ext)) {
      return <FileCode size={15} className="text-[#b4b4b4]" />;
    }
    if (ext === 'json') {
      return <FileJson size={15} className="text-[#8e8e8e]" />;
    }
    if (ext === 'md') {
      return <FileText size={15} className="text-[#9e9e9e]" />;
    }
    return <File size={15} className="text-[#787878]" />;
  };

  // Simple syntax highlighter for View Mode
  const highlightedCode = useMemo(() => {
    const content = activeFile ? activeFile.content : '';
    let html = content
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Comments
    html = html.replace(/(\/\/.*)/g, '<span class="text-[#6a9955] font-normal">$1</span>');
    html = html.replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="text-[#6a9955] font-normal">$1</span>');

    // Keywords
    const keywords = /\b(import|export|from|const|let|var|function|return|interface|class|type|default|async|await|try|catch|if|else|for|while|new|typeof|instanceof|extends|implements|as)\b/g;
    html = html.replace(keywords, '<span class="text-[#569cd6] font-semibold">$1</span>');

    // String literals
    html = html.replace(/(['"`](?:\\.|[^\\])*?['"`])/g, '<span class="text-[#ce9178]">$1</span>');

    // Numbers
    html = html.replace(/\b(\d+)\b/g, '<span class="text-[#b5cea8]">$1</span>');

    // HTML/React tags
    html = html.replace(/&lt;([A-Z][a-zA-Z0-9]*)/g, '&lt;<span class="text-[#4fc1ff] font-medium">$1</span>');
    html = html.replace(/&lt;([a-z]+)/g, '&lt;<span class="text-[#9cdcfe]">$1</span>');
    html = html.replace(/&lt;\/([A-Z][a-zA-Z0-9]*)/g, '&lt;\/<span class="text-[#4fc1ff] font-medium">$1</span>');
    html = html.replace(/&lt;\/([a-z]+)/g, '&lt;\/<span class="text-[#9cdcfe]">$1</span>');

    return html;
  }, [activeFile]);

  // Recursively render file tree
  const renderTree = (node: TreeNode, depth: number = 0): React.ReactNode => {
    if (node.path === '' && node.children) {
      return node.children.map(child => renderTree(child, depth));
    }

    const isFolder = node.type === 'folder';
    const isExpanded = expandedFolders.has(node.path);
    const isActive = activeTab === node.path;

    return (
      <div key={node.path} className="select-none">
        <div
          onClick={() => isFolder ? toggleFolder(node.path) : openFile(node.path)}
          style={{ paddingLeft: `${depth * 12 + 10}px` }}
          className={`flex items-center gap-1.5 py-1 text-[11px] cursor-pointer hover:bg-[#2a2d2e] transition-colors ${
            isActive ? 'bg-[#37373d] text-white' : 'text-[#cccccc] hover:text-white'
          }`}
        >
          {isFolder ? (
            <>
              {isExpanded ? <ChevronDown size={12} className="text-[#858585]" /> : <ChevronRight size={12} className="text-[#858585]" />}
              {isExpanded ? <FolderOpen size={14} className="text-[#a0a0a0]" /> : <Folder size={14} className="text-[#a0a0a0]" />}
            </>
          ) : (
            <>
              <div className="w-3" />
              {getFileIcon(node.name)}
            </>
          )}
          <span className="truncate">{node.name}</span>
        </div>

        {isFolder && isExpanded && node.children && (
          <div className="flex flex-col">
            {node.children.map(child => renderTree(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex overflow-hidden bg-[#1e1e1e] border-t border-[#2d2d2d] h-full">
      {/* 1. VS Code Activity Bar (Leftmost) */}
      <div className="w-12 bg-[#333333] flex flex-col items-center py-2 justify-between flex-shrink-0 select-none">
        <div className="flex flex-col gap-4 w-full items-center">
          <button
            onClick={() => setActiveSidebarTab('explorer')}
            title="Explorer"
            className={`w-10 h-10 flex items-center justify-center rounded transition-all relative ${
              activeSidebarTab === 'explorer' ? 'text-white' : 'text-[#858585] hover:text-white'
            }`}
          >
            <Files size={20} />
            {activeSidebarTab === 'explorer' && (
              <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-white" />
            )}
          </button>
          <button
            onClick={() => setActiveSidebarTab('search')}
            title="Search"
            className={`w-10 h-10 flex items-center justify-center rounded transition-all relative ${
              activeSidebarTab === 'search' ? 'text-white' : 'text-[#858585] hover:text-white'
            }`}
          >
            <Search size={20} />
            {activeSidebarTab === 'search' && (
              <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-white" />
            )}
          </button>
        </div>

        <div className="flex flex-col gap-2 items-center">
          <button
            onClick={() => setActiveSidebarTab('settings')}
            title="Settings"
            className={`w-10 h-10 flex items-center justify-center rounded transition-all relative ${
              activeSidebarTab === 'settings' ? 'text-white' : 'text-[#858585] hover:text-white'
            }`}
          >
            <Settings size={20} />
            {activeSidebarTab === 'settings' && (
              <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-white" />
            )}
          </button>
        </div>
      </div>

      {/* 2. VS Code Sidebar Explorer / Panels */}
      <div className="w-60 bg-[#252526] flex flex-col flex-shrink-0 border-r border-[#1e1e1e]">
        {activeSidebarTab === 'explorer' && (
          <>
            <div className="px-4 py-2 flex items-center justify-between border-b border-[#252526] bg-[#252526]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#bbbbbb]">EXPLORER</span>
              <span className="text-[9px] bg-[#333333] text-[#aaaaaa] px-1 rounded font-mono">
                {projectFiles.length} files
              </span>
            </div>

            <div className="px-3 py-1 bg-[#383838]/30 flex items-center gap-1">
              <ChevronDown size={12} className="text-[#858585]" />
              <span className="text-[10px] font-bold text-[#e1e1e1] uppercase tracking-wide truncate">
                {projectName} Workspace
              </span>
            </div>

            {/* File search inline */}
            <div className="px-2 py-1.5 bg-[#252526]">
              <div className="flex items-center gap-1 px-1.5 py-1 bg-[#3c3c3c] border border-[#6b6b6b]/30 rounded text-[11px]">
                <Search size={11} className="text-[#858585]" />
                <input
                  type="text"
                  placeholder="Filter explorer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent border-none text-[#cccccc] placeholder-[#7a7a7a] outline-none text-[11px]"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-[#858585] hover:text-white">
                    <X size={10} />
                  </button>
                )}
              </div>
            </div>

            {/* Tree View */}
            <div className="flex-1 overflow-y-auto py-1 font-mono scrollbar-thin">
              {fileTree.children && fileTree.children.length > 0 ? (
                renderTree(fileTree)
              ) : (
                <div className="text-center py-6 text-[#858585] text-[11px]">
                  No matching files
                </div>
              )}
            </div>
          </>
        )}

        {activeSidebarTab === 'search' && (
          <div className="p-3 flex flex-col h-full">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#bbbbbb] mb-3">SEARCH FILES</span>
            <div className="flex items-center gap-1.5 px-2 py-1.5 bg-[#3c3c3c] border border-[#6b6b6b]/30 rounded text-[11px]">
              <Search size={13} className="text-[#858585]" />
              <input
                type="text"
                placeholder="Search text in files..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border-none text-[#cccccc] placeholder-[#7a7a7a] outline-none text-[11px]"
              />
            </div>
            <div className="flex-1 overflow-y-auto mt-3 font-mono">
              {searchQuery ? (
                <div className="text-[10px] text-[#888]">
                  {projectFiles.filter(f => f.content.toLowerCase().includes(searchQuery.toLowerCase())).map(f => (
                    <div key={f.path} onClick={() => openFile(f.path)} className="py-1 px-1.5 hover:bg-[#37373d] cursor-pointer rounded text-[#ccc] truncate flex items-center gap-1.5">
                      <Search size={11} className="flex-shrink-0 text-[#858585]" />
                      <span className="truncate">{f.path}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-[#858585]">Type a search query to search across folders.</span>
              )}
            </div>
          </div>
        )}

        {activeSidebarTab === 'settings' && (
          <div className="p-4 overflow-y-auto flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#bbbbbb] block mb-3">EDITOR SETTINGS</span>
            <div className="flex flex-col gap-3 text-xs text-[#ccc]">
              <div>
                <label className="text-[#858585] block text-[10px]">Framework</label>
                <div className="font-mono bg-[#3c3c3c] p-1.5 rounded mt-1 text-[11px]">{techStack}</div>
              </div>
              <div>
                <label className="text-[#858585] block text-[10px]">Font Size ({editorSettings.fontSize}px)</label>
                <input
                  type="range"
                  min={11}
                  max={18}
                  value={editorSettings.fontSize}
                  onChange={(e) => setEditorSettings((s) => ({ ...s, fontSize: Number(e.target.value) }))}
                  className="w-full mt-1 accent-indigo-500"
                />
              </div>
              <div>
                <label className="text-[#858585] block text-[10px]">Font Family</label>
                <select
                  value={editorSettings.fontFamily}
                  onChange={(e) => setEditorSettings((s) => ({ ...s, fontFamily: e.target.value }))}
                  className="w-full font-mono bg-[#3c3c3c] border border-[#555] p-1.5 rounded mt-1 text-[11px] text-[#e0e0e0]"
                >
                  <option value="Consolas, 'Courier New', monospace">Consolas</option>
                  <option value="'Cascadia Code', Consolas, monospace">Cascadia Code</option>
                  <option value="'Fira Code', monospace">Fira Code</option>
                  <option value="ui-monospace, SFMono-Regular, Menlo, monospace">System Mono</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[#858585] block text-[10px]">Tab Size</label>
                  <select
                    value={editorSettings.tabSize}
                    onChange={(e) => setEditorSettings((s) => ({ ...s, tabSize: Number(e.target.value) }))}
                    className="w-full font-mono bg-[#3c3c3c] border border-[#555] p-1 rounded mt-1 text-[11px] text-[#e0e0e0]"
                  >
                    <option value={2}>2 spaces</option>
                    <option value={4}>4 spaces</option>
                  </select>
                </div>
                <div>
                  <label className="text-[#858585] block text-[10px]">Theme</label>
                  <select
                    value={editorSettings.theme}
                    onChange={(e) => setEditorSettings((s) => ({ ...s, theme: e.target.value as EditorSettings['theme'] }))}
                    className="w-full font-mono bg-[#3c3c3c] border border-[#555] p-1 rounded mt-1 text-[11px] text-[#e0e0e0]"
                  >
                    <option value="vs-dark">POPOI Dark</option>
                    <option value="hc-black">High Contrast</option>
                    <option value="light">Light</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span>Word Wrap</span>
                <input
                  type="checkbox"
                  checked={editorSettings.wordWrap === 'on'}
                  onChange={(e) => setEditorSettings((s) => ({ ...s, wordWrap: e.target.checked ? 'on' : 'off' }))}
                />
              </label>
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span>Minimap</span>
                <input
                  type="checkbox"
                  checked={editorSettings.minimap}
                  onChange={(e) => setEditorSettings((s) => ({ ...s, minimap: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span>Line Numbers</span>
                <input
                  type="checkbox"
                  checked={editorSettings.lineNumbers === 'on'}
                  onChange={(e) => setEditorSettings((s) => ({ ...s, lineNumbers: e.target.checked ? 'on' : 'off' }))}
                />
              </label>
              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span>Auto Format</span>
                <input
                  type="checkbox"
                  checked={editorSettings.autoFormat}
                  onChange={(e) => setEditorSettings((s) => ({ ...s, autoFormat: e.target.checked }))}
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 3. Main Editor Area */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[#1e1e1e]">
        {/* Editor Tabs bar */}
        <div className="flex items-center bg-[#252526] overflow-x-auto scrollbar-hide select-none">
          {openTabs.map(path => {
            const name = path.split('/').pop() || '';
            const isActive = activeTab === path;
            const fileObj = projectFiles.find((f) => f.path === path);
            const isDirty = Boolean(fileObj && draftContents[path] !== undefined && draftContents[path] !== fileObj.content);
            const hasCustomEdits = customProjectFiles[path] !== undefined;

            return (
              <div
                key={path}
                onClick={() => openFile(path)}
                className={`flex items-center gap-2 px-3 py-2 text-[11px] border-r border-[#1e1e1e] cursor-pointer transition-colors relative ${
                  isActive 
                    ? 'bg-[#1e1e1e] text-white border-t border-t-white' 
                    : 'text-[#969696] bg-[#2d2d2d] hover:bg-[#2b2b2b] hover:text-[#cccccc]'
                }`}
              >
                {getFileIcon(name)}
                <span className="max-w-[140px] truncate font-mono">{name}</span>
                {isDirty ? (
                  <span className="w-2 h-2 bg-amber-400 rounded-full flex-shrink-0" title="Unsaved changes" />
                ) : hasCustomEdits ? (
                  <span className="w-1.5 h-1.5 bg-white/70 rounded-full flex-shrink-0" title="Saved locally" />
                ) : null}
                <button
                  onClick={(e) => closeTab(path, e)}
                  className="p-0.5 rounded hover:bg-[#3c3c3c] text-[#858585] hover:text-white"
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}
          {openTabs.length === 0 && (
            <div className="px-4 py-2.5 text-[10px] text-[#858585]">No files open in editor</div>
          )}
        </div>

        {/* Editor Content Area */}
        {activeFile ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Editor Top Info Bar */}
            <div className="px-4 py-1.5 border-b border-[#252526] bg-[#1e1e1e] flex items-center justify-between">
              <span className="text-[10px] text-[#858585] font-mono select-all">
                {projectName} / {activeFile.path}
              </span>
              
              <div className="flex items-center gap-2">
                {/* Save button for editor mode */}
                {isEditing ? (
                  <button
                    onClick={handleSaveEdits}
                    className={`flex items-center gap-1 px-2 py-0.5 border text-white rounded text-[11px] transition-all font-medium ${
                      isActiveFileDirty
                        ? 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400'
                        : 'bg-[#2d2d2d] hover:bg-[#3d3d3d] border-[#444]'
                    }`}
                  >
                    <Save size={11} />
                    Save File
                  </button>
                ) : (
                  <button
                    onClick={() => setIsEditing(true)}
                    className="flex items-center gap-1 px-2 py-0.5 bg-[#2d2d2d] hover:bg-[#3d3d3d] border border-[#444] rounded text-[11px] text-[#ccc] hover:text-white transition-all font-medium"
                  >
                    <Edit3 size={11} />
                    Edit Code
                  </button>
                )}

                {/* Edit Mode / View Mode Switcher */}
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="flex items-center gap-1 px-2 py-0.5 bg-[#2d2d2d] hover:bg-[#3d3d3d] border border-[#444] rounded text-[11px] text-[#ccc] hover:text-white transition-all font-medium"
                >
                  {isEditing ? (
                    <>
                      <Eye size={11} />
                      Preview
                    </>
                  ) : (
                    <>
                      <Edit3 size={11} />
                      Source
                    </>
                  )}
                </button>

                <button
                  onClick={copyCode}
                  className="flex items-center gap-1 px-2 py-0.5 bg-[#2d2d2d] hover:bg-[#3d3d3d] border border-[#444] rounded text-[11px] text-[#ccc] hover:text-white transition-all"
                >
                  {copied ? (
                    <>
                      <Check size={11} className="text-green-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy size={11} />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Pending AI Diff Proposal Banner */}
            {pendingCodeDiff && pendingCodeDiff.filePath === activeFile.path && (
              <div className="px-4 py-2 bg-[#23232c] border-b border-indigo-500/40 flex items-center justify-between gap-3">
                <div className="text-[11px] text-[#e0e0e0] truncate">
                  <span className="font-semibold text-indigo-300">AI Proposed Changes:</span>{' '}
                  {pendingCodeDiff.summary}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => {
                      void saveFileByPath(pendingCodeDiff.filePath, pendingCodeDiff.proposedContent);
                      setPendingCodeDiff(null);
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium"
                  >
                    Apply
                  </button>
                  <button
                    onClick={() => setPendingCodeDiff(null)}
                    className="px-2.5 py-1 rounded bg-[#333] hover:bg-[#444] text-[#ccc] text-[11px] font-medium"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}

            {/* Monaco Editor / Diff View */}
            <div className="flex-1 flex overflow-hidden bg-[#1e1e1e] relative">
              {pendingCodeDiff && pendingCodeDiff.filePath === activeFile.path ? (
                <DiffEditor
                  height="100%"
                  width="100%"
                  language={getMonacoLanguage(activeFile.name)}
                  original={pendingCodeDiff.originalContent}
                  modified={pendingCodeDiff.proposedContent}
                  theme={editorSettings.theme}
                  options={{
                    readOnly: true,
                    fontSize: editorSettings.fontSize,
                    fontFamily: editorSettings.fontFamily,
                    renderSideBySide: true,
                    automaticLayout: true,
                  }}
                />
              ) : (
                <Editor
                  height="100%"
                  width="100%"
                  path={activeFile.path}
                  language={getMonacoLanguage(activeFile.name)}
                  value={currentEditorValue}
                  theme={editorSettings.theme}
                  onChange={(val) => {
                    const currentPath = activeTabRef.current;
                    if (!currentPath) return;
                    if (!isEditing) setIsEditing(true);
                    setDraftContents((prev) => ({ ...prev, [currentPath]: val ?? '' }));
                  }}
                  onMount={(editor, monaco) => {
                    editor.onDidChangeCursorPosition((e: { position: { lineNumber: number; column: number } }) => {
                      setCursorPos({ ln: e.position.lineNumber, col: e.position.column });
                    });
                    editor.onDidChangeCursorSelection((e: {
                      selection: {
                        isEmpty: () => boolean;
                        startLineNumber: number;
                        endLineNumber: number;
                      };
                    }) => {
                      const sel = e.selection;
                      if (sel.isEmpty()) {
                        setSelectionLines(0);
                        setSelectedText('');
                      } else {
                        const lineCount = Math.max(1, sel.endLineNumber - sel.startLineNumber + 1);
                        setSelectionLines(lineCount);
                        setSelectedText(editor.getModel()?.getValueInRange(sel as never) || '');
                      }
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                      const currentPath = activeTabRef.current;
                      if (currentPath) {
                        void saveFileByPath(currentPath, editor.getValue());
                      }
                    });
                  }}
                  options={{
                    readOnly: !isEditing,
                    fontSize: editorSettings.fontSize,
                    tabSize: editorSettings.tabSize,
                    wordWrap: editorSettings.wordWrap,
                    lineNumbers: editorSettings.lineNumbers,
                    formatOnPaste: editorSettings.autoFormat,
                    formatOnType: editorSettings.autoFormat,
                    minimap: { enabled: editorSettings.minimap },
                    automaticLayout: true,
                    scrollBeyondLastLine: false,
                    smoothScrolling: true,
                    cursorBlinking: 'smooth',
                    fontFamily: editorSettings.fontFamily,
                    padding: { top: 12, bottom: 12 },
                  }}
                  loading={
                    <div className="flex-1 flex items-center justify-center text-xs text-[#858585]">
                      Loading editor…
                    </div>
                  }
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <Code size={48} className="text-[#3c3c3c] mb-3" />
            <h3 className="text-sm font-semibold text-[#858585] mb-1">No File Open</h3>
            <p className="text-xs text-[#555] max-w-sm">
              Double click or select a file in the workspace explorer to open it.
            </p>
          </div>
        )}

        {/* 4. Editor Status Bar at the bottom */}
        <div className="h-5 bg-[#181818] border-t border-[#2d2d2d] text-[#888] flex items-center justify-between px-3 text-[10px] select-none flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <GitBranch size={11} />
              <span>main*</span>
            </div>
            {activeFile && (
              <span className={isActiveFileDirty ? 'text-amber-400 font-medium' : 'text-emerald-400/90'}>
                {isActiveFileDirty ? 'Unsaved' : 'Saved'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 font-mono">
            {activeFile && (
              <>
                <span>
                  Ln {cursorPos.ln}, Col {cursorPos.col}
                  {selectionLines > 0 ? ` (${selectionLines} sel)` : ''}
                </span>
                <span>Spaces: {editorSettings.tabSize}</span>
                <span>UTF-8</span>
                <span className="capitalize">{getMonacoLanguage(activeFile.name)}</span>
              </>
            )}
            <div className="flex items-center gap-1 bg-[#262626] border border-[#383838] text-[#e0e0e0] px-2 py-0.5 rounded font-sans font-semibold">
              <Play size={10} /> Running
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

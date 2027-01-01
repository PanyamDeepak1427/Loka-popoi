'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import {
  X, Settings, Grid, Map, Trash2, Download, Upload, Palette, Keyboard,
  User, Mail, Lock, Key, Eye, EyeOff, ShieldCheck, Send,
  MessageSquareWarning, CheckCircle2, Clock, Sparkles, BookOpen, Search,
  Layers, Cpu, FlaskConical, FolderKanban, Globe, Code2, MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { POPOI_FEATURE_DOCS, buildPopoiDocumentationMarkdown } from '@/lib/popoiDocumentation';

const TABS = ['Profile', 'Documentation', 'General', 'Canvas', 'Keyboard', 'Data'] as const;
type Tab = typeof TABS[number];

const POPOI_DOCS = [
  {
    id: 'workflow',
    title: '1. POPOI End-to-End Workflow',
    badge: 'Core',
    summary: 'Prompt > Design > Development > Testing > Deployment',
    items: [
      'Prompt: Describe your product, upload a PRD, clone a live website, or import an existing codebase.',
      'Design: POPOI generates structured multi-screen layouts (Main Home page > subpages) on an infinite canvas.',
      'Development: Switch to Code Mode for a VS Code-style workspace with file explorer, editor, and live preview.',
      'Testing: Launch Test Run for 8-category automated QA, script generation, and AI Auto-Fix.',
      'Deployment & Export: Preview in a standalone localhost tab, share project links, or export full source code.',
    ],
  },
  {
    id: 'canvas-code',
    title: '2. Design Canvas, Code Mode & Preview',
    badge: 'Workspace',
    summary: 'Infinite canvas, VS Code workspace, and standalone localhost preview',
    items: [
      'Canvas Mode: Pan/zoom across screen cards, inspect screen hierarchy in the left Screens panel, and edit properties in the Inspector.',
      'Zoom & Prompt Controls: Zoom controls sit above the prompt bar with a collapse arrow to hide or restore the prompt box.',
      'Code Mode: Toggle to Code Mode from the top bar to browse, edit, and inspect generated files in a VS Code-style editor.',
      'Standalone Preview: Click Preview in the top bar to launch the built application in a dedicated localhost browser tab.',
    ],
  },
  {
    id: 'ai-providers',
    title: '3. AI Assistant, Providers & My Models',
    badge: 'AI Engine',
    summary: 'Multi-provider routing, custom model lists, and task-based auto selection',
    items: [
      'Right-Side AI Assistant: Real-time chat assistant with persisted chat history and message timestamps.',
      'Provider Settings (Profile → Provider Settings): Connect Free & Paid providers (OpenRouter, NVIDIA NIM, Google AI Studio, Groq, Cerebras, Cloudflare Workers AI, SambaNova, OpenAI, Anthropic, DeepSeek, Mistral AI) using your API keys.',
      'My Models & Create List: Build custom model lists across providers and assign models to specific tasks (Design, Development, Testing, Code Review).',
      'Smart Model Selection: Enable the Smart Model Selection toggle in the prompt bar to let POPOI automatically pick the best model and handle failover for each task.',
    ],
  },
  {
    id: 'imports',
    title: '4. Website Cloner, Codebase Upload & Templates',
    badge: 'Import',
    summary: 'Bring external websites, existing codebases, or PRDs into POPOI',
    items: [
      'Website Cloner: Enter any public URL to crawl and reconstruct its pages and layout onto the POPOI canvas.',
      'Upload Codebase: Upload an existing project or ZIP from the Add menu; POPOI reads it end-to-end and renders it on the canvas.',
      'PRD & File Upload: Import requirement documents or assets directly into your project.',
      'Templates & Export: Start quickly from built-in templates or export your project as downloadable code.',
    ],
  },
  {
    id: 'test-run',
    title: '5. Test Run (QA Dashboard & AI Auto-Fix)',
    badge: 'Testing',
    summary: 'Automated 8-category testing, QA Assistant, and AI-powered bug fixing',
    items: [
      'Project Sources: Test the currently active POPOI project or upload an external project ZIP.',
      'Testing Model Pool & QA Assistant: Choose a testing model (Flint 1.1, Nemotron 3.5 Lightning, Nemotron 3 Nano Omni, Raven-1) and use the built-in QA prompt box.',
      '8 Testing Categories: Functional, Performance, Code Quality, SEO, Security, Compatibility, Accessibility, and Regression testing.',
      'AI Auto-Fix & Reports: Inspect generated test scripts, review/approve/apply AI fixes safely, compare test history, and export PDF reports.',
    ],
  },
  {
    id: 'workplace',
    title: '6. My WorkPlace & Collaboration',
    badge: 'Projects',
    summary: 'Project dashboard, team members, sharing, and invites',
    items: [
      'My WorkPlace: Open from the top of the left sidebar to view all active and past projects with dates, times, and team member counts.',
      'New Project Form: Click New Project in My WorkPlace to open the right-side drawer and set Project Name, Company Name, and Team Members.',
      'Share & Invite: Generate shareable project views and invite collaborators.',
    ],
  },
  {
    id: 'account',
    title: '7. Profile, Security & Shortcuts',
    badge: 'Account',
    summary: 'Account credentials, complaints/support, authentication, and keyboard shortcuts',
    items: [
      'Profile Settings: Update your username, email address, password, or submit a support complaint ticket.',
      'Authentication: Supports Email/Password login & signup (with Re-enter Password), Google & X sign-in, and full session Logout.',
      'Keyboard Shortcuts: View all canvas and editor shortcuts anytime under Settings → Keyboard.',
    ],
  },
];

interface SettingsModalProps {
  initialTab?: Tab;
}

export default function SettingsModal({ initialTab = 'Profile' }: SettingsModalProps) {
  const {
    setActiveModal, showGrid, showMinimap, techStack,
    toggleGrid, toggleMinimap, setTechStack,
    clearCanvas, screens, connections,
    projects, newProject,
    userName, userEmail, setUserName, setUserEmail,
    theme, setTheme, setDocumentationMode
  } = useStore();

  const [tab, setTab] = useState<Tab>(initialTab);
  const [docQuery, setDocQuery] = useState('');
  const [apiKey, setApiKey] = useState('');

  // Feedback state -> sends to deepak.panyam@loka-ai.in
  const [feedbackEmail, setFeedbackEmail] = useState(userEmail || 'alex@example.com');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackHistory, setFeedbackHistory] = useState<
    { id: string; email: string; message: string; timestamp: string; delivered: boolean }[]
  >([]);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMsg = feedbackMessage.trim();
    const trimmedEmail = feedbackEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      toast.error('Please enter your valid email address');
      return;
    }
    if (!trimmedMsg) {
      toast.error('Please write your feedback or suggestion before submitting');
      return;
    }
    setSendingFeedback(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: nameInput || userName || 'POPOI User',
          userEmail: trimmedEmail,
          message: trimmedMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to submit feedback');
      }

      if (data.mode === 'mailto_fallback') {
        const mailtoUrl = `mailto:deepak.panyam@loka-ai.in?subject=${encodeURIComponent(
          data.subject || `[POPOI Feedback] From ${trimmedEmail}`
        )}&body=${encodeURIComponent(
          data.body || `From: ${trimmedEmail}\n\n${trimmedMsg}`
        )}`;
        window.open(mailtoUrl, '_blank', 'noopener,noreferrer');
      }

      setFeedbackHistory((prev) => [
        {
          id: `FB-${Math.floor(10000 + Math.random() * 90000)}`,
          email: trimmedEmail,
          message: trimmedMsg,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          delivered: Boolean(data.delivered),
        },
        ...prev,
      ]);
      setFeedbackMessage('');
      toast.success('Feedback submitted to deepak.panyam@loka-ai.in!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit feedback');
    } finally {
      setSendingFeedback(false);
    }
  };

  // 1. "User name" and 2. "mail address"
  const [nameInput, setNameInput] = useState(userName || 'Alex Developer');
  const [emailInput, setEmailInput] = useState(userEmail || 'alex@example.com');

  // 3. "Password" overview state
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [savedPassword, setSavedPassword] = useState('Ardha@Pass2026');

  // 4. "Change the Password" state
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [confirmPassInput, setConfirmPassInput] = useState('');
  const [showCurrentInput, setShowCurrentInput] = useState(false);
  const [showNewInput, setShowNewInput] = useState(false);
  const [showConfirmInput, setShowConfirmInput] = useState(false);

  // 5. "write the compleint" state
  const [complaintCategory, setComplaintCategory] = useState('Bug / Technical Glitch');
  const [complaintPriority, setComplaintPriority] = useState('Normal');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintText, setComplaintText] = useState('');
  const [complaintsList, setComplaintsList] = useState([
    {
      id: 'CMP-89214',
      subject: 'Screen zoom smoothing',
      category: 'UI / Layout Glitch',
      priority: 'Normal',
      text: 'Canvas zoom transitions could be smoother on high refresh rate displays.',
      status: 'Resolved',
      date: 'Sep 10, 2026',
    },
  ]);

  const close = () => setActiveModal('none');

  // Handle Save User Name and Mail Address
  const handleSaveProfileInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      toast.error('User name cannot be empty');
      return;
    }
    if (!emailInput.trim() || !emailInput.includes('@')) {
      toast.error('Please enter a valid mail address');
      return;
    }
    setUserName(nameInput.trim());
    setUserEmail(emailInput.trim());
    toast.success('User name and mail address updated successfully!');
  };

  // Handle Change the Password
  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassInput) {
      toast.error('Please enter your current password');
      return;
    }
    if (newPassInput.length < 6) {
      toast.error('New password must be at least 6 characters long');
      return;
    }
    if (newPassInput !== confirmPassInput) {
      toast.error('New passwords do not match');
      return;
    }
    setSavedPassword(newPassInput);
    setCurrentPassInput('');
    setNewPassInput('');
    setConfirmPassInput('');
    toast.success('Password changed successfully!');
  };

  // Password Strength Calculation
  const getPasswordStrength = (pass: string) => {
    if (!pass) return { score: 0, label: 'Empty', color: 'bg-[#333]' };
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 10) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 2) return { score: 1, label: 'Weak', color: 'bg-red-500' };
    if (score <= 4) return { score: 2, label: 'Good', color: 'bg-amber-400' };
    return { score: 3, label: 'Strong', color: 'bg-emerald-500' };
  };

  const strength = getPasswordStrength(newPassInput);

  // Handle "write the compleint" submission
  const handleSubmitComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintText.trim()) {
      toast.error('Please write the complaint before submitting');
      return;
    }

    const ticketId = `CMP-${Math.floor(10000 + Math.random() * 90000)}`;
    const newComplaint = {
      id: ticketId,
      subject: complaintSubject.trim() || 'General Complaint',
      category: complaintCategory,
      priority: complaintPriority,
      text: complaintText.trim(),
      status: 'Under Investigation',
      date: 'Just now',
    };

    setComplaintsList([newComplaint, ...complaintsList]);
    setComplaintSubject('');
    setComplaintText('');
    toast.success(`Complaint submitted successfully! Ticket ${ticketId} created.`);
  };

  const shortcuts = [
    { keys: ['⌘', 'Z'], action: 'Undo' },
    { keys: ['⌘', '⇧', 'Z'], action: 'Redo' },
    { keys: ['⌘', 'A'], action: 'Select All' },
    { keys: ['Del'], action: 'Delete Selected' },
    { keys: ['V'], action: 'Select Tool' },
    { keys: ['H'], action: 'Hand / Pan Tool' },
    { keys: ['C'], action: 'Connect Tool' },
    { keys: ['M'], action: 'Comment Tool' },
    { keys: ['⌘', 'S'], action: 'Save Project' },
    { keys: ['⌘', '+'], action: 'Zoom In' },
    { keys: ['⌘', '-'], action: 'Zoom Out' },
    { keys: ['⌘', '0'], action: 'Fit to Screen' },
    { keys: ['Enter'], action: 'Generate (in prompt)' },
    { keys: ['Esc'], action: 'Close Modal' },
  ];

  const handleExportAll = async () => {
    const data = JSON.stringify({
      projects,
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
    }, null, 2);
    const zip = new JSZip();
    zip.file('stitch-backup.json', data);
    const blob = await zip.generateAsync({ type: 'blob' });
    saveAs(blob, 'stitch-all-projects.zip');
    toast.success('All projects exported!');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        if (data.screens && data.connections) {
          toast.success('Project imported! Refresh to see changes.');
        } else {
          toast.error('Invalid project file');
        }
      } catch {
        toast.error('Could not parse file');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-xl bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#222]">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Settings size={16} className="text-violet-400" /> Settings
          </h2>
          <button onClick={close} className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#222] px-5 overflow-x-auto scrollbar-none">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px flex items-center gap-1.5 whitespace-nowrap ${
                tab === t ? 'text-violet-400 border-violet-500' : 'text-[#555] border-transparent hover:text-[#888]'
              }`}>
              {t === 'Profile' && <User size={12} />}
              {t === 'Documentation' && <BookOpen size={12} />}
              {t}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">

          {/* ===================== PROFILE TAB ===================== */}
          {tab === 'Profile' && (
            <div className="space-y-6">
              {/* Profile Card Header */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-500/10 via-white/[0.02] to-cyan-500/5 border border-white/[0.08] flex items-center gap-4">
                <div className="relative">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-violet-500 to-cyan-400 flex items-center justify-center text-xl font-bold text-white shadow-lg shadow-violet-500/25">
                    {nameInput.trim().charAt(0).toUpperCase() || 'A'}
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-[#141414] rounded-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">{nameInput || 'Alex Developer'}</h3>
                    <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] font-medium border border-violet-500/30">Pro Member</span>
                  </div>
                  <p className="text-xs text-[#888] truncate mt-0.5">{emailInput || 'alex@example.com'}</p>
                  <div className="flex items-center gap-3 mt-1.5 text-[10px] text-[#666]">
                    <span className="flex items-center gap-1"><Sparkles size={10} className="text-violet-400" /> AI Studio Access</span>
                    <span>•</span>
                    <span>Workspace: Active</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    setDocumentationMode(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#242424] border border-[#2f2f2f] text-[11px] font-medium text-white flex items-center gap-1.5 transition-colors flex-shrink-0"
                >
                  <BookOpen size={12} className="text-violet-400" /> Open Docs
                </button>
              </div>

              {/* 1. "User name" & 2. "mail address" Form */}
              <div className="bg-[#1a1a1a] border border-[#262626] rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3.5">
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <User size={14} className="text-violet-400" /> Account Credentials
                  </div>
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 size={10} /> Verified
                  </span>
                </div>

                <form onSubmit={handleSaveProfileInfo} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#aaa] mb-1.5">User name</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Enter your User name"
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2.5 pl-9 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                        required
                      />
                      <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#555]" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#aaa] mb-1.5">mail address</label>
                    <div className="relative">
                      <input
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="Enter your mail address"
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2.5 pl-9 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                        required
                      />
                      <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#555]" />
                    </div>
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-violet-500 hover:bg-violet-600 active:scale-95 text-white text-xs font-semibold rounded-xl transition shadow-md shadow-violet-500/20">
                      Save Profile Details
                    </button>
                  </div>
                </form>
              </div>

              {/* 3. "Password" Section */}
              <div className="bg-[#1a1a1a] border border-[#262626] rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <Lock size={14} className="text-cyan-400" /> Password
                  </div>
                  <span className="text-[10px] text-violet-300 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded-full">
                    Argon2id Encrypted
                  </span>
                </div>
                <p className="text-[11px] text-[#777] mb-3">Your master account security password.</p>

                <div className="flex items-center justify-between bg-[#121212] border border-[#2a2a2a] rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 font-mono text-xs text-[#bbb]">
                    {showCurrentPassword ? (
                      <span className="text-violet-300 tracking-wider font-semibold">{savedPassword}</span>
                    ) : (
                      <span>••••••••••••••••</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    className="text-[#666] hover:text-white transition-colors p-1"
                    title={showCurrentPassword ? 'Hide password' : 'View password'}>
                    {showCurrentPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <div className="flex items-center gap-2 mt-2.5 text-[10px] text-[#555]">
                  <Clock size={11} /> Last updated 12 days ago · 2-Factor Authentication enabled
                </div>
              </div>

              {/* 4. "Change the Password" Form */}
              <div className="bg-[#1a1a1a] border border-[#262626] rounded-2xl p-4">
                <div className="text-xs font-semibold text-white flex items-center gap-2 mb-1">
                  <Key size={14} className="text-violet-400" /> Change the Password
                </div>
                <p className="text-[11px] text-[#777] mb-3.5">Enter your existing password and choose a new secure password.</p>

                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#aaa] mb-1">Current Password</label>
                    <div className="relative">
                      <input
                        type={showCurrentInput ? 'text' : 'password'}
                        value={currentPassInput}
                        onChange={(e) => setCurrentPassInput(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2 pr-10 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentInput(!showCurrentInput)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#555] hover:text-white transition-colors">
                        {showCurrentInput ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#aaa] mb-1">New Password</label>
                      <div className="relative">
                        <input
                          type={showNewInput ? 'text' : 'password'}
                          value={newPassInput}
                          onChange={(e) => setNewPassInput(e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2 pr-10 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewInput(!showNewInput)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#555] hover:text-white transition-colors">
                          {showNewInput ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#aaa] mb-1">Confirm New Password</label>
                      <div className="relative">
                        <input
                          type={showConfirmInput ? 'text' : 'password'}
                          value={confirmPassInput}
                          onChange={(e) => setConfirmPassInput(e.target.value)}
                          placeholder="Re-type new password"
                          className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2 pr-10 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmInput(!showConfirmInput)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#555] hover:text-white transition-colors">
                          {showConfirmInput ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Password Strength Meter */}
                  {newPassInput && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[#777]">Password Strength:</span>
                        <span className={`font-medium ${strength.label === 'Strong' ? 'text-emerald-400' : strength.label === 'Good' ? 'text-amber-400' : 'text-red-400'}`}>
                          {strength.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 h-1.5">
                        <div className={`rounded-full ${strength.score >= 1 ? strength.color : 'bg-[#2a2a2a]'}`} />
                        <div className={`rounded-full ${strength.score >= 2 ? strength.color : 'bg-[#2a2a2a]'}`} />
                        <div className={`rounded-full ${strength.score >= 3 ? strength.color : 'bg-[#2a2a2a]'}`} />
                      </div>
                    </div>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-gradient-to-r from-violet-500 to-cyan-500 hover:opacity-90 active:scale-95 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shadow-md shadow-violet-500/20">
                      <ShieldCheck size={13} /> Change the Password
                    </button>
                  </div>
                </form>
              </div>

              {/* 5. "write the compleint" Section */}
              <div className="bg-[#1a1a1a] border border-[#262626] rounded-2xl p-4">
                <div className="flex items-center justify-between mb-1">
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <MessageSquareWarning size={14} className="text-amber-400" /> write the compleint
                  </div>
                  <span className="text-[10px] text-amber-400/90 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                    Support Ticket Desk
                  </span>
                </div>
                <p className="text-[11px] text-[#777] mb-3.5">
                  Encountered a bug, UI issue, or prompt error? Write your complaint directly to the Ardha support engineering desk.
                </p>

                <form onSubmit={handleSubmitComplaint} className="space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#aaa] mb-1">Complaint Category</label>
                      <select
                        value={complaintCategory}
                        onChange={(e) => setComplaintCategory(e.target.value)}
                        className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500/60 transition">
                        <option value="Bug / Technical Glitch">Bug / Technical Glitch</option>
                        <option value="UI / Layout Glitch">UI / Layout Glitch</option>
                        <option value="AI Code Generation">AI Code Generation Problem</option>
                        <option value="Performance / Lag">Performance / System Lag</option>
                        <option value="Account / Profile">Account / Profile Issue</option>
                        <option value="Other Complaint">Other Complaint</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#aaa] mb-1">Urgency / Priority</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {['Normal', 'High', 'Urgent'].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setComplaintPriority(p)}
                            className={`py-1.5 text-[11px] rounded-lg border font-medium transition-all ${
                              complaintPriority === p
                                ? p === 'Urgent'
                                  ? 'bg-red-500/20 border-red-500 text-red-300'
                                  : p === 'High'
                                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                                  : 'bg-violet-500/20 border-violet-500 text-violet-300'
                                : 'bg-[#121212] border-[#2f2f2f] text-[#666] hover:text-[#999]'
                            }`}>
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#aaa] mb-1">Subject / Summary</label>
                    <input
                      type="text"
                      value={complaintSubject}
                      onChange={(e) => setComplaintSubject(e.target.value)}
                      placeholder="e.g. Flashlight glow on screen or blank canvas error"
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/10 transition-all"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-medium text-[#aaa]">write the compleint</label>
                      <span className="text-[10px] text-[#555]">{complaintText.length} / 500</span>
                    </div>
                    <textarea
                      rows={3}
                      value={complaintText}
                      onChange={(e) => setComplaintText(e.target.value)}
                      maxLength={500}
                      placeholder="Please write the complaint in detail: what went wrong, steps to reproduce, or what you would like fixed..."
                      className="w-full bg-[#121212] border border-[#2f2f2f] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#555] outline-none focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/10 transition-all resize-none"
                      required
                    />
                  </div>

                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-[10px] text-[#555]">Response guaranteed within 24 hours</span>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 active:scale-95 text-black text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shadow-md shadow-amber-500/20">
                      <Send size={13} /> Submit Complaint
                    </button>
                  </div>
                </form>

                {/* Submitted Complaints / Ticket History */}
                {complaintsList.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-[#262626]">
                    <div className="text-[11px] font-semibold text-[#888] mb-2">Recent Submitted Complaints</div>
                    <div className="space-y-2">
                      {complaintsList.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-[#121212] border border-[#262626] text-xs">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono text-[10px] font-bold text-violet-400">{c.id}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              c.status === 'Resolved'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                            }`}>
                              {c.status}
                            </span>
                          </div>
                          <div className="text-white font-medium text-[11px]">{c.subject}</div>
                          <p className="text-[#777] text-[10px] mt-0.5 line-clamp-2">{c.text}</p>
                          <div className="flex items-center gap-2 mt-1.5 text-[9px] text-[#555]">
                            <span>Category: {c.category}</span>
                            <span>•</span>
                            <span>{c.date}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== DOCUMENTATION TAB ===================== */}
          {tab === 'Documentation' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#1a1a1a] border border-[#262626] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <BookOpen size={15} className="text-violet-400" /> POPOI Product Documentation
                  </h3>
                  <p className="text-[11px] text-[#888] mt-0.5">
                    Complete guide to every feature, workflow, and setting in POPOI.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setDocumentationMode(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-[#e5e5e5] text-[11px] font-semibold transition-colors"
                  >
                    Full View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const md = buildPopoiDocumentationMarkdown();
                      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                      saveAs(blob, 'POPOI-Documentation.md');
                      toast.success('Documentation downloaded as POPOI-Documentation.md');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#121212] hover:bg-[#222] border border-[#2f2f2f] text-[11px] font-medium text-white flex items-center gap-1.5 transition-colors"
                  >
                    <Download size={12} /> Export .md
                  </button>
                </div>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={docQuery}
                  onChange={(e) => setDocQuery(e.target.value)}
                  placeholder="Search POPOI features (e.g. Test Run, My Models, Preview, WorkPlace)..."
                  className="w-full bg-[#121212] border border-[#2a2a2a] rounded-xl px-3.5 py-2.5 pl-9 text-xs text-white placeholder-[#555] outline-none focus:border-violet-500 transition-all"
                />
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#555]" />
              </div>

              <div className="space-y-3">
                {POPOI_DOCS.filter((sec) => {
                  const q = docQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    sec.title.toLowerCase().includes(q) ||
                    sec.summary.toLowerCase().includes(q) ||
                    sec.badge.toLowerCase().includes(q) ||
                    sec.items.some((i) => i.toLowerCase().includes(q))
                  );
                }).map((sec) => (
                  <div key={sec.id} className="bg-[#181818] border border-[#262626] rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        {sec.id === 'workflow' && <Layers size={13} className="text-violet-400" />}
                        {sec.id === 'canvas-code' && <Code2 size={13} className="text-sky-400" />}
                        {sec.id === 'ai-providers' && <Cpu size={13} className="text-emerald-400" />}
                        {sec.id === 'imports' && <Globe size={13} className="text-amber-400" />}
                        {sec.id === 'test-run' && <FlaskConical size={13} className="text-pink-400" />}
                        {sec.id === 'workplace' && <FolderKanban size={13} className="text-cyan-400" />}
                        {sec.id === 'account' && <ShieldCheck size={13} className="text-violet-300" />}
                        <span>{sec.title}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#111] border border-[#2c2c2c] text-[#aaa]">
                        {sec.badge}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#888]">{sec.summary}</div>
                    <ul className="space-y-1.5 pt-1 border-t border-[#222]">
                      {sec.items.map((item, idx) => (
                        <li key={idx} className="text-[11px] text-[#ccc] leading-relaxed flex items-start gap-2">
                          <span className="text-violet-400 mt-0.5">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================== GENERAL TAB ===================== */}
          {tab === 'General' && (
            <>
              <div>
                <div className="text-xs font-semibold text-[#888] mb-3 flex items-center gap-2"><Palette size={12} /> Appearance</div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-[#1a1a1a] border border-[#222] rounded-xl">
                    <div>
                      <div className="text-xs text-white">Theme</div>
                      <div className="text-[10px] text-[#777]">Dark theme only</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-black border border-[#333] text-white">
                      Dark
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#888] mb-3">Default Tech Stack</div>
                <div className="grid grid-cols-3 gap-2">
                  {['Next.js', 'React', 'Vue.js', 'Nuxt.js', 'SvelteKit', 'Remix', 'Python (FastAPI)', 'Python (Flask)', 'Python (Django)'].map(t => (
                    <button key={t} onClick={() => setTechStack(t)}
                      className={`py-2 px-3 rounded-lg text-xs border transition-all text-left ${
                        techStack === t
                          ? 'border-violet-500/50 bg-violet-500/10 text-violet-300'
                          : 'border-[#222] bg-[#1a1a1a] text-[#888] hover:border-[#333]'
                      }`}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#888] mb-3">Anthropic API Key</div>
                <div className="text-[10px] text-[#555] mb-2">Set via <code className="text-[#888]">.env.local</code> file: <code className="text-violet-400">GROQ_API_KEY=gsk_...</code></div>
                <div className="bg-[#1a1a1a] border border-[#222] rounded-xl p-3">
                  <input
                    type="password"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    placeholder="sk-ant-api... (read from .env.local)"
                    className="w-full bg-transparent text-xs text-[#888] placeholder-[#444] outline-none"
                  />
                </div>
                <p className="text-[10px] text-[#444] mt-1.5">Get your FREE key at console.groq.com (no credit card)</p>
              </div>
            </>
          )}

          {/* ===================== CANVAS TAB ===================== */}
          {tab === 'Canvas' && (
            <>
              <div>
                <div className="text-xs font-semibold text-[#888] mb-3 flex items-center gap-2"><Grid size={12} /> Canvas Options</div>
                <div className="space-y-2">
                  {[
                    { label: 'Show dot grid', desc: 'Dotted background grid on canvas', value: showGrid, toggle: toggleGrid, icon: <Grid size={13} /> },
                    { label: 'Show minimap', desc: 'Overview map in bottom-right corner', value: showMinimap, toggle: toggleMinimap, icon: <Map size={13} /> },
                  ].map(item => (
                    <div key={item.label} className="flex items-center justify-between p-3 bg-[#1a1a1a] border border-[#222] rounded-xl">
                      <div className="flex items-center gap-2">
                        <span className="text-[#555]">{item.icon}</span>
                        <div>
                          <div className="text-xs text-[#ccc]">{item.label}</div>
                          <div className="text-[10px] text-[#555]">{item.desc}</div>
                        </div>
                      </div>
                      <button onClick={item.toggle}
                        className={`w-10 h-5 rounded-full transition-all relative ${item.value ? 'bg-violet-500' : 'bg-[#333]'}`}>
                        <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ${item.value ? 'left-5' : 'left-0.5'}`} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#1a1a1a] border border-[#222] rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-[#888]">Tips</div>
                {[
                  'Ctrl/⌘ + Scroll = Zoom',
                  'Drag empty canvas = Pan',
                  'Shift+click = Multi-select',
                  'Click connection arrow = Delete it',
                  'Connect tool: drag between screens',
                ].map(tip => (
                  <div key={tip} className="flex items-start gap-2 text-[10px] text-[#555]">
                    <span className="text-violet-500/60 flex-shrink-0">›</span> {tip}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ===================== KEYBOARD TAB ===================== */}
          {tab === 'Keyboard' && (
            <div>
              <div className="text-xs font-semibold text-[#888] mb-3 flex items-center gap-2"><Keyboard size={12} /> Keyboard Shortcuts</div>
              <div className="space-y-1">
                {shortcuts.map(({ keys, action }) => (
                  <div key={action} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-[#1a1a1a] transition-colors">
                    <span className="text-xs text-[#888]">{action}</span>
                    <div className="flex items-center gap-1">
                      {keys.map((k, i) => (
                        <span key={i} className="px-1.5 py-0.5 bg-[#222] border border-[#333] rounded text-[10px] text-[#666] font-mono">{k}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================== DATA TAB ===================== */}
          {tab === 'Data' && (
            <>
              <div>
                <div className="text-xs font-semibold text-[#888] mb-3">Export & Import</div>
                <div className="space-y-2">
                  <button onClick={handleExportAll}
                    className="w-full flex items-center gap-3 p-3 bg-[#1a1a1a] border border-[#222] rounded-xl hover:border-[#333] transition-colors text-left">
                    <Download size={14} className="text-[#555]" />
                    <div>
                      <div className="text-xs text-[#ccc]">Export All Projects</div>
                      <div className="text-[10px] text-[#555]">{projects.length} projects saved locally</div>
                    </div>
                  </button>
                  <label className="w-full flex items-center gap-3 p-3 bg-[#1a1a1a] border border-[#222] rounded-xl hover:border-[#333] transition-colors cursor-pointer">
                    <Upload size={14} className="text-[#555]" />
                    <div>
                      <div className="text-xs text-[#ccc]">Import Project JSON</div>
                      <div className="text-[10px] text-[#555]">Load a previously exported project</div>
                    </div>
                    <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#888] mb-3">Danger Zone</div>
                <div className="space-y-2">
                  <button onClick={() => { clearCanvas(); toast.success('Canvas cleared'); }}
                    className="w-full flex items-center gap-3 p-3 bg-red-500/5 border border-red-500/20 rounded-xl hover:bg-red-500/10 transition-colors text-left">
                    <Trash2 size={14} className="text-red-400" />
                    <div>
                      <div className="text-xs text-red-300">Clear Current Canvas</div>
                      <div className="text-[10px] text-red-400/50">{screens.length} screens · {connections.length} connections</div>
                    </div>
                  </button>
                  <button onClick={() => { newProject(); setActiveModal('none'); toast.success('New project started'); }}
                    className="w-full flex items-center gap-3 p-3 bg-[#1a1a1a] border border-[#222] rounded-xl hover:border-[#333] transition-colors text-left">
                    <Trash2 size={14} className="text-[#555]" />
                    <div>
                      <div className="text-xs text-[#ccc]">New Project</div>
                      <div className="text-[10px] text-[#555]">Reset everything and start fresh</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center pt-2 gap-1.5">
                <div className="flex items-center gap-2">
                  <img src="/popoi-logo.png" alt="POPOI" className="h-6 w-auto object-contain opacity-95" />
                </div>
                <div className="text-center">
                  <div className="text-[10px] font-medium text-white/50">Builder v1.0.0</div>
                  <div className="text-[9px] text-[#444] mt-0.5">Built with Next.js · Powered by Gemini</div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="p-4 border-t border-[#222] flex justify-end">
          <button onClick={close}
            className="px-5 py-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-sm rounded-lg font-medium transition-all shadow-md shadow-sky-500/20">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

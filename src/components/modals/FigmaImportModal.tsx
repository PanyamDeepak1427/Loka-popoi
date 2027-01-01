'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Figma, Link, Key, ArrowRight, ChevronDown, ChevronRight, Loader2, CheckCircle2, AlertCircle, ExternalLink, HelpCircle, Layers, Download, Edit3 } from 'lucide-react';
import toast from 'react-hot-toast';
import { resolveActiveProviderCredentials } from '@/lib/clientProviderCreds';
import { Screen, Connection } from '@/types';

type Step = 'input' | 'importing' | 'preview';

interface ImportedScreen extends Screen {
  figmaImageUrl?: string;
}

const TECH_OPTIONS = ['Next.js', 'React', 'Vue.js', 'Nuxt.js', 'SvelteKit', 'Node.js', 'Remix', 'Python (FastAPI)', 'Python (Flask)', 'Python (Django)'];

export default function FigmaImportModal() {
  const { setActiveModal, applyGeneration, techStack, selectedModel, myModels, providerModels, providerKeys } = useStore();

  const [step, setStep] = useState<Step>('input');
  const [figmaUrl, setFigmaUrl] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTech, setSelectedTech] = useState(techStack);
  const [showTokenHelp, setShowTokenHelp] = useState(false);
  const [showTechDrop, setShowTechDrop] = useState(false);
  const [error, setError] = useState('');
  const [previewData, setPreviewData] = useState<{
    projectName: string;
    screens: ImportedScreen[];
    connections: Connection[];
    totalFrames: number;
    importedFrames: number;
  } | null>(null);
  const [selectedScreenIds, setSelectedScreenIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');

  const close = () => setActiveModal('none');

  const handleImport = async () => {
    if (!figmaUrl.trim()) { setError('Please enter a Figma file URL'); return; }
    if (!accessToken.trim()) { setError('Please enter your Figma access token'); return; }
    setError('');
    setLoading(true);
    setStep('importing');

    const msgs = [
      'Connecting to Figma API…',
      'Reading file structure…',
      'Discovering frames & screens…',
      'This is a large file, still reading…',
      'Optimizing data for canvas…',
      'Exporting screen images…',
      'Rendering frames from Figma…',
      'Almost there, finalizing…',
      'Still working, Figma API can be slow for large files…',
    ];
    let i = 0;
    setLoadingMsg(msgs[0]);
    const interval = setInterval(() => {
      i = Math.min(i + 1, msgs.length - 1);
      setLoadingMsg(msgs[i]);
    }, 4000); // Slower interval for better realism

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minute timeout

      const creds = resolveActiveProviderCredentials({
        selectedModel,
        myModels,
        providerModels,
        providerKeys,
      });

      const res = await fetch('/api/figma', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          figmaUrl,
          accessToken,
          techStack: selectedTech,
          description,
          selectedModel: creds.effectiveModel,
          selectedProvider: creds.selectedProvider,
          selectedModelId: creds.selectedModelId,
          providerApiKey: creds.providerApiKey,
        }),
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `Import failed (${res.status})`);
      }

      setPreviewData(data);
      setSelectedScreenIds(new Set(data.screens.map((s: ImportedScreen) => s.id)));
      setStep('preview');
    } catch (err: unknown) {
      console.error('Figma Import Error:', err);
      let errMsg = 'Import failed';
      if (err instanceof Error) {
        if (err.name === 'AbortError') errMsg = 'The request timed out. Try linking to a specific frame instead of the whole file.';
        else errMsg = err.message;
      }
      setError(errMsg);
      setStep('input');
    } finally {
      clearInterval(interval);
      setLoading(false);
      setLoadingMsg('');
    }
  };

  const handleApply = () => {
    if (!previewData) return;
    const screens = previewData.screens.filter((s) => selectedScreenIds.has(s.id));
    const connections = previewData.connections.filter(
      (c) => selectedScreenIds.has(c.source) && selectedScreenIds.has(c.target)
    );
    applyGeneration(screens, connections, previewData.projectName);
    toast.success(`Imported ${screens.length} screens from Figma!`);
    close();
  };

  const toggleScreen = (id: string) => {
    setSelectedScreenIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (!previewData) return;
    if (selectedScreenIds.size === previewData.screens.length) {
      setSelectedScreenIds(new Set());
    } else {
      setSelectedScreenIds(new Set(previewData.screens.map((s) => s.id)));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-2xl bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[#222] flex-shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#1a1a2e] border border-[#a855f7]/30 flex items-center justify-center">
            <svg viewBox="0 0 38 57" width="18" height="18" fill="none">
              <path d="M19 28.5A9.5 9.5 0 1 1 28.5 19 9.5 9.5 0 0 1 19 28.5z" fill="#1ABCFE"/>
              <path d="M9.5 57A9.5 9.5 0 0 1 9.5 38H19V57z" fill="#0ACF83"/>
              <path d="M0 19A9.5 9.5 0 0 1 19 19V28.5H9.5A9.5 9.5 0 0 1 0 19z" fill="#FF7262"/>
              <path d="M0 9.5A9.5 9.5 0 0 1 9.5 0H19V19H9.5A9.5 9.5 0 0 1 0 9.5z" fill="#F24E1E"/>
              <path d="M19 0H28.5A9.5 9.5 0 0 1 28.5 19H19z" fill="#FF7262"/>
            </svg>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Import from Figma</h2>
            <p className="text-[11px] text-[#555]">Import your real designs directly from Figma</p>
          </div>
          <button onClick={close} className="ml-auto w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#222] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 px-6 py-3 border-b border-[#1a1a1a] flex-shrink-0">
          {(['input', 'importing', 'preview'] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                step === s ? 'bg-[#a855f7] text-white' :
                (['input', 'importing', 'preview'].indexOf(step) > i) ? 'bg-[#22c55e]/20 text-[#22c55e]' : 'bg-[#222] text-[#555]'
              }`}>
                {(['input', 'importing', 'preview'].indexOf(step) > i) ? '✓' : i + 1}
              </div>
              <span className={`text-[11px] ${step === s ? 'text-white' : 'text-[#555]'}`}>
                {s === 'input' ? 'Connect' : s === 'importing' ? 'Import' : 'Select'}
              </span>
              {i < 2 && <ChevronRight size={12} className="text-[#333]" />}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">

          {/* ── Step 1: Input ───────────────────────────────────────────── */}
          {step === 'input' && (
            <div className="p-6 space-y-5">

              {/* Figma URL */}
              <div>
                <label className="block text-xs font-medium text-[#aaa] mb-2">
                  <Link size={12} className="inline mr-1.5" />Figma File or Prototype URL
                </label>
                <input
                  value={figmaUrl}
                  onChange={(e) => setFigmaUrl(e.target.value)}
                  placeholder="https://www.figma.com/file/... or https://www.figma.com/proto/..."
                  className="w-full bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg px-4 py-2.5 text-sm text-[#ccc] placeholder-[#3a3a3a] outline-none focus:border-[#a855f7]/60 transition-colors"
                />
                <p className="text-[10px] text-[#555] mt-1.5">
                  Open your Figma file → copy the URL from the browser address bar
                </p>
              </div>

              {/* Access Token */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium text-[#aaa]">
                    <Key size={12} className="inline mr-1.5" />Personal Access Token
                  </label>
                  <button onClick={() => setShowTokenHelp(!showTokenHelp)}
                    className="flex items-center gap-1 text-[10px] text-[#a855f7] hover:text-[#c084fc] transition-colors">
                    <HelpCircle size={11} />How to get it
                  </button>
                </div>
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="figd_your_figma_token_here"
                  className="w-full bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg px-4 py-2.5 text-sm text-[#ccc] placeholder-[#3a3a3a] outline-none focus:border-[#a855f7]/60 transition-colors font-mono"
                />

                {/* Token help collapsible */}
                {showTokenHelp && (
                  <div className="mt-3 bg-[#0f0f1a] border border-[#a855f7]/20 rounded-xl p-4 space-y-2.5 animate-fade-in">
                    <p className="text-xs font-semibold text-[#a855f7]">How to get your Figma token (free)</p>
                    {[
                      'Go to figma.com → click your avatar (top right)',
                      'Click "Settings"',
                      'Scroll to "Personal access tokens"',
                      'Click "Generate new token" → give it any name',
                      'Copy the token — it starts with figd_...',
                    ].map((step, i) => (
                      <div key={i} className="flex items-start gap-2.5">
                        <div className="w-4 h-4 rounded-full bg-[#a855f7]/20 text-[#a855f7] text-[9px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</div>
                        <span className="text-[11px] text-[#888]">{step}</span>
                      </div>
                    ))}
                    <a href="https://www.figma.com/settings" target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-[11px] text-[#a855f7] hover:underline mt-1">
                      <ExternalLink size={11} />Open Figma Settings →
                    </a>
                    <div className="text-[10px] text-[#555] mt-2 p-2 bg-[#111] rounded-lg">
                      🔒 Your token is sent directly to the Figma API and never stored.
                    </div>
                  </div>
                )}
              </div>

              {/* AI Instructions / Description */}
              <div>
                <label className="block text-xs font-medium text-[#aaa] mb-2">
                  <Edit3 size={12} className="inline mr-1.5" />AI Instructions (Optional)
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. 'Add a login section to the dashboard', 'Create a separate landing page', 'Make it look more futuristic'..."
                  rows={3}
                  className="w-full bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg px-4 py-2.5 text-sm text-[#ccc] placeholder-[#3a3a3a] outline-none focus:border-[#a855f7]/60 transition-colors resize-none"
                />
                <p className="text-[10px] text-[#555] mt-1.5">
                  The AI will follow these instructions while importing and generating code for your designs.
                </p>
              </div>

              {/* Tech stack */}
              <div>
                <label className="block text-xs font-medium text-[#aaa] mb-2">Target Tech Stack</label>
                <div className="relative">
                  <button onClick={() => setShowTechDrop(!showTechDrop)}
                    className="w-full flex items-center justify-between px-4 py-2.5 bg-[#0f0f0f] border border-[#2a2a2a] rounded-lg text-sm text-[#ccc] hover:border-[#333] transition-colors">
                    {selectedTech}
                    <ChevronDown size={14} className="text-[#555]" />
                  </button>
                  {showTechDrop && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-[#1c1c1c] border border-[#2a2a2a] rounded-lg shadow-2xl z-10 py-1">
                      {TECH_OPTIONS.map((t) => (
                        <button key={t} onClick={() => { setSelectedTech(t); setShowTechDrop(false); }}
                          className={`w-full text-left px-4 py-2 text-xs transition-colors hover:bg-[#222] ${selectedTech === t ? 'text-[#a855f7]' : 'text-[#888]'}`}>
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* What gets imported */}
              <div className="bg-[#0f0f0f] border border-[#1e1e1e] rounded-xl p-4">
                <p className="text-[11px] font-semibold text-[#666] mb-3">What gets imported</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['🖼️', 'Real screen screenshots'],
                    ['📐', 'Frame names & layout'],
                    ['🔗', 'Sequential connections'],
                    ['🏗️', 'Canvas auto-arrangement'],
                  ].map(([icon, label]) => (
                    <div key={label} className="flex items-center gap-2 text-[10px] text-[#666]">
                      <span>{icon}</span>{label}
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-[#444] mt-3 border-t border-[#1a1a1a] pt-2.5">
                  Up to 20 frames imported per file. Works with Figma Starter, Professional & Organization plans.
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2.5 p-3 bg-red-500/5 border border-red-500/20 rounded-lg">
                  <AlertCircle size={14} className="text-red-400 mt-0.5 flex-shrink-0" />
                  <p className="text-xs text-red-400">{error}</p>
                </div>
              )}
            </div>
          )}

          {/* ── Step 2: Importing ────────────────────────────────────────── */}
          {step === 'importing' && (
            <div className="flex flex-col items-center justify-center py-16 px-6 gap-6">
              <div className="relative">
                <div className="w-20 h-20 rounded-2xl bg-[#1a1a2e] border border-[#a855f7]/30 flex items-center justify-center">
                  <svg viewBox="0 0 38 57" width="36" height="36" fill="none">
                    <path d="M19 28.5A9.5 9.5 0 1 1 28.5 19 9.5 9.5 0 0 1 19 28.5z" fill="#1ABCFE"/>
                    <path d="M9.5 57A9.5 9.5 0 0 1 9.5 38H19V57z" fill="#0ACF83"/>
                    <path d="M0 19A9.5 9.5 0 0 1 19 19V28.5H9.5A9.5 9.5 0 0 1 0 19z" fill="#FF7262"/>
                    <path d="M0 9.5A9.5 9.5 0 0 1 9.5 0H19V19H9.5A9.5 9.5 0 0 1 0 9.5z" fill="#F24E1E"/>
                    <path d="M19 0H28.5A9.5 9.5 0 0 1 28.5 19H19z" fill="#FF7262"/>
                  </svg>
                </div>
                <div className="absolute -bottom-2 -right-2 w-7 h-7 bg-[#141414] border border-[#2a2a2a] rounded-full flex items-center justify-center">
                  <Loader2 size={14} className="text-[#a855f7] animate-spin" />
                </div>
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-white mb-1">{loadingMsg}</p>
                <p className="text-xs text-[#555]">This may take a few seconds depending on file size</p>
              </div>
              <div className="w-48 h-1 bg-[#222] rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-[#a855f7] to-[#6366f1] rounded-full animate-pulse" style={{ width: '60%' }} />
              </div>
            </div>
          )}

          {/* ── Step 3: Preview & Select ─────────────────────────────────── */}
          {step === 'preview' && previewData && (
            <div className="p-5">
              {/* Summary */}
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">{previewData.projectName}</h3>
                  <p className="text-[11px] text-[#555] mt-0.5">
                    Found {previewData.totalFrames} frames · Importing {previewData.importedFrames}
                    {previewData.totalFrames > previewData.importedFrames && ' (max 20)'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={toggleAll} className="text-[11px] text-[#a855f7] hover:text-[#c084fc] transition-colors">
                    {selectedScreenIds.size === previewData.screens.length ? 'Deselect all' : 'Select all'}
                  </button>
                  <div className="bg-[#a855f7]/10 border border-[#a855f7]/30 rounded-full px-2.5 py-0.5 text-[10px] text-[#a855f7] font-medium">
                    {selectedScreenIds.size} selected
                  </div>
                </div>
              </div>

              {/* Screen grid */}
              <div className="grid grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
                {previewData.screens.map((screen) => {
                  const selected = selectedScreenIds.has(screen.id);
                  return (
                    <div key={screen.id} onClick={() => toggleScreen(screen.id)}
                      className={`relative rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                        selected ? 'border-[#a855f7] shadow-lg shadow-[#a855f7]/20' : 'border-[#222] opacity-50'
                      }`}>
                      {/* Screen preview */}
                      <div className="w-full aspect-video bg-[#0f0f0f] overflow-hidden">
                        {screen.figmaImageUrl ? (
                          <img src={screen.figmaImageUrl} alt={screen.name}
                            className="w-full h-full object-cover object-top" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Layers size={20} className="text-[#333]" />
                          </div>
                        )}
                      </div>
                      {/* Name */}
                      <div className="px-2 py-1.5 bg-[#111]">
                        <p className="text-[10px] text-[#ccc] truncate font-medium">{screen.name}</p>
                      </div>
                      {/* Checkmark */}
                      {selected && (
                        <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#a855f7] flex items-center justify-center">
                          <CheckCircle2 size={12} className="text-white" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Info box */}
              <div className="mt-4 p-3 bg-[#a855f7]/5 border border-[#a855f7]/15 rounded-lg">
                <p className="text-[11px] text-[#888]">
                  ✨ Selected screens will be placed on the canvas using your real Figma designs as previews.
                  You can then use AI chat to generate code for any screen.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[#222] flex-shrink-0">
          <button onClick={close} className="px-4 py-2 text-sm text-[#666] hover:text-white transition-colors">
            Cancel
          </button>

          {step === 'input' && (
            <button onClick={handleImport}
              disabled={!figmaUrl.trim() || !accessToken.trim()}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                figmaUrl.trim() && accessToken.trim()
                  ? 'bg-[#a855f7] hover:bg-[#9333ea] text-white shadow-lg shadow-[#a855f7]/25'
                  : 'bg-[#1a1a1a] text-[#444] cursor-not-allowed'
              }`}>
              <Download size={14} />
              Import from Figma
              <ArrowRight size={14} />
            </button>
          )}

          {step === 'preview' && (
            <div className="flex items-center gap-2">
              <button onClick={() => setStep('input')}
                className="px-4 py-2 text-sm text-[#666] hover:text-white border border-[#2a2a2a] rounded-lg transition-colors">
                ← Back
              </button>
              <button onClick={handleApply} disabled={selectedScreenIds.size === 0}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                  selectedScreenIds.size > 0
                    ? 'bg-[#a855f7] hover:bg-[#9333ea] text-white shadow-lg shadow-[#a855f7]/25'
                    : 'bg-[#1a1a1a] text-[#444] cursor-not-allowed'
                }`}>
                <CheckCircle2 size={14} />
                Add {selectedScreenIds.size} screen{selectedScreenIds.size !== 1 ? 's' : ''} to Canvas
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

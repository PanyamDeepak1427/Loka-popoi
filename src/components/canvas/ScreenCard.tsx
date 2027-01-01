'use client';
import { useState, useRef } from 'react';
import { useStore } from '@/store/useStore';
import { Screen } from '@/types';
import { Edit2, Trash2, Maximize2, Image as ImageIcon, Video, X, Paperclip, Send, Loader2, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { ALL_PROVIDERS } from '@/lib/providers';
import { openPreviewInNewTab } from '@/lib/previewSession';

interface Props {
  screen: Screen;
  selected: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseUp: (e: React.MouseEvent) => void;
}

const TECH_COLORS: Record<string, string> = {
  'Next.js': '#fff', 'React': '#61dafb', 'Vue.js': '#42b883',
  'Nuxt.js': '#00dc82', 'SvelteKit': '#ff3e00', 'Node.js': '#8cc84b',
  'Express.js': '#fff', 'Remix': '#e8f2ff', 'HTML/CSS': '#e34c26',
  'Python (FastAPI)': '#3776ab', 'Python (Flask)': '#4B8BBE', 'Python (Django)': '#092e20',
};

const ACCENT_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

/**
 * Returns the actual frame dimensions in canvas units.
 * The canvas zoom handles all scaling — cards are at real size.
 */
export function getFrameSize(screen: Screen): { W: number; H: number; chromeH: number } {
  const W = screen.viewportWidth || 1920;
  const H = screen.viewportHeight || 1080;
  // Chrome bar scales proportionally: ~2.2% of width, min 24px, max 40px, but hidden for mobile
  const chromeH = W <= 500 ? 0 : Math.round(Math.min(Math.max(W * 0.022, 24), 40));
  return { W, H: H + chromeH, chromeH };
}

export default function ScreenCard({ screen, selected, onMouseDown, onMouseUp }: Props) {
  const { setActiveModal, setEditingScreenId, deleteScreen, setProtoScreenId, activeTool, updateScreen, saveProject, websiteBlueprint } = useStore();
  
  const [showUploadPopup, setShowUploadPopup] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadType, setUploadType] = useState<'image' | 'video' | null>(null);
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);
  const [autoContentHeight, setAutoContentHeight] = useState<number | null>(null);

  // In-place prompt box on top of edit button
  const [showEditPrompt, setShowEditPrompt] = useState(false);
  const [editPrompt, setEditPrompt] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const attachFileInputRef = useRef<HTMLInputElement>(null);

  const startResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    
    const startY = e.clientY;
    const startH = screen.viewportHeight || 1080;
    const scale = useStore.getState().canvasScale || 1;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = (moveEvent.clientY - startY) / scale;
      setPreviewHeight(Math.max(200, startH + deltaY));
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      const deltaY = (upEvent.clientY - startY) / scale;
      const finalH = Math.max(200, startH + deltaY);
      setPreviewHeight(null);
      updateScreen(screen.id, { viewportHeight: Math.round(finalH) });
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const uploadFileToServer = async (file: File): Promise<string> => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        if (data.url) return data.url;
      }
    } catch { /* fallback to data URL */ }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const currentType = uploadType;
    setShowUploadPopup(false);
    setUploadType(null);

    if (currentType === 'image') {
      const loadingToast = toast.loading('Uploading background image…');
      const url = await uploadFileToServer(file);
      if (!url) {
        toast.error('Failed to upload image', { id: loadingToast });
        return;
      }
      updateScreen(screen.id, {
        name: screen.name === 'New Screen' ? 'Image Screen' : screen.name,
        description: 'Uploaded image',
        html: `<div style="width:100%;min-height:100%;background-image:url('${url}');background-size:cover;background-position:center;background-repeat:no-repeat;"></div>`
      });
      toast.success('Background image applied!', { id: loadingToast });
    } else if (currentType === 'video') {
      const url = URL.createObjectURL(file);
      updateScreen(screen.id, {
        name: 'Video Screen',
        description: 'Uploaded video',
        html: `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#000;"><video src="${url}" controls autoPlay style="width:100%;height:100%;object-fit:cover;"></video></div>`
      });
    }
  };

  const isEmptyScreen = screen.name === 'New Screen' && screen.description === 'Empty screen';
  const isUploadedMedia = screen.description === 'Uploaded image' || screen.description === 'Uploaded video';

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowEditPrompt((prev) => !prev);
  };

  const handleApplyEdit = async () => {
    if ((!editPrompt.trim() && !attachedFile) || isEditing) return;
    setIsEditing(true);
    const loadingToast = toast.loading('Editing screen with prompt…');
    try {
      let finalInstruction = editPrompt.trim() || 'Set the uploaded image as the screen background';
      let imageUrl: string | undefined;
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;

      if (attachedFile) {
        if (attachedFile.type.startsWith('image/')) {
          imageUrl = await uploadFileToServer(attachedFile);
          imageBase64 = await readFileAsDataUrl(attachedFile);
          imageMimeType = attachedFile.type;
        }
        finalInstruction += ` (Attached reference file: ${attachedFile.name})`;
      }

      const storeState = useStore.getState();
      const activeModelName = storeState.selectedModel;
      const activeLower = activeModelName.toLowerCase();
      const myModelEntry = storeState.myModels.find((m) => m.modelName === activeModelName);
      const effectiveProvider =
        myModelEntry?.provider ||
        Object.entries(storeState.providerModels).find(([, list]) =>
          list.some((m) => m.name.toLowerCase() === activeLower || m.id.toLowerCase() === activeLower)
        )?.[0] ||
        ALL_PROVIDERS.find((p) =>
          p.defaultModels.some(
            (m) => m.name.toLowerCase() === activeLower || m.id.toLowerCase() === activeLower
          )
        )?.name ||
        (activeLower.includes('openrouter')
          ? 'OpenRouter'
          : activeLower.includes('nemotron')
            ? 'NVIDIA NIM'
            : activeLower.includes('llama') || activeLower.includes('mixtral') || activeLower.includes('groq')
              ? 'Groq'
              : 'Google AI Studio');
      const selectedModelId =
        storeState.providerModels[effectiveProvider]?.find((m) => m.name === activeModelName)?.id ||
        undefined;

      const res = await fetch('/api/edit-screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screen,
          instruction: finalInstruction,
          techStack: screen.tech || storeState.techStack,
          selectedModel: activeModelName,
          selectedProvider: effectiveProvider,
          selectedModelId,
          providerApiKey: storeState.providerKeys[effectiveProvider] || '',
          credentialRef: storeState.providerCredentialRefs[effectiveProvider]?.credentialRef,
          imageUrl,
          imageBase64,
          imageMimeType,
          websiteBlueprint,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      updateScreen(screen.id, { html: data.html });
      saveProject();
      setEditPrompt('');
      setAttachedFile(null);
      setShowEditPrompt(false);
      toast.success(data.repairedLocally ? 'Source navigation restored.' : 'Screen updated successfully!', { id: loadingToast });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Edit failed', { id: loadingToast });
    } finally {
      setIsEditing(false);
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    deleteScreen(screen.id);
  };

  const handlePreview = (e: React.MouseEvent) => {
    e.stopPropagation();
    const opened = openPreviewInNewTab(screen.id);
    if (!opened) {
      setProtoScreenId(screen.id);
      setActiveModal('prototype');
    }
  };

  const techColor = TECH_COLORS[screen.tech] || '#888';
  const { W, H, chromeH } = getFrameSize({
    ...screen,
    viewportHeight: previewHeight !== null ? previewHeight : screen.viewportHeight
  });
  const accentColor = screen.color || ACCENT_COLORS[0];
  // Font size in the chrome bar scales with the frame width
  const chromeFontSize = Math.round(Math.min(Math.max(W * 0.008, 8), 13));
  const dotSize = Math.round(Math.min(Math.max(W * 0.005, 5), 10));

  return (
    <div
      onMouseDown={onMouseDown}
      onMouseUp={onMouseUp}
      style={{ position: 'absolute', left: screen.x, top: screen.y, userSelect: 'none' }}
      className="group"
    >
      {/* Frame label — floats above the frame, outside its bounds (like Figma) */}
      <div
        className="flex items-center gap-2 mb-2 flex-wrap"
        style={{ maxWidth: W }}
      >
        {/* Screen name badge */}
        <div
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors ${selected
            ? 'text-white'
            : 'text-[#bbb]'
            }`}
          style={{
            fontSize: Math.round(Math.min(Math.max(W * 0.009, 10), 14)),
            background: selected ? '#262626' : '#1c1c1c',
            border: selected ? '1px solid #555' : '1px solid #2a2a2a',
          }}
        >
          {screen.name}
        </div>

        {/* Tech badge */}
        <div
          style={{
            color: techColor,
            background: `${techColor}18`,
            border: `1px solid ${techColor}35`,
            fontSize: Math.round(Math.min(Math.max(W * 0.007, 9), 12)),
            padding: '2px 8px',
            borderRadius: 6,
          }}
        >
          {screen.tech}
        </div>

        {/* Viewport size badge */}
        <div
          style={{
            color: '#666',
            background: '#0f0f0f',
            border: '1px solid #1e1e1e',
            fontSize: Math.round(Math.min(Math.max(W * 0.007, 9), 12)),
            padding: '2px 8px',
            borderRadius: 6,
          }}
        >
          {screen.viewportWidth || 1920} × {screen.viewportHeight || 1080}
        </div>

        {/* Action buttons — show on hover/select/open edit prompt */}
        <div
          className={`flex items-center gap-1 transition-opacity ${
            selected || showEditPrompt ? 'opacity-100 pointer-events-auto' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={handlePreview}
            style={{
              width: Math.round(W * 0.018 + 14),
              height: Math.round(W * 0.018 + 14),
              fontSize: Math.round(W * 0.01),
            }}
            className="rounded flex items-center justify-center bg-[#1c1c1c] border border-[#2a2a2a] text-[#666] hover:text-blue-400 hover:border-blue-500/40 transition-colors"
          >
            <Maximize2 style={{ width: '60%', height: '60%' }} />
          </button>
          {/* Edit Button with Prompt Box on Top */}
          <div className="relative">
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={handleEdit}
              style={{
                width: Math.round(W * 0.018 + 14),
                height: Math.round(W * 0.018 + 14),
              }}
              title="Edit screen with prompt"
              className={`rounded flex items-center justify-center border transition-colors ${
                showEditPrompt
                  ? 'bg-[#333] text-white border-[#555] shadow-md'
                  : 'bg-[#1c1c1c] border-[#2a2a2a] text-[#666] hover:text-white hover:border-[#444]'
              }`}
            >
              <Edit2 style={{ width: '55%', height: '55%' }} />
            </button>

            {/* Prompt box opening on top of the edit button */}
            {showEditPrompt && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-full right-0 mb-3 z-50 bg-[#141418] border border-violet-500/50 rounded-2xl shadow-[0_25px_60px_-10px_rgba(0,0,0,0.9),0_0_35px_rgba(124,92,255,0.15)] backdrop-blur-2xl p-5 text-left fade-in"
                style={{ width: 560, maxWidth: 'calc(100vw - 40px)' }}
              >
                {/* Header */}
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#22222a]">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-violet-500/20 border border-violet-500/40 flex items-center justify-center text-violet-300">
                      <Sparkles size={14} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white tracking-tight">Edit Screen Prompt</h4>
                      <p className="text-[11px] text-[#777]">Prompt changes for "{screen.name}" or attach a reference file</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowEditPrompt(false);
                      setEditPrompt('');
                      setAttachedFile(null);
                    }}
                    className="w-7 h-7 flex items-center justify-center rounded-lg text-[#777] hover:text-white hover:bg-[#25252f] transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Prompt textarea */}
                <div className="relative mb-3">
                  <textarea
                    rows={6}
                    value={editPrompt}
                    onChange={(e) => setEditPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        handleApplyEdit();
                      }
                    }}
                    placeholder="Describe what you want to change, add, or redesign on this screen in detail...&#10;e.g. 'Make the hero card dark violet with glowing stats cards, add an interactive search bar, and adjust the spacing.'"
                    className="w-full min-h-[140px] bg-[#0b0b0e] border border-[#262632] rounded-xl px-4 py-3 text-sm text-white placeholder-[#555] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all resize-none leading-relaxed"
                    autoFocus
                  />
                </div>

                {/* Quick Suggestion Chips */}
                <div className="flex items-center gap-1.5 mb-3 overflow-x-auto scrollbar-none pb-1">
                  {[
                    '⚡ Modern dark glassmorphism',
                    '📊 Add metrics & stats charts',
                    '💳 Add pricing & checkout cards',
                    '🧭 Add sidebar navigation',
                    '📱 Mobile responsive layout',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setEditPrompt((prev) => (prev ? `${prev}, ${chip}` : chip))}
                      className="px-2.5 py-1 bg-[#1a1a22] hover:bg-violet-500/15 border border-[#2b2b38] hover:border-violet-400/50 text-[#888] hover:text-violet-200 rounded-lg text-[11px] font-medium whitespace-nowrap transition-all"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Attached File Preview */}
                {attachedFile && (
                  <div className="flex items-center justify-between bg-[#1d1d26] border border-[#303040] rounded-xl px-3 py-1.5 mb-3 text-xs text-[#ddd]">
                    <div className="flex items-center gap-2 truncate max-w-[420px]">
                      <Paperclip size={13} className="text-violet-400 flex-shrink-0" />
                      <span className="truncate font-medium">{attachedFile.name}</span>
                      <span className="text-[10px] text-[#666]">({Math.round(attachedFile.size / 1024)} KB)</span>
                    </div>
                    <button
                      onClick={() => setAttachedFile(null)}
                      className="text-[#777] hover:text-white ml-2 flex-shrink-0 p-1 hover:bg-[#2d2d3c] rounded"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Bottom Row: Attach File Icon + Apply Button */}
                <div className="flex items-center justify-between pt-1 border-t border-[#1e1e26]">
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      ref={attachFileInputRef}
                      className="hidden"
                      accept="image/*,.pdf,.txt,.json,.fig"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setAttachedFile(file);
                          toast.success(`Attached ${file.name}`);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => attachFileInputRef.current?.click()}
                      title="Attach reference image or document"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#bbb] hover:text-white bg-[#1a1a22] hover:bg-[#252532] border border-[#2c2c3a] transition-all"
                    >
                      <Paperclip size={14} className="text-violet-400" />
                      <span className="font-medium">Attach file</span>
                    </button>
                    <span className="text-[11px] text-[#555] hidden sm:inline">Images, PDFs, or specs</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-[#555] hidden sm:inline">⌘ + Enter</span>
                    <button
                      disabled={isEditing || (!editPrompt.trim() && !attachedFile)}
                      onClick={handleApplyEdit}
                      className="px-4 py-2 bg-gradient-to-r from-violet-500 to-indigo-600 hover:opacity-95 active:scale-95 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold rounded-xl flex items-center gap-2 transition shadow-lg shadow-violet-500/30"
                    >
                      {isEditing ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                      <span>Apply Changes</span>
                    </button>
                  </div>
                </div>

                {/* Downward Caret pointing right at the edit button */}
                <div className="absolute -bottom-2 right-4 w-3.5 h-3.5 bg-[#141418] border-r border-b border-violet-500/50 transform rotate-45" />
              </div>
            )}
          </div>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={handleDelete}
            style={{
              width: Math.round(W * 0.018 + 14),
              height: Math.round(W * 0.018 + 14),
            }}
            className="rounded flex items-center justify-center bg-[#1c1c1c] border border-[#2a2a2a] text-[#666] hover:text-red-400 hover:border-red-500/40 transition-colors"
          >
            <Trash2 style={{ width: '55%', height: '55%' }} />
          </button>
        </div>
      </div>

      {/* ── Frame at ACTUAL viewport size ──────────────────────────────────── */}
      <div className="relative">
        <div
          className={`screen-card rounded-xl overflow-hidden border transition-all ${selected ? 'selected' : ''
            }`}
          style={{
            width: W,
            minHeight: H,
            height: 'auto',
            borderColor: selected ? accentColor : '#2a2a2a',
            borderWidth: selected ? 2 : 1,
            boxShadow: selected
              ? `0 0 0 3px ${accentColor}55, 0 20px 60px rgba(0,0,0,0.7)`
              : '0 8px 40px rgba(0,0,0,0.7)',
          }}
        >
          {/* Browser chrome bar — scales with frame */}
          {chromeH > 0 && (
            <div
              className="flex items-center gap-2 flex-shrink-0"
              style={{
                height: chromeH,
                background: '#111',
                borderBottom: '1px solid #1a1a1a',
                padding: `0 ${Math.round(chromeH * 0.6)}px`,
              }}
            >
              {/* Traffic light dots */}
              <div className="flex gap-1.5 flex-shrink-0">
                <div style={{ width: dotSize, height: dotSize, borderRadius: '50%', background: '#ff5f57' }} />
                <div style={{ width: dotSize, height: dotSize, borderRadius: '50%', background: '#febc2e' }} />
                <div style={{ width: dotSize, height: dotSize, borderRadius: '50%', background: '#28c840' }} />
              </div>
              {/* URL bar */}
              <div
                className="flex-1 flex items-center overflow-hidden"
                style={{
                  height: Math.round(chromeH * 0.55),
                  background: '#1a1a1a',
                  borderRadius: Math.round(chromeH * 0.3),
                  paddingLeft: Math.round(chromeH * 0.4),
                  paddingRight: Math.round(chromeH * 0.4),
                  fontSize: chromeFontSize,
                  color: '#555',
                  fontFamily: 'system-ui',
                }}
              >
                <span className="truncate">{screen.name.toLowerCase().replace(/\s+/g, '-')}</span>
              </div>
            </div>
          )}

          {/* ── HTML content rendered in iframe — full document support ──────── */}
          <div
            className="relative w-full transition-all duration-300"
            style={{
              height:
                previewHeight !== null
                  ? H - chromeH
                  : autoContentHeight !== null
                    ? autoContentHeight
                    : H - chromeH || '100%',
            }}
          >
            <iframe
              srcDoc={/<html[\s>]/i.test(screen.html || '') ? screen.html : `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${/\bclass=/.test(screen.html || '') ? '<script src="https://cdn.tailwindcss.com"></script>' : ''}<style>*, *::before, *::after { box-sizing: border-box; } html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow-x: hidden; overflow-y: auto; background: #0f0f0f; } body > div:first-child { min-height: 100% !important; width: 100% !important; max-width: 100% !important; } ::-webkit-scrollbar { width: 4px; height: 4px; } ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 4px; }</style></head><body>${screen.html || '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-family:system-ui;color:#999;">No content</div>'}</body></html>`}
              title={screen.name}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                display: 'block',
                background: /<html[\s>]/i.test(screen.html || '') ? '#ffffff' : '#0f0f0f',
                pointerEvents: activeTool === 'connect' ? 'none' : 'auto',
              }}
              onLoad={(e) => {
                try {
                  const iframe = e.currentTarget;
                  const minH = H - chromeH;
                  const fitToFullContent = () => {
                    if (previewHeight !== null) {
                      setAutoContentHeight(null);
                      return;
                    }
                    // Measure at minH first so CSS 100vh equals minH and never causes feedback explosion
                    iframe.style.height = minH + 'px';
                    const doc = iframe.contentDocument;
                    const bodyH = doc?.body?.scrollHeight || 0;
                    const docH = doc?.documentElement?.scrollHeight || 0;
                    const measuredH = Math.max(bodyH, docH);
                    const targetH =
                      W > 500 && measuredH > minH
                        ? Math.min(measuredH, 6500)
                        : minH;
                    iframe.style.height = '100%';
                    setAutoContentHeight(targetH > minH ? targetH : null);
                  };
                  fitToFullContent();
                  setTimeout(fitToFullContent, 400);
                  setTimeout(fitToFullContent, 1200);
                } catch (err) {
                  console.warn('iframe resize failed', err);
                }
              }}
            />
            {isUploadedMedia && (
              <button 
                className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-red-600/90 text-white flex items-center justify-center backdrop-blur-md transition-all shadow-xl hover:scale-110"
                title="Delete Media"
                onClick={(e) => {
                  e.stopPropagation();
                  updateScreen(screen.id, {
                    name: 'New Screen',
                    description: 'Empty screen',
                    html: `<div style="width:100%;height:100%;background:#1a1a1a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-family:system-ui">\n        <div style="width:32px;height:32px;border:2px dashed #333;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#333;font-size:16px">+</div>\n        <div style="font-size:9px;color:#444">Empty Screen</div>\n      </div>`
                  });
                }}
              >
                <Trash2 size={20} />
              </button>
            )}
            {isEmptyScreen && (
              <div 
                className="absolute inset-0 z-10 cursor-pointer hover:bg-white/5 transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowUploadPopup(true);
                }}
              />
            )}
            {isEmptyScreen && showUploadPopup && (
              <div 
                className="absolute bg-[#1c1c1c] border border-[#2a2a2a] rounded-xl shadow-2xl p-2 z-50 fade-in" 
                style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)', minWidth: 240 }} 
                onClick={e => e.stopPropagation()}
              >
                <div className="flex justify-between items-center mb-2 px-2 pt-1">
                  <span className="text-sm text-[#ccc] font-medium">Add Content</span>
                  <button onClick={(e) => { e.stopPropagation(); setShowUploadPopup(false); }} className="text-[#666] hover:text-white transition-colors"><X size={16} /></button>
                </div>
                <button 
                  className="w-full flex items-center gap-3 px-3 py-3 text-sm text-[#ccc] hover:bg-[#2a2a2a] hover:text-white rounded-lg transition-colors text-left" 
                  onClick={(e) => { e.stopPropagation(); setUploadType('image'); setTimeout(() => fileInputRef.current?.click(), 0); }}
                >
                  <ImageIcon size={18} /> Upload Image
                </button>
                <button 
                  className="w-full flex items-center gap-3 px-3 py-3 text-sm text-[#ccc] hover:bg-[#2a2a2a] hover:text-white rounded-lg transition-colors text-left mt-1" 
                  onClick={(e) => { e.stopPropagation(); setUploadType('video'); setTimeout(() => fileInputRef.current?.click(), 0); }}
                >
                  <Video size={18} /> Upload Video
                </button>
              </div>
            )}
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept={uploadType === 'image' ? "image/*" : "video/*"} 
              onChange={handleFileUpload} 
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>

        {/* Bottom Resize Handle */}
        <div 
          className="absolute left-0 right-0 -bottom-3 h-6 z-40 cursor-ns-resize group-hover:opacity-100 opacity-0 transition-opacity flex items-center justify-center"
          onMouseDown={startResize}
        >
          <div className="w-12 h-1.5 bg-[#666] rounded-full shadow-sm" />
        </div>

        {/* Connection Nodes (visible only when connect tool is active) */}
        {activeTool === 'connect' && (
          <>
            <div className="absolute top-1/2 -left-4 w-8 h-8 bg-violet-500 rounded-full border-[6px] border-[#0f0f0f] shadow-[0_0_15px_rgba(124,92,255,0.8),0_0_0_3px_#f97316] z-30 transform -translate-y-1/2 cursor-crosshair hover:scale-125 transition-all" />
            <div className="absolute top-1/2 -right-4 w-8 h-8 bg-violet-500 rounded-full border-[6px] border-[#0f0f0f] shadow-[0_0_15px_rgba(124,92,255,0.8),0_0_0_3px_#f97316] z-30 transform -translate-y-1/2 cursor-crosshair hover:scale-125 transition-all" />
            <div className="absolute -top-4 left-1/2 w-8 h-8 bg-violet-500 rounded-full border-[6px] border-[#0f0f0f] shadow-[0_0_15px_rgba(124,92,255,0.8),0_0_0_3px_#f97316] z-30 transform -translate-x-1/2 cursor-crosshair hover:scale-125 transition-all" />
            <div className="absolute -bottom-4 left-1/2 w-8 h-8 bg-violet-500 rounded-full border-[6px] border-[#0f0f0f] shadow-[0_0_15px_rgba(124,92,255,0.8),0_0_0_3px_#f97316] z-30 transform -translate-x-1/2 cursor-crosshair hover:scale-125 transition-all" />
          </>
        )}
      </div>

      {/* Description — below frame */}
      {screen.description && (
        <div
          className="opacity-0 group-hover:opacity-100 transition-opacity mt-2 text-[#555] truncate"
          style={{
            maxWidth: W,
            fontSize: Math.round(Math.min(Math.max(W * 0.008, 10), 13)),
          }}
        >
          {screen.description}
        </div>
      )}
    </div>
  );
}

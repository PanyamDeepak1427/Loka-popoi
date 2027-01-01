'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Sparkles, RefreshCw, Check, Image as ImageIcon, Video } from 'lucide-react';
import toast from 'react-hot-toast';

export default function ScreenEditorModal() {
  const { screens, editingScreenId, setActiveModal, setEditingScreenId, updateScreen, techStack, websiteBlueprint } = useStore();
  const screen = screens.find(s => s.id === editingScreenId);
  const [instruction, setInstruction] = useState('');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  if (!screen) return null;

  const QUICK_EDITS = [
    'Add a dark sidebar with navigation icons',
    'Make it look more modern and minimal',
    'Add charts and data visualizations',
    'Add a top notification bar',
    'Improve the color scheme',
    'Add more realistic sample data',
    'Add loading states and skeletons',
    'Make it look like a mobile app',
  ];

  const handleEdit = async (inst: string) => {
    if (!inst.trim() || loading) return;
    setLoading(true);
    const loadingToast = toast.loading('Applying screen change…');
    try {
      const res = await fetch('/api/edit-screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screen, instruction: inst, techStack, websiteBlueprint }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setPreview(data.html);
      toast.success(data.repairedLocally ? 'Source navigation restored. Review below.' : 'Screen updated! Review below.', { id: loadingToast });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Edit failed', { id: loadingToast });
    } finally { setLoading(false); }
  };

  const applyPreview = () => {
    if (preview) { updateScreen(screen.id, { html: preview }); setPreview(null); setInstruction(''); toast.success('Applied!'); }
  };

  const close = () => { setActiveModal('none'); setEditingScreenId(null); setPreview(null); setInstruction(''); };

  const handleBgColor = (color: string) => {
    handleEdit(`Change the main background color of the page to ${color}. Make sure the text is readable on this new background.`);
  };

  const handleBgImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const loadingToast = toast.loading('Uploading image...');
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        toast.dismiss(loadingToast);
        handleEdit(`Set the page background to this image: ${data.url}. CRITICAL: You MUST use inline CSS styles for the outermost container. Do NOT use Tailwind classes like min-h-screen. Use: style="width:100%; min-height:100vh; background-image:url('${data.url}'); background-size:cover; background-position:center; background-attachment:fixed;". Make the main content container slightly translucent (e.g. style="background:rgba(0,0,0,0.6); backdrop-filter:blur(8px);") so the background is visible but text remains readable.`);
      } catch (err) {
        toast.error('Upload failed', { id: loadingToast });
      }
    };
    input.click();
  };

  const handleBgVideo = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/*';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const loadingToast = toast.loading('Uploading video...');
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        toast.dismiss(loadingToast);
        handleEdit(`Set the page background to a full-screen autoplaying, looping, muted video using this URL: ${data.url}. CRITICAL: You MUST use inline CSS to make the video cover the entire screen. DO NOT use Tailwind classes. E.g. <video src="${data.url}" style="position:fixed; top:0; left:0; width:100%; height:100%; object-fit:cover; z-index:-1;" autoplay loop muted playsinline></video>. Make the main content container translucent (e.g. style="background:rgba(0,0,0,0.6); backdrop-filter:blur(8px); min-height:100vh;") so the video is visible behind the content.`);
      } catch (err) {
        toast.error('Upload failed', { id: loadingToast });
      }
    };
    input.click();
  };

  const GRADIENTS = [
    'bg-gradient-to-br from-purple-600 to-blue-600',
    'bg-gradient-to-br from-violet-500 to-red-600',
    'bg-gradient-to-br from-emerald-500 to-teal-700',
    'bg-gradient-to-br from-slate-900 to-slate-800',
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-4xl bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#222]">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-violet-400" />
            <span className="font-semibold text-white">AI Screen Editor</span>
            <span className="px-2 py-0.5 bg-[#222] rounded text-xs text-[#888]">{screen.name}</span>
          </div>
          <button onClick={close} className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Left: Current screen */}
          <div className="flex-1 p-4 border-r border-[#222] flex flex-col gap-3">
            <div className="text-xs font-semibold text-[#555] uppercase tracking-wider">
              {preview ? 'Original' : 'Current Screen'}
            </div>
            <div className="flex-1 bg-[#0d0d0d] border border-[#1a1a1a] rounded-xl overflow-hidden">
              <div className="h-7 bg-[#111] border-b border-[#1a1a1a] flex items-center gap-1.5 px-3">
                <div className="flex gap-1">{['#ff5f57','#febc2e','#28c840'].map(c=><div key={c} className="w-2 h-2 rounded-full" style={{background:c}}/>)}</div>
                <div className="flex-1 h-3 bg-[#1a1a1a] rounded text-[7px] text-[#444] flex items-center px-2">{screen.name}</div>
              </div>
              <div style={{ transform: 'scale(0.9)', transformOrigin: 'top left', width: '111%', height: '111%', pointerEvents: 'none' }}
                dangerouslySetInnerHTML={{ __html: screen.html }} />
            </div>
          </div>

          {/* Right: Preview or instruction */}
          <div className="flex-1 p-4 flex flex-col gap-3">
            {preview ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-green-400 uppercase tracking-wider">Preview — New Version</div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setPreview(null)} className="text-xs text-[#555] hover:text-[#888] px-2 py-1 rounded border border-[#2a2a2a]">Discard</button>
                    <button onClick={applyPreview} className="flex items-center gap-1.5 text-xs bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded-lg transition-colors">
                      <Check size={12} /> Apply Changes
                    </button>
                  </div>
                </div>
                <div className="flex-1 bg-[#0d0d0d] border border-green-500/20 rounded-xl overflow-hidden">
                  <div className="h-7 bg-[#111] border-b border-[#1a1a1a] flex items-center gap-1.5 px-3">
                    <div className="flex gap-1">{['#ff5f57','#febc2e','#28c840'].map(c=><div key={c} className="w-2 h-2 rounded-full" style={{background:c}}/>)}</div>
                    <div className="flex-1 h-3 bg-[#1a1a1a] rounded text-[7px] text-green-800 flex items-center px-2">preview</div>
                  </div>
                  <div style={{ transform: 'scale(0.9)', transformOrigin: 'top left', width: '111%', height: '111%', pointerEvents: 'none' }}
                    dangerouslySetInnerHTML={{ __html: preview }} />
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-semibold text-[#555] uppercase tracking-wider">AI Instructions</div>
                <div className="flex-1 flex flex-col gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_EDITS.map((edit) => (
                      <button key={edit} onClick={() => { setInstruction(edit); handleEdit(edit); }}
                        className="px-2 py-1 bg-[#1a1a1a] border border-[#222] rounded-lg text-[10px] text-[#666] hover:text-white hover:border-[#333] transition-colors">
                        {edit}
                      </button>
                    ))}
                  </div>

                  {/* Added Background Options */}
                  <div className="flex items-center gap-4 py-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#666]">Background:</span>
                      <input type="color" onChange={(e) => handleBgColor(e.target.value)} className="w-4 h-4 p-0 border-0 rounded cursor-pointer bg-transparent" title="Custom Color" />
                      {['#0f172a', '#171717', '#450a0a', '#14532d', '#1e3a8a', '#4c1d95', '#ffffff'].map(c => (
                        <button key={c} onClick={() => handleBgColor(c)} className="w-3 h-3 rounded-full border border-[#333] hover:scale-110 transition-transform" style={{backgroundColor: c}} title={c} />
                      ))}
                      {GRADIENTS.map(g => (
                        <button key={g} onClick={() => handleEdit(`Set the page background to a CSS gradient matching these tailwind classes: ${g}. You MUST convert them to inline CSS 'background: linear-gradient(...)' and ensure the outermost container has 'style="width:100%; min-height:100vh;"'. Do NOT use Tailwind classes. Make sure text is readable.`)} className={`w-3 h-3 rounded-full border border-[#333] hover:scale-110 transition-transform ${g}`} title="Gradient" />
                      ))}
                    </div>
                    <div className="w-px h-3 bg-[#333]" />
                    <div className="flex items-center gap-2">
                      <button onClick={handleBgImage} className="flex items-center gap-1 px-2 py-1 bg-[#1a1a1a] border border-[#222] rounded text-[10px] text-[#888] hover:text-white hover:border-[#444] transition-colors">
                        <ImageIcon size={10} /> Upload Image
                      </button>
                      <button onClick={handleBgVideo} className="flex items-center gap-1 px-2 py-1 bg-[#1a1a1a] border border-[#222] rounded text-[10px] text-[#888] hover:text-white hover:border-[#444] transition-colors">
                        <Video size={10} /> Upload Video
                      </button>
                    </div>
                  </div>

                  <textarea value={instruction} onChange={e => setInstruction(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEdit(instruction); } }}
                    placeholder="Describe what to change… e.g. 'Add a chart showing monthly revenue' or 'Change the color scheme to purple'"
                    rows={4}
                    className="flex-1 bg-[#111] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-[#ccc] placeholder-[#444] resize-none outline-none focus:border-[#3a3a3a] transition-colors" />
                  <button onClick={() => handleEdit(instruction)} disabled={loading || !instruction.trim()}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      instruction.trim() && !loading ? 'bg-violet-500 hover:bg-violet-600 text-white' : 'bg-[#1a1a1a] text-[#444] cursor-not-allowed'
                    }`}>
                    {loading ? <><RefreshCw size={14} className="animate-spin" /> Editing…</> : <><Sparkles size={14} /> Apply with AI</>}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

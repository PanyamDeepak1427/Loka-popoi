'use client';
import { useState, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { X, Link2, Copy, Check, Eye, MessageSquare, Globe, Lock, RefreshCw, Palette } from 'lucide-react';
import toast from 'react-hot-toast';

export default function ShareModal() {
  const { screens, connections, projectName, projectDescription, techStack, setActiveModal } = useStore();
  const [copied, setCopied] = useState(false);
  const [shareMode, setShareMode] = useState<'view' | 'comment'>('comment');
  const [shareUrl, setShareUrl] = useState('');
  const [generating, setGenerating] = useState(false);

  const generateShareUrl = () => {
    setGenerating(true);
    try {
      const payload = {
        projectName,
        projectDescription,
        techStack,
        screens,
        connections,
        mode: shareMode,
        sharedAt: new Date().toISOString(),
      };
      const encoded = btoa(encodeURIComponent(JSON.stringify(payload)));
      const url = `${window.location.origin}/shared?d=${encoded}`;
      setShareUrl(url);
    } catch {
      toast.error('Failed to generate share link');
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    generateShareUrl();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareMode]);

  const copyUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    toast.success('Link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const close = () => setActiveModal('none');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-lg bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#222]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center">
              <Globe size={16} className="text-blue-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Share Project</div>
              <div className="text-[11px] text-[#555] mt-0.5">Anyone with the link can access</div>
            </div>
          </div>
          <button onClick={close} className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Project info */}
          <div className="flex items-center gap-3 p-3 bg-[#0d0d0d] rounded-xl border border-[#1a1a1a]">
            <div className="w-10 h-10 rounded-lg bg-[#16161a] border border-white/10 flex items-center justify-center flex-shrink-0 text-white/70">
              <Palette size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-white truncate">{projectName}</div>
              <div className="text-[11px] text-[#555] mt-0.5">{screens.length} screens · {techStack}</div>
            </div>
          </div>

          {/* Access level selector */}
          <div>
            <div className="text-[11px] font-semibold text-[#555] uppercase tracking-wider mb-2">Access Level</div>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'view', icon: <Eye size={14} />, label: 'View Only', desc: 'Can preview screens' },
                { id: 'comment', icon: <MessageSquare size={14} />, label: 'Can Comment', desc: 'Preview + add comments' },
              ] as const).map((opt) => (
                <button key={opt.id} onClick={() => setShareMode(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    shareMode === opt.id
                      ? 'bg-blue-500/10 border-blue-500/40 text-blue-300'
                      : 'bg-[#111] border-[#222] text-[#888] hover:border-[#333] hover:text-[#aaa]'
                  }`}>
                  <div className="flex items-center gap-2 mb-1">
                    {opt.icon}
                    <span className="text-xs font-medium">{opt.label}</span>
                  </div>
                  <div className="text-[10px] opacity-70">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Share URL */}
          <div>
            <div className="text-[11px] font-semibold text-[#555] uppercase tracking-wider mb-2">Share Link</div>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 bg-[#0d0d0d] border border-[#1a1a1a] rounded-xl px-3 py-2.5 min-w-0">
                <Link2 size={13} className="text-[#444] flex-shrink-0" />
                <span className="text-xs text-[#666] truncate font-mono">
                  {generating ? 'Generating...' : (shareUrl || 'No link yet')}
                </span>
              </div>
              <button onClick={copyUrl} disabled={!shareUrl || generating}
                className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-all flex-shrink-0 ${
                  copied ? 'bg-green-600 text-white' : 'bg-violet-500 hover:bg-violet-600 text-white disabled:opacity-40 disabled:cursor-not-allowed'
                }`}>
                {copied ? <><Check size={13} /> Copied!</> : <><Copy size={13} /> Copy</>}
              </button>
            </div>
          </div>

          {/* Regenerate */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 text-[11px] text-[#444]">
              <Lock size={11} />
              <span>Link is encoded with current screen data</span>
            </div>
            <button onClick={generateShareUrl} disabled={generating}
              className="flex items-center gap-1.5 text-[11px] text-[#555] hover:text-[#888] transition-colors">
              <RefreshCw size={11} className={generating ? 'animate-spin' : ''} />
              Regenerate
            </button>
          </div>

          {/* Divider */}
          <div className="border-t border-[#1a1a1a]" />

          {/* Info box */}
          <div className="flex gap-2.5 p-3 bg-blue-500/5 border border-blue-500/15 rounded-xl">
            <Eye size={14} className="text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="text-[11px] text-[#666] leading-relaxed">
              Recipients can open this link to view the prototype preview.
              {shareMode === 'comment' && ' They can also write comments on screens.'}
              {' '}No sign-in required.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

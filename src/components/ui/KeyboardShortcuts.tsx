'use client';
import { useState, useEffect } from 'react';
import { useStore } from '@/store/useStore';

export default function KeyboardShortcuts() {
  const [show, setShow] = useState(false);
  const { setActiveTool, saveProject } = useStore();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const isMac = navigator.platform.includes('Mac');
      const ctrl = isMac ? e.metaKey : e.ctrlKey;

      // Tool shortcuts
      if (!ctrl && !e.altKey) {
        if (e.key === 'v' || e.key === 'V') setActiveTool('cursor');
        if (e.key === 'c' || e.key === 'C') setActiveTool('connect');
        if (e.key === 'm' || e.key === 'M') setActiveTool('comment');
        if (e.key === '?') setShow(prev => !prev);
        if (e.key === 'Escape') setShow(false);
      }

      if (ctrl && e.key === 's') { e.preventDefault(); saveProject(); }
      if (ctrl && (e.key === '=' || e.key === '+')) { e.preventDefault(); window.dispatchEvent(new Event('canvas:zoomIn')); }
      if (ctrl && e.key === '-') { e.preventDefault(); window.dispatchEvent(new Event('canvas:zoomOut')); }
      if (ctrl && e.key === '0') { e.preventDefault(); window.dispatchEvent(new Event('canvas:fit')); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setActiveTool, saveProject]);

  if (!show) return null;


  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center" onClick={() => setShow(false)}>
      <div className="bg-[#141414] border border-[#2a2a2a] rounded-2xl p-6 w-80 shadow-2xl scale-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white">Keyboard Shortcuts</h3>
          <button onClick={() => setShow(false)} className="text-[#555] hover:text-white text-xs">✕</button>
        </div>
        <div className="space-y-1">
          {[
            { k: ['V'], desc: 'Select tool' },
            { k: ['Space'], desc: 'Pan canvas (hold)' },
            { k: ['C'], desc: 'Connect tool' },
            { k: ['M'], desc: 'Comment tool' },
            { k: ['⌘Z'], desc: 'Undo' },
            { k: ['⌘⇧Z'], desc: 'Redo' },
            { k: ['⌘A'], desc: 'Select all' },
            { k: ['Del'], desc: 'Delete selected' },
            { k: ['⌘S'], desc: 'Save project' },
            { k: ['⌘+'], desc: 'Zoom in' },
            { k: ['⌘-'], desc: 'Zoom out' },
            { k: ['⌘0'], desc: 'Fit to screen' },
            { k: ['?'], desc: 'Toggle this panel' },
          ].map(({ k, desc }) => (
            <div key={desc} className="flex items-center justify-between py-1.5">
              <span className="text-xs text-[#777]">{desc}</span>
              <div className="flex gap-1">
                {k.map(key => (
                  <span key={key} className="px-1.5 py-0.5 bg-[#222] border border-[#333] rounded text-[10px] text-[#888] font-mono">{key}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-[#444] mt-4 text-center">Press <span className="text-[#666]">?</span> to toggle · <span className="text-[#666]">Esc</span> to close</p>
      </div>
    </div>
  );
}

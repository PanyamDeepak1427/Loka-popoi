'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Copy, Check, Code2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CodePanel() {
  const { screens, selectedIds, setActivePanel } = useStore();
  const [copied, setCopied] = useState(false);
  const [activeScreen, setActiveScreen] = useState(0);

  const screen = selectedIds.length > 0
    ? screens.find(s => s.id === selectedIds[0]) || screens[activeScreen]
    : screens[activeScreen];

  const copy = async () => {
    if (!screen?.html) return;
    await navigator.clipboard.writeText(screen.html);
    setCopied(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const wrapHtml = (html: string, name: string) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0f0f0f; font-family: system-ui, sans-serif; }
  </style>
</head>
<body>
  <div style="width:100vw;height:100vh;">
    ${html}
  </div>
</body>
</html>`;

  return (
    <div className="w-96 bg-[#0d0d0d] border-l border-[#222] flex flex-col panel-slide-in">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#222] bg-[#141414]">
        <div className="flex items-center gap-2">
          <Code2 size={14} className="text-[#999]" />
          <span className="text-sm font-medium text-white">Code View</span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={copy} title="Copy code"
            className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-[#888] transition-colors">
            {copied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
          </button>
          <button onClick={() => setActivePanel('none')} className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-[#888] transition-colors">
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Screen tabs */}
      {screens.length > 0 && (
        <div className="flex overflow-x-auto border-b border-[#222] bg-[#111]">
          {screens.map((sc, i) => (
            <button key={sc.id} onClick={() => setActiveScreen(i)}
              className={`flex-shrink-0 px-3 py-2 text-[10px] transition-colors border-b-2 ${
                (selectedIds.includes(sc.id) && screen?.id === sc.id) || (selectedIds.length === 0 && activeScreen === i)
                  ? 'border-white text-white' : 'border-transparent text-[#555] hover:text-[#888]'
              }`}>
              {sc.name}
            </button>
          ))}
        </div>
      )}

      {/* Code display */}
      <div className="flex-1 overflow-auto">
        {screen ? (
          <pre className="p-4 text-[10px] text-[#d4d4d4] font-mono leading-relaxed whitespace-pre-wrap break-words">
            <code>{wrapHtml(screen.html, screen.name)}</code>
          </pre>
        ) : (
          <div className="flex items-center justify-center h-full text-[#444] text-sm">
            Select a screen to view its code
          </div>
        )}
      </div>

      {screen && (
        <div className="border-t border-[#222] px-3 py-2 bg-[#141414]">
          <div className="text-[9px] text-[#555]">
            {screen.name} · {screen.tech} · {screen.html?.length || 0} chars
          </div>
        </div>
      )}
    </div>
  );
}

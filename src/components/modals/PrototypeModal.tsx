'use client';
import { useState, useEffect, useRef } from 'react';
import { useStore } from '@/store/useStore';
import { X, ChevronLeft, ChevronRight, Play, Monitor, Tablet, Smartphone } from 'lucide-react';
import {
  bindPreviewIframeEvents,
  buildPreviewSrcDoc,
  resolvePrototypeClickTarget,
} from '@/lib/previewRenderer';

export default function PrototypeModal() {
  const { screens, connections, protoScreenId, setProtoScreenId, setActiveModal, targetPlatform } = useStore();
  const [history, setHistory] = useState<string[]>([]);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const current = screens.find(s => s.id === protoScreenId) || screens[0];

  const [deviceMode, setDeviceMode] = useState<'laptop' | 'tablet' | 'mobile'>(() => {
    if (current?.viewportWidth) {
      return current.viewportWidth <= 600 ? 'mobile' : 'laptop';
    }
    return targetPlatform === 'mobile' ? 'mobile' : 'laptop';
  });

  // Track actual window dimensions so preview fills the real display
  const [windowSize, setWindowSize] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });
  useEffect(() => {
    const onResize = () => setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [prevScreenId, setPrevScreenId] = useState<string | null>(null);
  const [animType, setAnimType] = useState<string | null>(null);
  const [animDuration, setAnimDuration] = useState(300);

  // Track navigation history
  useEffect(() => {
    if (protoScreenId && !history.includes(protoScreenId)) {
      setHistory(prev => [...prev, protoScreenId]);
    }
  }, [protoScreenId]);

  const navigateTo = (targetId: string) => {
    if (!targetId || targetId === protoScreenId) return;
    const target = screens.find(s => s.id === targetId);
    if (target) {
      const conn = connections.find(c => c.source === protoScreenId && c.target === targetId);

      if (conn?.animationType && conn.animationType !== 'INSTANT') {
        setPrevScreenId(protoScreenId);
        setAnimType(conn.animationType);
        setAnimDuration(conn.animationDuration || 300);
        setProtoScreenId(targetId);

        setTimeout(() => {
          setPrevScreenId(null);
          setAnimType(null);
        }, conn.animationDuration || 300);
      } else {
        setProtoScreenId(targetId);
      }

      setHistory(prev => [...prev, targetId]);
    }
  };

  const goBack = () => {
    if (history.length > 1) {
      const newHistory = [...history];
      newHistory.pop();
      const prevId = newHistory[newHistory.length - 1];
      setHistory(newHistory);

      setPrevScreenId(protoScreenId);
      setAnimType('SLIDE_OUT');
      setAnimDuration(300);
      setProtoScreenId(prevId);

      setTimeout(() => {
        setPrevScreenId(null);
        setAnimType(null);
      }, 300);
    }
  };

  const nextScreens = current
    ? connections
        .filter(c => c.source === current.id)
        .map(c => screens.find(s => s.id === c.target))
        .filter(Boolean)
    : [];

  const currentIndex = screens.findIndex(s => s.id === protoScreenId);

  const CHROME_HEIGHT = 136;
  const availableH = Math.max(400, windowSize.h - CHROME_HEIGHT);
  const mobileFrameH = Math.min(844, Math.max(580, availableH - 70));
  const mobileFrameW = Math.min(390, windowSize.w - 32);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') setActiveModal('none');
      if (e.key === 'ArrowRight' && currentIndex < screens.length - 1) {
        navigateTo(screens[currentIndex + 1].id);
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        navigateTo(screens[currentIndex - 1].id);
      }
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= screens.length) {
        navigateTo(screens[num - 1].id);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentIndex, screens, history]);

  // Handle clicks & form submits from inside the iframe
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const result = resolvePrototypeClickTarget({
        data: e.data,
        currentScreenId: protoScreenId || '',
        screens,
        connections,
        historyLength: history.length,
      });
      if (!result) return;
      if (result.action === 'back') {
        goBack();
      } else {
        navigateTo(result.targetId);
      }
    };

    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [protoScreenId, connections, screens, currentIndex, history]);

  if (!current) return null;

  const generateSrcDoc = (screenItem: typeof current) =>
    buildPreviewSrcDoc(screenItem?.html, deviceMode === 'mobile');

  const setupIframeEvents = (iframe: HTMLIFrameElement) => {
    bindPreviewIframeEvents(iframe);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#07070a] select-none" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>

      {/* ── Top Bar ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[.08] bg-[#0c0c10] flex-shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center flex-shrink-0 shadow-md shadow-violet-500/20">
            <Play size={12} className="text-white ml-0.5 fill-white" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-white tracking-tight">Interactive Preview</span>
            <span className="text-xs text-[#555] hidden sm:inline">•</span>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-violet-500/15 border border-violet-500/30 rounded-full text-xs text-violet-300 font-medium truncate max-w-[200px]">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
              <span className="truncate">{current.name}</span>
            </div>
          </div>
        </div>

        {/* Center: Navigation Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={goBack}
            disabled={history.length <= 1}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/80 hover:text-white bg-white/5 hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition-all border border-white/5"
            title="Back (←)"
          >
            <ChevronLeft size={15} />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="px-2.5 py-1 bg-white/5 border border-white/10 rounded-lg text-xs font-mono font-medium text-white/90">
            {currentIndex + 1} <span className="text-white/40">/</span> {screens.length}
          </div>

          <button
            onClick={() => { if (currentIndex < screens.length - 1) navigateTo(screens[currentIndex + 1].id); }}
            disabled={currentIndex >= screens.length - 1}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white/80 hover:text-white bg-white/5 hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition-all border border-white/5"
            title="Next (→)"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={15} />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1 hidden sm:block" />

          <div className="hidden sm:flex items-center gap-1.5 bg-white/5 px-2 py-1.5 rounded-lg border border-white/5">
            {screens.map((sc, i) => (
              <button
                key={sc.id}
                onClick={() => navigateTo(sc.id)}
                title={`${i + 1}. ${sc.name}`}
                className={`transition-all rounded-full ${
                  sc.id === protoScreenId
                    ? 'w-5 h-2 bg-violet-500 shadow-sm shadow-violet-500/50'
                    : 'w-2 h-2 bg-white/20 hover:bg-white/50'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Right: Device toggles + tech + close */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center bg-black/40 p-1 rounded-xl border border-white/10">
            <button
              onClick={() => setDeviceMode('laptop')}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-all ${
                deviceMode === 'laptop'
                  ? 'bg-violet-600 text-white font-medium shadow-sm'
                  : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}
              title="Laptop View (Desktop)"
            >
              <Monitor size={13} />
              <span className="hidden md:inline">Desktop</span>
            </button>
            <button
              onClick={() => setDeviceMode('tablet')}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-all ${
                deviceMode === 'tablet'
                  ? 'bg-violet-600 text-white font-medium shadow-sm'
                  : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}
              title="Tablet View"
            >
              <Tablet size={13} />
              <span className="hidden md:inline">Tablet</span>
            </button>
            <button
              onClick={() => setDeviceMode('mobile')}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-all ${
                deviceMode === 'mobile'
                  ? 'bg-violet-600 text-white font-medium shadow-sm'
                  : 'text-white/50 hover:text-white hover:bg-white/5'
              }`}
              title="Mobile View (Phone)"
            >
              <Smartphone size={13} />
              <span className="hidden md:inline">Mobile</span>
            </button>
          </div>

          <span className="hidden lg:inline-block px-2.5 py-1 rounded-lg text-[11px] font-medium text-white/60 bg-white/5 border border-white/10">
            {current.tech}
          </span>

          <button
            onClick={() => setActiveModal('none')}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            title="Close Preview (Esc)"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* ── Browser Chrome Strip / Quick Navigate ────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-2 bg-[#0e0e14] border-b border-white/[.06] flex-shrink-0 z-10 text-xs">
        <div className="flex gap-1.5 flex-shrink-0">
          <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
        </div>

        <div className="flex-1 h-7 bg-black/40 border border-white/10 rounded-lg flex items-center px-3 gap-2 max-w-md mx-auto">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
          <span className="text-[11px] text-white/60 truncate font-mono">
            app://{current.name.toLowerCase().replace(/\s+/g, '-')}.{current.tech.toLowerCase().replace(/[^a-z]/g, '')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[45%] scrollbar-hide">
          <span className="text-[11px] text-white/40 flex-shrink-0">Navigate to:</span>
          {screens.map(sc => (
            <button
              key={sc.id}
              onClick={() => navigateTo(sc.id)}
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-all ${
                sc.id === protoScreenId
                  ? 'bg-violet-600/30 text-violet-300 border border-violet-500/50'
                  : 'text-white/60 hover:text-white bg-white/5 hover:bg-white/10 border border-white/5'
              }`}
            >
              {sc.name}
            </button>
          ))}
        </div>
      </div>

      {/* ── Main Viewport Area ──────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto bg-[#050508] custom-scrollbar flex flex-col items-center justify-start p-4">
        <style>{`
          @keyframes dissolve { from { opacity: 0; } to { opacity: 1; } }
          @keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
          @keyframes slideInLeft { from { transform: translateX(-100%); } to { transform: translateX(0); } }
          .anim-dissolve { animation: dissolve ${animDuration}ms ease-out forwards; }
          .anim-slide-in { animation: slideInRight ${animDuration}ms ease-out forwards; }
          .anim-slide-out { animation: slideInLeft ${animDuration}ms ease-out forwards; }
        `}</style>

        {deviceMode === 'mobile' ? (
          <div className="my-auto flex flex-col items-center gap-3">
            <div
              className="relative bg-[#16161b] rounded-[50px] p-3 shadow-[0_25px_80px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.12)] border-[5px] border-[#25252e] flex flex-col"
              style={{ width: mobileFrameW, height: mobileFrameH }}
            >
              <div className="absolute top-4 left-1/2 -translate-x-1/2 w-28 h-6 bg-black rounded-full z-30 flex items-center justify-between px-3 pointer-events-none shadow-md border border-white/10">
                <div className="w-2.5 h-2.5 rounded-full bg-[#111] border border-white/20" />
                <div className="w-2 h-2 rounded-full bg-blue-900/60" />
              </div>

              <div className="relative w-full h-full rounded-[38px] overflow-hidden bg-[#0f0f0f]">
                {prevScreenId && (
                  <div className="absolute inset-0 z-0">
                    <iframe
                      srcDoc={generateSrcDoc(screens.find(s => s.id === prevScreenId) || current)}
                      className="w-full h-full border-none block"
                    />
                  </div>
                )}

                <div
                  className={`relative z-10 w-full h-full ${
                    animType === 'DISSOLVE' ? 'anim-dissolve' :
                    animType === 'SLIDE_IN' ? 'anim-slide-in' :
                    animType === 'SLIDE_OUT' ? 'anim-slide-out' : ''
                  }`}
                >
                  <iframe
                    ref={iframeRef}
                    key={`${current.id}-${deviceMode}`}
                    srcDoc={generateSrcDoc(current)}
                    title={current.name}
                    className="w-full h-full border-none block"
                    style={{ background: current.html?.includes('<html') ? '#ffffff' : '#0f0f0f' }}
                    onLoad={(e) => setupIframeEvents(e.currentTarget)}
                  />
                </div>
              </div>

              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-32 h-1 bg-white/40 rounded-full z-30 pointer-events-none" />
            </div>

            <div className="flex items-center gap-1.5 bg-[#121218]/90 border border-white/10 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-xl max-w-full overflow-x-auto scrollbar-hide">
              <span className="text-[10px] text-white/40 font-semibold uppercase tracking-wider mr-1 flex-shrink-0">App Tabs:</span>
              {screens.map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => navigateTo(sc.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                    sc.id === protoScreenId
                      ? 'bg-violet-600 text-white shadow-md shadow-violet-500/40 ring-1 ring-violet-400'
                      : 'text-white/60 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                  <span>{sc.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="shadow-2xl relative flex-shrink-0 mx-auto overflow-hidden rounded-xl border border-white/10 my-auto"
            style={{
              width: '100%',
              maxWidth: deviceMode === 'tablet' ? Math.min(768, windowSize.w - 32) : (current.viewportWidth || 1440),
              height: `${deviceMode === 'tablet' ? Math.min(960, availableH - 16) : availableH - 16}px`,
              background: current.html?.includes('<html') ? '#ffffff' : '#0f0f0f',
            }}
          >
            {prevScreenId && (
              <div className="absolute inset-0 z-0">
                <iframe
                  srcDoc={generateSrcDoc(screens.find(s => s.id === prevScreenId) || current)}
                  className="w-full h-full border-none block"
                />
              </div>
            )}

            <div
              className={`relative z-10 w-full h-full ${
                animType === 'DISSOLVE' ? 'anim-dissolve' :
                animType === 'SLIDE_IN' ? 'anim-slide-in' :
                animType === 'SLIDE_OUT' ? 'anim-slide-out' : ''
              }`}
            >
              <iframe
                ref={iframeRef}
                key={`${current.id}-${deviceMode}`}
                srcDoc={generateSrcDoc(current)}
                title={current.name}
                style={{
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  display: 'block',
                  background: current.html?.includes('<html') ? '#ffffff' : '#0f0f0f',
                }}
                onLoad={(e) => setupIframeEvents(e.currentTarget)}
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Bottom Navigation Strip ────────────────────────────────────────── */}
      <div className="flex-shrink-0 border-t border-white/[.08] bg-[#0c0c10] px-4 py-2.5 flex items-center justify-between z-20">
        <button
          onClick={() => { if (currentIndex > 0) navigateTo(screens[currentIndex - 1].id); }}
          disabled={currentIndex === 0}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#1a1a22] hover:bg-[#252532] border border-white/10 hover:border-violet-500/40 disabled:opacity-25 disabled:pointer-events-none transition-all shadow-sm"
        >
          <ChevronLeft size={15} />
          <span>Previous Screen</span>
          <span className="text-[10px] text-white/40 font-mono hidden md:inline">[←]</span>
        </button>

        <div className="flex items-center gap-1.5 overflow-x-auto max-w-[65%] scrollbar-hide py-0.5">
          {screens.map((sc, idx) => {
            const isActive = sc.id === protoScreenId;
            return (
              <button
                key={sc.id}
                onClick={() => navigateTo(sc.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-violet-600 text-white shadow-md shadow-violet-500/30 border border-violet-400/50'
                    : 'text-white/60 hover:text-white bg-[#141418] hover:bg-[#1f1f26] border border-white/5'
                }`}
                title={`Jump to screen ${idx + 1}: ${sc.name}`}
              >
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono font-bold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white/10 text-white/60'
                }`}>
                  {idx + 1}
                </span>
                <span>{sc.name}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => { if (currentIndex < screens.length - 1) navigateTo(screens[currentIndex + 1].id); }}
          disabled={currentIndex >= screens.length - 1}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#1a1a22] hover:bg-[#252532] border border-white/10 hover:border-violet-500/40 disabled:opacity-25 disabled:pointer-events-none transition-all shadow-sm"
        >
          <span>Next Screen</span>
          <span className="text-[10px] text-white/40 font-mono hidden md:inline">[→]</span>
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

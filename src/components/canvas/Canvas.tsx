'use client';
import { useRef, useState, useCallback, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { Screen } from '@/types';
import ScreenCard from './ScreenCard';
import Minimap from './Minimap';
import { MessageSquare, X, Send, Maximize2, Minimize2, Sparkles, Square, Edit2, Trash2, ArrowRight, ZoomIn, ZoomOut } from 'lucide-react';
import CanvasWelcome from './CanvasWelcome';
import Loader from './Loader';
import toast from 'react-hot-toast';


interface Transform { x: number; y: number; scale: number }

/** Returns real frame dimensions in canvas units (matches getFrameSize in ScreenCard) */
function cardSize(sc: Screen): { W: number; H: number } {
  const vw = sc.viewportWidth || 1920;
  const vh = sc.viewportHeight || 1080;
  const chromeH = vw <= 500 ? 0 : Math.round(Math.min(Math.max(vw * 0.022, 24), 40));
  return { W: vw, H: vh + chromeH };
}

/** Extract clickable button/link labels from a screen's HTML for quick trigger selection */
function extractScreenButtons(html?: string): string[] {
  if (!html) return [];
  try {
    const matches = Array.from(html.matchAll(/<(?:button|a)\b[^>]*>([\s\S]*?)<\/(?:button|a)>/gi));
    const labels: string[] = [];
    for (const m of matches) {
      const text = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (text && text.length >= 2 && text.length <= 32 && !labels.includes(text)) {
        labels.push(text);
      }
      if (labels.length >= 8) break;
    }
    return labels;
  } catch {
    return [];
  }
}

export default function Canvas() {
  const {
    screens, connections, selectedIds, activeTool, comments,
    setSelectedIds, showGrid, showMinimap, addConnection, updateConnection, removeConnection, setCanvasScale, addComment, deleteComment,
    canvasMaximized, toggleCanvasMaximized, generating,
    theme
  } = useStore();

  // Default zoom: 0.25 so 1440px frame shows ~360px wide — large enough to read content
  const [ct, setCt] = useState<Transform>({ x: 80, y: 40, scale: 0.25 });

  const isPanning = useRef(false);
  const panStart = useRef<{ x: number; y: number } | null>(null);
  const panStartCt = useRef<Transform>({ x: 80, y: 40, scale: 0.25 });
  const dragRef = useRef<{ id: string; sm: { x: number; y: number }; sp: { x: number; y: number } } | null>(null);
  const connectRef = useRef<{ sourceId: string; mx: number; my: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const selBoxStart = useRef<{ x: number; y: number } | null>(null);
  const [selBox, setSelBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const spaceDown = useRef(false);
  // Comment draft state
  const [commentDraft, setCommentDraft] = useState<{ x: number; y: number; canvasX: number; canvasY: number; screenId: string } | null>(null);
  const [commentText, setCommentText] = useState('');
  // Connection navigation comment editor state
  const [editingConnId, setEditingConnId] = useState<string | null>(null);
  const [connLabelDraft, setConnLabelDraft] = useState('');
  const commentInputRef = useRef<HTMLTextAreaElement>(null);

  const [activeConnEnd, setActiveConnEnd] = useState<{ x: number; y: number } | null>(null);

  // Sync scale to store so Toolbar % display updates
  useEffect(() => { setCanvasScale(ct.scale); }, [ct.scale, setCanvasScale]);

  // Expose zoom controls via canvas events
  const zoomBy = useCallback((factor: number) => {
    setCt(prev => {
      const newScale = Math.max(0.05, Math.min(3, prev.scale * factor));
      // Zoom toward center of canvas
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { ...prev, scale: newScale };
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      return {
        x: cx - (cx - prev.x) * (newScale / prev.scale),
        y: cy - (cy - prev.y) * (newScale / prev.scale),
        scale: newScale,
      };
    });
  }, []);

  const setZoom = useCallback((targetScale: number) => {
    setCt(prev => {
      const newScale = Math.max(0.05, Math.min(3, targetScale));
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { ...prev, scale: newScale };
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      return {
        x: cx - (cx - prev.x) * (newScale / prev.scale),
        y: cy - (cy - prev.y) * (newScale / prev.scale),
        scale: newScale,
      };
    });
  }, []);

  const fitToScreen = useCallback(() => {
    if (!screens.length) { setCt({ x: 80, y: 40, scale: 0.25 }); return; }
    const xs = screens.map(s => Number.isFinite(s.x) ? s.x : 0);
    const ys = screens.map(s => Number.isFinite(s.y) ? s.y : 0);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...screens.map((s, idx) => xs[idx] + cardSize(s).W));
    const maxY = Math.max(...screens.map((s, idx) => ys[idx] + cardSize(s).H));
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 200 || rect.height < 200) return;
    const padding = 80;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const scaleX = (rect.width - padding * 2) / spanX;
    const scaleY = (rect.height - padding * 2) / spanY;
    const scale = Math.max(0.08, Math.min(scaleX, scaleY, 1.0));
    if (!Number.isFinite(scale)) return;
    setCt({ x: padding - minX * scale, y: padding - minY * scale, scale });
  }, [screens]);

  // Auto-fit whenever screens are (re-)generated or freshly loaded
  const prevScreenCount = useRef(screens.length);
  useEffect(() => {
    const prev = prevScreenCount.current;
    const curr = screens.length;
    // Fit on first load (0→N) OR when a full re-generation replaces the canvas (big count change)
    if (curr > 0 && (prev === 0 || Math.abs(curr - prev) > 1)) {
      setTimeout(fitToScreen, 150);
    }
    prevScreenCount.current = curr;
  }, [screens.length, fitToScreen]);


  // Expose to toolbar via window events
  useEffect(() => {
    const handleZoomIn = () => zoomBy(1.2);
    const handleZoomOut = () => zoomBy(1 / 1.2);
    const handleFit = () => fitToScreen();
    const handleSetZoom = (e: Event) => setZoom((e as CustomEvent).detail ?? 1.0);
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' && !spaceDown.current) { spaceDown.current = true; e.preventDefault(); }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const { deleteSelected, selectedIds } = useStore.getState();
        if (selectedIds.length > 0) {
          deleteSelected();
          e.preventDefault();
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') { spaceDown.current = false; isPanning.current = false; }
    };
    window.addEventListener('canvas:zoomIn', handleZoomIn);
    window.addEventListener('canvas:zoomOut', handleZoomOut);
    window.addEventListener('canvas:fit', handleFit);
    window.addEventListener('canvas:setZoom', handleSetZoom);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('canvas:zoomIn', handleZoomIn);
      window.removeEventListener('canvas:zoomOut', handleZoomOut);
      window.removeEventListener('canvas:fit', handleFit);
      window.removeEventListener('canvas:setZoom', handleSetZoom);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [zoomBy, setZoom, fitToScreen]);

  const getCanvasPos = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (clientX - rect.left - ct.x) / ct.scale, y: (clientY - rect.top - ct.y) / ct.scale };
  };

  const onMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const isCanvas = target === canvasRef.current || target.classList.contains('canvas-bg');
    if (!isCanvas) return;

    if (activeTool === 'comment') {
      const pos = getCanvasPos(e.clientX, e.clientY);
      const nearestScreen = screens.reduce<{ sc: Screen; dist: number } | null>((best, sc) => {
        const { W, H } = cardSize(sc);
        const cx = sc.x + W / 2, cy = sc.y + H / 2;
        const dist = Math.sqrt((pos.x - cx) ** 2 + (pos.y - cy) ** 2);
        return !best || dist < best.dist ? { sc, dist } : best;
      }, null);
      if (nearestScreen) {
        setCommentDraft({ x: e.clientX, y: e.clientY, canvasX: pos.x, canvasY: pos.y, screenId: nearestScreen.sc.id });
        setCommentText('');
        setTimeout(() => commentInputRef.current?.focus(), 50);
      }
      return;
    }
    
    // Prevent panning if connect tool is active!
    if (activeTool === 'connect' && !spaceDown.current) {
      return;
    }

    if (spaceDown.current || activeTool === 'hand') {
      isPanning.current = true;
      panStart.current = { x: e.clientX, y: e.clientY };
      panStartCt.current = { ...ct };
    } else if (activeTool === 'cursor') {
      if (e.button === 1) {
        isPanning.current = true;
        panStart.current = { x: e.clientX, y: e.clientY };
        panStartCt.current = { ...ct };
      } else {
        isPanning.current = true;
        panStart.current = { x: e.clientX, y: e.clientY };
        panStartCt.current = { ...ct };
        if (e.shiftKey) {
          isPanning.current = false;
          setSelectedIds([]);
          const pos = getCanvasPos(e.clientX, e.clientY);
          selBoxStart.current = pos;
          setSelBox({ x: pos.x, y: pos.y, w: 0, h: 0 });
        } else {
          setSelectedIds([]);
        }
      }
    } else {
      isPanning.current = true;
      panStart.current = { x: e.clientX, y: e.clientY };
      panStartCt.current = { ...ct };
    }
  };

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (dragRef.current) {
      const dx = (e.clientX - dragRef.current.sm.x) / ct.scale;
      const dy = (e.clientY - dragRef.current.sm.y) / ct.scale;
      useStore.getState().updateScreen(dragRef.current.id, {
        x: dragRef.current.sp.x + dx,
        y: dragRef.current.sp.y + dy,
      });
      return;
    }
    if (connectRef.current) {
      const pos = getCanvasPos(e.clientX, e.clientY);
      setActiveConnEnd(pos);
      return;
    }
    if (isPanning.current && panStart.current) {
      const dx = e.clientX - panStart.current.x;
      const dy = e.clientY - panStart.current.y;
      setCt({ ...panStartCt.current, x: panStartCt.current.x + dx, y: panStartCt.current.y + dy });
      return;
    }
    if (selBoxStart.current) {
      const pos = getCanvasPos(e.clientX, e.clientY);
      const box = {
        x: Math.min(selBoxStart.current.x, pos.x),
        y: Math.min(selBoxStart.current.y, pos.y),
        w: Math.abs(pos.x - selBoxStart.current.x),
        h: Math.abs(pos.y - selBoxStart.current.y),
      };
      setSelBox(box);
      const hit = screens.filter(s => {
        const { W, H } = cardSize(s);
        return s.x < box.x + box.w && s.x + W > box.x && s.y < box.y + box.h && s.y + H > box.y;
      }).map(s => s.id);
      setSelectedIds(hit);
    }
  }, [ct.scale, ct.x, ct.y, screens, setSelectedIds]);

  const onMouseUp = useCallback(() => {
    dragRef.current = null;
    isPanning.current = false;
    panStart.current = null;
    connectRef.current = null;
    setActiveConnEnd(null);
    selBoxStart.current = null;
    setSelBox(null);
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => { window.removeEventListener('mousemove', onMouseMove); window.removeEventListener('mouseup', onMouseUp); };
  }, [onMouseMove, onMouseUp]);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.shiftKey) {
      setCt(prev => ({ ...prev, x: prev.x - e.deltaY, y: prev.y - e.deltaX }));
      return;
    }
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    setCt(prev => {
      const newScale = Math.max(0.1, Math.min(3, prev.scale * factor));
      return {
        x: mx - (mx - prev.x) * (newScale / prev.scale),
        y: my - (my - prev.y) * (newScale / prev.scale),
        scale: newScale,
      };
    });
  };

  const onScreenMouseDown = (e: React.MouseEvent, sc: Screen) => {
    e.stopPropagation();
    if (activeTool === 'delete') { useStore.getState().deleteScreen(sc.id); return; }
    if (activeTool === 'connect') {
      connectRef.current = { sourceId: sc.id, mx: e.clientX, my: e.clientY };
      const pos = getCanvasPos(e.clientX, e.clientY);
      setActiveConnEnd(pos);
      return;
    }
    if (activeTool === 'cursor') {
      if (e.shiftKey) {
        setSelectedIds(selectedIds.includes(sc.id) ? selectedIds.filter(id => id !== sc.id) : [...selectedIds, sc.id]);
      } else {
        if (!selectedIds.includes(sc.id)) setSelectedIds([sc.id]);
      }
      dragRef.current = { id: sc.id, sm: { x: e.clientX, y: e.clientY }, sp: { x: sc.x, y: sc.y } };
    }
  };

  const onScreenMouseUp = (e: React.MouseEvent, sc: Screen) => {
    if (connectRef.current && connectRef.current.sourceId !== sc.id) {
      const sourceId = connectRef.current.sourceId;
      const sourceScreen = screens.find(s => s.id === sourceId);
      const newId = `${sourceId}-${sc.id}`;
      addConnection({ id: newId, source: sourceId, target: sc.id });
      toast.success(`Connected "${sourceScreen?.name || 'Screen'}" → "${sc.name}"`);
      setEditingConnId(newId);
      setConnLabelDraft('');
    }
  };

  const getConnGeometry = (srcId: string, tgtId: string) => {
    const f = screens.find(s => s.id === srcId); const t = screens.find(s => s.id === tgtId);
    if (!f || !t) return null;
    const { W: fW, H: fH } = cardSize(f);
    const { W: tW, H: tH } = cardSize(t);
    const fx = f.x + fW / 2, fy = f.y + fH / 2, tx = t.x + tW / 2, ty = t.y + tH / 2;
    const dx = tx - fx, dy = ty - fy;
    let sx = fx, sy = fy, ex = tx, ey = ty;
    if (Math.abs(dx) > Math.abs(dy)) { sx = fx + (dx > 0 ? fW / 2 : -fW / 2); ex = tx + (dx > 0 ? -tW / 2 : tW / 2); }
    else { sy = fy + (dy > 0 ? fH / 2 : -fH / 2); ey = ty + (dy > 0 ? -tH / 2 : tH / 2); }
    const mx = (sx + ex) / 2;
    return {
      path: `M${sx},${sy} C${mx},${sy} ${mx},${ey} ${ex},${ey}`,
      midX: (sx + ex) / 2,
      midY: (sy + ey) / 2,
    };
  };

  return (
    <div ref={canvasRef}
      className="flex-1 overflow-hidden relative"
      style={{ cursor: spaceDown.current ? 'grab' : activeTool === 'connect' ? 'crosshair' : activeTool === 'comment' ? 'cell' : activeTool === 'delete' ? 'no-drop' : 'default' }}
      onMouseDown={onMouseDown} onWheel={onWheel}>


      {/* Grid background */}
      {showGrid && (
        <div className="absolute inset-0 canvas-bg pointer-events-none opacity-40"
          style={{
            backgroundImage: `radial-gradient(circle, ${theme === 'light' ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.08)'} 1px, transparent 1px)`,
            backgroundSize: `${24 * ct.scale}px ${24 * ct.scale}px`,
            backgroundPosition: `${ct.x % (24 * ct.scale)}px ${ct.y % (24 * ct.scale)}px`,
          }} />
      )}

      {/* Canvas transform group */}
      <div style={{ position: 'absolute', transformOrigin: '0 0', transform: `translate(${ct.x}px,${ct.y}px) scale(${ct.scale})` }}>

        {/* SVG for connections */}
        <svg style={{ position: 'absolute', top: 0, left: 0, width: 4000, height: 3000, pointerEvents: 'none', overflow: 'visible' }}>
          <defs>
            <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <polygon points="0 0,8 4,0 8" fill="#f97316" opacity="1" />
            </marker>
            <marker id="arrowhead-blue" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <polygon points="0 0,8 4,0 8" fill="#3b82f6" opacity="1" />
            </marker>
            <marker id="arrowhead-back" markerWidth="8" markerHeight="8" refX="1" refY="4" orient="auto">
              <polygon points="8 0,0 4,8 8" fill="#f97316" opacity="0.85" />
            </marker>
            <marker id="arrowhead-back-blue" markerWidth="8" markerHeight="8" refX="1" refY="4" orient="auto">
              <polygon points="8 0,0 4,8 8" fill="#3b82f6" opacity="0.85" />
            </marker>
          </defs>

          {connections.map((conn) => {
            const geom = getConnGeometry(conn.source, conn.target);
            if (!geom) return null;
            const isSel = selectedIds.includes(conn.source) || selectedIds.includes(conn.target) || editingConnId === conn.id;
            return (
              <g key={conn.id}>
                <path d={geom.path} stroke="transparent" strokeWidth={16} fill="none" style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeTool === 'delete') {
                      removeConnection(conn.id);
                      if (editingConnId === conn.id) setEditingConnId(null);
                    } else {
                      setEditingConnId(conn.id);
                      setConnLabelDraft(conn.label || '');
                    }
                  }} />
                <path d={geom.path} stroke={isSel ? '#3b82f6' : '#f97316'} strokeWidth={3} fill="none"
                  markerStart={isSel ? 'url(#arrowhead-back-blue)' : 'url(#arrowhead-back)'}
                  markerEnd={isSel ? 'url(#arrowhead-blue)' : 'url(#arrowhead)'} opacity={1} />
              </g>
            );
          })}
          
          {/* Active drawing connection */}
          {connectRef.current && activeConnEnd && (() => {
            const f = screens.find(s => s.id === connectRef.current?.sourceId);
            if (!f) return null;
            const { W: fW, H: fH } = cardSize(f);
            const fx = f.x + fW / 2, fy = f.y + fH / 2;
            const tx = activeConnEnd.x, ty = activeConnEnd.y;
            const dx = tx - fx, dy = ty - fy;
            let sx = fx, sy = fy, ex = tx, ey = ty;
            if (Math.abs(dx) > Math.abs(dy)) { sx = fx + (dx > 0 ? fW / 2 : -fW / 2); }
            else { sy = fy + (dy > 0 ? fH / 2 : -fH / 2); }
            const mx = (sx + ex) / 2;
            const livePath = `M${sx},${sy} C${mx},${sy} ${mx},${ey} ${ex},${ey}`;
            return (
              <path d={livePath} stroke="#f97316" strokeWidth={3} fill="none" strokeDasharray="6 4"
                markerEnd="url(#arrowhead)" opacity={0.8} />
            );
          })()}
        </svg>

        {/* Screen cards */}
        {screens.map((sc) => (
          <ScreenCard key={sc.id} screen={sc}
            selected={selectedIds.includes(sc.id)}
            onMouseDown={(e) => onScreenMouseDown(e, sc)}
            onMouseUp={(e) => onScreenMouseUp(e, sc)} />
        ))}

        {/* Navigation comments on connecting lines */}
        {connections.map((conn) => {
          const geom = getConnGeometry(conn.source, conn.target);
          if (!geom) return null;
          const srcScreen = screens.find(s => s.id === conn.source);
          const tgtScreen = screens.find(s => s.id === conn.target);
          if (!srcScreen || !tgtScreen) return null;

          const isEditing = editingConnId === conn.id;
          const uiScale = 1 / Math.max(ct.scale, 0.25);
          const buttonSuggestions = isEditing ? extractScreenButtons(srcScreen.html) : [];

          return (
            <div
              key={`label-${conn.id}`}
              onMouseDown={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                left: geom.midX,
                top: geom.midY,
                transform: `translate(-50%, -50%) scale(${uiScale})`,
                transformOrigin: 'center center',
                zIndex: isEditing ? 40 : 22,
              }}
            >
              {!isEditing ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeTool === 'delete') {
                      removeConnection(conn.id);
                    } else {
                      setEditingConnId(conn.id);
                      setConnLabelDraft(conn.label || '');
                    }
                  }}
                  title="Click to edit navigation comment on this connection"
                  className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shadow-lg border backdrop-blur-md transition-all ${
                    conn.label
                      ? 'bg-[#16161d]/95 border-orange-500/40 text-orange-200 hover:border-orange-400 hover:bg-[#1e1e28]'
                      : 'bg-[#141418]/90 border-[#2e2e38] text-[#999] hover:text-white hover:border-orange-500/50'
                  }`}
                >
                  <MessageSquare size={10} className={conn.label ? 'text-orange-400 flex-shrink-0' : 'text-[#666] group-hover:text-orange-400 flex-shrink-0'} />
                  {conn.label ? (
                    <span>
                      Click <span className="text-white font-semibold">&ldquo;{conn.label}&rdquo;</span> → <span className="text-violet-300">{tgtScreen.name}</span>
                    </span>
                  ) : (
                    <span>
                      Navigate → <span className="text-[#ccc]">{tgtScreen.name}</span>
                    </span>
                  )}
                  <Edit2 size={9} className="opacity-0 group-hover:opacity-100 text-orange-400 transition-opacity ml-0.5" />
                </button>
              ) : (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-72 bg-[#16161c] border border-[#2e2e3a] rounded-xl p-3 shadow-2xl space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-[#aaa] truncate">
                      <span className="truncate max-w-[100px] text-white">{srcScreen.name}</span>
                      <ArrowRight size={10} className="text-orange-400 flex-shrink-0" />
                      <span className="truncate max-w-[100px] text-violet-300">{tgtScreen.name}</span>
                    </div>
                    <button
                      onClick={() => setEditingConnId(null)}
                      className="text-[#666] hover:text-white transition-colors"
                      title="Close"
                    >
                      <X size={12} />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[10px] text-[#888] mb-1">
                      Navigation comment / trigger button
                    </label>
                    <input
                      autoFocus
                      value={connLabelDraft}
                      onChange={(e) => setConnLabelDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          updateConnection(conn.id, { label: connLabelDraft.trim() || undefined });
                          setEditingConnId(null);
                          toast.success('Navigation comment saved');
                        }
                        if (e.key === 'Escape') setEditingConnId(null);
                      }}
                      placeholder={`e.g. Save Expense`}
                      className="w-full bg-[#0e0e12] border border-[#2a2a36] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#555] outline-none focus:border-orange-500/60"
                    />
                  </div>

                  {buttonSuggestions.length > 0 && (
                    <div>
                      <div className="text-[9px] text-[#666] mb-1">Buttons in {srcScreen.name}:</div>
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {buttonSuggestions.map((btnLabel) => (
                          <button
                            key={btnLabel}
                            type="button"
                            onClick={() => setConnLabelDraft(btnLabel)}
                            className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                              connLabelDraft === btnLabel
                                ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                                : 'bg-[#1e1e26] border-[#2e2e3a] text-[#bbb] hover:text-white hover:border-[#444]'
                            }`}
                          >
                            {btnLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-[#22222c]">
                    <button
                      type="button"
                      onClick={() => {
                        removeConnection(conn.id);
                        setEditingConnId(null);
                        toast.success('Connection removed');
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded text-[10px] text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 size={10} /> Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateConnection(conn.id, { label: connLabelDraft.trim() || undefined });
                        setEditingConnId(null);
                        toast.success('Navigation comment saved');
                      }}
                      className="px-3 py-1 rounded-md bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-medium transition-colors"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Comment pins on screens */}
        {comments.map(c => {
          const sc = screens.find(s => s.id === c.screenId);
          if (!sc) return null;
          return (
            <div key={c.id} onMouseDown={e => e.stopPropagation()}
              style={{ position: 'absolute', left: sc.x + 8, top: sc.y + 8, zIndex: 20 }}
              className="group">
              <div className="relative">
                <div className="w-6 h-6 rounded-full bg-yellow-400 border-2 border-yellow-300 flex items-center justify-center cursor-pointer shadow-lg">
                  <MessageSquare size={11} className="text-yellow-900" />
                </div>
                {/* Tooltip on hover */}
                <div className="absolute left-8 top-0 hidden group-hover:flex items-start gap-2 z-30 min-w-[180px] max-w-[220px] p-2.5 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-xl">
                  <div className="flex-1">
                    <div className="text-[10px] font-medium text-yellow-400 mb-0.5">{c.author}</div>
                    <div className="text-[11px] text-[#ccc] leading-relaxed">{c.text}</div>
                  </div>
                  <button onClick={() => deleteComment(c.id)} className="text-[#555] hover:text-red-400 transition-colors mt-0.5">
                    <X size={10} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {/* Selection box */}
        {selBox && selBox.w > 5 && selBox.h > 5 && (
          <div style={{
            position: 'absolute', left: selBox.x, top: selBox.y,
            width: selBox.w, height: selBox.h,
            border: '1px dashed rgba(124,92,255,0.6)',
            background: 'rgba(124,92,255,0.05)',
            borderRadius: 4, pointerEvents: 'none',
          }} />
        )}
      </div>

      {/* Empty state */}
      {screens.length === 0 && <CanvasWelcome />}

      {/* Generating Overlay */}
      {generating && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md cursor-default" 
             onMouseDown={(e) => e.stopPropagation()}>
          <Loader />
        </div>
      )}
      {/* Zoom indicator */}
      <div className="absolute bottom-3 left-3 text-[10px] text-[#444] font-mono pointer-events-none">
        {Math.round(ct.scale * 100)}% · {screens.length} screens
      </div>

      {/* Copyright notice */}
      <div className="absolute bottom-3 right-3 text-[10px] text-[#555] font-mono pointer-events-none select-none z-20">
        All rights reserved © 2026 Loka Global IT Solutions
      </div>

      {/* Fullscreen toggle on canvas */}
      <button
        onClick={toggleCanvasMaximized}
        title={canvasMaximized ? 'Exit Fullscreen (F / Esc)' : 'Enter Fullscreen (F)'}
        className="absolute top-4 right-4 z-30 p-2 bg-[#1a1a1a]/80 backdrop-blur-md border border-white/10 hover:border-violet-500/40 rounded-lg text-white/40 hover:text-white transition-all shadow-lg group"
      >
        {canvasMaximized
          ? <Minimize2 size={15} className="group-hover:scale-110 transition-transform" />
          : <Maximize2 size={15} className="group-hover:scale-110 transition-transform" />}
      </button>



      {/* Floating comment draft popup (in screen coords, outside transform group) */}
      {commentDraft && (
        <div
          onMouseDown={e => e.stopPropagation()}
          style={{
            position: 'absolute',
            left: Math.min(commentDraft.x - 12, (canvasRef.current?.clientWidth ?? 800) - 270),
            top: Math.min(commentDraft.y - 12, (canvasRef.current?.clientHeight ?? 600) - 160),
            zIndex: 100,
          }}
          className="w-64 bg-[#1c1c1c] border border-yellow-500/30 rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[#2a2a2a] bg-[#141414]">
            <div className="w-4 h-4 rounded-full bg-yellow-400 flex items-center justify-center">
              <MessageSquare size={9} className="text-yellow-900" />
            </div>
            <span className="text-[11px] font-medium text-[#ccc] flex-1 truncate">
              {screens.find(s => s.id === commentDraft.screenId)?.name ?? 'Screen'}
            </span>
            <button onClick={() => setCommentDraft(null)} className="text-[#555] hover:text-white transition-colors">
              <X size={12} />
            </button>
          </div>
          <div className="p-2.5 space-y-2">
            <textarea
              ref={commentInputRef}
              value={commentText}
              onChange={e => setCommentText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (commentText.trim()) {
                    addComment({
                      id: Math.random().toString(36).slice(2),
                      screenId: commentDraft.screenId,
                      x: commentDraft.canvasX,
                      y: commentDraft.canvasY,
                      text: commentText.trim(),
                      author: 'You',
                      createdAt: new Date().toISOString(),
                      resolved: false,
                    });
                    setCommentDraft(null);
                    setCommentText('');
                  }
                }
                if (e.key === 'Escape') setCommentDraft(null);
              }}
              placeholder="Write a comment… (Enter to post, Esc to cancel)"
              rows={3}
              className="w-full bg-[#111] border border-[#2a2a2a] focus:border-yellow-500/50 rounded-lg px-2.5 py-2 text-xs text-[#ddd] placeholder-[#444] resize-none outline-none transition-colors"
            />
            <div className="flex justify-end gap-1.5">
              <button onClick={() => setCommentDraft(null)}
                className="px-2 py-1 text-[10px] text-[#555] hover:text-[#888] transition-colors">
                Cancel
              </button>
              <button
                onClick={() => {
                  if (commentText.trim()) {
                    addComment({
                      id: Math.random().toString(36).slice(2),
                      screenId: commentDraft.screenId,
                      x: commentDraft.canvasX,
                      y: commentDraft.canvasY,
                      text: commentText.trim(),
                      author: 'You',
                      createdAt: new Date().toISOString(),
                      resolved: false,
                    });
                    setCommentDraft(null);
                    setCommentText('');
                  }
                }}
                disabled={!commentText.trim()}
                className="flex items-center gap-1 px-2.5 py-1 bg-yellow-500 hover:bg-yellow-400 disabled:opacity-40 disabled:cursor-not-allowed text-yellow-900 text-[10px] font-semibold rounded-lg transition-colors"
              >
                <Send size={10} /> Post
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Zoom Controls (Middle Bottom of Canvas, above Prompt Box) */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-0.5 bg-[#141414]/95 backdrop-blur-md border border-[#2a2a2a] rounded-full px-1.5 py-1 shadow-xl"
      >
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('canvas:zoomOut'))}
          title="Zoom Out (Ctrl+-)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#888] hover:text-white hover:bg-[#222] transition-colors"
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('canvas:setZoom', { detail: 1.0 }))}
          onDoubleClick={() => window.dispatchEvent(new Event('canvas:fit'))}
          title={`${Math.round(ct.scale * 100)}% — Click to reset 100%, double-click to fit`}
          className="px-2 h-7 rounded-full text-xs font-mono text-[#bbb] hover:text-white hover:bg-[#222] transition-colors min-w-[46px] text-center select-none"
        >
          {Math.round(ct.scale * 100)}%
        </button>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('canvas:zoomIn'))}
          title="Zoom In (Ctrl++)"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[#888] hover:text-white hover:bg-[#222] transition-colors"
        >
          <ZoomIn size={14} />
        </button>
      </div>
    </div>
  );
}

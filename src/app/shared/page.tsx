'use client';
import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Play, ChevronLeft, ChevronRight, MessageSquare, Send, X, Zap, Eye } from 'lucide-react';

interface SharedScreen {
  id: string;
  name: string;
  tech: string;
  html: string;
  description?: string;
}

interface SharedConnection {
  id: string;
  source: string;
  target: string;
}

interface SharedData {
  projectName: string;
  projectDescription: string;
  techStack: string;
  screens: SharedScreen[];
  connections: SharedConnection[];
  mode: 'view' | 'comment';
  sharedAt: string;
}

interface CanvasComment {
  id: string;
  screenId: string;
  text: string;
  author: string;
  createdAt: string;
}

function SharedViewContent() {
  const searchParams = useSearchParams();
  const [data, setData] = useState<SharedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [comments, setComments] = useState<CanvasComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [showComments, setShowComments] = useState(false);

  useEffect(() => {
    const raw = searchParams.get('d');
    if (!raw) { setError('No share data found in URL.'); return; }
    try {
      const decoded = JSON.parse(decodeURIComponent(atob(raw)));
      setData(decoded);
    } catch {
      setError('Invalid or corrupted share link.');
    }
  }, [searchParams]);

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4">🔗</div>
          <div className="text-white font-semibold mb-2">Invalid Link</div>
          <div className="text-[#555] text-sm">{error}</div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-sky-500/30 border-t-sky-400 rounded-full animate-spin" />
      </div>
    );
  }

  const current = data.screens[currentIdx];
  const nextConns = data.connections.filter(c => c.source === current?.id);
  const screenComments = comments.filter(c => c.screenId === current?.id);

  const navigateTo = (id: string) => {
    const idx = data.screens.findIndex(s => s.id === id);
    if (idx >= 0) setCurrentIdx(idx);
  };

  const submitComment = () => {
    if (!commentText.trim() || !authorName.trim()) return;
    const newComment: CanvasComment = {
      id: Math.random().toString(36).slice(2),
      screenId: current.id,
      text: commentText.trim(),
      author: authorName.trim(),
      createdAt: new Date().toISOString(),
    };
    setComments(prev => [...prev, newComment]);
    setCommentText('');
  };

  return (
    <div className="flex flex-col h-screen bg-[#0f0f0f]">
      {/* Top bar */}
      <header className="h-12 bg-[#141414] border-b border-[#222] flex items-center px-4 gap-3 flex-shrink-0">
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <img src="/popoi-logo.png" alt="POPOI" className="h-7 w-auto object-contain select-none flex-shrink-0" />
        </div>
        <div className="h-4 w-px bg-[#222]" />
        <div className="flex items-center gap-2">
          <Play size={12} className="text-sky-400" />
          <span className="text-sm text-[#bbb] truncate max-w-[200px]">{data.projectName}</span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-md text-[10px] text-[#555]">
            {data.mode === 'comment' ? <MessageSquare size={10} className="text-purple-400" /> : <Eye size={10} className="text-blue-400" />}
            <span>{data.mode === 'comment' ? 'Comment access' : 'View only'}</span>
          </div>
          {data.mode === 'comment' && (
            <button onClick={() => setShowComments(!showComments)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors ${showComments ? 'bg-purple-600 text-white' : 'bg-[#1a1a1a] border border-[#2a2a2a] text-[#888] hover:text-white'}`}>
              <MessageSquare size={12} />
              Comments {comments.length > 0 && `(${comments.length})`}
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Main content */}
        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 bg-[#0a0a0a]">
          {/* Navigation */}
          <div className="flex items-center gap-3">
            <button onClick={() => setCurrentIdx(i => Math.max(0, i - 1))} disabled={currentIdx === 0}
              className="w-8 h-8 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-[#555] hover:text-white disabled:opacity-20 transition-colors">
              <ChevronLeft size={16} />
            </button>
            <span className="text-[11px] text-[#555] font-mono">{currentIdx + 1} / {data.screens.length}</span>
            <button onClick={() => setCurrentIdx(i => Math.min(data.screens.length - 1, i + 1))} disabled={currentIdx >= data.screens.length - 1}
              className="w-8 h-8 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-[#555] hover:text-white disabled:opacity-20 transition-colors">
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Screen frame */}
          {current && (
            <div className="flex flex-col items-center">
              <div className="mb-3 flex items-center gap-2">
                <span className="px-2.5 py-1 bg-sky-500/15 border border-sky-500/30 rounded text-xs text-sky-400">{current.name}</span>
                <span className="text-[10px] text-[#444]">{current.tech}</span>
              </div>
              <div style={{ width: 900, height: 560 }}
                className="bg-[#0f0f0f] rounded-2xl border-2 border-sky-500/30 overflow-hidden shadow-2xl shadow-sky-500/10">
                {/* Browser bar */}
                <div className="h-8 bg-[#111] border-b border-[#1a1a1a] flex items-center gap-2 px-3">
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
                    <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
                    <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
                  </div>
                  <div className="flex-1 h-4 bg-[#1a1a1a] rounded text-[8px] text-[#444] flex items-center px-2">
                    {current.name.toLowerCase().replace(/\s+/g, '-')}
                  </div>
                </div>
                {/* Content */}
                <div
                  style={{ height: 528, overflow: 'hidden' }}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('a, button, input[type="submit"]')) {
                      e.preventDefault();
                      if (nextConns.length > 0) {
                        navigateTo(nextConns[0].target);
                      }
                    }
                  }}
                  onSubmit={(e) => { e.preventDefault(); if (nextConns.length > 0) navigateTo(nextConns[0].target); }}
                  dangerouslySetInnerHTML={{ __html: current.html }}
                />
              </div>

              {/* Next screens navigation */}
              {nextConns.length > 0 && (
                <div className="flex items-center gap-2 mt-3">
                  <span className="text-[10px] text-[#555]">Navigate to:</span>
                  {nextConns.map(conn => {
                    const target = data.screens.find(s => s.id === conn.target);
                    return target ? (
                      <button key={conn.id} onClick={() => navigateTo(conn.target)}
                        className="px-3 py-1 bg-sky-500/10 border border-sky-500/25 rounded-lg text-[11px] text-sky-400 hover:bg-sky-500/20 transition-colors">
                        {target.name} →
                      </button>
                    ) : null;
                  })}
                </div>
              )}

              {/* Screen dots */}
              <div className="flex items-center gap-1.5 mt-3">
                {data.screens.map((sc, i) => (
                  <button key={sc.id} onClick={() => setCurrentIdx(i)} title={sc.name}
                    className={`transition-all rounded-full ${i === currentIdx ? 'w-5 h-1.5 bg-sky-500' : 'w-1.5 h-1.5 bg-[#333] hover:bg-[#555]'}`} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Comment sidebar */}
        {showComments && data.mode === 'comment' && (
          <div className="w-80 bg-[#141414] border-l border-[#222] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#222]">
              <div className="flex items-center gap-2">
                <MessageSquare size={14} className="text-purple-400" />
                <span className="text-sm font-medium text-white">Comments</span>
                {screenComments.length > 0 && (
                  <span className="px-1.5 py-0.5 bg-purple-500/20 rounded text-[10px] text-purple-400">{screenComments.length}</span>
                )}
              </div>
              <button onClick={() => setShowComments(false)} className="text-[#555] hover:text-white transition-colors">
                <X size={14} />
              </button>
            </div>

            {/* Current screen label */}
            <div className="px-4 py-2 bg-[#0d0d0d] border-b border-[#1a1a1a]">
              <span className="text-[10px] text-[#555]">Comments on: </span>
              <span className="text-[10px] text-sky-400">{current?.name}</span>
            </div>

            {/* Comments list */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {screenComments.length === 0 && (
                <div className="text-center py-8">
                  <MessageSquare size={24} className="text-[#2a2a2a] mx-auto mb-2" />
                  <div className="text-[11px] text-[#444]">No comments yet</div>
                  <div className="text-[10px] text-[#333] mt-1">Be the first to comment</div>
                </div>
              )}
              {screenComments.map(c => (
                <div key={c.id} className="p-3 bg-[#111] border border-[#1a1a1a] rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-5 h-5 rounded-full bg-gradient-to-br from-purple-500/40 to-blue-500/40 border border-purple-500/20 flex items-center justify-center">
                      <span className="text-[8px] font-bold text-white">{c.author[0]?.toUpperCase()}</span>
                    </div>
                    <span className="text-[11px] font-medium text-[#ccc]">{c.author}</span>
                    <span className="text-[10px] text-[#444] ml-auto">
                      {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs text-[#999] leading-relaxed">{c.text}</p>
                </div>
              ))}
            </div>

            {/* Comment input */}
            <div className="p-4 border-t border-[#222] space-y-2">
              <input
                type="text"
                value={authorName}
                onChange={e => setAuthorName(e.target.value)}
                placeholder="Your name"
                className="w-full bg-[#0d0d0d] border border-[#222] focus:border-purple-500/50 rounded-lg px-3 py-2 text-xs text-white placeholder-[#444] outline-none transition-colors"
              />
              <div className="flex gap-2">
                <textarea
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitComment(); } }}
                  placeholder="Write a comment… (Enter to submit)"
                  rows={2}
                  className="flex-1 bg-[#0d0d0d] border border-[#222] focus:border-purple-500/50 rounded-lg px-3 py-2 text-xs text-white placeholder-[#444] outline-none resize-none transition-colors"
                />
                <button onClick={submitComment} disabled={!commentText.trim() || !authorName.trim()}
                  className="w-8 flex-shrink-0 flex items-center justify-center bg-purple-600 hover:bg-purple-700 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors">
                  <Send size={13} className="text-white" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SharedPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen bg-[#0f0f0f] items-center justify-center">
        <div className="w-6 h-6 border-2 border-sky-500/30 border-t-sky-400 rounded-full animate-spin" />
      </div>
    }>
      <SharedViewContent />
    </Suspense>
  );
}

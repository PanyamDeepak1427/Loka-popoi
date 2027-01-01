'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import { POPOI_FEATURE_DOCS, buildPopoiDocumentationMarkdown } from '@/lib/popoiDocumentation';
import { ArrowLeft, BookOpen, Download, Search, CheckCircle2, MapPin, ListChecks } from 'lucide-react';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

export default function DocumentationDashboard() {
  const { setDocumentationMode } = useStore();
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string>('all');

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return POPOI_FEATURE_DOCS.filter((sec) => {
      if (activeId !== 'all' && sec.id !== activeId && !q) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.category.toLowerCase().includes(q) ||
        sec.overview.toLowerCase().includes(q) ||
        sec.whereToFind.toLowerCase().includes(q) ||
        sec.howItWorks.some((s) => s.toLowerCase().includes(q)) ||
        sec.capabilities.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [query, activeId]);

  const handleDownload = () => {
    const md = buildPopoiDocumentationMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    saveAs(blob, 'POPOI-Documentation.md');
    toast.success('POPOI-Documentation.md downloaded');
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-black text-white overflow-hidden">
      {/* Top Header */}
      <header className="h-14 border-b border-[#1f1f1f] bg-[#080808] px-6 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setDocumentationMode(false)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141414] hover:bg-[#1e1e1e] border border-[#2a2a2a] text-xs font-medium text-white transition-colors"
          >
            <ArrowLeft size={14} />
            Back to Canvas
          </button>
          <div className="h-5 w-px bg-[#222]" />
          <div className="flex items-center gap-2">
            <BookOpen size={16} className="text-white" />
            <span className="text-sm font-semibold text-white">POPOI Product Documentation</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#151515] border border-[#2a2a2a] text-[#aaa]">
              {POPOI_FEATURE_DOCS.length} Features
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-72 hidden sm:block">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value.trim()) setActiveId('all');
              }}
              placeholder="Search any POPOI feature..."
              className="w-full bg-[#111] border border-[#262626] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#555] outline-none focus:border-white/40"
            />
          </div>

          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-[#e5e5e5] text-xs font-semibold transition-colors"
          >
            <Download size={13} />
            Download Document (.md)
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Table of Contents */}
        <aside className="w-72 border-r border-[#1f1f1f] bg-[#060606] p-4 overflow-y-auto flex-shrink-0 hidden md:flex flex-col">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#666] px-2 mb-2">
            Feature Index
          </div>
          <button
            onClick={() => { setActiveId('all'); setQuery(''); }}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium mb-1 transition-colors ${
              activeId === 'all'
                ? 'bg-[#1a1a1a] text-white border border-[#333]'
                : 'text-[#888] hover:text-white hover:bg-[#111]'
            }`}
          >
            All Features ({POPOI_FEATURE_DOCS.length})
          </button>
          <div className="space-y-0.5 mt-1">
            {POPOI_FEATURE_DOCS.map((sec) => (
              <button
                key={sec.id}
                onClick={() => { setActiveId(sec.id); setQuery(''); }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center gap-2 ${
                  activeId === sec.id
                    ? 'bg-[#1a1a1a] text-white border border-[#333] font-medium'
                    : 'text-[#999] hover:text-white hover:bg-[#111]'
                }`}
              >
                <span className="text-[10px] font-mono text-[#666]">{sec.number}</span>
                <span className="truncate">{sec.title}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Document Content */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-10 bg-black">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Document Intro Banner */}
            <div className="p-6 rounded-2xl bg-[#0b0b0b] border border-[#222]">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#888] mb-1">
                Official Reference Guide
              </div>
              <h1 className="text-xl font-bold text-white">
                POPOI — Complete Feature Documentation
              </h1>
              <p className="text-xs text-[#aaa] mt-2 leading-relaxed">
                This document explains every feature inside POPOI across the full product lifecycle:{' '}
                <span className="text-white font-medium">Prompt &gt; Design &gt; Development &gt; Testing &gt; Deployment</span>.
                Use the index on the left to jump to any module, or download the full Markdown document above.
              </p>
            </div>

            {filteredSections.length === 0 ? (
              <div className="p-10 rounded-2xl bg-[#0b0b0b] border border-[#222] text-center text-xs text-[#777]">
                No documentation sections matched &ldquo;{query}&rdquo;.
              </div>
            ) : (
              filteredSections.map((sec) => (
                <article
                  key={sec.id}
                  className="p-6 rounded-2xl bg-[#0a0a0a] border border-[#1f1f1f] space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1b1b1b] pb-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#161616] border border-[#2a2a2a] text-[#ccc]">
                          {sec.number}
                        </span>
                        <span className="text-[11px] text-[#888]">{sec.category}</span>
                      </div>
                      <h2 className="text-base font-semibold text-white">{sec.title}</h2>
                    </div>
                  </div>

                  <p className="text-xs text-[#ccc] leading-relaxed">{sec.overview}</p>

                  <div className="flex items-start gap-2 p-3 rounded-xl bg-[#111] border border-[#222] text-xs">
                    <MapPin size={14} className="text-white flex-shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-white">Where to find it: </span>
                      <span className="text-[#aaa]">{sec.whereToFind}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="p-4 rounded-xl bg-[#0f0f0f] border border-[#1d1d1d] space-y-2.5">
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <ListChecks size={13} className="text-white" /> How It Works
                      </div>
                      <ol className="space-y-2">
                        {sec.howItWorks.map((step, idx) => (
                          <li key={idx} className="text-xs text-[#bbb] leading-relaxed flex items-start gap-2">
                            <span className="text-[10px] font-mono text-[#777] mt-0.5">{idx + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="p-4 rounded-xl bg-[#0f0f0f] border border-[#1d1d1d] space-y-2.5">
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <CheckCircle2 size={13} className="text-white" /> Key Capabilities
                      </div>
                      <ul className="space-y-2">
                        {sec.capabilities.map((cap, idx) => (
                          <li key={idx} className="text-xs text-[#bbb] leading-relaxed flex items-start gap-2">
                            <span className="text-white mt-0.5">•</span>
                            <span>{cap}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

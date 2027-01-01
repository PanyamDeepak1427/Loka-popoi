'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, LayoutTemplate, Zap } from 'lucide-react';
import { SCREEN_TEMPLATES } from '@/lib/templates';
import toast from 'react-hot-toast';

const CATEGORIES = ['All', 'Website', 'Business', 'Commerce', 'AI/ML', 'Healthcare', 'Travel'];

export default function TemplatesModal() {
  const { setActiveModal, applyGeneration, setTechStack, updateProjectName } = useStore();
  const [selected, setSelected] = useState<string | null>(null);
  const [category, setCategory] = useState('All');
  const [extraRequirements, setExtraRequirements] = useState('');

  const close = () => setActiveModal('none');

  const filtered = SCREEN_TEMPLATES.filter(t => category === 'All' || t.category === category);
  const selectedTemplate = SCREEN_TEMPLATES.find(t => t.id === selected);

  const applyTemplate = () => {
    if (!selectedTemplate) return;
    const conns = selectedTemplate.connections || [];
    const finalDescription = extraRequirements 
      ? `${selectedTemplate.description}\n\nExtra Requirements:\n${extraRequirements}`
      : selectedTemplate.description;
      
    applyGeneration(selectedTemplate.screens, conns, selectedTemplate.name, finalDescription);
    setTechStack(selectedTemplate.techStack);
    updateProjectName(selectedTemplate.name);
    setActiveModal('none');
    toast.success(`Template "${selectedTemplate.name}" applied!`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-3xl bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#222]">
          <div className="flex items-center gap-2">
            <LayoutTemplate size={16} className="text-violet-400" />
            <span className="font-semibold text-white">App & Website Templates</span>
          </div>
          <button onClick={() => setActiveModal('none')} className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Category filter */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-[#1a1a1a] overflow-x-auto">
          {CATEGORIES.map(cat => (
            <button key={cat} onClick={() => setCategory(cat)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                category === cat ? 'bg-violet-500/15 text-violet-400 border border-violet-500/30' : 'text-[#666] hover:text-white border border-transparent'
              }`}>
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Template grid */}
          <div className="flex-1 overflow-y-auto p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((tpl) => (
                <button key={tpl.id} onClick={() => {
                  setSelected(tpl.id === selected ? null : tpl.id);
                  setExtraRequirements('');
                }}
                  className={`flex flex-col items-start p-4 rounded-xl border transition-all text-left ${
                    selected === tpl.id
                      ? 'border-violet-500/50 bg-violet-500/8 shadow-lg shadow-violet-500/10'
                      : 'border-[#222] bg-[#1a1a1a] hover:border-[#333]'
                  }`}>
                  <div className="text-2xl mb-2">{tpl.icon}</div>
                  <div className="font-medium text-sm text-white mb-1">{tpl.name}</div>
                  <div className="text-[10px] text-[#666] leading-relaxed mb-2">{tpl.description}</div>
                  <div className="flex flex-wrap gap-1">
                    {tpl.tags.slice(0, 3).map(tag => (
                      <span key={tag} className="px-1.5 py-0.5 bg-[#222] rounded text-[9px] text-[#555]">{tag}</span>
                    ))}
                  </div>
                  <div className="mt-2 text-[9px] text-[#555]">
                    {tpl.screens.length} screens · {tpl.techStack}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Preview panel */}
          {selectedTemplate && (
            <div className="w-56 border-l border-[#222] p-4 flex flex-col gap-3">
              <div className="text-xs font-semibold text-[#555] uppercase tracking-wider">Preview</div>
              <div className="text-2xl">{selectedTemplate.icon}</div>
              <div className="font-semibold text-white">{selectedTemplate.name}</div>
              <div className="text-[11px] text-[#666] leading-relaxed">{selectedTemplate.description}</div>
              <div className="space-y-1">
                {selectedTemplate.screens.map(sc => (
                  <div key={sc.id} className="flex items-center gap-2 text-[10px] text-[#888]">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 flex-shrink-0" />
                    <span className="truncate">{sc.name}</span>
                  </div>
                ))}
              </div>

              <div className="mt-2 space-y-1.5">
                <div className="text-[10px] font-medium text-[#555] uppercase tracking-wider">Extra Requirements</div>
                <textarea
                  value={extraRequirements}
                  onChange={(e) => setExtraRequirements(e.target.value)}
                  placeholder="e.g. Add a login page, use a blue theme, include a dashboard..."
                  className="w-full h-28 bg-[#1a1a1a] border border-[#222] rounded-lg p-2 text-[11px] text-white placeholder-[#444] focus:outline-none focus:border-violet-500/50 resize-none transition-colors"
                />
              </div>

              <div className="mt-auto">
                <button onClick={applyTemplate}
                  className="w-full flex items-center justify-center gap-2 py-2.5 bg-violet-500 hover:bg-violet-600 text-white text-sm rounded-xl font-medium transition-colors">
                  <Zap size={14} /> Use Template
                </button>
              </div>
            </div>
          )}
        </div>

        {!selectedTemplate && (
          <div className="flex items-center justify-end p-4 border-t border-[#222]">
            <button onClick={() => setActiveModal('none')} className="px-4 py-2 text-sm text-[#666] hover:text-white transition-colors">
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

'use client';
import { motion } from 'framer-motion';
import { Sparkles, Zap, Layers, Code2, Rocket, ArrowRight } from 'lucide-react';

const steps = [
  { label: 'Prompt', icon: Zap, color: 'text-violet-300', bg: 'bg-violet-500/10' },
  { label: 'Design', icon: Layers, color: 'text-indigo-300', bg: 'bg-indigo-500/10' },
  { label: 'Code', icon: Code2, color: 'text-cyan-300', bg: 'bg-cyan-500/10' },
  { label: 'Ship', icon: Rocket, color: 'text-fuchsia-300', bg: 'bg-fuchsia-500/10' },
];

export default function CanvasWelcome() {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden">

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, ease: [0.16,1,.3,1] }} className="relative max-w-2xl w-full px-6 text-center">
        <motion.div animate={{ y: [0, -5, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/10 bg-white/[.04] text-white/70 text-[10px] uppercase tracking-[.22em] font-semibold mb-6">
            <Sparkles size={11} className="text-white/60" /> Intelligent Canvas
          </div>

          <div className="mt-8 flex items-center justify-center gap-2 flex-wrap">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <div key={step.label} className="flex items-center gap-2">
                  <div className="flex items-center gap-2 rounded-xl border border-white/[.07] bg-white/[.025] px-3 py-2 backdrop-blur-sm">
                    <span className={`h-6 w-6 rounded-lg ${step.bg} ${step.color} flex items-center justify-center`}><Icon size={11} /></span>
                    <span className="text-[10px] font-medium text-white/45">{step.label}</span>
                  </div>
                  {i < steps.length - 1 && <ArrowRight size={11} className="text-white/10" />}
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex items-center justify-center gap-2 text-[9px] uppercase tracking-[.35em] text-white/15 font-semibold">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-white/10" /> Start with the prompt below <span className="h-px w-10 bg-gradient-to-l from-transparent to-white/10" />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

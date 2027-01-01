'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform, useSpring, useMotionValueEvent } from 'framer-motion';
import { Shield, Volume2, Cpu, Mic, ChevronDown, CheckCircle2, ArrowRight } from 'lucide-react';

export default function HeadphonesPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState<HTMLImageElement[]>([]);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState('Overview');
  const [isNavScrolled, setIsNavScrolled] = useState(false);

  // References to keep drawing loop fast and bypassing state updates
  const imagesRef = useRef<HTMLImageElement[]>([]);
  const currentFrameRef = useRef(0);

  const totalFrames = 240;

  // 1. Preload 240 images on mount
  useEffect(() => {
    let loadedCount = 0;
    const loadedImages: HTMLImageElement[] = [];

    const pad = (num: number) => String(num).padStart(3, '0');

    for (let i = 1; i <= totalFrames; i++) {
      const img = new Image();
      img.src = `/images/headphones/ezgif-frame-${pad(i)}.jpg`;
      img.onload = () => {
        loadedCount++;
        setLoadingProgress(Math.round((loadedCount / totalFrames) * 100));

        if (loadedCount === totalFrames) {
          setImages(loadedImages);
          imagesRef.current = loadedImages;
          setIsLoaded(true);
          // Initial draw
          setTimeout(() => {
            drawFrame(0);
          }, 100);
        }
      };
      img.onerror = () => {
        // Handle error gracefully, count as loaded to avoid blocking
        loadedCount++;
        setLoadingProgress(Math.round((loadedCount / totalFrames) * 100));
        if (loadedCount === totalFrames) {
          setImages(loadedImages);
          imagesRef.current = loadedImages;
          setIsLoaded(true);
        }
      };
      loadedImages.push(img);
    }
  }, []);

  // 2. Setup scroll monitoring
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end']
  });

  // Apply smooth physics to the scroll progress (buttery scrolling)
  const smoothProgress = useSpring(scrollYProgress, {
    damping: 35,
    stiffness: 80,
    mass: 0.6,
    restDelta: 0.001
  });

  // Map scroll progress to frame indexes (0 to 239)
  const frameIndex = useTransform(smoothProgress, [0, 1], [0, totalFrames - 1]);

  // Monitor scroll for navbar fade-in
  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (latest > 0.02) {
      setIsNavScrolled(true);
    } else {
      setIsNavScrolled(false);
    }

    // Update active tab based on scroll position
    if (latest < 0.15) {
      setActiveTab('Overview');
    } else if (latest >= 0.15 && latest < 0.40) {
      setActiveTab('Technology');
    } else if (latest >= 0.40 && latest < 0.65) {
      setActiveTab('Noise Cancelling');
    } else if (latest >= 0.65 && latest < 0.85) {
      setActiveTab('Specs');
    } else {
      setActiveTab('Buy');
    }
  });

  // Draw frame on canvas when smooth scroll index changes
  useMotionValueEvent(frameIndex, 'change', (latest) => {
    const idx = Math.min(totalFrames - 1, Math.max(0, Math.round(latest)));
    if (idx !== currentFrameRef.current) {
      drawFrame(idx);
    }
  });

  // Draw helper
  const drawFrame = (index: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = imagesRef.current[index];
    if (!img || !img.complete) return;

    currentFrameRef.current = index;

    const dpr = window.devicePixelRatio || 1;
    const canvasWidth = canvas.width / dpr;
    const canvasHeight = canvas.height / dpr;

    // Clear with pure black to match our backgrounds
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Scale to fit screen elegantly with generous padding
    const fitScale = Math.min(canvasWidth / img.width, canvasHeight / img.height) * 0.95;

    const w = img.width * fitScale;
    const h = img.height * fitScale;
    const x = (canvasWidth - w) / 2;
    const y = (canvasHeight - h) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  };

  // 3. Handle window resize and high-DPI scaling
  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      drawFrame(currentFrameRef.current);
    };

    window.addEventListener('resize', resizeCanvas);
    if (isLoaded) {
      resizeCanvas();
    }
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [isLoaded]);

  // Framer Motion transforms for each copywriting beat
  // HERO (0% - 15%)
  const heroOpacity = useTransform(scrollYProgress, [0.0, 0.12, 0.16], [1, 1, 0]);
  const heroY = useTransform(scrollYProgress, [0.0, 0.12, 0.16], [0, 0, -80]);

  // PRECISION REVEAL (15% - 40%)
  const revealOpacity = useTransform(scrollYProgress, [0.14, 0.18, 0.35, 0.40], [0, 1, 1, 0]);
  const revealY = useTransform(scrollYProgress, [0.14, 0.18, 0.35, 0.40], [80, 0, 0, -80]);

  // ADAPTIVE NOISE CANCELLING (40% - 65%)
  const noiseOpacity = useTransform(scrollYProgress, [0.38, 0.43, 0.60, 0.65], [0, 1, 1, 0]);
  const noiseY = useTransform(scrollYProgress, [0.38, 0.43, 0.60, 0.65], [80, 0, 0, -80]);

  // LIFELIKE SOUND (65% - 85%)
  const soundOpacity = useTransform(scrollYProgress, [0.63, 0.68, 0.81, 0.85], [0, 1, 1, 0]);
  const soundY = useTransform(scrollYProgress, [0.63, 0.68, 0.81, 0.85], [80, 0, 0, -80]);

  // FINAL REASSEMBLY & CTA (85% - 100%)
  const ctaOpacity = useTransform(scrollYProgress, [0.83, 0.88, 1.0], [0, 1, 1]);
  const ctaY = useTransform(scrollYProgress, [0.83, 0.88, 1.0], [80, 0, 0]);

  // Handle clicking navbar links to scroll to specific narrative markers
  const scrollToPercent = (percent: number) => {
    if (!containerRef.current) return;
    const totalScrollableHeight = containerRef.current.scrollHeight - window.innerHeight;
    window.scrollTo({
      top: totalScrollableHeight * percent,
      behavior: 'smooth',
    });
  };

  return (
    <div className="relative min-h-screen bg-black text-white font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      
      {/* 1. Loading Screen */}
      {!isLoaded && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black">
          <div className="relative w-48 h-48 flex items-center justify-center">
            {/* Pulsing Back Glow */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-600/10 to-cyan-500/10 blur-xl animate-pulse" />
            
            {/* Spinning Outer Ring */}
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke="rgba(255,255,255,0.03)"
                strokeWidth="2"
                fill="transparent"
              />
              <motion.circle
                cx="50"
                cy="50"
                r="44"
                stroke="url(#loadingGradient)"
                strokeWidth="2.5"
                fill="transparent"
                strokeDasharray="276"
                strokeDashoffset={276 - (276 * loadingProgress) / 100}
                strokeLinecap="round"
                transition={{ ease: "easeOut" }}
              />
              <defs>
                <linearGradient id="loadingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0050FF" />
                  <stop offset="100%" stopColor="#00D6FF" />
                </linearGradient>
              </defs>
            </svg>
            
            {/* Centered Percentage */}
            <div className="absolute flex flex-col items-center">
              <span className="text-4xl font-bold font-mono tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-white to-neutral-400">
                {loadingProgress}%
              </span>
              <span className="text-[9px] uppercase tracking-widest text-[#00D6FF] font-semibold mt-1">
                PRECACHING 8K FRAMES
              </span>
            </div>
          </div>
          
          <div className="mt-8 flex flex-col items-center text-center max-w-sm px-6">
            <h2 className="text-sm font-semibold tracking-wider uppercase text-neutral-300">
              SONY WH‑1000XM6
            </h2>
            <p className="text-xs text-neutral-500 mt-2 leading-relaxed">
              Preparing the ultra-premium engineering showcase. This renders a high-fidelity image sequence using hardware-accelerated Canvas.
            </p>
          </div>
        </div>
      )}

      {/* 2. Apple-Style Translucent Sticky Navbar */}
      <nav
        className={`fixed top-0 left-0 right-0 z-40 transition-all duration-500 border-b ${
          isNavScrolled
            ? 'bg-black/75 backdrop-blur-xl border-white/5 py-3'
            : 'bg-transparent border-transparent py-5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 md:px-12 flex items-center justify-between">
          {/* Brand/Product Logo */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => scrollToPercent(0)}>
            <span className="text-base font-bold tracking-tight text-white hover:opacity-80 transition-opacity">
              Sony
            </span>
            <div className="w-[1px] h-3 bg-white/20" />
            <span className="text-xs font-semibold text-[#00D6FF] tracking-wider uppercase">
              WH‑1000XM6
            </span>
          </div>

          {/* Navigation Links */}
          <div className="hidden md:flex items-center gap-8 text-xs font-medium text-neutral-400">
            {[
              { label: 'Overview', percent: 0 },
              { label: 'Technology', percent: 0.25 },
              { label: 'Noise Cancelling', percent: 0.50 },
              { label: 'Specs', percent: 0.75 },
            ].map((tab) => (
              <button
                key={tab.label}
                onClick={() => scrollToPercent(tab.percent)}
                className={`relative py-1 hover:text-white transition-colors duration-300 ${
                  activeTab === tab.label ? 'text-white font-semibold' : ''
                }`}
              >
                {tab.label}
                {activeTab === tab.label && (
                  <motion.div
                    layoutId="activeTabUnderline"
                    className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-[#0050FF] to-[#00D6FF]"
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Call to Action pre-order button */}
          <div>
            <button
              onClick={() => scrollToPercent(0.95)}
              className="relative group overflow-hidden px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 hover:scale-105"
            >
              {/* Button background gradient */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#0050FF] to-[#00D6FF] transition-all duration-300 group-hover:opacity-90" />
              {/* Button inner glow overlay */}
              <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <span className="relative text-white drop-shadow-sm flex items-center gap-1">
                Pre-order Now <ArrowRight size={10} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </button>
          </div>
        </div>
      </nav>

      {/* 3. Main Scrollytelling Pinned Sequence Area */}
      <div ref={containerRef} className="relative h-[620vh] w-full bg-black">
        
        {/* Pinned Viewport Container */}
        <div className="sticky top-0 left-0 w-full h-screen overflow-hidden bg-black flex items-center justify-center">
          
          {/* Dynamic Background Glowing Ambient Lighting */}
          <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
            {/* Radial soft blue gradient behind headphones */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vw] h-[80vw] max-w-[900px] max-h-[900px] rounded-full bg-gradient-to-tr from-[#0050FF]/8 to-[#00D6FF]/5 blur-[120px]" />
            {/* Moving secondary atmospheric glows */}
            <div className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full bg-blue-900/3 blur-[180px]" />
            <div className="absolute -bottom-40 -right-40 w-[600px] h-[600px] rounded-full bg-cyan-900/3 blur-[200px]" />
          </div>

          {/* HTML5 Dynamic Responsive Canvas */}
          <canvas
            ref={canvasRef}
            className="absolute z-10 w-full h-full object-contain pointer-events-none"
          />

          {/* Subtle Horizontal Tech Alignment Lines */}
          <div className="absolute inset-0 z-10 pointer-events-none opacity-[0.03] border-t border-b border-white/20 my-16 mx-12 flex justify-between">
            <div className="border-l border-white/20 h-full w-[1px]" />
            <div className="border-l border-white/20 h-full w-[1px]" />
            <div className="border-l border-white/20 h-full w-[1px]" />
          </div>

          {/* ----------------- NARRATIVE TEXT LAYERS OVERLAID OVER DYNAMIC CANVAS ----------------- */}

          {/* A. STAGE 1: HERO / INTRO (0% - 15% scroll) */}
          <motion.div
            style={{ opacity: heroOpacity, y: heroY }}
            className="absolute z-25 inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6"
          >
            <span className="text-[10px] md:text-xs font-semibold tracking-[0.25em] text-[#00D6FF] uppercase mb-4 bg-cyan-950/20 border border-cyan-500/10 px-4 py-1.5 rounded-full backdrop-blur-sm">
              Introducing Flagship Sound
            </span>
            <h1 className="text-6xl md:text-8xl font-bold tracking-tight leading-none text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-neutral-400">
              Sony WH‑1000XM6
            </h1>
            <p className="text-lg md:text-2xl text-neutral-300 font-light mt-6 tracking-wide max-w-xl">
              Silence, perfected.
            </p>
            <p className="text-xs md:text-sm text-neutral-500 font-normal mt-4 max-w-lg leading-relaxed">
              Flagship wireless noise cancelling, re‑engineered for a world that never stops. Scroll down to look inside.
            </p>
            
            {/* Scroll Indicator */}
            <div className="absolute bottom-10 flex flex-col items-center gap-2">
              <span className="text-[10px] tracking-widest text-neutral-500 uppercase font-semibold">
                SCROLL TO EXPLORE
              </span>
              <motion.div
                animate={{ y: [0, 8, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              >
                <ChevronDown size={16} className="text-neutral-400" />
              </motion.div>
            </div>
          </motion.div>


          {/* B. STAGE 2: ENGINEERING REVEAL (15% - 40% scroll) */}
          <motion.div
            style={{ opacity: revealOpacity, y: revealY }}
            className="absolute z-25 inset-x-0 top-0 bottom-0 flex items-center justify-start pointer-events-none px-8 md:px-24"
          >
            <div className="max-w-md flex flex-col gap-5 p-8 rounded-3xl bg-neutral-950/40 border border-white/5 backdrop-blur-xl pointer-events-auto">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                  <Cpu size={14} className="text-[#0050FF]" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
                  Engineering Reveal
                </span>
              </div>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white leading-tight">
                Precision-engineered for silence.
              </h2>
              <p className="text-sm md:text-base text-neutral-400 leading-relaxed font-light">
                Custom drivers, sealed acoustic chambers, and optimized airflow deliver studio-grade clarity.
              </p>
              <p className="text-xs md:text-sm text-neutral-500 leading-relaxed">
                Every component is tuned for perfect acoustic balance, deep bass authority, and lightweight comfort—hour after hour.
              </p>
            </div>
          </motion.div>


          {/* C. STAGE 3: NOISE CANCELLING & MICROPHONES (40% - 65% scroll) */}
          <motion.div
            style={{ opacity: noiseOpacity, y: noiseY }}
            className="absolute z-25 inset-x-0 top-0 bottom-0 flex items-center justify-end pointer-events-none px-8 md:px-24"
          >
            <div className="max-w-md flex flex-col gap-5 p-8 rounded-3xl bg-neutral-950/40 border border-white/5 backdrop-blur-xl pointer-events-auto">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                  <Mic size={14} className="text-[#00D6FF]" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#00D6FF]">
                  Acoustic Intelligence
                </span>
              </div>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white leading-tight">
                Adaptive noise cancelling, redefined.
              </h2>
              
              <ul className="flex flex-col gap-3 mt-1">
                {[
                  'Multi-microphone array listens in every direction',
                  'Real-time ambient noise analysis adapts instantly',
                  'Your music stays pure—planes, trains, and crowds fade away'
                ].map((item, i) => (
                  <li key={i} className="flex gap-3 items-start text-xs md:text-sm text-neutral-400">
                    <CheckCircle2 size={14} className="text-[#00D6FF] flex-shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>


          {/* D. STAGE 4: SOUND & UPSCALING (65% - 85% scroll) */}
          <motion.div
            style={{ opacity: soundOpacity, y: soundY }}
            className="absolute z-25 inset-x-0 top-0 bottom-0 flex items-center justify-start pointer-events-none px-8 md:px-24"
          >
            <div className="max-w-md flex flex-col gap-5 p-8 rounded-3xl bg-neutral-950/40 border border-white/5 backdrop-blur-xl pointer-events-auto">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
                  <Volume2 size={14} className="text-purple-400" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-purple-400">
                  Audiophile Blueprint
                </span>
              </div>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-white leading-tight">
                Immersive, lifelike sound.
              </h2>
              <p className="text-sm md:text-base text-neutral-400 leading-relaxed font-light">
                High-performance custom magnetic coils unlock incredible detail, panoramic depth, and rich texture in every track.
              </p>
              <p className="text-xs md:text-sm text-neutral-500 leading-relaxed">
                AI-enhanced upscaling restores high-frequency nuances to compressed audio, placing you in the center of a three-dimensional soundstage.
              </p>
            </div>
          </motion.div>


          {/* E. STAGE 5: REASSEMBLY & CTA (85% - 100% scroll) */}
          <motion.div
            style={{ opacity: ctaOpacity, y: ctaY }}
            className="absolute z-25 inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6"
          >
            <div className="max-w-xl flex flex-col items-center bg-black/35 backdrop-blur-md p-10 rounded-[36px] border border-white/5 pointer-events-auto">
              <span className="text-[10px] font-bold tracking-[0.2em] text-[#00D6FF] uppercase mb-4 bg-cyan-950/30 border border-cyan-500/10 px-4 py-1.5 rounded-full">
                Final Reveal
              </span>
              <h2 className="text-4xl md:text-6xl font-bold tracking-tight leading-none text-transparent bg-clip-text bg-gradient-to-b from-white to-neutral-400">
                Hear everything.<br />Feel nothing else.
              </h2>
              <p className="text-sm md:text-base text-neutral-300 font-light mt-6 max-w-md leading-relaxed">
                WH‑1000XM6. Designed for absolute focus, crafted for exquisite comfort.
              </p>

              {/* Action CTAs */}
              <div className="flex flex-col sm:flex-row items-center gap-4 mt-8 w-full justify-center">
                <button className="relative group overflow-hidden px-8 py-3 rounded-full text-sm font-semibold transition-all duration-300 hover:scale-105 shadow-[0_0_25px_rgba(0,80,255,0.25)] hover:shadow-[0_0_35px_rgba(0,214,255,0.4)] w-full sm:w-auto">
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0050FF] to-[#00D6FF]" />
                  <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  <span className="relative text-white">Pre-order Now</span>
                </button>
                
                <button className="px-8 py-3 rounded-full text-sm font-semibold border border-white/15 bg-white/5 hover:bg-white/10 text-white transition-all duration-300 w-full sm:w-auto">
                  Explore Full Specs
                </button>
              </div>

              <div className="mt-8 flex items-center gap-6 justify-center text-[10px] text-neutral-500 uppercase tracking-widest font-semibold border-t border-white/5 pt-6 w-full">
                <div className="flex items-center gap-1.5">
                  <Shield size={12} className="text-[#00D6FF]" /> 2-Year Warranty
                </div>
                <div className="w-[1px] h-3 bg-white/10" />
                <div>Free Global Shipping</div>
              </div>
            </div>
          </motion.div>

        </div>
      </div>
    </div>
  );
}

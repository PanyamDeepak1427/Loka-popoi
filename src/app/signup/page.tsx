'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Sparkles, Eye, EyeOff } from 'lucide-react';

export default function SignupPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Force dark mode for auth screens
    document.documentElement.classList.remove('light');
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.classList.remove('theme-light');
    document.body.classList.add('theme-dark');
  }, []);

  const handleSignup = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setError('');
    if (username && email && password) {
      sessionStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('isLoggedIn', 'true');
      router.push('/');
    }
  };

  return (
    <main data-auth-screen="true" className="auth-screen min-h-screen w-full overflow-hidden bg-[#08080b] text-white relative flex items-center justify-center px-5 py-10">
      {/* Background Video Loop */}
      <video
        autoPlay
        muted
        loop
        playsInline
        className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-[0.35]"
      >
        <source src="/login-bg.mov" type="video/quicktime" />
        <source src="/login-bg.mov" type="video/mp4" />
      </video>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_100%,rgba(14,165,233,.18),transparent_42%),radial-gradient(circle_at_85%_15%,rgba(0,214,255,.08),transparent_30%)] z-1" />
      <section className="relative z-10 w-full max-w-[980px] grid lg:grid-cols-[1.05fr_.95fr] overflow-hidden rounded-[28px] border border-white/[.09] bg-white/[.035] shadow-[0_30px_100px_rgba(0,0,0,.55)] backdrop-blur-2xl">
        <div className="hidden lg:flex relative p-12 min-h-[650px] flex-col justify-between border-r border-white/[.07] bg-gradient-to-br from-sky-500/[.09] via-transparent to-cyan-400/[.05]">
          <div>
            <div className="flex items-center gap-3">
              <img src="/popoi-logo.png" alt="POPOI" className="h-9 w-auto object-contain select-none" />
            </div>
            <div className="mt-24 max-w-md">
              <p className="text-xs uppercase tracking-[.24em] text-sky-300/80 font-semibold">Build visually. Ship faster.</p>
              <h1 className="mt-4 text-5xl font-semibold tracking-[-.04em] leading-[1.02]">Your next product starts here.</h1>
              <p className="mt-6 text-sm leading-7 text-white/45">One AI workspace for turning product ideas into connected interfaces, prototypes and production-ready code.</p>
            </div>
          </div>
          <div className="flex gap-2 text-xs text-white/35"><span className="h-1.5 w-1.5 rounded-full bg-sky-400 mt-1.5" /> Prompt &gt; Design &gt; Development &gt; Testing &gt; Deployment</div>
        </div>
        <div className="p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <img src="/popoi-logo.png" alt="POPOI" className="h-9 w-auto object-contain select-none" />
          </div>
          <p className="text-xs uppercase tracking-[.2em] text-white/35 font-semibold">Get started</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Create your workspace</h2><p className="mt-2 text-sm text-white/40">Start turning ideas into working products.</p>
          <form onSubmit={handleSignup} className="mt-8 space-y-4">
            <label className="block"><span className="mb-2 block text-xs text-white/45">Username</span><input type="text" placeholder="Choose a username" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full rounded-xl border border-white/[.09] bg-black/25 px-4 py-3.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-sky-400/60 focus:ring-4 focus:ring-sky-500/10 transition" required /></label>
            <label className="block"><span className="mb-2 block text-xs text-white/45">Email</span><input type="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-white/[.09] bg-black/25 px-4 py-3.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-sky-400/60 focus:ring-4 focus:ring-sky-500/10 transition" required /></label>
            <label className="block"><span className="mb-2 block text-xs text-white/45">Password</span><div className="relative"><input type={showPassword ? 'text' : 'password'} placeholder="Create a password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} className="w-full rounded-xl border border-white/[.09] bg-black/25 px-4 py-3.5 pr-11 text-sm text-white outline-none placeholder:text-white/20 focus:border-sky-400/60 focus:ring-4 focus:ring-sky-500/10 transition" required /><button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/70">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
            <label className="block"><span className="mb-2 block text-xs text-white/45">Re-enter Password</span><div className="relative"><input type={showConfirmPassword ? 'text' : 'password'} placeholder="Re-enter your password" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }} className="w-full rounded-xl border border-white/[.09] bg-black/25 px-4 py-3.5 pr-11 text-sm text-white outline-none placeholder:text-white/20 focus:border-sky-400/60 focus:ring-4 focus:ring-sky-500/10 transition" required /><button type="button" onClick={() => setShowConfirmPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/70">{showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <button type="submit" className="group mt-2 w-full rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-4 py-3.5 text-sm font-semibold shadow-[0_12px_30px_rgba(2,132,199,.25)] transition hover:-translate-y-0.5">Create workspace <ArrowRight size={15} className="inline ml-1 transition-transform group-hover:translate-x-0.5" /></button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] text-white/35 uppercase tracking-wider">or</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <a
              href="https://accounts.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              title="Login with Google"
              aria-label="Login with Google"
              className="flex items-center justify-center h-11 rounded-xl border border-white/[.1] bg-black/30 hover:bg-white/[.08] hover:border-white/25 transition"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z" />
                <path fill="#34A853" d="M3.2 7.3l3.2 2.3C7.3 7.4 9.5 6 12 6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 8.2 2 4.9 4.2 3.2 7.3z" />
                <path fill="#FBBC05" d="M12 22c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.9 19.7 8.2 22 12 22z" />
                <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.2-.2-1.7H12v3.9h5.5c-.3 1.3-1 2.4-2.1 3.1l3 2.5c1.8-1.7 3.2-4.2 3.2-7.8z" />
              </svg>
            </a>
            <a
              href="https://x.com/i/flow/login"
              target="_blank"
              rel="noopener noreferrer"
              title="Login with X"
              aria-label="Login with X"
              className="flex items-center justify-center h-11 rounded-xl border border-white/[.1] bg-black/30 hover:bg-white/[.08] hover:border-white/25 text-white transition"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
          </div>
          <p className="mt-7 text-center text-xs text-white/35">Already have an account? <button onClick={() => router.push('/login')} className="text-white hover:text-sky-300 font-medium transition">Sign in</button></p>
        </div>
      </section>
    </main>
  );
}

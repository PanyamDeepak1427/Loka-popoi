'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Link2, CheckCircle2, AlertCircle, Loader2, Globe, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { resolveActiveProviderCredentials } from '@/lib/clientProviderCreds';

const STEPS = [
  { icon: Globe, label: 'Inspecting and reconstructing the website...', detail: 'Reading accessible pages, assets, layout, and navigation' },
];

export default function WebsiteImportModal() {
  const { setActiveModal, applyGeneration, setWebsiteBlueprint, techStack, selectedModel, targetPlatform, myModels, providerModels, providerKeys, providerCredentialRefs, connectedProviders, autoModelRouting } = useStore();
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');

  const close = () => {
    if (!loading) setActiveModal('none');
  };

  const handleProcess = async () => {
    if (!url.trim()) {
      setError('Please enter a website URL');
      return;
    }

    setLoading(true);
    setError('');
    setStep(0);

    try {
      // Normalize URL
      let cleanUrl = url.trim();
      if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
        cleanUrl = `https://${cleanUrl}`;
      }
      const requestFingerprint = `${cleanUrl}\n${description.trim()}`;
      let hash = 2166136261;
      for (let i = 0; i < requestFingerprint.length; i++) {
        hash = Math.imul(hash ^ requestFingerprint.charCodeAt(i), 16777619);
      }
      const checkpointStorageKey = `popoi-website-checkpoint-${(hash >>> 0).toString(36)}`;
      let jobId = '';
      try {
        jobId = localStorage.getItem(checkpointStorageKey) || '';
        if (!jobId) {
          jobId = typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID().replace(/-/g, '')
            : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
          localStorage.setItem(checkpointStorageKey, jobId);
        }
      } catch {
        jobId = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
      }

      const creds = resolveActiveProviderCredentials({
        selectedModel,
        myModels,
        providerModels,
        providerKeys,
        providerCredentialRefs,
      });
      const authorizedCandidates = autoModelRouting
        ? Object.entries(providerModels).flatMap(([providerId, models]) => {
            const apiKey = providerKeys[providerId] || '';
            const credentialRef = providerCredentialRefs[providerId]?.credentialRef;
            const accessMode = apiKey || credentialRef ? 'byok' as const : 'managed' as const;
            if (!apiKey && !credentialRef && !connectedProviders.includes(providerId)) return [];
            return models.slice(0, providerId === creds.selectedProvider ? 12 : 5).map((model) => ({
              providerId,
              modelId: providerId === 'OpenRouter' ? model.id.replace(/^openrouter:/i, '') : model.id,
              accessMode,
              credentialRef,
              apiKey: apiKey || undefined,
            }));
          })
        : undefined;

      const res = await fetch('/api/fetch-website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: cleanUrl,
          jobId,
          description,
          techStack,
          selectedModel: creds.effectiveModel,
          selectedProvider: creds.selectedProvider,
          selectedModelId: creds.selectedModelId,
          providerApiKey: creds.providerApiKey,
          credentialRef: creds.credentialRef,
          autoRoute: autoModelRouting,
          authorizedCandidates,
          targetPlatform,
        }),
      });

      setStep(0);

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ error: 'Unknown server error' }));
        throw new Error(errorData.error || `Server error: ${res.status}`);
      }

      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (!data.screens?.length) throw new Error('No screens were generated. Please try again.');

      applyGeneration(data.screens, data.connections, data.projectName || 'Website Clone', data.description);
      if (data.blueprint) setWebsiteBlueprint(data.blueprint);
      try { localStorage.removeItem(checkpointStorageKey); } catch { /* clone is complete */ }
      if (data.visualVerification?.mode === 'unavailable') {
        toast('Browser visual verification was unavailable; review the generated screens.');
      } else if (data.visualVerification?.mode === 'playwright') {
        const partialCount = data.visualVerification.checks.filter((check: { status: string }) => check.status !== 'verified').length;
        if (partialCount > 0) toast(`${partialCount} desktop/mobile visual check(s) need review.`);
      }
      if (data.qaReport?.verified) {
        toast.success(`Verified clone: "${data.projectName}" (${data.screens.length} screens).`);
      } else {
        const issueCount = (data.qaReport?.perScreen || []).reduce(
          (total: number, check: { issues?: string[] }) => total + (check.issues?.length || 0),
          0
        );
        toast(`Clone imported, but verification is incomplete${issueCount ? ` (${issueCount} item(s) need review)` : ''}.`, { icon: '⚠️' });
      }
      setActiveModal('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process website');
    } finally {
      setLoading(false);
      setStep(0);
    }
  };

  const CurrentStepIcon = STEPS[step]?.icon ?? Globe;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-lg bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e1e1e]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center">
              <Link2 size={17} className="text-blue-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Clone Website</h2>
              <p className="text-[11px] text-[#555]">Paste a URL — AI will replicate the full design</p>
            </div>
          </div>
          <button
            onClick={close}
            disabled={loading}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#222] transition-colors disabled:opacity-30"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* URL input */}
          <div>
            <label className="block text-xs font-medium text-[#999] mb-2">
              Website URL <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#444]" />
              <input
                type="url"
                value={url}
                onChange={(e) => { setUrl(e.target.value); setError(''); }}
                onKeyDown={(e) => e.key === 'Enter' && !loading && handleProcess()}
                placeholder="https://stripe.com"
                disabled={loading}
                className="w-full bg-[#0c0c0c] border border-[#222] rounded-lg pl-9 pr-4 py-2.5 text-sm text-[#ddd] placeholder-[#333] outline-none focus:border-blue-500/50 transition-colors disabled:opacity-50"
              />
            </div>
            <p className="text-[10px] text-[#444] mt-1.5">
              Works best with public websites. Some sites may block automated access.
            </p>
          </div>

          {/* Custom changes */}
          <div>
            <label className="block text-xs font-medium text-[#999] mb-2">
              Custom Changes <span className="text-[#444]">(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="E.g. Change primary color to #FF5733, use Poppins font, rename brand to 'MyApp', add a dark mode toggle..."
              rows={3}
              disabled={loading}
              className="w-full bg-[#0c0c0c] border border-[#222] rounded-lg px-4 py-2.5 text-sm text-[#ddd] placeholder-[#333] outline-none focus:border-blue-500/50 transition-colors resize-none disabled:opacity-50"
            />
          </div>

          {/* Loading progress */}
          {loading && (
            <div className="bg-[#0c0c0c] border border-[#1e1e1e] rounded-xl p-4 space-y-3">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                const isActive = i === step;
                const isDone = i < step;
                return (
                  <div key={i} className={`flex items-start gap-3 transition-opacity duration-300 ${i > step ? 'opacity-20' : 'opacity-100'}`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${
                      isDone ? 'bg-green-500/20 border border-green-500/40' :
                      isActive ? 'bg-blue-500/20 border border-blue-500/40' :
                      'bg-[#1a1a1a] border border-[#2a2a2a]'
                    }`}>
                      {isDone ? (
                        <CheckCircle2 size={12} className="text-green-400" />
                      ) : isActive ? (
                        <Loader2 size={12} className="text-blue-400 animate-spin" />
                      ) : (
                        <Icon size={11} className="text-[#444]" />
                      )}
                    </div>
                    <div>
                      <p className={`text-xs font-medium ${isActive ? 'text-white' : isDone ? 'text-[#666]' : 'text-[#333]'}`}>
                        {s.label}
                      </p>
                      {isActive && (
                        <p className="text-[10px] text-[#555] mt-0.5">{s.detail}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <div className="flex items-start gap-2.5 p-3 bg-red-500/5 border border-red-500/20 rounded-lg">
              <AlertCircle size={14} className="text-red-400 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-red-400 leading-relaxed">{error}</p>
            </div>
          )}

          {/* Info chips */}
          {!loading && !error && (
            <div className="flex flex-wrap gap-2">
              {['Images & icons', 'Colors & fonts', 'Layout & sections', 'Nav & links'].map(tag => (
                <span key={tag} className="text-[10px] text-[#555] bg-[#0f0f0f] border border-[#1e1e1e] rounded-full px-2.5 py-1">
                  ✓ {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#1e1e1e]">
          <button
            onClick={close}
            disabled={loading}
            className="px-4 py-2 text-sm text-[#555] hover:text-white transition-colors disabled:opacity-30"
          >
            Cancel
          </button>
          <button
            onClick={handleProcess}
            disabled={!url.trim() || loading}
            className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
              url.trim() && !loading
                ? 'bg-blue-500 hover:bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                : 'bg-[#1a1a1a] text-[#333] cursor-not-allowed'
            }`}
          >
            {loading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Cloning...</span>
              </>
            ) : (
              <>
                <Sparkles size={14} />
                <span>Clone Website</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

'use client';
import { useState, useRef, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { ALL_PROVIDERS } from '@/lib/providers';
import { Send, Bot, User, X, Trash2, Copy, Check } from 'lucide-react';
import toast from 'react-hot-toast';

export default function ChatPanel() {
  const {
    screens,
    projectName,
    techStack,
    selectedModel,
    autoModelRouting,
    connectedProviders,
    providerKeys,
    providerCredentialRefs,
    providerModels,
    chatMessages,
    addChatMessage,
    clearChat,
    setActivePanel,
  } = useStore();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string>(() => `conv_${Date.now()}`);
  const [activeChatProvider, setActiveChatProvider] = useState<string>('');
  const [activeChatModel, setActiveChatModel] = useState<string>(selectedModel);
  const [isAutoSelected, setIsAutoSelected] = useState<boolean>(true);
  const [manualOverride, setManualOverride] = useState<boolean>(false);
  const [failoverBanner, setFailoverBanner] = useState<string>('');
  const [discoveredProviders, setDiscoveredProviders] = useState<
    { providerId: string; connected: boolean; models: { modelId: string; modelName: string }[] }[]
  >([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMessages]);

  useEffect(() => {
    const clientProviders = connectedProviders.map((cp) => ({
      providerId: cp,
      credentialRef: providerCredentialRefs[cp]?.credentialRef,
      apiKey: providerKeys[cp] || undefined,
      models: providerModels[cp] || undefined,
    }));
    fetch('/api/chat/discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId, clientProviders }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        if (Array.isArray(d.discoveredProviders)) setDiscoveredProviders(d.discoveredProviders);
        if (d.selected && !manualOverride) {
          setActiveChatProvider(d.selected.providerId || '');
          setActiveChatModel(d.selected.modelName || d.selected.modelId || selectedModel);
          setIsAutoSelected(Boolean(d.autoSelected));
        }
      })
      .catch(() => {});
  }, [conversationId, connectedProviders.length, Object.keys(providerCredentialRefs).length]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = { id: Date.now().toString(), role: 'user' as const, content: input, timestamp: new Date().toISOString() };
    addChatMessage(userMsg);
    setInput('');
    setLoading(true);

    try {
      const lower = selectedModel.toLowerCase();
      const matchedFromLoaded = Object.entries(providerModels).find(([, list]) =>
        list.some((m) => m.name.toLowerCase() === lower || m.id.toLowerCase() === lower)
      );
      const matchedFromDefault = ALL_PROVIDERS.find((p) =>
        p.defaultModels.some((m) => m.name.toLowerCase() === lower || m.id.toLowerCase() === lower)
      );
      const effectiveProvider =
        matchedFromLoaded?.[0] ||
        matchedFromDefault?.name ||
        connectedProviders[0] ||
        'Google AI Studio';
      const selectedModelId =
        matchedFromLoaded?.[1].find((m) => m.name.toLowerCase() === lower || m.id.toLowerCase() === lower)?.id ||
        matchedFromDefault?.defaultModels.find((m) => m.name.toLowerCase() === lower || m.id.toLowerCase() === lower)?.id;

      const authorizedCandidates = autoModelRouting
        ? connectedProviders.flatMap((cp) => {
            const key = providerKeys[cp] || '';
            const credRef = providerCredentialRefs[cp]?.credentialRef;
            if (!key && !credRef) return [];
            const models = providerModels[cp]?.length
              ? providerModels[cp]
              : ALL_PROVIDERS.find((p) => p.name === cp)?.defaultModels || [];
            return models.slice(0, 6).map((m) => ({
              providerId: cp,
              modelId: cp === 'OpenRouter' ? m.id.replace(/^openrouter:/i, '') : m.id,
              accessMode: 'byok' as const,
              credentialRef: credRef,
              apiKey: key || undefined,
            }));
          })
        : undefined;

      const clientProviders = connectedProviders.map((cp) => ({
        providerId: cp,
        credentialRef: providerCredentialRefs[cp]?.credentialRef,
        apiKey: providerKeys[cp] || undefined,
        models: providerModels[cp] || undefined,
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          messages: [...chatMessages, userMsg].map(m => ({ role: m.role, content: m.content })),
          screens,
          projectName,
          techStack,
          selectedModel: manualOverride ? activeChatModel : selectedModel,
          selectedProvider: manualOverride ? activeChatProvider : effectiveProvider,
          selectedModelId: manualOverride ? activeChatModel : selectedModelId,
          providerApiKey: providerKeys[manualOverride ? activeChatProvider : effectiveProvider] || '',
          credentialRef: providerCredentialRefs[manualOverride ? activeChatProvider : effectiveProvider]?.credentialRef,
          manualOverride,
          clientProviders,
          autoRoute: !manualOverride && autoModelRouting,
          authorizedCandidates: authorizedCandidates?.length ? authorizedCandidates : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Chat failed');
      if (data.conversationId) setConversationId(data.conversationId);
      if (data.providerId) setActiveChatProvider(data.providerId);
      if (data.actualModelId || data.model) setActiveChatModel(data.actualModelId || data.model);
      if (typeof data.autoSelected === 'boolean') setIsAutoSelected(data.autoSelected);
      setFailoverBanner(data.fallbackUsed && data.failoverMessage ? data.failoverMessage : '');
      addChatMessage({ id: (Date.now() + 1).toString(), role: 'assistant', content: data.message, timestamp: new Date().toISOString() });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Chat failed';
      toast.error(errMsg);
      addChatMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Error: ${errMsg}`,
        timestamp: new Date().toISOString(),
      });
    } finally { setLoading(false); }
  };

  const formatMessage = (text: string) => {
    return text
      .replace(/```action[\s\S]*?```/g, '')
      .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre class="bg-[#0d0d0d] border border-[#222] rounded-lg p-3 text-xs text-[#ccc] overflow-x-auto my-2 font-mono"><code>$2</code></pre>')
      .replace(/`([^`]+)`/g, '<code class="bg-[#1a1a1a] px-1.5 py-0.5 rounded text-[11px] text-violet-400 font-mono">$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/^### (.+)$/gm, '<div class="text-sm font-semibold text-white mt-3 mb-1">$1</div>')
      .replace(/^## (.+)$/gm, '<div class="text-base font-bold text-white mt-3 mb-1">$1</div>')
      .replace(/^- (.+)$/gm, '<div class="flex gap-2 my-0.5"><span class="text-violet-500 mt-0.5 flex-shrink-0">•</span><span>$1</span></div>')
      .replace(/\n/g, '<br>');
  };

  return (
    <div className="w-80 bg-[#141414] border-l border-[#222] flex flex-col panel-slide-in">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#222]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center flex-shrink-0">
            <Bot size={12} className="text-white" />
          </div>
          <span className="text-sm font-medium text-white truncate">AI Assistant</span>
          <span
            className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeChatProvider ? 'bg-emerald-400' : 'bg-amber-400'}`}
            title={activeChatProvider ? `Connected: ${activeChatProvider}` : 'No provider connected'}
          />
          {loading && <div className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse flex-shrink-0" />}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => {
              clearChat();
              setConversationId(`conv_${Date.now()}`);
              setFailoverBanner('');
            }}
            title="Clear chat"
            className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-[#888] transition-colors"
          >
            <Trash2 size={13} />
          </button>
          <button onClick={() => setActivePanel('none')} className="w-7 h-7 flex items-center justify-center rounded text-[#555] hover:text-[#888] transition-colors">
            <X size={14} />
          </button>
        </div>
      </div>

      {/* User-Aware Active Provider / Model & Optional Manual Override Bar */}
      <div className="px-3 py-1.5 border-b border-[#1f1f24] bg-[#111114] flex items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium flex-shrink-0">
            {manualOverride ? 'Manual' : isAutoSelected ? 'Auto' : 'Sticky'}
          </span>
          <span className="text-[#888] truncate">{activeChatProvider || 'Discovering…'}</span>
        </div>
        <select
          aria-label="Chat model override"
          value={manualOverride ? `${activeChatProvider}::${activeChatModel}` : '__auto__'}
          onChange={(e) => {
            const val = e.target.value;
            if (val === '__auto__') {
              setManualOverride(false);
              setIsAutoSelected(true);
            } else {
              const [prov, mod] = val.split('::');
              setManualOverride(true);
              setIsAutoSelected(false);
              setActiveChatProvider(prov);
              setActiveChatModel(mod);
            }
          }}
          className="bg-[#18181d] border border-[#2a2a33] rounded px-1.5 py-0.5 text-[10px] text-[#ccc] max-w-[145px] truncate outline-none"
        >
          <option value="__auto__">Auto ({activeChatModel || 'Smart'})</option>
          {discoveredProviders.flatMap((dp) =>
            dp.models.map((m) => (
              <option key={`${dp.providerId}::${m.modelId}`} value={`${dp.providerId}::${m.modelId}`}>
                {dp.providerId}: {m.modelName}
              </option>
            ))
          )}
        </select>
      </div>
      {failoverBanner && (
        <div className="px-3 py-1 bg-amber-500/10 border-b border-amber-500/20 text-[10px] text-amber-300 truncate">
          {failoverBanner}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {chatMessages.length === 0 && (
          <div className="text-center py-8">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500/20 to-blue-600/20 border border-sky-500/25 flex items-center justify-center mx-auto mb-3">
              <Bot size={20} className="text-sky-400" />
            </div>
            <p className="text-[#555] text-xs leading-relaxed">
              Ask me to modify screens, suggest features, explain architecture, or generate code components.
            </p>
            <div className="mt-3 space-y-1.5">
              {['Add a notifications screen', 'Improve the dashboard UI', 'What tech stack is best for this?', 'Generate a sidebar component'].map(s => (
                <button key={s} onClick={() => setInput(s)}
                  className="block w-full text-left px-2.5 py-1.5 bg-[#1a1a1a] border border-[#222] rounded-lg text-[11px] text-[#666] hover:text-[#aaa] hover:border-[#333] transition-colors">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {chatMessages.map((msg) => (
          <div key={msg.id} className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-xs ${msg.role === 'user' ? 'bg-sky-600' : 'bg-gradient-to-br from-cyan-500 to-blue-600'}`}>
              {msg.role === 'user' ? <User size={12} className="text-white" /> : <Bot size={12} className="text-white" />}
            </div>
            <div className="relative group max-w-[85%]">
              <div className={`rounded-xl px-3 py-2 text-[11px] leading-relaxed select-text cursor-text ${msg.role === 'user' ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white rounded-tr-sm shadow-sm' : 'bg-[#1a1a1a] border border-[#222] text-[#bbb] rounded-tl-sm'}`}
                dangerouslySetInnerHTML={{ __html: formatMessage(msg.content) }} />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(msg.content);
                  setCopiedId(msg.id);
                  toast.success('Copied to clipboard');
                  setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
                }}
                title="Copy message"
                className="mt-1 inline-flex items-center gap-1 text-[10px] text-[#666] hover:text-white transition-colors"
              >
                {copiedId === msg.id ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-2">
            <div className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex-shrink-0 flex items-center justify-center">
              <Bot size={12} className="text-white" />
            </div>
            <div className="bg-[#1a1a1a] border border-[#222] rounded-xl rounded-tl-sm px-3 py-2">
              <div className="flex gap-1">
                {[0, 1, 2].map(i => <div key={i} className="w-1.5 h-1.5 rounded-full bg-[#444] animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />)}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-[#222] p-3">
        <div className="flex items-end gap-2">
          <textarea value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask anything about your app…"
            rows={2} disabled={loading}
            className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-xs text-[#ccc] placeholder-[#444] resize-none outline-none focus:border-[#3a3a3a] transition-colors" />
          <button onClick={send} disabled={loading || !input.trim()}
            className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-all ${input.trim() && !loading ? 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white shadow-md shadow-sky-500/20' : 'bg-[#1a1a1a] text-[#444]'}`}>
            <Send size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

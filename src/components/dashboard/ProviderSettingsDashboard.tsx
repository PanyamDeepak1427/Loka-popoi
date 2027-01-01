'use client';

import { useEffect, useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import {
  ALL_PROVIDERS,
  FREE_PROVIDERS,
  PAID_PROVIDERS,
  type ProviderDefinition,
} from '@/lib/providers';
import {
  getAllModelCapabilities,
  recommendModelForTask,
  estimateCostUsd,
  type EngineeringTask,
} from '@/lib/modelIntelligence';
import {
  ArrowLeft,
  LayoutDashboard,
  Cpu,
  BarChart3,
  ExternalLink,
  Key,
  CheckCircle2,
  Sparkles,
  Loader2,
  Trash2,
  Plus,
  ArrowDownToLine,
  ArrowUpFromLine,
  Layers,
  Bookmark,
  Save,
  X,
  Gauge,
  Zap,
  Coins,
  FolderKanban,
  RefreshCw,
  Search,
  ArrowUpDown,
} from 'lucide-react';
import toast from 'react-hot-toast';

type SettingsTab = 'dashboard' | 'providers' | 'mymodels' | 'intelligence' | 'usages';

const WORK_ROLES = [
  'For all',
  'Research',
  'Image Generation',
  'Design',
  'Development',
  'Testing',
  'Chat & Planning',
  'Code Review',
  'Deployment',
];

export default function ProviderSettingsDashboard() {
  const {
    providerKeys,
    providerCredentialRefs,
    providerModels,
    setProviderModels,
    selectedModel,
    setSelectedModel,
    switchModelWithContext,
    connectedProviders,
    setProviderConnection,
    disconnectProvider,
    setProviderSettingsMode,
    tokenUsage,
    myModels,
    savedModelLists,
    activeModelListId,
    projectName,
    addMyModel,
    updateMyModelWork,
    removeMyModel,
    ensureDefaultPerplexityModel,
    createModelList,
    saveActiveModelList,
    selectModelList,
    deleteModelList,
  } = useStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('popoi_provider_tab') as SettingsTab | null;
      if (saved && ['dashboard', 'providers', 'mymodels', 'intelligence', 'usages'].includes(saved)) {
        return saved;
      }
    }
    return 'dashboard';
  });
  const [projectSearch, setProjectSearch] = useState('');
  const [projectSort, setProjectSort] = useState<'requests' | 'tokens' | 'success'>('requests');
  const [selectedProjectCard, setSelectedProjectCard] = useState<string | null>(null);
  const [usageSearch, setUsageSearch] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toLocaleTimeString());

  useEffect(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('popoi_provider_tab', activeTab);
    }
  }, [activeTab]);

  useEffect(() => {
    void Promise.resolve(useStore.persist?.rehydrate?.()).then(() => {
      ensureDefaultPerplexityModel();
    });
  }, [ensureDefaultPerplexityModel]);

  // Live analytics sync: rehydrate latest usage & update timestamp every 2s while viewing Dashboard/Usages
  useEffect(() => {
    const timer = setInterval(() => {
      void useStore.persist?.rehydrate?.();
      setLastSyncedAt(new Date().toLocaleTimeString());
    }, 2500);
    return () => clearInterval(timer);
  }, []);
  const [customProviders, setCustomProviders] = useState<ProviderDefinition[]>([]);
  const [selectedProviderName, setSelectedProviderName] = useState<string>(FREE_PROVIDERS[0].name);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [loadingKey, setLoadingKey] = useState(false);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [modelSyncAt, setModelSyncAt] = useState<Record<string, string>>({});

  const [showAddForm, setShowAddForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customTier, setCustomTier] = useState<'free' | 'paid'>('free');
  const [customUrl, setCustomUrl] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'error'>('all');

  // My Models wishlist & work assignment form state
  const [wishProvider, setWishProvider] = useState<string>(FREE_PROVIDERS[0].name);
  const [wishModelId, setWishModelId] = useState<string>(FREE_PROVIDERS[0].defaultModels[0]?.id || '');
  const [wishWork, setWishWork] = useState<string>('Design');
  const [customWork, setCustomWork] = useState<string>('');
  const [showCreateListSidebar, setShowCreateListSidebar] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListProject, setNewListProject] = useState('');

  // Model Intelligence & Comparison state
  const [intelTask, setIntelTask] = useState<EngineeringTask>('Development');
  const [intelTierFilter, setIntelTierFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [intelSortBy, setIntelSortBy] = useState<'quality' | 'speed' | 'cost'>('quality');

  const allProviders = useMemo(
    () => [...ALL_PROVIDERS, ...customProviders],
    [customProviders]
  );

  const freeProvidersList = useMemo(
    () => allProviders.filter((p) => p.tier === 'free'),
    [allProviders]
  );
  const paidProvidersList = useMemo(
    () => allProviders.filter((p) => p.tier === 'paid'),
    [allProviders]
  );

  const getModelsCountForProvider = (prov: ProviderDefinition) => {
    const live = providerModels[prov.name];
    return live && live.length > 0 ? live.length : prov.defaultModels.length;
  };

  const totalFreeModels = useMemo(
    () => freeProvidersList.reduce((sum, p) => sum + getModelsCountForProvider(p), 0),
    [freeProvidersList, providerModels]
  );
  const totalPaidModels = useMemo(
    () => paidProvidersList.reduce((sum, p) => sum + getModelsCountForProvider(p), 0),
    [paidProvidersList, providerModels]
  );
  const totalModels = totalFreeModels + totalPaidModels;
  const connectedCount = Object.keys(providerKeys).length;

  const activeProvider =
    allProviders.find((p) => p.name === selectedProviderName) || allProviders[0];
  const isConnected = Boolean(
    providerKeys[activeProvider.name] ||
      providerCredentialRefs[activeProvider.name]?.credentialRef ||
      connectedProviders.includes(activeProvider.name)
  );
  const liveModels = providerModels[activeProvider.name];
  const modelsToShow =
    liveModels && liveModels.length > 0
      ? liveModels.map((m) => ({ ...m, badge: m.id.includes(':free') ? 'Free' : undefined }))
      : activeProvider.defaultModels;

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed || loadingKey) return;

    setLoadingKey(true);
    try {
      const res = await fetch('/api/providers/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: activeProvider.name, apiKey: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to verify API key');
      }
      setProviderConnection(activeProvider.name, trimmed, data.models);
      setModelSyncAt((current) => ({ ...current, [activeProvider.name]: new Date().toLocaleString() }));
      setApiKeyInput('');
      toast.success(`${activeProvider.name} connected! Loaded ${data.models.length} models.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid API key');
    } finally {
      setLoadingKey(false);
    }
  };

  const handleRefreshModels = async () => {
    const credentialRef = providerCredentialRefs[activeProvider.name]?.credentialRef;
    const key = providerKeys[activeProvider.name];
    if (!credentialRef && !key) {
      toast.error('Reconnect this provider to refresh its model catalogue.');
      return;
    }
    setRefreshingModels(true);
    try {
      const res = await fetch('/api/providers/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: activeProvider.name, credentialRef, apiKey: credentialRef ? undefined : key }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Failed to refresh models');
      setProviderModels(activeProvider.name, data.models);
      setModelSyncAt((current) => ({ ...current, [activeProvider.name]: new Date(data.discoveredAt).toLocaleString() }));
      toast.success(`Refreshed ${data.models.length} models from ${activeProvider.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to refresh models');
    } finally {
      setRefreshingModels(false);
    }
  };

  const handleAddCustomProvider = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    if (allProviders.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      toast.error('Provider already exists');
      return;
    }
    const newProv: ProviderDefinition = {
      name,
      tier: customTier,
      url: customUrl.trim() || 'https://openrouter.ai/',
      defaultModels: [],
    };
    setCustomProviders((prev) => [...prev, newProv]);
    setSelectedProviderName(newProv.name);
    setCustomName('');
    setCustomUrl('');
    setShowAddForm(false);
    setActiveTab('providers');
    toast.success(`Added provider "${newProv.name}"`);
  };

  const navItems: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={15} /> },
    { id: 'providers', label: 'Providers & Models', icon: <Cpu size={15} /> },
    { id: 'mymodels', label: 'My Models', icon: <Bookmark size={15} /> },
    { id: 'intelligence', label: 'Model Intelligence', icon: <Gauge size={15} /> },
    { id: 'usages', label: 'Usages', icon: <BarChart3 size={15} /> },
  ];

  const wishProviderObj = allProviders.find((p) => p.name === wishProvider) || allProviders[0];
  const wishProviderModels =
    providerModels[wishProviderObj.name]?.length
      ? providerModels[wishProviderObj.name]
      : wishProviderObj.defaultModels;

  const handleAddMyModel = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = wishProviderModels.find((m) => m.id === wishModelId) || wishProviderModels[0];
    if (!chosen) {
      toast.error('Select a model first');
      return;
    }
    const finalWork = wishWork === 'Custom' ? customWork.trim() || 'General' : wishWork;
    addMyModel({
      provider: wishProviderObj.name,
      modelName: chosen.name,
      modelId: chosen.id,
      assignedWork: finalWork,
    });
    toast.success(`Added "${chosen.name}" for ${finalWork}`);
    if (wishWork === 'Custom') setCustomWork('');
  };

  return (
    <div className="h-screen w-screen bg-[#080b14] text-white flex flex-col overflow-hidden select-none">
      {/* Top Header */}
      <header className="h-14 px-6 border-b border-indigo-950/70 bg-[#0b1020] flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setProviderSettingsMode(false)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#141414] border border-[#2a2a2a] text-white hover:border-white/30 transition-colors"
          >
            <ArrowLeft size={13} />
            <span>Back to Canvas</span>
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cpu size={16} className="text-violet-400" />
            <span>Provider Settings</span>
            <span className="text-[#555]">/</span>
            <span className="text-[#ccc]">{navItems.find((n) => n.id === activeTab)?.label}</span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live</span>
            <span className="text-[#777] font-mono hidden sm:inline">· {lastSyncedAt}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void useStore.persist?.rehydrate?.();
              setLastSyncedAt(new Date().toLocaleTimeString());
              toast.success('Analytics refreshed');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14141c] hover:bg-[#1e1e2a] border border-[#2a2a36] text-[11px] font-medium text-white transition-colors"
          >
            <RefreshCw size={12} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Mobile Tab Bar (small screens) */}
      <div className="flex md:hidden items-center gap-1.5 px-3 py-2 border-b border-[#222] bg-black overflow-x-auto flex-shrink-0">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#181820] text-white border border-white/20'
                  : 'text-[#bbb] hover:text-white hover:bg-[#111] border border-transparent'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Navbar (desktop) */}
        <aside className="hidden md:flex w-60 bg-[#0a0e1a] border-r border-indigo-950/70 flex-col p-3 gap-1 flex-shrink-0">
          <div className="px-2.5 py-1.5 text-[10px] font-semibold text-[#666] uppercase tracking-wider">
            Provider Menu
          </div>
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-100 border border-indigo-400/30 shadow-[inset_2px_0_0_#818cf8]'
                    : 'text-[#bbb] hover:text-white hover:bg-[#111] border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="flex-1" />

          <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-[11px] space-y-1">
            <div className="text-indigo-200/70">Connected Providers</div>
            <div className="text-sm font-bold text-cyan-200">
              {connectedCount} / {allProviders.length}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6 bg-[radial-gradient(ellipse_at_top_left,_rgba(49,46,129,0.16),_transparent_45%),#080b14]">
          {/* ── TAB 1: DASHBOARD ──────────────────────────────────────────── */}
          {activeTab === 'dashboard' && (
            <div className="w-full space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white">Provider Dashboard</h2>
                  <p className="text-xs text-[#888] mt-0.5">
                    Overview of all configured providers, free &amp; paid models, and token usage
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('providers')}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white shadow-lg shadow-indigo-950/40 transition-all"
                >
                  <Plus size={13} />
                  <span>Add Provider</span>
                </button>
              </div>

              {/* KPI Cards */}
              {(() => {
                const usedProvidersList = Object.entries(tokenUsage.byProvider || {})
                  .filter(([, stats]) => stats.requests > 0)
                  .sort((a, b) => b[1].requests - a[1].requests)
                  .map(([name]) => name);
                const usedModelsSet = new Set(
                  tokenUsage.recentLogs.map((l) => l.model).filter(Boolean)
                );
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-950/55 to-[#0c1222] border border-indigo-500/25 space-y-2.5 shadow-lg shadow-indigo-950/10">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 flex-shrink-0">
                          <Cpu size={15} />
                        </span>
                        <span className="text-xs text-[#a1a1aa] font-medium">Total Providers</span>
                      </div>
                      <div className="text-2xl font-bold text-white tabular-nums">{allProviders.length}</div>
                      <div className="text-[11px] text-[#71717a]">
                        {freeProvidersList.length} Free · {paidProvidersList.length} Paid · {connectedCount} Connected
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/45 to-[#0c1222] border border-emerald-500/20 space-y-2.5 shadow-lg shadow-emerald-950/10">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300 flex-shrink-0">
                          <CheckCircle2 size={15} />
                        </span>
                        <span className="text-xs text-[#a1a1aa] font-medium">Using Providers</span>
                      </div>
                      <div className="text-2xl font-bold text-white tabular-nums">{usedProvidersList.length}</div>
                      <div className="text-[11px] text-[#71717a] truncate" title={usedProvidersList.join(', ')}>
                        {usedProvidersList.length > 0 ? usedProvidersList.join(', ') : 'No provider calls yet'}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-950/45 to-[#0c1222] border border-cyan-500/20 space-y-2.5 shadow-lg shadow-cyan-950/10">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center text-cyan-300 flex-shrink-0">
                          <Layers size={15} />
                        </span>
                        <span className="text-xs text-[#a1a1aa] font-medium">Total Models</span>
                      </div>
                      <div className="text-2xl font-bold text-white tabular-nums">{totalModels}</div>
                      <div className="flex items-center gap-2 text-[11px] text-[#a1a1aa]">
                        <span className="font-medium text-[#e4e4e7]">{totalFreeModels} Free</span>
                        <span className="text-[#52525b]">·</span>
                        <span className="font-medium text-[#a1a1aa]">{totalPaidModels} Paid</span>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-fuchsia-950/40 to-[#0c1222] border border-fuchsia-500/20 space-y-2.5 shadow-lg shadow-fuchsia-950/10">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/25 flex items-center justify-center text-fuchsia-300 flex-shrink-0">
                          <Sparkles size={15} />
                        </span>
                        <span className="text-xs text-[#a1a1aa] font-medium">Models Using</span>
                      </div>
                      <div className="text-2xl font-bold text-white tabular-nums">{usedModelsSet.size}</div>
                      <div className="text-[11px] text-[#71717a] truncate">
                        {tokenUsage.totalRequests} run{tokenUsage.totalRequests === 1 ? '' : 's'} · {myModels.length} in My List
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-950/40 to-[#0c1222] border border-amber-500/20 space-y-2.5 shadow-lg shadow-amber-950/10">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300 flex-shrink-0">
                          <ArrowUpFromLine size={15} />
                        </span>
                        <span className="text-xs text-[#a1a1aa] font-medium">Total Tokens Input</span>
                      </div>
                      <div className="text-2xl font-bold text-white tabular-nums">
                        {tokenUsage.totalInputTokens.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[#71717a]">
                        Across {tokenUsage.totalRequests} request{tokenUsage.totalRequests === 1 ? '' : 's'}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-950/45 to-[#0c1222] border border-sky-500/20 space-y-2.5 shadow-lg shadow-sky-950/10">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300 flex-shrink-0">
                          <ArrowDownToLine size={15} />
                        </span>
                        <span className="text-xs text-[#a1a1aa] font-medium">Total Tokens Output</span>
                      </div>
                      <div className="text-2xl font-bold text-white tabular-nums">
                        {tokenUsage.totalOutputTokens.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[#71717a]">
                        Generated completions &amp; code
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Charts Row 2: Token Trend & Reliability (Left) + Model Usage Share Pie Chart (Right) */}
              {(() => {
                const byModelMap = new Map<string, { model: string; input: number; output: number; requests: number }>();
                for (const log of tokenUsage.recentLogs) {
                  const key = log.model || 'Unknown Model';
                  const prev = byModelMap.get(key) || { model: key, input: 0, output: 0, requests: 0 };
                  prev.input += log.inputTokens || 0;
                  prev.output += log.outputTokens || 0;
                  prev.requests += 1;
                  byModelMap.set(key, prev);
                }
                const modelStats = Array.from(byModelMap.values()).sort(
                  (a, b) => b.input + b.output - (a.input + a.output)
                );
                const totalModelTokens = Math.max(
                  1,
                  modelStats.reduce((sum, m) => sum + m.input + m.output, 0)
                );
                const maxSingleModelTokens = Math.max(
                  1,
                  ...modelStats.map((m) => m.input + m.output)
                );
                const palette = ['#818cf8', '#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];
                const radius = 44;
                const circumference = 2 * Math.PI * radius;
                let cumulativeFraction = 0;

                return (
                  <>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Area & Trend Graph: Recent Token Activity + Success/Error Rate */}
                      <div className="p-5 rounded-2xl bg-gradient-to-br from-[#101a30] to-[#0b1020] border border-indigo-500/20 flex flex-col justify-between gap-4 min-h-[290px] shadow-xl shadow-indigo-950/10">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300">
                              <BarChart3 size={14} />
                            </span>
                            <div>
                              <h3 className="text-sm font-semibold text-white">Token Trend &amp; Reliability</h3>
                              <p className="text-[11px] text-[#71717a]">Recent request volume &amp; success/error ratio</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#111] border border-[#2e2e2e] text-[11px] font-mono">
                            <span className="text-[#e4e4e7] font-semibold">✓ {tokenUsage.successCount || 0}</span>
                            <span className="text-[#52525b]">/</span>
                            <span className="text-[#71717a] font-semibold">✕ {tokenUsage.errorCount || 0}</span>
                          </div>
                        </div>
                        {(() => {
                          const pts = [...tokenUsage.recentLogs].slice(0, 12).reverse();
                          if (pts.length === 0) {
                            return (
                              <div className="flex-1 flex items-center justify-center text-xs text-[#666]">
                                Send prompts to view the live token trend graph.
                              </div>
                            );
                          }
                          const padL = 38;
                          const padR = 12;
                          const padT = 12;
                          const padB = 24;
                          const w = 460;
                          const h = 195;
                          const plotW = w - padL - padR;
                          const plotH = h - padT - padB;
                          const maxT = Math.max(10, ...pts.map((p) => p.inputTokens + p.outputTokens));
                          const midT = Math.round(maxT / 2);
                          const minT = Math.round(maxT * 0.2);
                          const step = pts.length > 1 ? plotW / (pts.length - 1) : plotW;

                          const getX = (i: number) => (pts.length === 1 ? padL + plotW / 2 : padL + i * step);
                          const getY = (val: number) => padT + plotH - (val / maxT) * plotH;

                          const primaryCoords = pts.map((p, i) => ({
                            x: getX(i),
                            y: getY(p.outputTokens + p.inputTokens),
                            status: p.status,
                            id: p.id,
                          }));
                          const secondaryCoords = pts.map((p, i) => ({
                            x: getX(i),
                            y: getY(p.inputTokens),
                          }));

                          const buildSmoothLine = (coords: { x: number; y: number }[]) => {
                            if (coords.length === 0) return '';
                            if (coords.length === 1) return `M ${coords[0].x},${coords[0].y}`;
                            let d = `M ${coords[0].x},${coords[0].y}`;
                            for (let i = 0; i < coords.length - 1; i++) {
                              const p0 = coords[i];
                              const p1 = coords[i + 1];
                              const mx = (p0.x + p1.x) / 2;
                              d += ` C ${mx},${p0.y} ${mx},${p1.y} ${p1.x},${p1.y}`;
                            }
                            return d;
                          };

                          const primaryLine = buildSmoothLine(primaryCoords);
                          const secondaryLine = buildSmoothLine(secondaryCoords);
                          const areaPath =
                            primaryCoords.length > 1
                              ? `${primaryLine} L ${primaryCoords[primaryCoords.length - 1].x},${padT + plotH} L ${primaryCoords[0].x},${padT + plotH} Z`
                              : '';

                          const gridValues = [
                            { label: maxT >= 1000 ? `${(maxT / 1000).toFixed(1)}k` : String(maxT), y: getY(maxT) },
                            { label: midT >= 1000 ? `${(midT / 1000).toFixed(1)}k` : String(midT), y: getY(midT) },
                            { label: minT >= 1000 ? `${(minT / 1000).toFixed(1)}k` : String(minT), y: getY(minT) },
                          ];

                          return (
                            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-52 flex-1 overflow-visible">
                              <defs>
                                <linearGradient id="tokenAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#d4d4d8" stopOpacity="0.24" />
                                  <stop offset="100%" stopColor="#d4d4d8" stopOpacity="0.0" />
                                </linearGradient>
                              </defs>

                              {gridValues.map((g, idx) => (
                                <g key={idx}>
                                  <line
                                    x1={padL}
                                    y1={g.y}
                                    x2={w - padR}
                                    y2={g.y}
                                    stroke="rgba(255,255,255,0.08)"
                                    strokeDasharray="3 3"
                                    strokeWidth="1"
                                  />
                                  <text
                                    x={padL - 8}
                                    y={g.y + 3}
                                    textAnchor="end"
                                    fontSize="10"
                                    fill="#71717a"
                                    fontFamily="ui-monospace, monospace"
                                  >
                                    {g.label}
                                  </text>
                                </g>
                              ))}

                              {areaPath && <path d={areaPath} fill="url(#tokenAreaGrad)" />}

                              {secondaryLine && (
                                <path
                                  d={secondaryLine}
                                  fill="none"
                                  stroke="#818cf8"
                                  strokeOpacity="0.8"
                                  strokeWidth="1.75"
                                  strokeDasharray="4 4"
                                  strokeLinecap="round"
                                />
                              )}

                              {primaryLine && (
                                <path
                                  d={primaryLine}
                                  fill="none"
                                  stroke="#22d3ee"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}

                              {primaryCoords.map((c, idx) => (
                                <g key={c.id}>
                                  <circle
                                    cx={c.x}
                                    cy={c.y}
                                    r={idx === primaryCoords.length - 1 ? 4 : 3}
                                    fill={c.status === 'error' ? '#fb7185' : '#67e8f9'}
                                    stroke="#0b1020"
                                    strokeWidth="1.5"
                                  />
                                  {(idx === 0 || idx === primaryCoords.length - 1 || idx % 2 === 0) && (
                                    <text
                                      x={c.x}
                                      y={h - 4}
                                      textAnchor="middle"
                                      fontSize="9.5"
                                      fill="#71717a"
                                      fontFamily="ui-monospace, monospace"
                                    >
                                      #{idx + 1}
                                    </text>
                                  )}
                                </g>
                              ))}
                            </svg>
                          );
                        })()}
                      </div>

                      {/* Model Usage Pie / Donut Chart */}
                      <div className="p-5 rounded-2xl bg-gradient-to-br from-[#101a30] to-[#0b1020] border border-cyan-500/20 flex flex-col justify-between gap-4 min-h-[290px] shadow-xl shadow-cyan-950/10">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center text-cyan-300">
                              <Sparkles size={14} />
                            </span>
                            <div>
                              <div className="text-sm font-semibold text-white">Model Usage Share</div>
                              <div className="text-[11px] text-[#71717a]">Token share across active models</div>
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#141414] border border-[#2e2e2e] text-[11px] font-mono text-[#a1a1aa]">
                            {modelStats.length} models
                          </span>
                        </div>

                        {modelStats.length === 0 ? (
                          <div className="flex-1 flex items-center justify-center text-xs text-[#666]">
                            No model usage recorded yet. Run prompts or builds to populate the pie chart.
                          </div>
                        ) : (
                          <div className="flex-1 flex flex-col sm:flex-row items-center justify-between gap-6">
                            <div className="relative w-44 h-44 flex-shrink-0">
                              <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                                <circle cx="55" cy="55" r={radius} fill="none" stroke="#181822" strokeWidth="14" />
                                {modelStats.slice(0, 6).map((m, idx) => {
                                  const frac = (m.input + m.output) / totalModelTokens;
                                  const dash = frac * circumference;
                                  const offset = -cumulativeFraction * circumference;
                                  cumulativeFraction += frac;
                                  return (
                                    <circle
                                      key={m.model}
                                      cx="55"
                                      cy="55"
                                      r={radius}
                                      fill="none"
                                      stroke={palette[idx % palette.length]}
                                      strokeWidth="14"
                                      strokeDasharray={`${dash} ${circumference}`}
                                      strokeDashoffset={offset}
                                    />
                                  );
                                })}
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                                <div className="text-lg font-bold text-white">{modelStats.length}</div>
                                <div className="text-[10px] text-[#777] uppercase tracking-wider">Models</div>
                              </div>
                            </div>

                            <div className="flex-1 w-full space-y-2.5">
                              {modelStats.slice(0, 6).map((m, idx) => {
                                const pct = Math.round(((m.input + m.output) / totalModelTokens) * 100);
                                return (
                                  <div key={m.model} className="flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                        style={{ background: palette[idx % palette.length] }}
                                      />
                                      <span className="text-[#ddd] truncate">{m.model}</span>
                                    </div>
                                    <div className="font-mono text-[11px] text-[#999] flex-shrink-0">
                                      {m.requests}x · <span className="text-white font-semibold">{pct}%</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Charts Row 3: Token Usage by Provider (Left) + Model Token Volume (Right) */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Bar Chart: Token Usage by Provider */}
                      <div className="p-5 rounded-2xl bg-[#080b12] border border-cyan-500/20 shadow-[0_8px_28px_rgba(6,182,212,0.06)] space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-cyan-400/10 border border-cyan-300/20 flex items-center justify-center text-cyan-300">
                              <Layers size={14} />
                            </span>
                            <div>
                              <h3 className="text-sm font-semibold text-white">Token Usage by Provider</h3>
                              <p className="text-[11px] text-[#71717a]">Input vs Output tokens per provider</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-[10px]">
                            <span className="flex items-center gap-1 text-cyan-200"><span className="w-2 h-2 rounded-full bg-cyan-400" /> Input</span>
                            <span className="flex items-center gap-1 text-violet-200"><span className="w-2 h-2 rounded-full bg-violet-400" /> Output</span>
                          </div>
                        </div>
                        {Object.keys(tokenUsage.byProvider).length === 0 ? (
                          <div className="h-36 flex items-center justify-center text-xs text-[#666]">
                            No provider usage recorded yet.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {(() => {
                              const entries = Object.entries(tokenUsage.byProvider).sort(
                                (a, b) => b[1].input + b[1].output - (a[1].input + a[1].output)
                              );
                              const maxVal = Math.max(1, ...entries.map(([, v]) => v.input + v.output));
                              return entries.slice(0, 6).map(([prov, stats]) => {
                                const totalPct = Math.max(4, Math.round(((stats.input + stats.output) / maxVal) * 100));
                                return (
                                  <div key={prov} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs gap-2">
                                      <span className="text-white font-medium truncate">{prov}</span>
                                      <span className="font-mono text-[10px] text-[#888] flex-shrink-0">
                                        In {stats.input.toLocaleString()} · Out {stats.output.toLocaleString()}
                                      </span>
                                    </div>
                                    <div className="h-2.5 w-full bg-[#171923] rounded-full overflow-hidden">
                                      <div className="h-full rounded-full overflow-hidden flex" style={{ width: `${totalPct}%` }}>
                                        <div className="h-full bg-gradient-to-r from-cyan-400 to-sky-300" style={{ width: `${stats.input + stats.output > 0 ? (stats.input / (stats.input + stats.output)) * 100 : 0}%` }} />
                                        <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: `${stats.input + stats.output > 0 ? (stats.output / (stats.input + stats.output)) * 100 : 0}%` }} />
                                      </div>
                                    </div>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        )}
                      </div>

                      {/* Model Usage Bar Chart */}
                      <div className="p-5 rounded-2xl bg-[#0b0812] border border-violet-500/20 shadow-[0_8px_28px_rgba(139,92,246,0.06)] space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-semibold text-white">Model Token Volume</div>
                            <div className="text-[11px] text-[#71717a]">Input vs Output tokens per model</div>
                          </div>
                          <div className="flex items-center gap-3 text-[10px] text-[#888]">
                            <span className="flex items-center gap-1 text-cyan-200"><span className="w-2 h-2 rounded-full bg-cyan-400" />Input</span>
                            <span className="flex items-center gap-1 text-violet-200"><span className="w-2 h-2 rounded-full bg-violet-400" />Output</span>
                          </div>
                        </div>

                        {modelStats.length === 0 ? (
                          <div className="py-10 text-center text-xs text-[#666]">
                            No model usage recorded yet.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {modelStats.slice(0, 6).map((m) => {
                              const inPct = Math.round((m.input / maxSingleModelTokens) * 100);
                              const outPct = Math.round((m.output / maxSingleModelTokens) * 100);
                              return (
                                <div key={m.model} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs gap-2">
                                    <span className="font-medium text-white truncate">{m.model}</span>
                                    <span className="text-[10px] font-mono text-[#888] flex-shrink-0">
                                      In {m.input.toLocaleString()} · Out {m.output.toLocaleString()} ({m.requests} runs)
                                    </span>
                                  </div>
                                  <div className="h-2.5 rounded-full bg-[#171923] overflow-hidden">
                                    <div className="h-full rounded-full overflow-hidden flex" style={{ width: `${Math.max(4, Math.min(100, inPct + outPct))}%` }}>
                                      <div className="h-full bg-gradient-to-r from-cyan-400 to-sky-300" style={{ width: `${m.input + m.output > 0 ? (m.input / (m.input + m.output)) * 100 : 0}%` }} />
                                      <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: `${m.input + m.output > 0 ? (m.output / (m.input + m.output)) * 100 : 0}%` }} />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* Providers Summary Table */}
              <div className="rounded-2xl bg-[#0c1220] border border-indigo-500/20 overflow-hidden shadow-xl shadow-indigo-950/10">
                <div className="px-5 py-3.5 border-b border-[#222] flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">All Providers</h3>
                  <button
                    onClick={() => setActiveTab('providers')}
                    className="text-xs text-[#d4d4d8] hover:text-white"
                  >
                    Manage Providers &amp; Models →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-indigo-500/20 text-[10px] uppercase tracking-wider text-indigo-200/70 bg-indigo-950/20">
                        <th className="py-2.5 px-5 font-semibold">Provider</th>
                        <th className="py-2.5 px-4 font-semibold">Plan</th>
                        <th className="py-2.5 px-4 font-semibold">Models</th>
                        <th className="py-2.5 px-4 font-semibold">Status</th>
                        <th className="py-2.5 px-4 font-semibold">Total Input Tokens</th>
                        <th className="py-2.5 px-4 font-semibold">Total Output Tokens</th>
                        <th className="py-2.5 px-4 font-semibold">Usage</th>
                        <th className="py-2.5 px-5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a1a1a]">
                      {(() => {
                        const maxProvTok = Math.max(
                          1,
                          ...allProviders.map((p) => {
                            const s = tokenUsage.byProvider[p.name];
                            return s ? s.input + s.output : 0;
                          })
                        );
                        return allProviders.map((prov) => {
                          const connected = Boolean(
                            providerKeys[prov.name] ||
                              providerCredentialRefs[prov.name]?.credentialRef ||
                              connectedProviders.includes(prov.name)
                          );
                          const count = getModelsCountForProvider(prov);
                          const provStats = tokenUsage.byProvider[prov.name] || { input: 0, output: 0, requests: 0 };
                          const usagePct = Math.round(((provStats.input + provStats.output) / maxProvTok) * 100);
                          return (
                            <tr key={prov.name} className="hover:bg-[#0e0e0e] transition-colors">
                              <td className="py-3 px-5 font-semibold text-white">{prov.name}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded-full border uppercase font-semibold ${
                                    prov.tier === 'free'
                                      ? 'bg-[#1a1a1a] border-[#3a3a3a] text-[#e4e4e7]'
                                      : 'bg-[#111111] border-[#2e2e2e] text-[#a1a1aa]'
                                  }`}
                                >
                                  {prov.tier}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono text-[#a1a1aa]">{count} models</td>
                              <td className="py-3 px-4">
                                {connected ? (
                                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#e4e4e7]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#e4e4e7]" />
                                    Active
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#71717a]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#52525b]" />
                                    Not Connected
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-[#d4d4d8]">{provStats.input.toLocaleString()}</td>
                              <td className="py-3 px-4 font-mono text-[#d4d4d8]">{provStats.output.toLocaleString()}</td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-mono text-[#a1a1aa] w-7">{usagePct}%</span>
                                  <div className="w-20 h-1.5 rounded-full bg-[#1a1a1a] overflow-hidden">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${usagePct}%`,
                                        background: 'linear-gradient(90deg, #e4e4e7 0%, #71717a 100%)',
                                      }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-5 text-right">
                                <button
                                  onClick={() => {
                                    setSelectedProviderName(prov.name);
                                    setActiveTab('providers');
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] bg-[#141414] border border-[#2e2e2e] text-white hover:border-[#52525b]"
                                >
                                  Open
                                </button>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: PROVIDERS & MODELS ─────────────────────────────────── */}
          {activeTab === 'providers' && (
            <div className="w-full space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white">Providers &amp; Models</h2>
                  <p className="text-xs text-[#888] mt-0.5">
                    Select a provider, connect your API key, and choose models
                  </p>
                </div>
                <button
                  onClick={() => setShowAddForm((v) => !v)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 transition-colors"
                >
                  <Plus size={13} />
                  <span>Add Provider</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleAddCustomProvider}
                  className="p-4 rounded-2xl bg-[#0c0c10] border border-[#262632] space-y-3"
                >
                  <div className="text-xs font-semibold text-white">Add New Provider</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Provider Name (e.g. Together AI)"
                      className="bg-[#14141c] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none"
                    />
                    <select
                      value={customTier}
                      onChange={(e) => setCustomTier(e.target.value as 'free' | 'paid')}
                      className="bg-[#14141c] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="free">Free Provider</option>
                      <option value="paid">Paid Provider</option>
                    </select>
                    <input
                      type="url"
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      placeholder="Portal URL (https://...)"
                      className="bg-[#14141c] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-[#aaa] hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200"
                    >
                      Save Provider
                    </button>
                  </div>
                </form>
              )}

              {/* Provider Dropdown Selector + API Key Connection */}
              <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#888] uppercase tracking-wider font-semibold">
                      Provider Name
                    </label>
                    <select
                      value={activeProvider.name}
                      onChange={(e) => setSelectedProviderName(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-[#14141c] border border-[#2e2e3a] text-sm font-medium text-white outline-none focus:border-white/40 min-w-[260px]"
                    >
                      <optgroup label="Free Providers">
                        {FREE_PROVIDERS.map((p) => {
                          const connected = Boolean(
                            providerKeys[p.name] ||
                              providerCredentialRefs[p.name]?.credentialRef ||
                              connectedProviders.includes(p.name)
                          );
                          return (
                            <option key={p.name} value={p.name}>
                              {p.name} {connected ? '(Active)' : '(Need to Login)'}
                            </option>
                          );
                        })}
                      </optgroup>
                      <optgroup label="Paid Providers">
                        {PAID_PROVIDERS.map((p) => {
                          const connected = Boolean(
                            providerKeys[p.name] ||
                              providerCredentialRefs[p.name]?.credentialRef ||
                              connectedProviders.includes(p.name)
                          );
                          return (
                            <option key={p.name} value={p.name}>
                              {p.name} {connected ? '(Active)' : '(Need to Login)'}
                            </option>
                          );
                        })}
                      </optgroup>
                      {customProviders.length > 0 && (
                        <optgroup label="Custom Providers">
                          {customProviders.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#16161f] border border-[#2a2a36] text-[#ccc] uppercase">
                      {activeProvider.tier}
                    </span>
                    {isConnected ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                        <CheckCircle2 size={12} />
                        Active
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/15 border border-amber-500/30 text-amber-300">
                        Need to Login
                      </span>
                    )}
                    <a
                      href={activeProvider.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#16161f] border border-[#2e2e3a] text-white hover:border-white/30 transition-colors"
                    >
                      <span>Open {activeProvider.name}</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>

                <form onSubmit={handleSaveKey} className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1c1c24]">
                  <div className="relative flex-1 min-w-[240px]">
                    <Key size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666]" />
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={
                        isConnected
                          ? `${activeProvider.name} API key connected — paste new key to update`
                          : `Paste your ${activeProvider.name} API key...`
                      }
                      className="w-full bg-[#121218] border border-[#2a2a36] rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-white/40"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!apiKeyInput.trim() || loadingKey}
                    className="h-9 px-4 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 disabled:opacity-40 flex items-center gap-1.5 transition-colors"
                  >
                    {loadingKey && <Loader2 size={12} className="animate-spin" />}
                    <span>{loadingKey ? 'Verifying...' : 'Save Key & Load Models'}</span>
                  </button>
                  {isConnected && (
                    <button
                      type="button"
                      onClick={() => {
                        disconnectProvider(activeProvider.name);
                        toast.success(`Disconnected ${activeProvider.name}`);
                      }}
                      className="h-9 px-3 rounded-lg text-xs font-medium bg-[#181820] border border-[#2c2c38] text-rose-400 hover:border-rose-500/40 flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 size={12} />
                      <span>Disconnect</span>
                    </button>
                  )}
                </form>
              </div>

              {/* Models Given by Selected Provider */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Models from {activeProvider.name} ({modelsToShow.length})
                  </h3>
                  {!isConnected && (
                    <span className="text-[11px] text-[#888]">
                      Showing catalog preview — connect API key above to load live models
                    </span>
                  )}
                  {isConnected && (
                    <div className="flex items-center gap-2">
                      {modelSyncAt[activeProvider.name] && <span className="text-[10px] text-[#777]">Synced {modelSyncAt[activeProvider.name]}</span>}
                      <button type="button" onClick={handleRefreshModels} disabled={refreshingModels} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-cyan-500/20 bg-cyan-500/5 text-[11px] text-cyan-200 hover:bg-cyan-500/10 disabled:opacity-50">
                        <RefreshCw size={12} className={refreshingModels ? 'animate-spin' : ''} />
                        {refreshingModels ? 'Refreshing…' : 'Refresh Models'}
                      </button>
                    </div>
                  )}
                </div>

                {modelsToShow.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-[#22222c] bg-[#0a0a0f] text-center text-xs text-[#777]">
                    No models loaded yet for {activeProvider.name}. Enter your API key above to fetch models.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {modelsToShow.map((m) => {
                      const isSelected = selectedModel === m.name;
                      return (
                        <div
                          key={m.id}
                          className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                            isSelected
                              ? 'bg-[#15151e] border-white/40'
                              : 'bg-[#0a0a0f] border-[#22222c] hover:border-[#383848]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-white truncate" title={m.name}>
                                {m.name}
                              </span>
                              {m.badge && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex-shrink-0">
                                  {m.badge}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-[#777] truncate" title={m.id}>
                              {m.id}
                            </div>
                          </div>

                          <button
                            onClick={() => {
                              setSelectedModel(m.name);
                              toast.success(`Selected "${m.name}"`);
                            }}
                            className={`w-full py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                              isSelected
                                ? 'bg-white text-black'
                                : 'bg-[#16161f] hover:bg-[#222230] text-white border border-[#2c2c38]'
                            }`}
                          >
                            <Sparkles size={11} />
                            <span>{isSelected ? 'Active Model' : 'Use Model'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── TAB 3: MY MODELS (4-COLUMN WORKBENCH) ─────────────────────── */}
          {activeTab === 'mymodels' && (
            <div className="w-full space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white">My Models</h2>
                  <p className="text-xs text-[#888] mt-0.5">
                    Select a provider, click <strong className="text-white">+</strong> on any model to add it to My List, and assign its work
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {savedModelLists.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={activeModelListId || ''}
                        onChange={(e) => {
                          if (e.target.value) selectModelList(e.target.value);
                        }}
                        className="h-9 px-3 rounded-lg bg-[#14141c] border border-[#2a2a36] text-xs text-white outline-none"
                      >
                        {savedModelLists.map((lst) => (
                          <option key={lst.id} value={lst.id}>
                            {lst.listName} ({lst.projectName}) — {lst.models.length}
                          </option>
                        ))}
                      </select>
                      {activeModelListId && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteModelList(activeModelListId);
                            toast.success('Deleted model list');
                          }}
                          title="Delete selected list"
                          className="h-9 px-2.5 rounded-lg bg-[#16161f] border border-[#2c2c38] text-[#888] hover:text-rose-400 transition-colors"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!activeModelListId || !savedModelLists.some((l) => l.id === activeModelListId)}
                    onClick={() => {
                      saveActiveModelList();
                      toast.success('Model list saved!');
                    }}
                    className="h-9 px-3.5 rounded-lg text-xs font-medium bg-[#16161f] border border-[#2e2e3a] text-white hover:border-white/40 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
                  >
                    <Save size={13} />
                    <span>Save</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewListName('');
                      setNewListProject(projectName || '');
                      setShowCreateListSidebar(true);
                    }}
                    className="h-9 px-3.5 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 flex items-center gap-1.5 transition-colors"
                  >
                    <Plus size={13} />
                    <span>Create List</span>
                  </button>
                </div>
              </div>

              {/* Created "My List" Items with Delete Button */}
              {savedModelLists.length > 0 && (
                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold text-[#999] uppercase tracking-wider">
                      Created My Lists ({savedModelLists.length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                    {savedModelLists.map((lst) => {
                      const isActive = activeModelListId === lst.id;
                      return (
                        <div
                          key={lst.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
                            isActive
                              ? 'bg-[#171722] border-white/40'
                              : 'bg-[#111118] border-[#22222f] hover:border-[#363648]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => selectModelList(lst.id)}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="text-xs font-semibold text-white truncate" title={lst.listName}>
                              {lst.listName}
                            </div>
                            <div className="text-[10px] text-[#888] truncate mt-0.5">
                              {lst.projectName} · {lst.models.length} model{lst.models.length === 1 ? '' : 's'}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              deleteModelList(lst.id);
                              toast.success(`Deleted "${lst.listName}"`);
                            }}
                            title={`Delete "${lst.listName}"`}
                            className="p-1.5 rounded-lg bg-[#181822] border border-[#2c2c38] text-[#888] hover:text-rose-400 hover:border-rose-500/40 transition-colors flex-shrink-0"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="relative">
                {(!activeModelListId || !savedModelLists.some((l) => l.id === activeModelListId)) && (
                  <div className="absolute inset-0 z-10 rounded-2xl bg-black/80 backdrop-blur-sm border border-[#262632] flex flex-col items-center justify-center p-6 text-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#16161f] border border-[#2e2e3a] flex items-center justify-center">
                      <Bookmark size={18} className="text-white" />
                    </div>
                    <div className="space-y-1 max-w-sm">
                      <div className="text-sm font-semibold text-white">Create a List First</div>
                      <p className="text-xs text-[#888] leading-relaxed">
                        Providers and Models are locked until you create a list. Click <strong className="text-white">+ Create List</strong> to get started.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNewListName('');
                        setNewListProject(projectName || '');
                        setShowCreateListSidebar(true);
                      }}
                      className="h-9 px-4 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 flex items-center gap-1.5 transition-colors"
                    >
                      <Plus size={13} />
                      <span>Create List</span>
                    </button>
                  </div>
                )}
              <div className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch ${!activeModelListId || !savedModelLists.some((l) => l.id === activeModelListId) ? 'opacity-30 pointer-events-none select-none' : ''}`}>
                {/* Column 1: Providers */}
                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] flex flex-col overflow-hidden h-[360px]">
                  <div className="px-4 py-3 border-b border-[#1c1c24] text-xs font-semibold text-white uppercase tracking-wider">
                    Providers ({allProviders.length})
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {allProviders.map((prov) => {
                      const active = wishProvider === prov.name;
                      return (
                        <button
                          key={prov.name}
                          type="button"
                          onClick={() => setWishProvider(prov.name)}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors ${
                            active
                              ? 'bg-[#1a1a24] text-white border border-white/25 font-semibold'
                              : 'text-[#ccc] hover:bg-[#13131b] hover:text-white border border-transparent'
                          }`}
                        >
                          <span className="truncate">{prov.name}</span>
                          <span className="text-[10px] text-[#777] flex-shrink-0">
                            {active ? '→' : prov.tier}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Column 2: Models from Selected Provider */}
                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] flex flex-col overflow-hidden h-[360px]">
                  <div className="px-4 py-3 border-b border-[#1c1c24] flex items-center justify-between">
                    <span className="text-xs font-semibold text-white uppercase tracking-wider">
                      Models ({wishProviderModels.length})
                    </span>
                    <span className="text-[10px] text-[#888] truncate max-w-[120px]">{wishProviderObj.name}</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {wishProviderModels.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#666]">
                        No models loaded for this provider yet.
                      </div>
                    ) : (
                      wishProviderModels.map((m) => {
                        const alreadyAdded = myModels.some(
                          (item) => item.modelId === m.id && item.provider === wishProviderObj.name
                        );
                        return (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#111118] border border-[#1f1f2a] hover:border-[#343446] transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-white truncate" title={m.name}>
                                {m.name}
                              </div>
                              <div className="text-[10px] font-mono text-[#666] truncate" title={m.id}>
                                {m.id}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (alreadyAdded) {
                                  toast('Already in My List');
                                  return;
                                }
                                addMyModel({
                                  provider: wishProviderObj.name,
                                  modelName: m.name,
                                  modelId: m.id,
                                  assignedWork: 'Design',
                                });
                                toast.success(`Added "${m.name}" to My List`);
                              }}
                              title={alreadyAdded ? 'Added to My List' : 'Add to My List'}
                              className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 border transition-colors ${
                                alreadyAdded
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                                  : 'bg-[#1a1a24] border-[#333344] text-white hover:bg-white hover:text-black'
                              }`}
                            >
                              {alreadyAdded ? <CheckCircle2 size={13} /> : <Plus size={13} />}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Column 3: My List */}
                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] flex flex-col overflow-hidden h-[360px]">
                  <div className="px-4 py-3 border-b border-[#1c1c24] text-xs font-semibold text-white uppercase tracking-wider">
                    My List ({myModels.length})
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {myModels.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#666]">
                        Click <strong className="text-[#aaa]">+</strong> on a model in the Models column to add it here.
                      </div>
                    ) : (
                      myModels.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#111118] border border-[#22222f]"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate" title={entry.modelName}>
                              {entry.modelName}
                            </div>
                            <div className="text-[10px] text-[#777] truncate">{entry.provider}</div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="text-xs text-[#666]">→</span>
                            <button
                              type="button"
                              onClick={() => {
                                removeMyModel(entry.id);
                                toast.success(`Removed "${entry.modelName}"`);
                              }}
                              title="Remove from My List"
                              className="p-1 text-[#666] hover:text-rose-400 transition-colors"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Column 4: Assign Work */}
                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] flex flex-col overflow-hidden h-[360px]">
                  <div className="px-4 py-3 border-b border-[#1c1c24] text-xs font-semibold text-white uppercase tracking-wider">
                    Assign Work
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                    {myModels.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#666]">
                        Added models will appear here so you can assign them to Design, Development, Testing, etc.
                      </div>
                    ) : (
                      myModels.map((entry) => {
                        const isSelected = selectedModel === entry.modelName;
                        return (
                          <div
                            key={entry.id}
                            className="flex flex-col gap-1.5 px-3 py-2 rounded-xl bg-[#111118] border border-[#22222f]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-[11px] font-medium text-[#b5b5c3] truncate"
                                title={`${entry.modelName} (${entry.provider})`}
                              >
                                {entry.modelName}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  removeMyModel(entry.id);
                                  toast.success(`Removed "${entry.modelName}"`);
                                }}
                                title="Delete from Assign Work"
                                className="p-1 text-[#666] hover:text-rose-400 transition-colors flex-shrink-0"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <select
                                value={WORK_ROLES.includes(entry.assignedWork) ? entry.assignedWork : 'Custom'}
                                onChange={(e) => {
                                  updateMyModelWork(entry.id, e.target.value);
                                  toast.success(`Assigned "${entry.modelName}" to ${e.target.value}`);
                                }}
                                className="flex-1 h-8 px-2 rounded-lg bg-[#171722] border border-[#2e2e3d] text-xs text-white outline-none focus:border-white/40"
                              >
                                {WORK_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedModel(entry.modelName);
                                  toast.success(`Active: ${entry.modelName} (${entry.assignedWork})`);
                                }}
                                className={`h-8 px-2.5 rounded-lg text-[11px] font-medium flex-shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-white text-black'
                                    : 'bg-[#1a1a24] text-white border border-[#2e2e3d] hover:border-white/40'
                                }`}
                              >
                                {isSelected ? 'Active' : 'Use'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}

          {/* ── TAB 4: MODEL INTELLIGENCE (Capabilities, Recommendations, Comparison & Project Performance) ── */}
          {activeTab === 'intelligence' && (() => {
            const rec = recommendModelForTask({
              task: intelTask,
              providerModels,
              connectedProviders,
            });
            const allCaps = getAllModelCapabilities(providerModels)
              .filter((m) => (intelTierFilter === 'all' ? true : m.tier === intelTierFilter))
              .sort((a, b) => {
                if (intelSortBy === 'speed') return b.speedScore - a.speedScore;
                if (intelSortBy === 'cost') return a.costPer1MTokens - b.costPer1MTokens;
                return b.qualityScore - a.qualityScore;
              });
            const projectEntries = Object.entries(tokenUsage.byProject || {});

            return (
              <div className="space-y-6">
                <div>
                  <h1 className="text-lg font-bold text-white">Model Intelligence &amp; Comparison</h1>
                  <p className="text-xs text-[#777] mt-0.5">
                    Understand model capabilities, get task-based recommendations, compare quality/speed/cost, and track performance across projects.
                  </p>
                </div>

                {/* 1. Automatic Engineering Task Recommendation */}
                <div className="p-5 rounded-2xl bg-[#0a0a0f] border border-[#22222c] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">Task-Based Model Recommendation</div>
                      <div className="text-[11px] text-[#777]">
                        Select an engineering task to see POPOI&apos;s recommended, runner-up, and fastest free model.
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['Design', 'Development', 'Testing', 'Code Review', 'Chat & Planning', 'Deployment'] as EngineeringTask[]).map((t) => (
                        <button
                          key={t}
                          onClick={() => setIntelTask(t)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors border ${
                            intelTask === t
                              ? 'bg-white text-black border-white'
                              : 'bg-[#121218] text-[#aaa] border-[#262632] hover:text-white'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { label: 'Top Recommended', item: rec.recommended, accent: 'border-violet-500/40 bg-violet-500/5' },
                      { label: 'Strong Alternative', item: rec.runnerUp, accent: 'border-[#262632] bg-[#101016]' },
                      { label: 'Fastest Free Option', item: rec.fastestFree, accent: 'border-emerald-500/30 bg-emerald-500/5' },
                    ].map(({ label, item, accent }) =>
                      item ? (
                        <div key={`${label}-${item.modelId}`} className={`p-4 rounded-xl border ${accent} flex flex-col justify-between gap-3`}>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#999]">{label}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/50 border border-[#2a2a35] text-white">
                                {item.costTier}
                              </span>
                            </div>
                            <div className="text-sm font-semibold text-white">{item.modelName}</div>
                            <div className="text-[10px] text-[#888]">{item.provider} · {item.contextWindow} context</div>
                            <p className="text-[11px] text-[#bbb] leading-relaxed">{item.summary}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-white/10">
                            <div className="text-[10px] font-mono text-[#aaa]">
                              Quality <span className="text-white">{item.qualityScore}</span> · Speed <span className="text-white">{item.speedScore}</span>
                            </div>
                            <button
                              onClick={() => {
                                switchModelWithContext(item.modelName, `Selected for ${intelTask}`);
                                toast.success(`Switched to ${item.modelName} — project context preserved`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white text-black hover:bg-[#e5e5e5] text-[10px] font-semibold"
                            >
                              Switch (Keep Context)
                            </button>
                          </div>
                        </div>
                      ) : null
                    )}
                  </div>
                </div>

                {/* 2. Quality, Speed & Cost Comparison Matrix */}
                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#1c1c24] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">Model Capabilities, Quality, Speed &amp; Cost</div>
                      <div className="text-[11px] text-[#777]">Compare every model across POPOI&apos;s free and paid providers</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 bg-[#14141c] p-1 rounded-lg border border-[#242430]">
                        {(['all', 'free', 'paid'] as const).map((tier) => (
                          <button
                            key={tier}
                            onClick={() => setIntelTierFilter(tier)}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize ${
                              intelTierFilter === tier ? 'bg-white text-black' : 'text-[#888] hover:text-white'
                            }`}
                          >
                            {tier}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1 bg-[#14141c] p-1 rounded-lg border border-[#242430]">
                        {([
                          { id: 'quality', label: 'Best Quality' },
                          { id: 'speed', label: 'Fastest' },
                          { id: 'cost', label: 'Lowest Cost' },
                        ] as const).map((s) => (
                          <button
                            key={s.id}
                            onClick={() => setIntelSortBy(s.id)}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                              intelSortBy === s.id ? 'bg-white text-black' : 'text-[#888] hover:text-white'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#0d0d14] border-b border-[#222] text-[10px] uppercase tracking-wider text-[#777]">
                        <tr>
                          <th className="py-2.5 px-4">Model &amp; Provider</th>
                          <th className="py-2.5 px-3">Capabilities</th>
                          <th className="py-2.5 px-3">Quality</th>
                          <th className="py-2.5 px-3">Speed</th>
                          <th className="py-2.5 px-3">Cost / 1M</th>
                          <th className="py-2.5 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#181822]">
                        {allCaps.map((m) => (
                          <tr key={`${m.provider}-${m.modelId}`} className="hover:bg-[#111118]">
                            <td className="py-3 px-4">
                              <div className="font-medium text-white">{m.modelName}</div>
                              <div className="text-[10px] text-[#777]">{m.provider} · {m.contextWindow}</div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex flex-wrap gap-1 max-w-[240px]">
                                {m.capabilities.map((c) => (
                                  <span key={c} className="text-[9px] px-1.5 py-0.5 rounded bg-[#161620] border border-[#282834] text-[#ccc]">
                                    {c}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-3 px-3 w-28">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 bg-[#1b1b24] rounded-full overflow-hidden">
                                  <div className="h-full bg-violet-400 rounded-full" style={{ width: `${m.qualityScore}%` }} />
                                </div>
                                <span className="font-mono text-[10px] text-white w-6">{m.qualityScore}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 w-32">
                              <div className="flex items-center gap-2">
                                <Zap size={11} className="text-emerald-400 flex-shrink-0" />
                                <div className="flex-1 h-1.5 bg-[#1b1b24] rounded-full overflow-hidden">
                                  <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${m.speedScore}%` }} />
                                </div>
                                <span className="text-[10px] text-[#aaa]">{m.speedLabel}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px]">
                              <span className="inline-flex items-center gap-1 text-white">
                                <Coins size={11} className="text-amber-300" />
                                {m.costPer1MTokens === 0 ? 'Free' : `$${m.costPer1MTokens.toFixed(2)}`}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => {
                                  switchModelWithContext(m.modelName, 'Selected from Model Intelligence');
                                  toast.success(`Switched to ${m.modelName} — project context preserved`);
                                }}
                                className={`px-2.5 py-1 rounded text-[10px] font-semibold transition-colors ${
                                  selectedModel === m.modelName
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-white text-black hover:bg-[#e5e5e5]'
                                }`}
                              >
                                {selectedModel === m.modelName ? 'Active' : 'Use Model'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3. Model Performance Tracked Across Projects (Reference Pipeline + Kanban Analytics Layout) */}
                {(() => {
                  const enrichedProjects = projectEntries
                    .map(([projKey, stats]) => {
                      const avgLatency = stats.requests > 0 ? Math.round(stats.totalLatencyMs / stats.requests) : 0;
                      const successRate = stats.requests > 0 ? Math.round((stats.successCount / stats.requests) * 100) : 100;
                      const totalTokens = stats.inputTokens + stats.outputTokens;
                      const topModelEntry = Object.entries(stats.modelsUsed).sort((a, b) => b[1].requests - a[1].requests)[0];
                      const estCost = Object.entries(stats.modelsUsed).reduce(
                        (sum, [mName, mStats]) =>
                          sum + estimateCostUsd(mName, Math.round(mStats.tokens * 0.4), Math.round(mStats.tokens * 0.6)),
                        0
                      );
                      return {
                        projKey,
                        projectName: stats.projectName,
                        requests: stats.requests,
                        successCount: stats.successCount,
                        avgLatency,
                        successRate,
                        totalTokens,
                        topModel: topModelEntry?.[0] || '—',
                        estCost,
                      };
                    })
                    .filter((p) =>
                      !projectSearch.trim() ||
                      p.projectName.toLowerCase().includes(projectSearch.toLowerCase()) ||
                      p.topModel.toLowerCase().includes(projectSearch.toLowerCase())
                    )
                    .sort((a, b) => {
                      if (projectSort === 'tokens') return b.totalTokens - a.totalTokens;
                      if (projectSort === 'success') return b.successRate - a.successRate;
                      return b.requests - a.requests;
                    });

                  const totalReq = enrichedProjects.reduce((s, p) => s + p.requests, 0);
                  const totalSucc = enrichedProjects.reduce((s, p) => s + p.successCount, 0);
                  const overallSuccessPct = totalReq > 0 ? Math.round((totalSucc / totalReq) * 100) : 100;
                  const totalTokensAll = enrichedProjects.reduce((s, p) => s + p.totalTokens, 0);
                  const totalCostAll = enrichedProjects.reduce((s, p) => s + p.estCost, 0);

                  const topFive = enrichedProjects.slice(0, 5);
                  const maxBarReq = Math.max(1, ...topFive.map((p) => p.requests));

                  const gaugeTicks = 36;
                  const activeTicks = Math.round((overallSuccessPct / 100) * gaugeTicks);

                  const columns = [
                    {
                      title: 'Optimal (90–100%)',
                      items: enrichedProjects.filter((p) => p.successRate >= 90),
                    },
                    {
                      title: 'Moderate (70–89%)',
                      items: enrichedProjects.filter((p) => p.successRate >= 70 && p.successRate < 90),
                    },
                    {
                      title: 'Low (<70%)',
                      items: enrichedProjects.filter((p) => p.successRate < 70),
                    },
                  ];

                  return (
                    <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] overflow-hidden">
                      {/* Top Toolbar */}
                      <div className="px-5 py-3.5 border-b border-[#1c1c24] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 flex-1 min-w-[220px] max-w-md bg-[#111118] border border-[#242430] rounded-xl px-3 py-1.5">
                          <Search size={13} className="text-[#666] flex-shrink-0" />
                          <input
                            type="text"
                            value={projectSearch}
                            onChange={(e) => setProjectSearch(e.target.value)}
                            placeholder="Search project or top model..."
                            className="w-full bg-transparent text-xs text-white placeholder-[#666] outline-none"
                          />
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="flex items-center gap-1 bg-[#111118] border border-[#242430] rounded-xl px-2.5 py-1 text-[11px] text-[#aaa]">
                            <ArrowUpDown size={11} className="text-[#666]" />
                            <select
                              value={projectSort}
                              onChange={(e) => setProjectSort(e.target.value as 'requests' | 'tokens' | 'success')}
                              className="bg-transparent text-white outline-none cursor-pointer"
                            >
                              <option value="requests" className="bg-[#111]">Sort: Requests</option>
                              <option value="tokens" className="bg-[#111]">Sort: Tokens</option>
                              <option value="success" className="bg-[#111]">Sort: Success Rate</option>
                            </select>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-[#161622] border border-[#2a2a38] text-[11px] font-medium text-white">
                            {enrichedProjects.length} Projects
                          </span>
                        </div>
                      </div>

                      {projectEntries.length === 0 ? (
                        <div className="p-8 text-center text-xs text-[#777]">
                          Run prompts or builds across projects to track per-project model latency, success rates, and token costs here.
                        </div>
                      ) : (
                        <div className="p-5 space-y-6">
                          {/* Summary Analytics Strip */}
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center p-5 rounded-2xl bg-[#101017] border border-[#1e1e2a]">
                            {/* Left: Paired Vertical Bar Chart */}
                            <div className="lg:col-span-5 space-y-2">
                              <div className="text-xs font-semibold text-white">Requests by Project</div>
                              <div className="flex items-end gap-4 h-24 pt-2">
                                {topFive.map((p) => {
                                  const reqH = Math.max(8, Math.round((p.requests / maxBarReq) * 68));
                                  const succH = Math.max(6, Math.round((p.successCount / maxBarReq) * 68));
                                  return (
                                    <div key={p.projKey} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                                      <div className="flex items-end gap-1 h-[70px]">
                                        <div
                                          title={`${p.requests} requests`}
                                          style={{ height: `${reqH}px` }}
                                          className="w-2.5 rounded-t bg-[#2e3044] border border-white/10"
                                        />
                                        <div
                                          title={`${p.successCount} succeeded`}
                                          style={{ height: `${succH}px` }}
                                          className="w-2.5 rounded-t bg-emerald-400"
                                        />
                                      </div>
                                      <span className="text-[9px] text-[#777] truncate w-full text-center">
                                        {p.projectName.slice(0, 8)}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Center: Semi-Circular Segmented Success Gauge */}
                            <div className="lg:col-span-3 flex flex-col items-center justify-center">
                              <svg viewBox="0 0 180 102" className="w-44 h-24 overflow-visible">
                                {Array.from({ length: gaugeTicks }).map((_, idx) => {
                                  const angle = Math.PI + (idx / (gaugeTicks - 1)) * Math.PI;
                                  const x1 = 90 + Math.cos(angle) * 62;
                                  const y1 = 90 + Math.sin(angle) * 62;
                                  const x2 = 90 + Math.cos(angle) * 76;
                                  const y2 = 90 + Math.sin(angle) * 76;
                                  const isActive = idx < activeTicks;
                                  return (
                                    <line
                                      key={idx}
                                      x1={x1}
                                      y1={y1}
                                      x2={x2}
                                      y2={y2}
                                      stroke={isActive ? '#10b981' : '#262634'}
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                    />
                                  );
                                })}
                                <text x="90" y="74" textAnchor="middle" fontSize="22" fontWeight="700" fill="#ffffff">
                                  {overallSuccessPct}%
                                </text>
                                <text x="90" y="92" textAnchor="middle" fontSize="10" fill="#777">
                                  Successful requests
                                </text>
                              </svg>
                            </div>

                            {/* Right: 2 Large Metric Callouts */}
                            <div className="lg:col-span-4 grid grid-cols-2 gap-4">
                              <div className="p-3.5 rounded-xl bg-[#0b0b10] border border-[#1d1d27]">
                                <div className="text-2xl font-bold text-white tabular-nums">{totalReq}</div>
                                <div className="text-[11px] text-[#777] mt-1">Requests tracked</div>
                              </div>
                              <div className="p-3.5 rounded-xl bg-[#0b0b10] border border-[#1d1d27]">
                                <div className="text-2xl font-bold text-amber-300 tabular-nums">
                                  {totalTokensAll >= 1_000_000
                                    ? `${(totalTokensAll / 1_000_000).toFixed(2)}M`
                                    : totalTokensAll >= 1_000
                                      ? `${(totalTokensAll / 1_000).toFixed(1)}K`
                                      : totalTokensAll}
                                </div>
                                <div className="text-[11px] text-[#777] mt-1">
                                  Tokens · ${totalCostAll.toFixed(4)}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Multi-Column Card Board */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {columns.map((col) => (
                              <div key={col.title} className="space-y-3">
                                <div className="flex items-center justify-between px-1">
                                  <span className="text-xs font-semibold text-white">{col.title}</span>
                                  <span className="px-2 py-0.5 rounded-md bg-[#161620] border border-[#262634] text-[10px] font-mono text-[#aaa]">
                                    {col.items.length}
                                  </span>
                                </div>

                                <div className="space-y-2.5">
                                  {col.items.length === 0 ? (
                                    <div className="p-4 rounded-xl border border-dashed border-[#22222e] text-[11px] text-[#555] text-center">
                                      No projects in this tier
                                    </div>
                                  ) : (
                                    col.items.map((p) => {
                                      const isHighlighted = selectedProjectCard === p.projKey;
                                      return (
                                        <div
                                          key={p.projKey}
                                          onClick={() =>
                                            setSelectedProjectCard((prev) => (prev === p.projKey ? null : p.projKey))
                                          }
                                          className={`p-4 rounded-xl border cursor-pointer transition-all ${
                                            isHighlighted
                                              ? 'bg-[#1a1c28] border-emerald-500/50 shadow-lg'
                                              : 'bg-[#111118] border-[#1f1f2b] hover:border-[#323244]'
                                          }`}
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="text-xs font-semibold text-white truncate">
                                              {p.projectName}
                                            </div>
                                            <span
                                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                                p.successRate >= 90
                                                  ? 'bg-emerald-500/15 text-emerald-300'
                                                  : p.successRate >= 70
                                                    ? 'bg-amber-500/15 text-amber-300'
                                                    : 'bg-rose-500/15 text-rose-300'
                                              }`}
                                            >
                                              {p.successRate}%
                                            </span>
                                          </div>
                                          <div className="text-[11px] text-[#888] mt-1 truncate">
                                            Top: <span className="text-[#ccc]">{p.topModel}</span>
                                          </div>
                                          <div className="mt-3 pt-2.5 border-t border-[#1c1c26] flex items-center justify-between text-[10px] font-mono text-[#777]">
                                            <span className="px-1.5 py-0.5 rounded bg-[#181822] text-[#ccc]">
                                              {p.avgLatency} ms
                                            </span>
                                            <span>{p.requests} req</span>
                                            <span className="text-amber-300">
                                              {p.totalTokens.toLocaleString()} tok
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* ── TAB 5: USAGES ─────────────────────────────────────────────── */}
          {activeTab === 'usages' && (() => {
            const totalSucc = tokenUsage.successCount || 0;
            const totalErr = tokenUsage.errorCount || 0;
            const totalReqs = totalSucc + totalErr;
            const successPct = totalReqs > 0 ? Math.round((totalSucc / totalReqs) * 100) : 100;
            const gaugeTicks = 36;
            const activeTicks = Math.round((successPct / 100) * gaugeTicks);

            const searchLower = usageSearch.trim().toLowerCase();
            const filteredLogs = tokenUsage.recentLogs.filter((l) => {
              const matchesStatus = logFilter === 'all' ? true : (l.status || 'success') === logFilter;
              const matchesSearch =
                !searchLower ||
                l.model.toLowerCase().includes(searchLower) ||
                l.provider.toLowerCase().includes(searchLower) ||
                (l.projectName || '').toLowerCase().includes(searchLower);
              return matchesStatus && matchesSearch;
            });

            const providerEntries = Object.entries(tokenUsage.byProvider)
              .filter(([prov]) => !searchLower || prov.toLowerCase().includes(searchLower))
              .sort((a, b) => (b[1].input + b[1].output) - (a[1].input + a[1].output));
            const maxProvTokens = Math.max(1, ...providerEntries.map(([, s]) => s.input + s.output));

            const recentPts = [...filteredLogs].slice(0, 10).reverse();
            const maxBarTokens = Math.max(1, ...recentPts.map((p) => Math.max(p.inputTokens, p.outputTokens)));

            const successLogs = filteredLogs.filter((l) => l.status !== 'error').slice(0, 8);
            const errorLogs = filteredLogs.filter((l) => l.status === 'error').slice(0, 8);

            return (
              <div className="w-full space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-white">Token Usages &amp; Logs</h2>
                  <p className="text-xs text-[#888] mt-0.5">
                    Input and output token graphs, provider breakdown, and success/error logs
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0a0a0f] border border-[#22222c] overflow-hidden">
                  {/* Top Toolbar */}
                  <div className="px-5 py-3.5 border-b border-[#1c1c24] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-1 min-w-[220px] max-w-md bg-[#111118] border border-[#242430] rounded-xl px-3 py-1.5">
                      <Search size={13} className="text-[#666] flex-shrink-0" />
                      <input
                        type="text"
                        value={usageSearch}
                        onChange={(e) => setUsageSearch(e.target.value)}
                        placeholder="Search provider, model, or project..."
                        className="w-full bg-transparent text-xs text-white placeholder-[#666] outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 bg-[#111118] p-1 rounded-xl border border-[#242430]">
                        {(['all', 'success', 'error'] as const).map((f) => (
                          <button
                            key={f}
                            onClick={() => setLogFilter(f)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium capitalize transition-colors ${
                              logFilter === f ? 'bg-white text-black' : 'text-[#888] hover:text-white'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-[#161622] border border-[#2a2a38] text-[11px] font-medium text-white">
                        {filteredLogs.length} Logs
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-6">
                    {/* Summary Analytics Strip */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center p-5 rounded-2xl bg-[#101017] border border-[#1e1e2a]">
                      {/* Left: Input vs Output Paired Bar Chart */}
                      <div className="lg:col-span-5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-white">Input vs Output Tokens</span>
                          <span className="text-[10px] text-[#777] font-mono">Last {recentPts.length} req</span>
                        </div>
                        {recentPts.length === 0 ? (
                          <div className="h-24 flex items-center justify-center text-xs text-[#666]">
                            No usage trend data yet.
                          </div>
                        ) : (
                          <div className="flex items-end gap-2.5 h-24 pt-2">
                            {recentPts.map((p, idx) => {
                              const inH = Math.max(6, Math.round((p.inputTokens / maxBarTokens) * 68));
                              const outH = Math.max(6, Math.round((p.outputTokens / maxBarTokens) * 68));
                              return (
                                <div key={p.id} className="flex-1 flex flex-col items-center gap-1.5 min-w-0" title={`${p.model} (${p.provider})`}>
                                  <div className="flex items-end gap-0.5 h-[70px]">
                                    <div style={{ height: `${inH}px` }} className="w-2 rounded-t bg-emerald-400/80" />
                                    <div style={{ height: `${outH}px` }} className={`w-2 rounded-t ${p.status === 'error' ? 'bg-rose-400' : 'bg-amber-400/85'}`} />
                                  </div>
                                  <span className="text-[9px] text-[#777] font-mono">#{idx + 1}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Center: Semi-Circular Segmented Reliability Gauge */}
                      <div className="lg:col-span-3 flex flex-col items-center justify-center">
                        <svg viewBox="0 0 180 102" className="w-44 h-24 overflow-visible">
                          {Array.from({ length: gaugeTicks }).map((_, idx) => {
                            const angle = Math.PI + (idx / (gaugeTicks - 1)) * Math.PI;
                            const x1 = 90 + Math.cos(angle) * 62;
                            const y1 = 90 + Math.sin(angle) * 62;
                            const x2 = 90 + Math.cos(angle) * 76;
                            const y2 = 90 + Math.sin(angle) * 76;
                            const isActive = idx < activeTicks;
                            return (
                              <line
                                key={idx}
                                x1={x1}
                                y1={y1}
                                x2={x2}
                                y2={y2}
                                stroke={isActive ? '#10b981' : '#262634'}
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                            );
                          })}
                          <text x="90" y="74" textAnchor="middle" fontSize="22" fontWeight="700" fill="#ffffff">
                            {successPct}%
                          </text>
                          <text x="90" y="92" textAnchor="middle" fontSize="10" fill="#777">
                            {totalSucc} ok / {totalErr} err
                          </text>
                        </svg>
                      </div>

                      {/* Right: 2 Large Token Callouts */}
                      <div className="lg:col-span-4 grid grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-xl bg-[#0b0b10] border border-[#1d1d27]">
                          <div className="text-xl font-bold text-emerald-400 tabular-nums">
                            {tokenUsage.totalInputTokens.toLocaleString()}
                          </div>
                          <div className="text-[11px] text-[#777] mt-1">Input Tokens</div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[#0b0b10] border border-[#1d1d27]">
                          <div className="text-xl font-bold text-amber-300 tabular-nums">
                            {tokenUsage.totalOutputTokens.toLocaleString()}
                          </div>
                          <div className="text-[11px] text-[#777] mt-1">Output Tokens</div>
                        </div>
                      </div>
                    </div>

                    {/* 3-Column Card Board: Providers | Succeeded Logs | Error Logs */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Column 1: Providers */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-white">By Provider</span>
                          <span className="px-2 py-0.5 rounded-md bg-[#161620] border border-[#262634] text-[10px] font-mono text-[#aaa]">
                            {providerEntries.length}
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {providerEntries.length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-[#22222e] text-[11px] text-[#555] text-center">
                              No provider usage yet
                            </div>
                          ) : (
                            providerEntries.map(([prov, stats]) => {
                              const inPct = Math.round((stats.input / maxProvTokens) * 100);
                              const outPct = Math.round((stats.output / maxProvTokens) * 100);
                              return (
                                <div key={prov} className="p-4 rounded-xl bg-[#111118] border border-[#1f1f2b] space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-white truncate">{prov}</span>
                                    <span className="text-[10px] font-mono text-[#888]">{stats.requests} req</span>
                                  </div>
                                  <div className="h-2 w-full bg-[#191924] rounded-full overflow-hidden flex">
                                    <div className="h-full bg-emerald-400" style={{ width: `${inPct}%` }} />
                                    <div className="h-full bg-amber-400" style={{ width: `${outPct}%` }} />
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] font-mono text-[#777]">
                                    <span className="text-emerald-400">In {stats.input.toLocaleString()}</span>
                                    <span className="text-amber-300">Out {stats.output.toLocaleString()}</span>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Column 2: Recent Succeeded */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-white">Succeeded Requests</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-300">
                            {successLogs.length}
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {successLogs.length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-[#22222e] text-[11px] text-[#555] text-center">
                              No succeeded requests matching filter
                            </div>
                          ) : (
                            successLogs.map((log) => (
                              <div key={log.id} className="p-3.5 rounded-xl bg-[#111118] border border-[#1f1f2b] space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-white truncate">{log.model}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-mono">OK</span>
                                </div>
                                <div className="text-[10px] text-[#777] truncate">
                                  {log.provider} · {new Date(log.timestamp).toLocaleTimeString()}
                                </div>
                                <div className="pt-2 border-t border-[#1c1c26] flex items-center justify-between text-[10px] font-mono">
                                  <span className="text-emerald-400">In: {log.inputTokens}</span>
                                  <span className="text-amber-300">Out: {log.outputTokens}</span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Column 3: Error Requests */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-white">Errors &amp; Failures</span>
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/25 text-[10px] font-mono text-rose-300">
                            {errorLogs.length}
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {errorLogs.length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-[#22222e] text-[11px] text-[#555] text-center">
                              No errors recorded
                            </div>
                          ) : (
                            errorLogs.map((log) => (
                              <div key={log.id} className="p-3.5 rounded-xl bg-[#151116] border border-rose-500/25 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-white truncate">{log.model}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[9px] font-mono">ERR</span>
                                </div>
                                <div className="text-[10px] text-[#888] truncate">
                                  {log.provider} · {new Date(log.timestamp).toLocaleTimeString()}
                                </div>
                                {log.errorMessage && (
                                  <div className="text-[10px] text-rose-300/90 line-clamp-2">
                                    {log.errorMessage}
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </main>
      </div>

      {/* Right-Side Sidebar for Creating a New Models List */}
      {showCreateListSidebar && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          onClick={() => setShowCreateListSidebar(false)}
        >
          <div
            className="absolute top-0 right-0 h-full w-full max-w-md bg-black border-l border-[#262632] shadow-2xl flex flex-col slide-in-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#222]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#16161f] border border-[#2c2c38] flex items-center justify-center">
                  <Bookmark size={14} className="text-violet-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">Create List</h3>
                  <p className="text-[11px] text-[#777]">Name your custom models list &amp; project</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateListSidebar(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#888] hover:text-white hover:bg-[#1a1a22] transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newListName.trim()) {
                  toast.error('List name is required');
                  return;
                }
                createModelList(newListName, newListProject || 'My Application');
                toast.success(`Created list "${newListName.trim()}" — now add models from Providers!`);
                setShowCreateListSidebar(false);
              }}
              className="flex-1 p-5 space-y-4 flex flex-col"
            >
              <div>
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  List Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="e.g. Design & Dev Stack"
                  className="w-full bg-[#121218] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-white/40"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#ccc] mb-1.5">
                  Project Name
                </label>
                <input
                  type="text"
                  value={newListProject}
                  onChange={(e) => setNewListProject(e.target.value)}
                  placeholder="e.g. POPOI E-Commerce"
                  className="w-full bg-[#121218] border border-[#2a2a36] rounded-lg px-3 py-2 text-xs text-white placeholder-[#555] outline-none focus:border-white/40"
                />
              </div>

              <div className="flex-1" />

              <div className="flex items-center gap-2 pt-4 border-t border-[#222]">
                <button
                  type="button"
                  onClick={() => setShowCreateListSidebar(false)}
                  className="flex-1 py-2.5 rounded-lg text-xs font-medium bg-[#14141c] border border-[#2a2a36] text-[#ccc] hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Plus size={13} />
                  <span>Create List</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

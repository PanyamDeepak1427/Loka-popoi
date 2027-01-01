'use client';
import { useState, useRef, useEffect, KeyboardEvent, useMemo } from 'react';
import { useStore } from '@/store/useStore';
import { Send, Plus, Mic, Sparkles, ChevronDown, ChevronUp, ChevronRight, ChevronLeft, RefreshCw, Wand2, Paperclip, FileText, FilePlus, Link2, Figma, X as CloseIcon, Image as ImageIcon, Globe, Info, Bot, Trash2, ArrowLeftRight, FileCode, History, Copy, Check, Square } from 'lucide-react';
import toast from 'react-hot-toast';
import { FREE_PROVIDERS as PROVIDERS, PAID_PROVIDERS } from '@/lib/providers';
import { classifyEngineeringTask, recommendModelForTask } from '@/lib/modelIntelligence';
import {
  buildExecutionResult,
  classifyDesignOperation,
  verifyDesignModification,
} from '@/services/execution/engine';

interface BottomPromptProps {
  isCodeMode?: boolean;
  dockSide?: 'left' | 'right';
}

const QUICK_PROMPTS = [
  { label: 'Fintech App', prompt: 'Build a fintech dashboard with login, accounts overview, transactions, analytics, and settings' },
  { label: 'E-Commerce', prompt: 'E-commerce store with product catalog, product detail, shopping cart, checkout, and order tracking' },
  { label: 'SaaS CRM', prompt: 'CRM SaaS platform with auth, contacts management, deals pipeline, reports, and team settings' },
  { label: 'AI Platform', prompt: 'AI model training platform with login, dashboard, fine-tuning studio, experiment tracking, and model hub' },
  { label: 'Social App', prompt: 'Social media app with feed, profile, notifications, messages, and explore' },
  { label: 'Healthcare', prompt: 'Healthcare portal with patient login, dashboard, appointments, medical records, and telemedicine' },
];

const TECH_OPTIONS = ['Next.js', 'React', 'Vue.js', 'Nuxt.js', 'SvelteKit', 'Node.js', 'Express.js', 'Remix', 'Python (FastAPI)', 'Python (Flask)', 'Python (Django)'];

const MODELS = [
  { name: 'Nemotron 3 Ultra 550B', hasFastBadge: false },
  { name: 'OpenRouter: GLM 5.3 (Free)', hasFastBadge: false },
  { name: 'OpenRouter: Muse Ember 1.1 (Free)', hasFastBadge: true },
  { name: 'OpenRouter: Nemotron 3 Ultra (Free)', hasFastBadge: false },
  { name: 'OpenRouter: Nemotron 3.5 Super VL (Free)', hasFastBadge: false },
  { name: 'OpenRouter: Decider V1.3 (Free)', hasFastBadge: true },
  { name: 'Gemini 4 Hydrogen', hasFastBadge: false },
  { name: 'Gemini 3 Flash Preview', hasFastBadge: true },
  { name: 'Gemini 3.5 Flash Lite', hasFastBadge: true },
  { name: 'Gemini 3.1 Flash Lite', hasFastBadge: true },
];

// Keywords that signal the user wants to modify the existing product
const MODIFY_KEYWORDS = [
  'change', 'update', 'modify', 'edit', 'fix', 'improve', 'adjust', 'revise',
  'add', 'remove', 'delete', 'replace', 'rename',
  'make it', 'make the', 'convert', 'switch',
  'darker', 'lighter', 'bigger', 'smaller', 'wider', 'narrower',
  'color', 'colour', 'font', 'style', 'layout', 'theme', 'design',
  'button', 'header', 'footer', 'navbar', 'sidebar', 'icon', 'dropdown', 'menu', 'submenu',
  'navigation', 'animation', 'interaction', 'responsive', 'illustration', 'section',
  'instead', 'also', 'additionally', 'plus',
  'rebuild', 'redo', 'regenerate', 'refresh',
  'apply', 'use', 'set', 'turn', 'enable', 'disable',
  'need', 'want', 'should', 'must', 'please',
  'create', 'build', 'generate', 'make', 'new', 'page', 'screen'
];

function detectModifyIntent(prompt: string, hasScreens: boolean): boolean {
  if (!hasScreens) return false;
  const p = prompt.toLowerCase();
  return MODIFY_KEYWORDS.some(kw => new RegExp(`\\b${kw}\\b`, 'i').test(p));
}

function getWebsiteCheckpoint(url: string, prompt: string): { jobId: string; storageKey: string } {
  const fingerprint = `${url.trim()}\n${prompt.trim()}`;
  let hash = 2166136261;
  for (let i = 0; i < fingerprint.length; i++) hash = Math.imul(hash ^ fingerprint.charCodeAt(i), 16777619);
  const storageKey = `popoi-website-checkpoint-${(hash >>> 0).toString(36)}`;
  try {
    let jobId = localStorage.getItem(storageKey) || '';
    if (!jobId) {
      jobId = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(storageKey, jobId);
    }
    return { jobId, storageKey };
  } catch {
    return { jobId: `${Date.now()}_${Math.random().toString(36).slice(2)}`, storageKey };
  }
}

function isConversationalPrompt(prompt: string, hasFiles: boolean, hasUrl: boolean): boolean {
  if (hasFiles || hasUrl) return false;
  const p = prompt.trim().toLowerCase();
  if (!p) return false;

  const greetingOrChatRegex = /^(hi+|hello+|hey+|hlo|hola|yo|sup|good\s*(morning|afternoon|evening|night)|how\s+are\s+you|how's\s+it\s+going|what'?s\s+up|who\s+are\s+you|what\s+can\s+you\s+do|thanks|thank\s+you|ok|okay|cool|nice|great|bye|goodbye|help)\b[!.?,\s]*$/i;
  if (greetingOrChatRegex.test(p)) return true;

  // If the user explicitly asks to change/build/fix/add/remove/convert something, ALWAYS execute the build/modify pipeline
  const hasExplicitAction = /\b(build|create|generate|make\s+(?:it|the|them|a|an)|design|clone|copy|replicate|rebuild|regenerate|redesign|add|remove|delete|replace|rename|change|update|modify|edit|fix|improve|convert|switch|apply)\b/i.test(p);
  const isPureExplainQuestion = /^(?:bro\s+|hey\s+|hi\s+)?(?:can\s+you\s+explain|explain|tell\s+me\s+why|what\s+is|who\s+are\s+you|how\s+does)\b/i.test(p);
  const reportsUiDefect =
    /\b(missing|broken|incomplete|not\s+working|doesn'?t\s+work|does\s+not\s+work|looks\s+wrong|didn'?t\s+come\s+well)\b/i.test(p) &&
    /\b(navbar|navigation|dropdown|menu|submenu|animation|interaction|responsive|illustration|image|section|footer|header|button|screen|page)\b/i.test(p);

  if ((hasExplicitAction || reportsUiDefect) && !isPureExplainQuestion) {
    return false;
  }

  // Pure questions / feedback without an actionable change request are answered conversationally
  const isQuestionOrFeedback =
    /\?$/.test(p) ||
    /^(?:bro\s+|hey\s+|hi\s+)?(?:why|what|how|who|when|where|which|did\s+you|didn'?t\s+you|can\s+you\s+explain|tell\s+me|explain)\b/i.test(p) ||
    /\b(why\s+did\s+you|why\s+are\s+you|why\s+is\s+it|what\s+happened)\b/i.test(p);

  if (isQuestionOrFeedback) {
    return true;
  }

  const buildOrEditRegex = /\b(build|create|generate|make|design|clone|copy|replicate|rebuild|regenerate|add|remove|delete|replace|change|update|modify|edit|fix|improve|app|website|web\s*app|dashboard|landing\s*page|screen|page|form|login|signup|navbar|navigation|dropdown|menu|submenu|animation|interaction|responsive|illustration|section|footer|header|sidebar|button|component)\b/i;
  if (buildOrEditRegex.test(p)) return false;

  // Non-actionable feedback / observations (e.g. "bro there is no content and images nothing") -> conversational reply
  return true;
}

function resolveModelForRequirement(params: {
  prompt: string;
  isCode: boolean;
  isChatOnly: boolean;
  myModels: { provider: string; modelName: string; assignedWork: string }[];
  connectedProviders: string[];
  fallbackModel: string;
}): { modelName: string; provider?: string; workRole: string } {
  const { prompt, isCode, isChatOnly, myModels, connectedProviders, fallbackModel } = params;
  const p = prompt.toLowerCase();

  let workRole = isCode ? 'Development' : isChatOnly ? 'Chat & Planning' : 'Design';
  if (/\b(research|investigate|benchmark|competitor|market\s*analysis)\b/i.test(p)) {
    workRole = 'Research';
  } else if (/\b(test|qa|bug|security|seo|regression|playwright|audit)\b/i.test(p)) {
    workRole = 'Testing';
  } else if (/\b(review|refactor|optimize|inspect|lint|quality)\b/i.test(p)) {
    workRole = 'Code Review';
  } else if (/\b(deploy|host|vercel|docker|ci\/cd|production)\b/i.test(p)) {
    workRole = 'Deployment';
  } else if (isCode || /\b(develop|development|code|api|backend|database|auth|logic|function|typescript|react|next\.?js|store|state)\b/i.test(p)) {
    workRole = 'Development';
  } else if (/\b(design|ui|ux|layout|color|theme|style|page|screen|landing|prototype|figma)\b/i.test(p)) {
    workRole = 'Design';
  } else if (isChatOnly) {
    workRole = 'Chat & Planning';
  }

  const isImageOnlyModel = (m: { modelName: string; assignedWork: string }) =>
    m.assignedWork.toLowerCase() === 'image generation' ||
    /\b(nano\s*banana|imagen)\b/i.test(m.modelName);

  const connectedSet = new Set(connectedProviders);
  const allTextModels = myModels.filter((m) => !isImageOnlyModel(m));
  const connectedTextModels =
    connectedSet.size > 0
      ? allTextModels.filter((m) => connectedSet.has(m.provider))
      : [];
  const textModels = connectedTextModels.length > 0 ? connectedTextModels : allTextModels;
  const exactMatch =
    textModels.find((m) => m.assignedWork.toLowerCase() === workRole.toLowerCase()) ||
    textModels.find((m) => m.assignedWork.toLowerCase() === 'for all');
  if (exactMatch) {
    return { modelName: exactMatch.modelName, provider: exactMatch.provider, workRole };
  }
  if (textModels.length > 0) {
    return { modelName: textModels[0].modelName, provider: textModels[0].provider, workRole };
  }
  return { modelName: fallbackModel, workRole };
}

export default function BottomPrompt({ isCodeMode: propCodeMode, dockSide }: BottomPromptProps = {}) {
  const {
    generating, screens, techStack, setTechStack,
    setGenerating, setGenerationProgress, generationProgress,
    applyGeneration, addScreen, setActiveModal, setPendingPrdFile, setActivePanel, targetPlatform,
    designMode, setDesignMode, abortGeneration,
    selectedModel, setSelectedModel,
    autoModelRouting, setAutoModelRouting,
    routingStatus, routingHistory, recordRoutingExecution,
    connectedProviders, providerKeys, providerCredentialRefs, providerModels, myModels, savedModelLists, selectModelList, setProviderConnection,
    codeMode: storeCodeMode,
    projectName, activeProjectId,
    websiteBlueprint,
    chatMessages, chatSessions, addChatMessage, clearChat, restoreChatSession, deleteChatSession,
    lastModelSwitch, switchModelWithContext,
    setProviderSettingsMode,
    theme,
  } = useStore();

  const isCode = propCodeMode !== undefined ? propCodeMode : storeCodeMode;
  const isSidebar = isCode || Boolean(dockSide);
  const isLeftDocked = dockSide === 'left';
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isPromptHidden, setIsPromptHidden] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [genStageIdx, setGenStageIdx] = useState(0);
  const [showChatHistory, setShowChatHistory] = useState(false);
  const [showProviderDropdown, setShowProviderDropdown] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<string>('Providers');
  const [pendingAuthProvider, setPendingAuthProvider] = useState<string | null>(null);
  const [providerApiKeyInput, setProviderApiKeyInput] = useState('');
  const [connectingProvider, setConnectingProvider] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  const activeSavedList = useMemo(
    () => savedModelLists.find((l) => l.listName === selectedProvider),
    [savedModelLists, selectedProvider]
  );

  const displayedProviderName = useMemo(() => {
    if (selectedProvider !== 'Providers') return selectedProvider;
    const ownerFromLoaded = Object.entries(providerModels).find(([, list]) =>
      list.some((m) => m.name === selectedModel || m.id === selectedModel)
    )?.[0];
    if (ownerFromLoaded) return ownerFromLoaded;
    const ownerFromMyList = myModels.find((m) => m.modelName === selectedModel)?.provider;
    if (ownerFromMyList) return ownerFromMyList;
    if (connectedProviders.length > 0) return connectedProviders[0];
    return 'Providers';
  }, [selectedProvider, providerModels, myModels, selectedModel, connectedProviders]);

  const isFreeProviderName = (provName?: string) =>
    Boolean(provName && PROVIDERS.some((p) => p.name === provName));

  const dynamicProviderModels = useMemo(() => {
    if (selectedProvider === 'My List' || activeSavedList) {
      const listModels = activeSavedList ? activeSavedList.models : myModels;
      return listModels.map((m) => ({
        name: m.modelName,
        id: m.modelId,
        provider: m.provider,
        badge: m.assignedWork,
        hasFastBadge: false,
        isFree:
          m.modelId.endsWith(':free') ||
          m.modelId === 'openrouter/free' ||
          /\bfree\b/i.test(m.modelName) ||
          isFreeProviderName(m.provider),
      }));
    }
    const targetProv = selectedProvider !== 'Providers' ? selectedProvider : displayedProviderName;
    if (targetProv !== 'Providers' && providerModels[targetProv]?.length) {
      return providerModels[targetProv].map((m) => ({
        name: m.name,
        id: m.id,
        provider: targetProv,
        badge: undefined as string | undefined,
        hasFastBadge: m.id.includes('flash') || m.id.includes('lightning'),
        isFree:
          m.id.endsWith(':free') ||
          m.id === 'openrouter/free' ||
          /\bfree\b/i.test(m.name) ||
          isFreeProviderName(targetProv),
      }));
    }
    const extra = Object.entries(providerModels).flatMap(([provName, list]) =>
      (list || []).map((m) => ({
        name: m.name,
        id: m.id,
        provider: provName,
        badge: undefined as string | undefined,
        hasFastBadge: m.id.includes('flash') || m.id.includes('lightning'),
        isFree:
          m.id.endsWith(':free') ||
          m.id === 'openrouter/free' ||
          /\bfree\b/i.test(m.name) ||
          isFreeProviderName(provName),
      }))
    );
    return extra;
  }, [selectedProvider, displayedProviderName, providerModels, myModels, activeSavedList]);

  const handleConnectProviderKey = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pendingAuthProvider || !providerApiKeyInput.trim() || connectingProvider) return;
    setConnectingProvider(true);
    try {
      const res = await fetch('/api/providers/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: pendingAuthProvider, apiKey: providerApiKeyInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to verify API key');
      }
      setProviderConnection(pendingAuthProvider, providerApiKeyInput.trim(), data.models);
      setSelectedProvider(pendingAuthProvider);
      if (data.models?.[0]?.name) {
        setSelectedModel(data.models[0].name);
      }
      toast.success(`${pendingAuthProvider} connected! Loaded ${data.models.length} models.`);
      setPendingAuthProvider(null);
      setProviderApiKeyInput('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid API key');
    } finally {
      setConnectingProvider(false);
    }
  };

  useEffect(() => {
    const allKnown = [
      ...Object.values(providerModels).flat().map((m) => m.name),
      ...myModels.map((m) => m.modelName),
    ];
    if (allKnown.length > 0 && !allKnown.includes(selectedModel)) {
      setSelectedModel(allKnown[0]);
    }
  }, [selectedModel, providerModels, myModels, setSelectedModel]);

  useEffect(() => {
    if (!generating) {
      setGenStageIdx(0);
      return;
    }
    setGenStageIdx(0);
    const t1 = setTimeout(() => setGenStageIdx(1), 1800);
    const t2 = setTimeout(() => setGenStageIdx(2), 4500);
    const t3 = setTimeout(() => setGenStageIdx(3), 8500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [generating]);

  useEffect(() => {
    if (isSidebar) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, isSidebar, generating]);

  // Resizable panel width state and drag handling for code mode
  const [panelWidth, setPanelWidth] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('code-prompt-width');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 280 && parsed <= 900) return parsed;
      }
    }
    return 400; // default 400px
  });

  const [isResizing, setIsResizing] = useState(false);

  const startResizing = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
  };

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = asideRef.current?.getBoundingClientRect();
      const newWidth = isLeftDocked && rect
        ? e.clientX - rect.left
        : window.innerWidth - e.clientX;
      const minW = 280;
      const maxW = Math.min(850, Math.floor(window.innerWidth * 0.7));
      if (newWidth >= minW && newWidth <= maxW) {
        setPanelWidth(newWidth);
        localStorage.setItem('code-prompt-width', String(newWidth));
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, isLeftDocked]);

  const togglePanelSize = () => {
    setPanelWidth((prev) => {
      let nextW = 420;
      if (prev < 380) {
        nextW = 420;
      } else if (prev < 540) {
        nextW = 600;
      } else {
        nextW = 320;
      }
      localStorage.setItem('code-prompt-width', String(nextW));
      return nextW;
    });
  };

  const abortControllerRef = useRef<AbortController | null>(null);

  const [prompt, setPrompt] = useState('');
  const liveRecommendation = useMemo(() => {
    const task = classifyEngineeringTask(prompt || '', isCode, false);
    return recommendModelForTask({
      task,
      providerModels,
      connectedProviders,
    });
  }, [prompt, isCode, providerModels, connectedProviders]);
  const [showTech, setShowTech] = useState(false);
  const [showDesignMode, setShowDesignMode] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<{ id: string; file: File; preview: string; type: string }[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [quotaPopup, setQuotaPopup] = useState<{ message: string; model: string; provider: string } | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-grow prompt textarea up to 220px when typing, and collapse back to normal size while generating
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    if (generating) {
      el.style.height = '44px';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [prompt, generating]);

  // Speech Recognition hook and states
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Speech recognition is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
      toast.success('Listening in English...');
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setPrompt(prev => prev ? `${prev} ${transcript}` : transcript);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
      if (event.error === 'not-allowed') {
        toast.error('Microphone permission denied.');
      } else {
        toast.error(`Speech error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  const handleMicClick = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  // Real-time intent detection
  const hasScreens = screens.length > 0;
  const isModify = useMemo(() => detectModifyIntent(prompt, hasScreens), [prompt, hasScreens]);
  const detectedUrl = useMemo(() => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const match = prompt.match(urlRegex);
    return match ? match[0] : null;
  }, [prompt]);

  const handleFiles = (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    const prdExtRegex = /\.(pdf|docx?|txt|md)$/i;
    const prdFile = fileArr.find((f) => prdExtRegex.test(f.name));
    if (prdFile) {
      setPendingPrdFile(prdFile);
      setActiveModal('prd');
    }
    const remainingFiles = prdFile ? fileArr.filter((f) => f !== prdFile) : fileArr;
    if (remainingFiles.length === 0) return;

    const newFiles = remainingFiles.map(file => {
      const id = Math.random().toString(36).substring(7);
      let preview = '';
      if (file.type.startsWith('image/')) {
        preview = URL.createObjectURL(file);
      }
      return { id, file, preview, type: file.type };
    });
    setUploadedFiles(prev => [...prev, ...newFiles]);
  };

  const removeFile = (id: string) => {
    setUploadedFiles(prev => {
      const filtered = prev.filter(f => f.id !== id);
      const removed = prev.find(f => f.id === id);
      if (removed?.preview) URL.revokeObjectURL(removed.preview);
      return filtered;
    });
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file') {
        const file = items[i].getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      handleFiles(files);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || generating) return;

    const currentPrompt = prompt;
    const isChatOnly = isConversationalPrompt(currentPrompt, uploadedFiles.length > 0, Boolean(detectedUrl));
    const mode = isModify ? 'rebuild' : 'generate';

    const requestStartedAt = Date.now();
    const detectedTask = classifyEngineeringTask(currentPrompt, isCode, isChatOnly);
    const routed = autoModelRouting
      ? (() => {
          const fromList = resolveModelForRequirement({
            prompt: currentPrompt,
            isCode,
            isChatOnly,
            myModels,
            connectedProviders,
            fallbackModel: '',
          });
          if (fromList.modelName) return fromList;
          const smart = recommendModelForTask({
            task: detectedTask,
            providerModels,
            connectedProviders,
          });
          return {
            modelName: smart.recommended.modelName,
            provider: smart.recommended.provider,
            workRole: smart.task,
          };
        })()
      : { modelName: selectedModel, provider: undefined, workRole: detectedTask };
    const effectiveModel = routed.modelName || selectedModel;
    if (autoModelRouting && effectiveModel !== selectedModel) {
      switchModelWithContext(effectiveModel, `Auto-routed for ${routed.workRole || detectedTask}`);
    }
    const matchedProviderFromCatalog = Object.entries(providerModels).find(([, list]) =>
      list.some(
        (m) =>
          m.name.toLowerCase() === effectiveModel.toLowerCase() ||
          m.id.toLowerCase() === effectiveModel.toLowerCase()
      )
    )?.[0];
    const effectiveProvider =
      routed.provider ||
      (selectedProvider !== 'Providers' && selectedProvider !== 'My List'
        ? selectedProvider
        : matchedProviderFromCatalog ||
          (displayedProviderName !== 'Providers' && displayedProviderName !== 'My List'
            ? displayedProviderName
            : effectiveModel.toLowerCase().includes('openrouter')
              ? 'OpenRouter'
              : effectiveModel.toLowerCase().includes('nemotron')
                ? 'NVIDIA NIM'
                : 'Google AI Studio'));

    const smartAuthorizedCandidates = autoModelRouting
      ? (() => {
          const list: {
            providerId: string;
            modelId: string;
            accessMode: 'byok' | 'managed';
            credentialRef?: string;
            apiKey?: string;
          }[] = [];
          const seen = new Set<string>();
          const pushCand = (provName: string, rawModelId: string) => {
            const cleanId =
              provName === 'OpenRouter' ? rawModelId.replace(/^openrouter:/i, '') : rawModelId;
            const k = `${provName}:${cleanId}`;
            if (!cleanId || seen.has(k)) return;
            const key = providerKeys[provName] || '';
            const credRef = providerCredentialRefs[provName]?.credentialRef;
            if (!key && !credRef && !connectedProviders.includes(provName)) return;
            seen.add(k);
            list.push({
              providerId: provName,
              modelId: cleanId,
              accessMode: key || credRef ? 'byok' : 'managed',
              credentialRef: credRef,
              apiKey: key || undefined,
            });
          };
          const activeModels = providerModels[effectiveProvider]?.length
            ? providerModels[effectiveProvider]
            : [];
          for (const m of activeModels.slice(0, 12)) {
            pushCand(effectiveProvider, m.id || m.name);
          }
          for (const cp of connectedProviders) {
            const cpModels = providerModels[cp]?.length ? providerModels[cp] : [];
            for (const m of cpModels.slice(0, 5)) {
              pushCand(cp, m.id || m.name);
            }
          }
          return list.length > 0 ? list : undefined;
        })()
      : undefined;

    const backupCount = Math.max(
      0,
      (smartAuthorizedCandidates ? smartAuthorizedCandidates.length : (providerModels[effectiveProvider]?.length || 1)) - 1
    );
    recordRoutingExecution({
      taskType: routed.workRole || detectedTask,
      selectedModel: effectiveModel,
      actualModelUsed: effectiveModel,
      provider: effectiveProvider,
      selectionReason: autoModelRouting
        ? `Auto-selected model for ${routed.workRole || detectedTask}`
        : `Manual selection: ${effectiveModel}`,
      backupCount: autoModelRouting ? backupCount : 0,
      fallbackUsed: false,
      fallbackActivity: autoModelRouting ? `${backupCount} backup(s) ready` : 'Manual mode (failover off)',
      healthStatus: 'healthy',
      statusMessage: autoModelRouting
        ? `Auto-selected model: ${effectiveModel}`
        : `Manual mode: ${effectiveModel}`,
    });

    if (!isChatOnly) {
      setGenerating(true);
      setGenerationProgress('Analyzing');
    }

    const userChatMsg = {
      id: Date.now().toString(),
      role: 'user' as const,
      content: currentPrompt,
      timestamp: new Date().toISOString()
    };
    const pendingUploads = [...uploadedFiles];
    addChatMessage(userChatMsg);
    setPrompt('');
    setUploadedFiles([]);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const onAbort = () => {
      abortController.abort();
    };
    window.addEventListener('generation:abort', onAbort);

    const toastMsg = isChatOnly
      ? `${effectiveModel} is replying…`
      : autoModelRouting && routed.workRole
        ? `Using ${effectiveModel} for ${routed.workRole}…`
        : mode === 'rebuild'
          ? 'Applying your changes and rebuilding…'
          : 'AI is generating your screens…';
    const loadingToast = toast.loading(toastMsg);

    const buildStages = ['Analyzing', 'Planning', 'Direction', 'Designing', 'Development', 'Implementing'];
    let stageIdx = 0;
    const stageTimer = !isChatOnly
      ? setInterval(() => {
          stageIdx = Math.min(stageIdx + 1, buildStages.length - 1);
          setGenerationProgress(buildStages[stageIdx]);
        }, 2800)
      : null;

    try {
      if (isChatOnly || isCode) {
        if (!isSidebar) setActivePanel('chat');
        const currentEditorCtx = isCode ? useStore.getState().codeEditorContext : null;
        const operationId = `op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const isCodeAction =
          isCode &&
          !isConversationalPrompt(currentPrompt, pendingUploads.length > 0, Boolean(detectedUrl));
        if (isCodeAction && !useStore.getState().recordExecutedOperation(operationId)) {
          return;
        }

        const chatRes = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [...chatMessages, userChatMsg].map((m) => ({ role: m.role, content: m.content })),
            screens,
            projectName,
            techStack,
            selectedModel: effectiveModel,
            enabledPlugins: useStore.getState().enabledPlugins,
            autoRoute: autoModelRouting,
            authorizedCandidates: smartAuthorizedCandidates,
            selectedProvider: effectiveProvider,
            selectedModelId: dynamicProviderModels.find((m) => m.name === effectiveModel)?.id,
            providerApiKey: providerKeys[effectiveProvider] || '',
            credentialRef: providerCredentialRefs[effectiveProvider]?.credentialRef,
            ...(currentEditorCtx ? { codeEditorContext: currentEditorCtx } : {}),
            ...(isCodeAction ? { isCodeAction: true, operationId } : {}),
          }),
          signal: abortController.signal,
        });
        const chatData = await chatRes.json();
        if (!chatRes.ok || chatData.error) {
          throw new Error(chatData.error || 'Chat failed');
        }
        if (chatData.executionResult) {
          useStore.getState().setLastExecutionResult(chatData.executionResult);
          if (chatData.executionResult.state === 'FAILED') {
            toast.dismiss(loadingToast);
            toast.error(chatData.executionResult.errorDetails || 'Code modification failed verification.');
            addChatMessage({
              id: (Date.now() + 1).toString(),
              role: 'assistant',
              content: chatData.message,
              timestamp: new Date().toISOString(),
            });
            return;
          }
        }
        if (chatData.proposedEdit?.content) {
          const targetFilePath =
            chatData.proposedEdit.filePath || currentEditorCtx?.activeFilePath || 'frontend/src/app/page.tsx';
          const originalContent =
            currentEditorCtx && targetFilePath === currentEditorCtx.activeFilePath
              ? currentEditorCtx.fileContent
              : useStore.getState().customProjectFiles[targetFilePath] ?? '';
          useStore.getState().setPendingCodeDiff({
            id: operationId,
            filePath: targetFilePath,
            originalContent,
            proposedContent: chatData.proposedEdit.content,
            summary: chatData.proposedEdit.summary || 'Proposed code changes',
          });
        }
        toast.dismiss(loadingToast);
        useStore.getState().recordTokenUsage({
          provider: effectiveProvider,
          model: effectiveModel,
          inputTokens: Math.max(1, Math.ceil(currentPrompt.length / 4)),
          outputTokens: Math.max(1, Math.ceil((chatData.message || '').length / 4)),
          projectId: activeProjectId || projectName,
          projectName,
          taskType: routed.workRole || detectedTask,
          latencyMs: Date.now() - requestStartedAt,
        });
        addChatMessage({
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: chatData.message,
          timestamp: new Date().toISOString(),
        });
        setPrompt('');
        return;
      }

      // Convert files to base64 for API and upload images so persistent URLs are available for backgrounds
      const uploadedImageUrls: string[] = [];
      const filePromises = pendingUploads.map(async (uf) => {
        if (uf.file.type.startsWith('image/')) {
          const buildStages = ['Analyzing', 'Planning', 'Direction', 'Designing', 'Development', 'Implementing'];
    let stageIdx = 0;
    const stageTimer = !isChatOnly
      ? setInterval(() => {
          stageIdx = Math.min(stageIdx + 1, buildStages.length - 1);
          setGenerationProgress(buildStages[stageIdx]);
        }, 2800)
      : null;

    try {
            const fd = new FormData();
            fd.append('file', uf.file);
            const upRes = await fetch('/api/upload', { method: 'POST', body: fd });
            if (upRes.ok) {
              const upData = await upRes.json();
              if (upData.url) uploadedImageUrls.push(upData.url);
            }
          } catch { /* ignore upload error, base64 still sent */ }
        }
        return new Promise<{ name: string; type: string; data: string }>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            resolve({
              name: uf.file.name,
              type: uf.file.type,
              data: reader.result as string
            });
          };
          reader.readAsDataURL(uf.file);
        });
      });

      const processedFiles = await Promise.all(filePromises);

      const isWebsiteClonePrompt =
        Boolean(detectedUrl) &&
        !detectedUrl!.includes('figma.com') &&
        !isModify &&
        processedFiles.length === 0 &&
        /\b(clone|copy|replicate|recreate|mirror|end\s*to\s*end|all\s*pages|full\s*site|website)\b/i.test(currentPrompt);

      const designOperationId = `op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const websiteCheckpoint = isWebsiteClonePrompt
        ? getWebsiteCheckpoint(detectedUrl || '', currentPrompt)
        : null;
      const designOp = classifyDesignOperation(currentPrompt);
      const beforeScreensSnapshot = screens.map((s) => ({ ...s }));
      const beforeConnectionsSnapshot = [...(useStore.getState().connections || [])];

      if (!useStore.getState().recordExecutedOperation(designOperationId)) {
        toast.dismiss(loadingToast);
        return;
      }

      const res = isWebsiteClonePrompt
        ? await fetch('/api/fetch-website', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: detectedUrl,
              jobId: websiteCheckpoint?.jobId,
              description: currentPrompt,
              techStack,
              selectedModel: effectiveModel,
              selectedProvider: effectiveProvider,
              selectedModelId: dynamicProviderModels.find((m) => m.name === effectiveModel)?.id,
              providerApiKey: providerKeys[effectiveProvider] || '',
              credentialRef: providerCredentialRefs[effectiveProvider]?.credentialRef,
              autoRoute: autoModelRouting,
              authorizedCandidates: smartAuthorizedCandidates,
              targetPlatform,
            }),
            signal: abortController.signal,
          })
        : await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentPrompt,
          techStack,
          theme,
          appTheme: (useStore.getState().prdMemory as { designSystem?: { themeMode?: string } } | null)?.designSystem?.themeMode,
          targetPlatform,
          designMode,
          isModify: isModify,
          designOperation: designOp,
          operationId: designOperationId,
          contextUrl: detectedUrl,
          files: processedFiles,
          uploadedImageUrls,
          selectedModel: effectiveModel,
          enabledPlugins: useStore.getState().enabledPlugins,
          selectedProvider: effectiveProvider,
          selectedModelId: dynamicProviderModels.find((m) => m.name === effectiveModel)?.id,
          providerApiKey: providerKeys[effectiveProvider] || '',
          credentialRef: providerCredentialRefs[effectiveProvider]?.credentialRef,
          autoRoute: autoModelRouting,
          authorizedCandidates: smartAuthorizedCandidates,
          usePerplexityResearch: myModels.some(
            (m) => m.id === 'default-perplexity-web-app' || m.modelName.toLowerCase().includes('perplexity')
          ),
          openRouterApiKey: providerKeys['OpenRouter'] || '',
          imageModelId:
            myModels.find(
              (m) =>
                m.assignedWork.toLowerCase() === 'image generation' ||
                /\b(nano\s*banana|imagen)\b/i.test(m.modelName)
            )?.modelId || '',
          googleApiKey: providerKeys['Google AI Studio'] || '',
          existingScreens: screens.map(s => ({
            id: s.id,
            name: s.name,
            description: s.description,
            tech: s.tech,
            color: s.color,
            connectsTo: s.connectsTo,
            html: s.html,
            viewportWidth: s.viewportWidth,
            viewportHeight: s.viewportHeight,
          })),
          websiteBlueprint,
        }),
        signal: abortController.signal,
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        throw new Error(errPayload?.error || `Request failed (${res.status})`);
      }
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      if (websiteCheckpoint) {
        try { localStorage.removeItem(websiteCheckpoint.storageKey); } catch { /* clone is complete */ }
      }

      applyGeneration(data.screens, data.connections, data.projectName, data.description);
      const outputChars = (data.screens || []).reduce((acc: number, sc: { html?: string }) => acc + (sc.html?.length || 0), 0);
      useStore.getState().recordTokenUsage({
        provider: effectiveProvider,
        model: effectiveModel,
        inputTokens: Math.max(1, Math.ceil(currentPrompt.length / 4)),
        outputTokens: Math.max(1, Math.ceil(outputChars / 4)),
        projectId: activeProjectId || projectName,
        projectName,
        taskType: routed.workRole || detectedTask,
        latencyMs: Date.now() - requestStartedAt,
      });

      if (data.wasRebuild) {
        const verification = verifyDesignModification({
          beforeScreens: beforeScreensSnapshot,
          afterScreens: useStore.getState().screens,
          prompt: currentPrompt,
        });
        const touchedIds = [...verification.changedScreenIds, ...verification.addedScreenIds];

        if (!verification.verified && !verification.partial) {
          applyGeneration(beforeScreensSnapshot, beforeConnectionsSnapshot);
          useStore.getState().setLastExecutionResult(
            buildExecutionResult({
              operationId: designOperationId,
              mode: 'design',
              operationType: designOp,
              requestedAction: currentPrompt,
              target: 'canvas',
              state: 'FAILED',
              actualModifications: [],
              verificationStatus: 'failed',
              persistenceVerified: true,
              syncStatus: 'skipped',
              errorDetails: verification.details,
            })
          );
          toast.error('No canvas changes were applied. Previous state preserved.', { id: loadingToast });
          addChatMessage({
            id: (Date.now() + 1).toString(),
            role: 'assistant',
            content: `I could not verify any actual changes on the canvas (${verification.details}). Your previous screens were preserved.`,
            timestamp: new Date().toISOString(),
          });
          return;
        }

        const execState = verification.partial ? 'PARTIAL' : 'SUCCESS';
        useStore.getState().setLastExecutionResult(
          buildExecutionResult({
            operationId: designOperationId,
            mode: 'design',
            operationType: designOp,
            requestedAction: currentPrompt,
            target: touchedIds.join(', ') || 'canvas',
            state: execState,
            actualModifications: touchedIds.map((id) => `Updated screen ${id}`),
            verificationStatus: verification.partial ? 'partial' : 'verified',
            persistenceVerified: true,
            syncStatus: 'synced',
            revisionId: useStore.getState().projectRevisionId,
          })
        );

        const msgText = verification.partial
          ? `Partially updated ${touchedIds.length} screen(s) (${verification.details}). Please review the canvas.`
          : `Verified: updated ${touchedIds.length} screen(s) for ${data.projectName || projectName || 'your project'}.`;
        toast.success(msgText, { id: loadingToast });
        addChatMessage({
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: msgText,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const successMsg = `Generated ${data.screens.length} screens for ${data.projectName || projectName || 'your project'}.`;
      toast.success(successMsg, { id: loadingToast });

      const assistantReply =
        isWebsiteClonePrompt && data.qaReport
          ? (() => {
              const qa = data.qaReport;
              const warnLines =
                qa.warnings?.length || qa.inaccessibleElements?.length
                  ? `\n\n**Notes / Inaccessible Elements:**\n${[...(qa.warnings || []), ...(qa.inaccessibleElements || []).slice(0, 4)].map((w: string) => `- ${w}`).join('\n')}`
                  : '';
              const stageLines = qa.pipelineStages?.length
                ? `\n- **Pipeline:** ${qa.pipelineStages.map((stage: { name: string; status: string }) => `${stage.name} (${stage.status})`).join(' → ')}`
                : '';
              return `Cloned **${data.projectName || 'Website'}** (${qa.pagesGenerated}/${qa.pagesDiscovered} pages).\n- **Sections extracted:** ${qa.sectionsExtracted}\n- **Images discovered / reused:** ${qa.imagesDiscovered} / ${qa.assetsReused}\n- **Interactions detected:** ${qa.interactionsDetected}\n- **QA Verification:** ${qa.verified ? 'Passed' : 'Partial (review notes)'}${stageLines}${warnLines}`;
            })()
          : `Done — I've generated ${data.screens.length} screens for ${data.projectName || projectName || 'your project'} on the canvas. Click Preview to test the flow or tell me what you'd like to refine.`;

      addChatMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: assistantReply,
        timestamp: new Date().toISOString()
      });

      setPrompt('');
      setUploadedFiles([]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Generation failed';
      toast.error(errMsg, { id: loadingToast });
      if (/429|quota|rate.?limit|token|credit|exhausted|billing|switch.*provider/i.test(errMsg)) {
        setQuotaPopup({
          message: errMsg,
          model: effectiveModel,
          provider: effectiveProvider,
        });
      }
      useStore.getState().recordTokenUsage({
        provider: effectiveProvider,
        model: effectiveModel,
        inputTokens: Math.max(1, Math.ceil(currentPrompt.length / 4)),
        outputTokens: 0,
        status: 'error',
        errorMessage: errMsg,
        projectId: activeProjectId || projectName,
        projectName,
        taskType: routed.workRole || detectedTask,
        latencyMs: Date.now() - requestStartedAt,
      });
      addChatMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Error: ${errMsg}`,
        timestamp: new Date().toISOString()
      });
    } finally {
      if (stageTimer) clearInterval(stageTimer);
      window.removeEventListener('generation:abort', onAbort);
      abortControllerRef.current = null;
      if (!isChatOnly) {
        setGenerating(false);
        setGenerationProgress('');
      }
    }
  };

  const addBlankScreen = () => {
    const isMobile = targetPlatform === 'mobile';
    
    addScreen({
      id: `s${Date.now()}`,
      name: 'New Screen',
      tech: techStack,
      description: 'Empty screen',
      x: 200 + Math.random() * 200,
      y: 150 + Math.random() * 100,
      viewportWidth: isMobile ? 375 : 1920,
      viewportHeight: isMobile ? 812 : 1080,
      connectsTo: [],
      html: `<div style="width:100%;height:100%;background:#1a1a1a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-family:system-ui">
        <div style="width:32px;height:32px;border:2px dashed #333;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#333;font-size:16px">+</div>
        <div style="font-size:9px;color:#444">Empty Screen</div>
      </div>`,
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleGenerate(); }
  };

  // Dynamic UI based on mode
  const modeIsRebuild = isModify && hasScreens;
  const borderColor = modeIsRebuild ? 'border-[#444]' : 'border-[#2a2a2a]';
  const focusBorderColor = modeIsRebuild ? 'focus:border-[#555]' : 'focus:border-[#3a3a3a]';

  // Code Mode right-side Antigravity box placement
  if (isSidebar) {
    if (isCollapsed) {
      return (
        <div 
          onClick={() => setIsCollapsed(false)}
          className={`w-10 bg-black ${isLeftDocked ? 'border-r' : 'border-l'} border-[#222] flex flex-col items-center py-3 justify-between flex-shrink-0 cursor-pointer hover:bg-[#0d0d0d] transition-colors select-none group`}
          title="Open AI Assistant"
        >
          <div className="flex flex-col items-center gap-3">
            <button 
              className="w-7 h-7 rounded flex items-center justify-center text-white transition-colors"
            >
              {isLeftDocked ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>
            <div className="w-6 h-6 rounded-md bg-[#111] border border-[#2a2a2a] flex items-center justify-center text-white">
              <Bot size={13} />
            </div>
          </div>
          <div className="text-[10px] font-bold text-white tracking-widest uppercase [writing-mode:vertical-lr] rotate-180 select-none">
            AI Assistant
          </div>
          <div className="w-2 h-2 rounded-full bg-neutral-400" />
        </div>
      );
    }

    return (
      <aside 
        ref={asideRef}
        style={{ width: `${panelWidth}px` }}
        className={`bg-black text-white ${isLeftDocked ? 'border-r' : 'border-l'} border-[#222] flex flex-col h-full flex-shrink-0 relative overflow-visible select-auto ${
          isResizing ? 'transition-none select-none' : 'transition-[width] duration-200 ease-out'
        }`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {quotaPopup && (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={() => setQuotaPopup(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#111118] border border-amber-500/40 shadow-2xl p-5 space-y-4 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-amber-300">Model Tokens / Quota Reached</h3>
                  <p className="text-[11px] text-[#999] mt-0.5">
                    {quotaPopup.model} ({quotaPopup.provider})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuotaPopup(null)}
                  className="text-[#666] hover:text-white p-1 text-xs"
                  title="Close"
                >
                  ✕
                </button>
              </div>
              <p className="text-xs text-[#d4d4e0] leading-relaxed">
                {quotaPopup.message} Your existing project screens were kept safe. Please switch to another provider or model to continue.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setQuotaPopup(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1b1b24] border border-[#2d2d3a] text-[#ccc] hover:text-white"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuotaPopup(null);
                    setProviderSettingsMode(true);
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200"
                >
                  Switch Provider / Model
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Draggable Resize Handle with 2-sided arrow */}
        <div
          onMouseDown={startResizing}
          className={`absolute ${isLeftDocked ? 'right-0' : 'left-0'} top-0 bottom-0 w-2 cursor-ew-resize z-40 transition-colors group flex items-center justify-center select-none ${
            isResizing ? 'bg-white/30' : 'hover:bg-white/20'
          }`}
          title="Drag to reduce/increase width"
        >
          {/* Centered pill with 2-sided arrow icon */}
          <div className={`w-4 h-7 rounded-full bg-[#242424] border border-[#444] flex items-center justify-center text-[#aaa] shadow-lg transition-all pointer-events-none ${isLeftDocked ? '-mr-1' : '-ml-1'} ${
            isResizing ? 'opacity-100 text-white scale-110' : 'opacity-0 group-hover:opacity-100'
          }`}>
            <ArrowLeftRight size={9} />
          </div>
        </div>

        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={(e) => e.target.files && handleFiles(e.target.files)} 
          multiple 
          className="hidden" 
        />

        {/* 1. Antigravity Header Bar */}
        <div className="h-10 px-3 flex items-center justify-between border-b border-[#222] bg-black flex-shrink-0 select-none">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-[#111] border border-[#2a2a2a] flex items-center justify-center text-white">
              <Bot size={12} />
            </div>
            <span className="text-xs font-semibold text-white">AI Assistant</span>
            {generating && (
              <span className="flex items-center gap-1 text-[10px] text-[#aaa] bg-[#1e1e1e] border border-[#333] px-1.5 py-0.5 rounded font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                Working
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowChatHistory((v) => !v)}
              title="Chat History"
              className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                showChatHistory
                  ? 'bg-[#262626] text-white'
                  : 'text-[#666] hover:text-[#bbb] hover:bg-[#222]'
              }`}
            >
              <History size={12} />
            </button>
            <button 
              onClick={togglePanelSize}
              title={`Resize panel (${panelWidth}px) - Click to toggle size`}
              className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#bbb] hover:bg-[#222] transition-colors"
            >
              <ArrowLeftRight size={12} />
            </button>
            {chatMessages.length > 0 && (
              <button 
                onClick={clearChat}
                title="Save to history & start new chat"
                className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#bbb] hover:bg-[#222] transition-colors"
              >
                <Trash2 size={12} />
              </button>
            )}
            <button 
              onClick={() => setIsCollapsed(true)}
              title="Collapse panel"
              className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#bbb] hover:bg-[#222] transition-colors"
            >
              {isLeftDocked ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            </button>
          </div>
        </div>

        {/* 2. Middle Conversation / History / Suggestions */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 font-sans text-xs">
          {showChatHistory ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-[#222]">
                <span className="text-[11px] font-semibold text-white">Chat History ({chatSessions.length})</span>
                <button
                  onClick={() => setShowChatHistory(false)}
                  className="text-[10px] text-[#888] hover:text-white"
                >
                  Back to chat
                </button>
              </div>
              {chatSessions.length === 0 ? (
                <div className="text-center py-8 text-[11px] text-[#666]">
                  No archived conversations yet. Your current chat stays saved automatically, and cleared chats appear here.
                </div>
              ) : (
                chatSessions.map((session) => (
                  <div
                    key={session.id}
                    className="p-2.5 rounded-xl bg-[#141414] border border-[#242424] hover:border-[#3a3a3a] transition-colors flex items-start justify-between gap-2"
                  >
                    <button
                      onClick={() => {
                        restoreChatSession(session.id);
                        setShowChatHistory(false);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="text-xs font-medium text-white truncate">{session.title}</div>
                      <div className="text-[10px] text-[#777] mt-0.5">
                        {session.messages.length} messages · {new Date(session.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </button>
                    <button
                      onClick={() => deleteChatSession(session.id)}
                      title="Delete session"
                      className="p-1 text-[#666] hover:text-rose-400 transition-colors"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : chatMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-6 px-2">
              <div className="w-10 h-10 rounded-xl bg-[#1c1c1c] border border-[#2a2a2a] flex items-center justify-center mb-3">
                <Sparkles size={18} className="text-[#888]" />
              </div>
              <h4 className="text-xs font-semibold text-[#ddd] mb-1">How can I help you code today?</h4>
              <p className="text-[11px] text-[#666] leading-relaxed max-w-[240px]">
                Ask questions, rebuild screens, refactor code, or generate new features for your project.
              </p>
            </div>
          ) : (
            chatMessages.map((msg) => (
              <div key={msg.id} className={`flex flex-col gap-1 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-1.5 px-1 text-[10px] text-[#666]">
                  <span>{msg.role === 'user' ? 'You' : 'POPOI'}</span>
                  {msg.timestamp && (
                    <span className="text-[#444]">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(msg.content);
                      setCopiedMsgId(msg.id);
                      toast.success('Copied to clipboard');
                      setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 1500);
                    }}
                    title="Copy message"
                    className="p-0.5 text-[#666] hover:text-white transition-colors"
                  >
                    {copiedMsgId === msg.id ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
                  </button>
                </div>
                <div className={`p-2.5 rounded-xl max-w-[95%] leading-relaxed break-words text-[11.5px] select-text cursor-text ${
                  msg.role === 'user'
                    ? 'bg-[#222] border border-[#333] text-white rounded-tr-sm'
                    : 'bg-[#181818] border border-[#262626] text-[#ccc] rounded-tl-sm'
                }`}>
                  {msg.content}
                </div>
              </div>
            ))
          )}

          {/* Context Preserved Banner on Model Switch */}
          {lastModelSwitch && chatMessages.length > 0 && (
            <div className="px-2.5 py-1.5 rounded-lg bg-[#111] border border-[#242424] flex items-center justify-between gap-2 text-[10px] text-[#888]">
              <span className="truncate">
                Switched <span className="text-white">{lastModelSwitch.fromModel}</span> → <span className="text-white">{lastModelSwitch.toModel}</span>
              </span>
              <span className="text-emerald-400 flex-shrink-0">
                {lastModelSwitch.screensCount}s · {lastModelSwitch.messagesCount}m kept
              </span>
            </div>
          )}

          {/* Generating status pipeline in chat */}
          {generating && (
            <div className="p-3 bg-[#141414] border border-[#2a2a2a] rounded-xl space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <RefreshCw size={12} className="text-white animate-spin flex-shrink-0" />
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    {(['Analyzing', 'Planning', 'Direction', 'Designing', 'Development', 'Implementing'] as const).map((stage, idx, arr) => {
                      const activeIdx = Math.max(
                        0,
                        arr.findIndex((s) => (generationProgress || '').toLowerCase().includes(s.toLowerCase()))
                      );
                      const isActive = idx === activeIdx;
                      const isDone = idx < activeIdx;
                      return (
                        <span key={stage} className="flex items-center gap-1">
                          <span
                            className={
                              isActive
                                ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-white font-semibold'
                                : isDone
                                  ? 'text-emerald-400 font-medium'
                                  : 'text-[#666]'
                            }
                          >
                            {isActive && <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />}
                            {stage}
                          </span>
                          {idx < arr.length - 1 && <span className="text-[#555]">&gt;</span>}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    abortGeneration();
                    toast('Generation stopped');
                  }}
                  title="Stop generation"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 hover:text-white text-[10px] font-medium transition-colors flex-shrink-0"
                >
                  <Square size={9} className="fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 3. Bottom Prompt Input Area */}
        <div className="p-3 border-t border-[#222] bg-black flex flex-col gap-2">
          {/* Top row: Model selector & Rebuild badge */}
          <div className="flex items-center justify-between">
            {modeIsRebuild ? (
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#1c1c1c] border border-[#333] rounded-md text-[10px] text-[#ccc]">
                <RefreshCw size={10} className="text-[#888] animate-spin" style={{ animationDuration: '3s' }} />
                <span>Rebuild mode</span>
              </div>
            ) : (
              <div className="text-[10px] text-[#666] font-mono">
                {screens.length} screens in workspace
              </div>
            )}

            {/* Model selector dropdown */}
            <div className="relative">
              <button 
                onClick={() => setShowModelDropdown(!showModelDropdown)}
                className="flex items-center gap-1 px-2 py-1 bg-[#181818] border border-[#2a2a2a] rounded-md text-[11px] text-[#aaa] hover:text-white hover:border-[#383838] transition-all font-medium"
              >
                <Sparkles size={10} className="text-[#888]" />
                <span className="max-w-[130px] truncate">
                  {autoModelRouting
                    ? 'Auto (My List)'
                    : dynamicProviderModels.length === 0
                      ? 'Select Model'
                      : `${selectedModel.split(' ')[0]} ${selectedModel.split(' ')[1] || ''}`}
                </span>
                <ChevronDown size={10} className={`transition-transform duration-200 ${showModelDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showModelDropdown && (
                <div className="absolute bottom-8 right-0 w-72 bg-[#121212] border border-[#222] rounded-xl shadow-2xl z-50 py-1.5 flex flex-col max-h-[340px] overflow-y-auto fade-in">
                  {/* Top: Providers Dropdown */}
                  <div className="px-2 pb-1.5 mb-1 border-b border-[#222]">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowProviderDropdown((v) => !v);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#1a1a1a] border border-[#2e2e2e] hover:border-[#444] text-[11px] font-medium text-white transition-colors"
                    >
                      <span className="truncate">{displayedProviderName}</span>
                      <ChevronDown size={11} className={`text-[#888] transition-transform ${showProviderDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {showProviderDropdown && (
                      <div className="mt-1.5 bg-[#0d0d0d] border border-[#262626] rounded-lg py-1 space-y-0.5 max-h-56 overflow-y-auto">
                        {savedModelLists.length > 0 && (
                          <div className="border-b border-[#222] mb-1 pb-1 space-y-0.5">
                            {savedModelLists.map((lst) => (
                              <button
                                key={lst.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectModelList(lst.id);
                                  setSelectedProvider(lst.listName);
                                  setPendingAuthProvider(null);
                                  setShowProviderDropdown(false);
                                }}
                                className="w-full text-left px-3 py-1 text-[10px] flex items-center justify-between gap-2 text-[#aaa] hover:text-white hover:bg-[#1a1a1a]"
                              >
                                <span className="truncate">• {lst.listName} ({lst.projectName})</span>
                                <span className="text-[9px] font-mono text-[#666]">{lst.models.length}</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {PROVIDERS.map((prov) => {
                          const isConnected = Boolean(
                            providerKeys[prov.name] ||
                              providerCredentialRefs[prov.name]?.credentialRef ||
                              connectedProviders.includes(prov.name)
                          );
                          return (
                            <button
                              key={prov.name}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowProviderDropdown(false);
                                if (!isConnected) {
                                  setPendingAuthProvider(prov.name);
                                  setProviderApiKeyInput('');
                                  window.open(prov.url, '_blank', 'noopener,noreferrer');
                                } else {
                                  setSelectedProvider(prov.name);
                                  setPendingAuthProvider(null);
                                  const availModels = providerModels[prov.name]?.length
                                    ? providerModels[prov.name]
                                    : prov.defaultModels;
                                  const currentBelongsToProv = availModels.some(
                                    (m) => m.name === selectedModel || m.id === selectedModel
                                  );
                                  if (!currentBelongsToProv && availModels[0]) {
                                    switchModelWithContext(availModels[0].name, `Switched provider to ${prov.name}`);
                                  }
                                }
                              }}
                              className={`w-full text-left px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 transition-colors hover:bg-[#1a1a1a] ${
                                selectedProvider === prov.name ? 'text-white bg-[#1e1e1e]' : 'text-[#ccc]'
                              }`}
                            >
                              <span className="truncate">{prov.name}</span>
                              {isConnected ? (
                                displayedProviderName === prov.name ? (
                                  <span
                                    className="relative inline-flex items-center justify-center w-4 h-4 flex-shrink-0"
                                    title="Active Provider"
                                  >
                                    <span
                                      className="absolute inset-0 rounded-full animate-spin"
                                      style={{
                                        background:
                                          'conic-gradient(from 0deg, #06b6d4, #8b5cf6, #ec4899, #f59e0b, #10b981, #06b6d4)',
                                        boxShadow: '0 0 8px rgba(139, 92, 246, 0.7)',
                                      }}
                                    />
                                    <span className="relative w-1.5 h-1.5 rounded-full bg-white/90 animate-pulse" />
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex-shrink-0"
                                    title="Active"
                                  >
                                    <Check size={10} />
                                  </span>
                                )
                              ) : (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 whitespace-nowrap flex-shrink-0">
                                  Need to Login
                                </span>
                              )}
                            </button>
                          );
                        })}

                        <div className="px-2.5 pt-2 pb-1 mt-1 border-t border-[#222] text-[10px] font-semibold text-[#777] uppercase tracking-wider">
                          Paid Providers
                        </div>

                        {PAID_PROVIDERS.map((prov) => {
                          const isConnected = Boolean(
                            providerKeys[prov.name] ||
                              providerCredentialRefs[prov.name]?.credentialRef ||
                              connectedProviders.includes(prov.name)
                          );
                          return (
                            <button
                              key={prov.name}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowProviderDropdown(false);
                                if (!isConnected) {
                                  setPendingAuthProvider(prov.name);
                                  setProviderApiKeyInput('');
                                  window.open(prov.url, '_blank', 'noopener,noreferrer');
                                } else {
                                  setSelectedProvider(prov.name);
                                  setPendingAuthProvider(null);
                                  const availModels = providerModels[prov.name]?.length
                                    ? providerModels[prov.name]
                                    : prov.defaultModels;
                                  const currentBelongsToProv = availModels.some(
                                    (m) => m.name === selectedModel || m.id === selectedModel
                                  );
                                  if (!currentBelongsToProv && availModels[0]) {
                                    switchModelWithContext(availModels[0].name, `Switched provider to ${prov.name}`);
                                  }
                                }
                              }}
                              className={`w-full text-left px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 transition-colors hover:bg-[#1a1a1a] ${
                                selectedProvider === prov.name ? 'text-white bg-[#1e1e1e]' : 'text-[#ccc]'
                              }`}
                            >
                              <span className="truncate">{prov.name}</span>
                              {isConnected ? (
                                displayedProviderName === prov.name ? (
                                  <span
                                    className="relative inline-flex items-center justify-center w-4 h-4 flex-shrink-0"
                                    title="Active Provider"
                                  >
                                    <span
                                      className="absolute inset-0 rounded-full animate-spin"
                                      style={{
                                        background:
                                          'conic-gradient(from 0deg, #06b6d4, #8b5cf6, #ec4899, #f59e0b, #10b981, #06b6d4)',
                                        boxShadow: '0 0 8px rgba(139, 92, 246, 0.7)',
                                      }}
                                    />
                                    <span className="relative w-1.5 h-1.5 rounded-full bg-white/90 animate-pulse" />
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex-shrink-0"
                                    title="Active"
                                  >
                                    <Check size={10} />
                                  </span>
                                )
                              ) : (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 whitespace-nowrap flex-shrink-0">
                                  Need to Login
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Inline API Key prompt after clicking a provider */}
                    {pendingAuthProvider && (
                      <form
                        onSubmit={handleConnectProviderKey}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 p-2 rounded-lg bg-[#0b0b0f] border border-[#2a2a36] space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[10px] text-[#ccc]">
                          <span>Enter {pendingAuthProvider} API Key</span>
                          <button
                            type="button"
                            onClick={() => setPendingAuthProvider(null)}
                            className="text-[#666] hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                        <input
                          type="password"
                          value={providerApiKeyInput}
                          onChange={(e) => setProviderApiKeyInput(e.target.value)}
                          placeholder={`Paste ${pendingAuthProvider} API key...`}
                          className="w-full bg-[#14141c] border border-[#2e2e3a] rounded px-2 py-1 text-[11px] text-white placeholder-[#555] outline-none focus:border-white/40"
                          autoFocus
                        />
                        <button
                          type="submit"
                          disabled={!providerApiKeyInput.trim() || connectingProvider}
                          className="w-full py-1 rounded bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 disabled:opacity-40 transition-colors"
                        >
                          {connectingProvider ? 'Verifying & Loading Models...' : 'Save Key & Load Models'}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Auto Route by Project Requirement Toggle */}
                  <div className="px-2.5 py-1.5 mb-1 border-b border-[#222] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-white">Smart Model Selection</div>
                        <div className="text-[9px] text-[#777] truncate">
                          {autoModelRouting
                            ? 'Smart selection + automatic failover active'
                            : 'Manual mode — respects your exact model'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = !autoModelRouting;
                          setAutoModelRouting(next);
                          toast.success(
                            next
                              ? 'Smart auto-routing enabled (Task Intelligence + Auto Failover)'
                              : 'Manual model selection enabled'
                          );
                        }}
                        aria-label="Toggle auto model selection by project requirement"
                        className={`w-9 h-5 rounded-full transition-colors relative flex-shrink-0 ${
                          autoModelRouting ? 'bg-emerald-500' : 'bg-[#2a2a35]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 transition-all ${
                            autoModelRouting ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                    {routingStatus && (
                      <div className="rounded-md bg-[#16161b] border border-[#24242c] px-2 py-1.5 text-[10px] space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[#ccc] font-medium truncate">
                            {routingStatus.actualModelUsed}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[8px] font-semibold uppercase ${
                              routingStatus.healthStatus === 'healthy'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : routingStatus.healthStatus === 'degraded'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {routingStatus.healthStatus}
                          </span>
                        </div>
                        <div className="text-[9px] text-[#888] truncate">{routingStatus.selectionReason}</div>
                        <div className="flex items-center justify-between text-[9px] text-[#777]">
                          <span>Backups: {routingStatus.backupCount}</span>
                          <span className="truncate max-w-[130px]">{routingStatus.fallbackActivity}</span>
                        </div>
                        {routingHistory.length > 0 && (
                          <div className="pt-1 mt-1 border-t border-[#222] space-y-0.5">
                            <div className="text-[8px] uppercase tracking-wider text-[#666]">Recent Routing</div>
                            {routingHistory.slice(0, 2).map((h) => (
                              <div key={h.id} className="flex items-center justify-between text-[9px] text-[#888] gap-1">
                                <span className="truncate">{h.taskType}: {h.actualModelUsed}</span>
                                <span className="text-[8px] text-[#666] flex-shrink-0">
                                  {h.fallbackUsed ? 'Backup' : 'Primary'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="px-3 py-1 text-[10px] font-medium text-[#555] uppercase tracking-wider">
                    {activeSavedList
                      ? `${activeSavedList.listName} (${dynamicProviderModels.length})`
                      : selectedProvider === 'My List'
                        ? `My List (${dynamicProviderModels.length})`
                        : selectedProvider !== 'Providers' && providerModels[selectedProvider]?.length
                          ? `${selectedProvider} Models (${dynamicProviderModels.length})`
                          : `Model (${dynamicProviderModels.length})`}
                  </div>
                  {dynamicProviderModels.length === 0 ? (
                    <div className="px-3 py-4 text-[11px] text-[#777] text-center">
                      {selectedProvider === 'My List' || Boolean(activeSavedList)
                        ? 'No models in this list yet. Add them in Profile → Provider Settings → My Models.'
                        : 'No models loaded. Connect a provider above or select a saved list.'}
                    </div>
                  ) : (
                    dynamicProviderModels.map((m) => {
                      const isSelected = selectedModel === m.name;
                      return (
                        <button
                          key={`${m.id}-${m.name}`}
                          onClick={() => {
                            switchModelWithContext(m.name, 'Manual switch');
                            setShowModelDropdown(false);
                            if (screens.length > 0 || chatMessages.length > 0) {
                              toast.success(`Switched to ${m.name} — project context preserved`);
                            }
                          }}
                          className={`w-full text-left px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 transition-all rounded-md mx-1 ${
                            isSelected
                              ? 'bg-[#222] text-white border border-[#444]'
                              : 'text-[#aaa] hover:text-white hover:bg-[#181818]'
                          }`}
                        >
                          <span className="truncate max-w-[140px]">{m.name}</span>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {m.isFree && (
                              <span className="text-[9px] bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-1.5 py-0.5 rounded font-medium">
                                Free
                              </span>
                            )}
                            {m.badge ? (
                              <span className="text-[9px] bg-violet-500/15 border border-violet-500/30 text-violet-300 px-1.5 py-0.5 rounded font-medium">
                                {m.badge}
                              </span>
                            ) : m.hasFastBadge ? (
                              <span className="text-[9px] bg-[#1e1e1e] text-[#777] px-1 py-0.5 rounded font-medium">Fast</span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Unified Prompt Input Box */}
          <div className="relative bg-[#111] border border-[#2a2a2a] rounded-xl px-3 pt-2.5 pb-2 flex flex-col gap-2 focus-within:border-[#444] transition-all shadow-md">
            {/* Detected URL */}
            {detectedUrl && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#1c1c1c] border border-[#333] rounded-md w-fit">
                <Globe size={10} className="text-[#aaa]" />
                <span className="text-[10px] text-[#ccc] font-medium truncate max-w-[200px]">Website: {detectedUrl}</span>
              </div>
            )}

            {/* Uploaded files */}
            {uploadedFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                {uploadedFiles.map((uf) => (
                  <div key={uf.id} className="relative group w-11 h-11 rounded-md border border-[#2a2a2a] bg-[#1a1a1a] overflow-hidden">
                    {uf.preview ? (
                      <img src={uf.preview} alt="upload" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-1 text-center">
                        <FileText size={12} className="text-[#555] mb-0.5" />
                        <span className="text-[6px] text-[#888] truncate w-full">{uf.file.name}</span>
                      </div>
                    )}
                    <button 
                      onClick={(e) => { e.stopPropagation(); removeFile(uf.id); }}
                      className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                    >
                      <CloseIcon size={7} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Textarea */}
            <textarea
              ref={textRef}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              disabled={generating}
              rows={2}
              placeholder={
                hasScreens
                  ? 'Ask anything or describe changes to code…'
                  : 'Ask anything or describe your app…'
              }
              className="w-full bg-transparent border-none text-xs text-[#eee] placeholder-[#484848] resize-none outline-none font-sans leading-relaxed disabled:opacity-50 px-0 py-0 overflow-y-auto"
              style={{ minHeight: '44px', maxHeight: '220px' }}
            />

            {/* Bottom Actions inside Box */}
            <div className="flex items-center justify-between pt-1 border-t border-[#1c1c1c]/70">
              <div className="flex items-center gap-1.5 text-[10px] text-[#555]">
                {generating ? (
                  <span className="flex items-center gap-1 text-[#aaa]">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    Working…
                  </span>
                ) : (
                  <span>↵ to send</span>
                )}
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                {/* Add feature / import menu */}
                <div className="relative">
                  <button 
                    type="button"
                    onClick={() => setShowAddMenu(!showAddMenu)} 
                    title="Add feature or import"
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                      showAddMenu 
                        ? 'bg-[#262626] text-white border border-[#444]' 
                        : 'bg-[#181818] hover:bg-[#222] border border-[#2a2a2a] text-[#777] hover:text-white hover:border-[#444]'
                    }`}
                  >
                    <Plus size={14} className={`transition-transform duration-200 ${showAddMenu ? 'rotate-45' : ''}`} />
                  </button>

                  {showAddMenu && (
                    <div className="absolute bottom-full mb-2 -right-20 w-52 bg-[#161616] border border-[#2a2a2a] rounded-xl shadow-2xl z-50 py-1.5 fade-in">
                      <div className="px-3 py-1 text-[10px] font-semibold text-[#555] uppercase tracking-wider">
                        Add & Import
                      </div>
                      <button onClick={() => { setShowAddMenu(false); addBlankScreen(); }}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2 group">
                        <FilePlus size={13} className="text-[#888] group-hover:text-white" />
                        <span>Add blank page</span>
                      </button>
                      <button onClick={() => { setShowAddMenu(false); setActiveModal('prd'); }}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2 group">
                        <FileText size={13} className="text-[#888] group-hover:text-white" />
                        <span>Import PRD document</span>
                      </button>
                      <button onClick={() => { setShowAddMenu(false); setActiveModal('website'); }}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2 group">
                        <Link2 size={13} className="text-[#888] group-hover:text-white" />
                        <span>Clone from website URL</span>
                      </button>
                      <button onClick={() => { setShowAddMenu(false); setActiveModal('figma'); }}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2 group">
                        <Figma size={13} className="text-[#888] group-hover:text-white" />
                        <span>Import from Figma</span>
                      </button>
                      <button onClick={() => { setShowAddMenu(false); setActiveModal('codeimport'); }}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2 group">
                        <FileCode size={13} className="text-emerald-400 group-hover:text-emerald-300" />
                        <span>Upload code file</span>
                      </button>
                      <div className="h-px bg-[#262626] my-1" />
                      <button onClick={() => { setShowAddMenu(false); fileInputRef.current?.click(); }}
                        className="w-full text-left px-3 py-1.5 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2 group">
                        <Paperclip size={13} className="text-[#888] group-hover:text-white" />
                        <span>Upload files</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Mic */}
                <button 
                  type="button"
                  onClick={handleMicClick}
                  title={isListening ? 'Stop recording' : 'Record voice input'}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                    isListening 
                      ? 'bg-red-500 text-white animate-pulse border border-red-400' 
                      : 'bg-[#181818] hover:bg-[#222] border border-[#2a2a2a] text-[#777] hover:text-white hover:border-[#444]'
                  }`}
                >
                  <Mic size={14} />
                </button>

                {/* Generate / Send Button */}
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating || !prompt.trim()}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all ${
                    prompt.trim() && !generating
                      ? 'bg-white text-black hover:bg-neutral-200 shadow-sm active:scale-95'
                      : 'bg-[#181818] text-[#777] border border-[#262626] cursor-not-allowed'
                  }`}
                >
                  {generating ? (
                    <RefreshCw size={12} className="animate-spin text-black" />
                  ) : (
                    <Send size={12} className={prompt.trim() && !generating ? 'text-black' : 'text-[#888]'} />
                  )}
                  <span>{generating ? 'Running' : 'Send'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {(showTech || showAddMenu || showDesignMode || showModelDropdown) && (
          <div className="fixed inset-0 z-40" onClick={() => { setShowTech(false); setShowAddMenu(false); setShowDesignMode(false); setShowModelDropdown(false); }} />
        )}
      </aside>
    );
  }

  if (isPromptHidden) {
    return (
      <div className="flex-shrink-0 bg-[#141414] border-t border-[#222] px-4 py-1.5 flex items-center justify-end">
        <button
          type="button"
          onClick={() => setIsPromptHidden(false)}
          title="Show prompt box"
          className="flex items-center gap-1.5 px-3 py-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg text-xs text-[#bbb] hover:text-white hover:border-[#444] transition-all"
        >
          <ChevronUp size={13} />
          <span>Show Prompt</span>
        </button>
      </div>
    );
  }

  return (
    <div 
      className={`flex-shrink-0 bg-[#141414] border-t border-[#222] px-4 pt-2 pb-3 transition-all ${isDragging ? 'bg-[#1a1a1a] border-[#555]' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={(e) => e.target.files && handleFiles(e.target.files)} 
        multiple 
        className="hidden" 
      />
      {/* Top Header Row above Prompt Input */}
      <div className="flex items-center justify-between mb-2 gap-2">
        {/* Left side: Rebuild mode badge or Quick prompts */}
        <div className="flex items-center gap-2 min-w-0">
          {modeIsRebuild ? (
            <div className="flex items-center gap-2 fade-in">
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#222] border border-[#3a3a3a] rounded-full">
                <RefreshCw size={11} className="text-[#aaa] animate-spin" style={{ animationDuration: '3s' }} />
                <span className="text-[11px] text-[#ddd] font-medium">Rebuild mode</span>
              </div>
              <span className="text-[10px] text-[#555]">
                Changes will be applied to your existing {screens.length} screen{screens.length !== 1 ? 's' : ''}
              </span>
            </div>
          ) : !hasScreens ? (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide fade-in">
              <Sparkles size={11} className="text-[#444] flex-shrink-0" />
              {QUICK_PROMPTS.map((qp) => (
                <button key={qp.label} onClick={() => setPrompt(qp.prompt)}
                  className="flex-shrink-0 px-2.5 py-1 bg-[#1a1a1a] border border-[#222] rounded-full text-[10px] text-[#666] hover:text-[#ccc] hover:border-[#333] transition-colors">
                  {qp.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Right side: Model Selection Dropdown + Hide Prompt Arrow */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="relative">
          <button 
            onClick={() => setShowModelDropdown(!showModelDropdown)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#161616] border border-[#222] rounded-lg text-xs text-[#aaa] hover:text-white hover:border-[#333] transition-all font-medium shadow-sm"
          >
            <Sparkles size={11} className="text-[#888]" />
            <span>{selectedModel}</span>
            <ChevronDown size={11} className={`transition-transform duration-200 ${showModelDropdown ? 'rotate-180' : ''}`} />
          </button>

          {showModelDropdown && (
            <div className="absolute bottom-9 right-0 w-72 bg-[#121212] border border-[#222] rounded-xl shadow-2xl z-50 py-2 flex flex-col max-h-[380px] overflow-y-auto fade-in">
              <div className="px-3.5 py-1.5 text-[10px] font-medium text-[#555] uppercase tracking-wider">
                Model
              </div>
              <div className="px-1 flex flex-col gap-0.5">
                {MODELS.map((m) => {
                  const isSelected = selectedModel === m.name;
                  return (
                    <button
                      key={m.name}
                      onClick={() => {
                        setSelectedModel(m.name);
                        setShowModelDropdown(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-[12px] flex items-center justify-between transition-all rounded-lg ${
                        isSelected
                          ? 'bg-[#222] text-white border border-[#444] shadow-md'
                          : 'text-[#aaa] hover:text-white hover:bg-[#181818] border border-transparent'
                      }`}
                    >
                      <span className={`${isSelected ? 'font-medium text-white' : 'text-[#aaa]'}`}>{m.name}</span>
                      {(m.hasFastBadge || /free/i.test(m.name)) && (
                        <div className="flex items-center gap-1">
                          {/free/i.test(m.name) && (
                            <span className="text-[9px] bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-1.5 py-0.5 rounded font-medium">
                              Free
                            </span>
                          )}
                          {m.hasFastBadge && (
                            <span className="text-[9px] bg-[#1e1e1e] text-[#666] px-1.5 py-0.5 rounded font-medium">
                              Fast
                            </span>
                          )}
                          <span 
                            title="Optimized for rapid generations" 
                            className="text-[#444] hover:text-[#777] transition-colors p-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Info size={11} />
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          </div>

          <button
            type="button"
            onClick={() => setIsPromptHidden(true)}
            title="Hide prompt box"
            className="w-7 h-7 flex items-center justify-center rounded-lg bg-[#161616] border border-[#222] text-[#888] hover:text-white hover:border-[#333] transition-colors"
          >
            <ChevronDown size={14} />
          </button>
        </div>
      </div>



      {/* Main unified prompt container */}
      <div 
        className={`relative bg-[#111] border ${borderColor} rounded-2xl px-3.5 pt-3 pb-2.5 flex flex-col gap-2 transition-all shadow-xl shadow-black/30 ${focusBorderColor} focus-within:border-[#4a4a4a] focus-within:ring-1 focus-within:ring-white/10`}
      >
        {/* URL Detection Badge */}
        {detectedUrl && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#1c1c1c] border border-[#333] rounded-md w-fit fade-in">
            <Globe size={10} className="text-[#aaa]" />
            <span className="text-[10px] text-[#ccc] font-medium truncate max-w-[240px]">Website detected: {detectedUrl}</span>
          </div>
        )}

        {/* Uploaded files preview */}
        {uploadedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2 pb-1">
            {uploadedFiles.map((uf) => (
              <div key={uf.id} className="relative group w-14 h-14 rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] overflow-hidden fade-in shadow-lg">
                {uf.preview ? (
                  <img src={uf.preview} alt="upload" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-1 text-center">
                    <FileText size={16} className="text-[#555] mb-1" />
                    <span className="text-[6px] text-[#888] truncate w-full px-1">{uf.file.name}</span>
                  </div>
                )}
                <button 
                  onClick={(e) => { e.stopPropagation(); removeFile(uf.id); }}
                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 hover:bg-red-500"
                >
                  <CloseIcon size={8} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          disabled={generating}
          rows={2}
          placeholder={
            hasScreens
              ? 'Describe changes to your app…'
              : 'Describe your app…'
          }
          className="w-full bg-transparent border-none text-sm text-[#eee] placeholder-[#484848] resize-none outline-none font-sans leading-relaxed disabled:opacity-50 px-0 py-0 overflow-y-auto"
          style={{ minHeight: '42px', maxHeight: '220px' }}
        />

        {/* Bottom bar inside the prompt box */}
        <div className="flex items-center justify-between pt-1 border-t border-[#1c1c1c]/70 mt-0.5">
          {/* Status on left */}
          <div className="flex items-center gap-2">
            {generating && (
              <div className="flex items-center gap-1.5 text-[11px] text-[#aaa] font-medium">
                <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                <span>{modeIsRebuild ? 'Rebuilding…' : 'Generating…'}</span>
              </div>
            )}
          </div>

          {/* All action buttons on right side down corner */}
          <div className="flex items-center gap-1.5 ml-auto">
            {/* Add feature button */}
            <div className="relative">
              <button 
                type="button"
                onClick={() => setShowAddMenu(!showAddMenu)} 
                title="Add feature or import"
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                  showAddMenu 
                    ? 'bg-[#262626] text-white border border-[#444]' 
                    : 'bg-[#181818] hover:bg-[#222] border border-[#2a2a2a] text-[#777] hover:text-white hover:border-[#444]'
                }`}
              >
                <Plus size={16} className={`transition-transform duration-200 ${showAddMenu ? 'rotate-45' : ''}`} />
              </button>

              {showAddMenu && (
                <div className="absolute bottom-full mb-2 right-0 w-56 bg-[#161616] border border-[#2a2a2a] rounded-xl shadow-2xl z-50 py-1.5 fade-in backdrop-blur-md">
                  <div className="px-3 py-1.5 text-[10px] font-semibold text-[#555] uppercase tracking-wider">
                    Add & Import
                  </div>
                  <button onClick={() => { setShowAddMenu(false); addBlankScreen(); }}
                    className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2.5 group">
                    <FilePlus size={14} className="text-[#888] group-hover:text-white transition-colors" />
                    <span>Add blank page</span>
                  </button>
                  <button onClick={() => { setShowAddMenu(false); setActiveModal('prd'); }}
                    className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2.5 group">
                    <FileText size={14} className="text-[#888] group-hover:text-white transition-colors" />
                    <span>Import PRD document</span>
                  </button>
                  <button onClick={() => { setShowAddMenu(false); setActiveModal('website'); }}
                    className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2.5 group">
                    <Link2 size={14} className="text-[#888] group-hover:text-white transition-colors" />
                    <span>Clone from website URL</span>
                  </button>
                  <button onClick={() => { setShowAddMenu(false); setActiveModal('figma'); }}
                    className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2.5 group">
                    <Figma size={14} className="text-[#888] group-hover:text-white transition-colors" />
                    <span>Import from Figma</span>
                  </button>
                  <button onClick={() => { setShowAddMenu(false); setActiveModal('codeimport'); }}
                    className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2.5 group">
                    <FileCode size={14} className="text-emerald-400 group-hover:text-emerald-300 transition-colors" />
                    <span>Upload code file</span>
                  </button>
                  <div className="h-px bg-[#262626] my-1" />
                  <button onClick={() => { setShowAddMenu(false); fileInputRef.current?.click(); }}
                    className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#222] text-[#ccc] flex items-center gap-2.5 group">
                    <Paperclip size={14} className="text-[#888] group-hover:text-white transition-colors" />
                    <span>Upload files</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mic button */}
            <button 
              type="button"
              onClick={handleMicClick}
              title={isListening ? 'Stop recording' : 'Record voice input'}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                isListening 
                  ? 'bg-red-500 text-white animate-pulse border border-red-400 shadow-[0_0_12px_rgba(239,68,68,0.5)]' 
                  : 'bg-[#181818] hover:bg-[#222] border border-[#2a2a2a] text-[#777] hover:text-white hover:border-[#444]'
              }`}
            >
              <Mic size={15} />
            </button>

            {/* Generate / Rebuild button */}
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || !prompt.trim()}
              className={`h-8 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                prompt.trim() && !generating
                  ? 'bg-white text-black hover:bg-neutral-200 shadow-md active:scale-95'
                  : 'bg-[#181818] text-[#777] border border-[#262626] cursor-not-allowed'
              }`}
            >
              {generating ? (
                <>
                  <RefreshCw size={13} className={`animate-spin ${prompt.trim() ? 'text-black' : 'text-[#888]'}`} />
                  <span>{modeIsRebuild ? 'Rebuilding…' : 'Generating…'}</span>
                </>
              ) : modeIsRebuild ? (
                <>
                  <Wand2 size={13} className={prompt.trim() && !generating ? 'text-black' : 'text-[#888]'} />
                  <span>Apply Changes</span>
                </>
              ) : (
                <>
                  <Send size={13} className={prompt.trim() && !generating ? 'text-black' : 'text-[#888]'} />
                  <span>Generate</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {(showTech || showAddMenu || showDesignMode || showModelDropdown) && (
        <div className="fixed inset-0 z-40" onClick={() => { setShowTech(false); setShowAddMenu(false); setShowDesignMode(false); setShowModelDropdown(false); }} />
      )}
    </div>
  );
}

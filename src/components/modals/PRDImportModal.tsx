'use client';
import { useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';
import {
  X,
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  RotateCcw,
  Layers,
  GitBranch,
  Palette,
  ClipboardList,
  ShieldCheck,
  Edit2,
  Image as ImageIcon,
  Sun,
  Moon,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as mammoth from 'mammoth';
import * as pdfjs from 'pdfjs-dist';
import { ALL_PROVIDERS } from '@/lib/providers';
import { extractPaletteFromImageFile, rebuildDesignSystemWithColors, switchDesignSystemTheme } from '@/lib/paletteExtractor';
import type { DocumentIntelligenceOutput } from '@/services/document-intelligence/schema';
import type {
  InformationArchitecture,
  ProductUnderstanding,
  ScreenInventoryOutput,
  ScreenSpecification,
  UserFlowsOutput,
} from '@/services/planning/schemas';
import type { DesignSystem } from '@/services/design-system/schema';
import type { DesignQAResult } from '@/services/design-qa';

pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

const STAGES = [
  '1. Upload PRD',
  '2. Analysis & Research',
  '3. App Structure',
  '4. User Flows',
  '5. Design System',
  '6. Screen Specs',
  '7. Generate App',
  '8. Design QA',
] as const;

export default function PRDImportModal() {
  const {
    setActiveModal,
    applyGeneration,
    techStack,
    targetPlatform,
    selectedModel,
    providerKeys,
    providerModels,
    myModels,
    theme,
    prdMemory,
    setPrdMemory,
    pendingPrdFile,
    setPendingPrdFile,
  } = useStore();

  const [step, setStep] = useState<number>(prdMemory?.completedStage ? Math.min(prdMemory.completedStage, 7) : 0);
  const [file, setFile] = useState<File | null>(null);
  const [parsedPages, setParsedPages] = useState<{ pageNumber: number; text: string }[]>([]);
  const [rawText, setRawText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [docIntel, setDocIntel] = useState<DocumentIntelligenceOutput | null>(
    (prdMemory?.docIntel as DocumentIntelligenceOutput) || null
  );
  const [researchBrief, setResearchBrief] = useState<string | null>(null);
  const [understanding, setUnderstanding] = useState<ProductUnderstanding | null>(
    (prdMemory?.understanding as ProductUnderstanding) || null
  );
  const [ia, setIa] = useState<InformationArchitecture | null>(
    (prdMemory?.ia as InformationArchitecture) || null
  );
  const [flows, setFlows] = useState<UserFlowsOutput | null>(
    (prdMemory?.flows as UserFlowsOutput) || null
  );
  const [inventory, setInventory] = useState<ScreenInventoryOutput | null>(
    (prdMemory?.inventory as ScreenInventoryOutput) || null
  );
  const [specs, setSpecs] = useState<ScreenSpecification[] | null>(
    (prdMemory?.specs as ScreenSpecification[]) || null
  );
  const [designSystem, setDesignSystem] = useState<DesignSystem | null>(
    (prdMemory?.designSystem as DesignSystem) || null
  );
  const [editingPalette, setEditingPalette] = useState(false);
  const [removedColorKeys, setRemovedColorKeys] = useState<string[]>([]);
  const [brandImagePreview, setBrandImagePreview] = useState<string | null>(null);
  const [extractedSwatches, setExtractedSwatches] = useState<string[]>([]);
  const [qaResults, setQaResults] = useState<DesignQAResult[]>(
    (prdMemory?.qaResults as DesignQAResult[]) || []
  );

  const close = () => setActiveModal('none');

  const getActiveProviderCredentials = () => {
    const target = (selectedModel || '').trim().toLowerCase();

    // 1. Check My Models exact match
    const fromMyModels = myModels.find((m) => m.modelName.toLowerCase() === target);
    if (fromMyModels) {
      const apiKey = providerKeys[fromMyModels.provider] || '';
      return {
        selectedProvider: fromMyModels.provider,
        selectedModelId: fromMyModels.modelId,
        providerApiKey: apiKey,
        accessMode: apiKey ? ('byok' as const) : ('managed' as const),
      };
    }

    // 2. Check dynamically loaded providerModels
    for (const [provName, list] of Object.entries(providerModels)) {
      const hit = (list || []).find(
        (m) => m.name.toLowerCase() === target || m.id.toLowerCase() === target
      );
      if (hit) {
        const apiKey = providerKeys[provName] || '';
        return {
          selectedProvider: provName,
          selectedModelId: hit.id,
          providerApiKey: apiKey,
          accessMode: apiKey ? ('byok' as const) : ('managed' as const),
        };
      }
    }

    // 3. Check static ALL_PROVIDERS catalog
    for (const prov of ALL_PROVIDERS) {
      const hit = prov.defaultModels.find(
        (m) => m.name.toLowerCase() === target || m.id.toLowerCase() === target
      );
      if (hit) {
        const apiKey = providerKeys[prov.name] || '';
        return {
          selectedProvider: prov.name,
          selectedModelId: hit.id,
          providerApiKey: apiKey,
          accessMode: apiKey ? ('byok' as const) : ('managed' as const),
        };
      }
    }

    const fallbackProvider = target.includes('openrouter')
      ? 'OpenRouter'
      : target.includes('nemotron')
        ? 'NVIDIA NIM'
        : 'Google AI Studio';
    const apiKey = providerKeys[fallbackProvider] || '';
    return {
      selectedProvider: fallbackProvider,
      selectedModelId: undefined,
      providerApiKey: apiKey,
      accessMode: apiKey ? ('byok' as const) : ('managed' as const),
    };
  };

  const extractDocument = async (uploadedFile: File) => {
    const ext = uploadedFile.name.split('.').pop()?.toLowerCase() || 'txt';
    if (ext === 'docx') {
      const arrayBuffer = await uploadedFile.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return { format: 'docx' as const, rawText: result.value, pages: [{ pageNumber: 1, text: result.value }] };
    }
    if (ext === 'pdf') {
      const arrayBuffer = await uploadedFile.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const pages: { pageNumber: number; text: string }[] = [];
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        pages.push({ pageNumber: i, text: pageText });
        fullText += pageText + '\n';
      }
      return { format: 'pdf' as const, rawText: fullText, pages };
    }
    const text = await uploadedFile.text();
    const format = ext === 'md' ? ('md' as const) : ext === 'json' ? ('json' as const) : ('txt' as const);
    return { format, rawText: text, pages: [{ pageNumber: 1, text }] };
  };

  const safeReadJson = async (res: Response) => {
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!contentType.includes('application/json')) {
      throw new Error(
        `Server returned HTTP ${res.status} (${contentType || 'non-JSON'}). Please check if the dev server is running cleanly.`
      );
    }
    return JSON.parse(text);
  };

  const runStageAnalyze = async (overrideFile?: File) => {
    const targetFile = overrideFile instanceof File ? overrideFile : file;
    if (!targetFile) return;
    setLoading(true);
    setError('');
    try {
      const extracted = await extractDocument(targetFile);
      if (!extracted.rawText.trim()) throw new Error('Document appears to be empty.');
      setRawText(extracted.rawText);
      setParsedPages(extracted.pages);

      const creds = getActiveProviderCredentials();
      const res = await fetch('/api/prd-pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: 'analyze',
          fileName: targetFile.name,
          format: extracted.format,
          pages: extracted.pages,
          selectedModel,
          ...creds,
        }),
      });
      const data = await safeReadJson(res);
      if (!res.ok || data.error) throw new Error(data.error || 'PRD analysis failed');

      setDocIntel(data.docIntel);
      setPrdMemory({
        fileName: targetFile.name,
        completedStage: 1,
        docIntel: data.docIntel,
        updatedAt: new Date().toISOString(),
      });
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze PRD');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!pendingPrdFile) return;
    const dropped = pendingPrdFile;
    setPendingPrdFile(null);
    setFile(dropped);
    setStep(0);
    void runStageAnalyze(dropped);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrdFile]);

  const runStagePlan = async () => {
    if (!docIntel) return;
    setLoading(true);
    setError('');
    try {
      const creds = getActiveProviderCredentials();
      const hasPerplexity = myModels.some(
        (m) => m.id === 'default-perplexity-web-app' || m.modelName.toLowerCase().includes('perplexity')
      );
      const res = await fetch('/api/prd-pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: 'plan',
          docIntel,
          selectedModel,
          usePerplexityResearch: hasPerplexity,
          openRouterApiKey: providerKeys['OpenRouter'] || '',
          ...creds,
        }),
      });
      const data = await safeReadJson(res);
      if (!res.ok || data.error) throw new Error(data.error || 'Planning stage failed');

      setUnderstanding(data.understanding);
      setResearchBrief(data.researchBrief || null);
      setIa(data.ia);
      setFlows(data.flows);
      setInventory(data.inventory);
      setSpecs(data.specs);
      setDesignSystem(data.designSystem);
      setPrdMemory({
        fileName: docIntel.fileName,
        completedStage: 2,
        docIntel,
        understanding: data.understanding,
        ia: data.ia,
        flows: data.flows,
        inventory: data.inventory,
        specs: data.specs,
        designSystem: data.designSystem,
        updatedAt: new Date().toISOString(),
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Planning failed');
    } finally {
      setLoading(false);
    }
  };

  const runStageGenerate = async () => {
    if (!docIntel || !understanding || !ia || !flows || !inventory || !specs || !designSystem) return;
    setLoading(true);
    setError('');
    setStep(6);
    try {
      const creds = getActiveProviderCredentials();
      const isImageModel = /\b(nano\s*banana|imagen)\b/i.test(selectedModel);
      const fallbackTextModel =
        myModels.find(
          (m) =>
            m.assignedWork.toLowerCase() !== 'image generation' &&
            !/\b(nano\s*banana|imagen)\b/i.test(m.modelName) &&
            !m.modelName.toLowerCase().includes('perplexity')
        )?.modelName || 'Gemini 3 Flash Preview';
      const imageModelEntry = myModels.find(
        (m) =>
          m.assignedWork.toLowerCase() === 'image generation' ||
          /\b(nano\s*banana|imagen)\b/i.test(m.modelName)
      );
      const res = await fetch('/api/prd-pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: 'generate',
          docIntel,
          understanding,
          ia,
          flows,
          inventory,
          specs,
          designSystem,
          techStack,
          targetPlatform,
          selectedModel: isImageModel ? fallbackTextModel : selectedModel,
          imageModelId: imageModelEntry?.modelId || '',
          googleApiKey: providerKeys['Google AI Studio'] || '',
          ...creds,
        }),
      });
      const data = await safeReadJson(res);
      if (!res.ok || data.error) throw new Error(data.error || 'Application generation failed');

      applyGeneration(data.screens, data.connections, data.projectName, data.description);
      const outputChars = (data.screens || []).reduce((acc: number, sc: { html?: string }) => acc + (sc.html?.length || 0), 0);
      useStore.getState().recordTokenUsage({
        provider: creds.selectedProvider,
        model: selectedModel || 'Gemini 3 Flash Preview',
        inputTokens: Math.max(1, Math.ceil((rawText.length || 2000) / 4)),
        outputTokens: Math.max(1, Math.ceil(outputChars / 4)),
        projectName: data.projectName || docIntel.fileName,
        taskType: 'PRD Generation',
      });
      setQaResults(data.qaResults || []);
      setPrdMemory({
        fileName: docIntel.fileName,
        completedStage: 7,
        docIntel,
        understanding,
        ia,
        flows,
        inventory,
        specs,
        designSystem,
        qaResults: data.qaResults,
        traceMap: data.traceMap,
        updatedAt: new Date().toISOString(),
      });
      setStep(7);
      toast.success(`Generated ${data.screens.length} role-aligned screens from PRD!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={close}>
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-[#0b0b0e] border border-[#262630] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1f1f26]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
              <FileText size={17} className="text-violet-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">PRD Intelligence &amp; Build Pipeline</h2>
              <p className="text-[11px] text-[#777]">8-Stage Reviewable Architecture · Zero Context Loss</p>
            </div>
          </div>
          <button onClick={close} className="w-8 h-8 rounded-lg flex items-center justify-center text-[#666] hover:text-white hover:bg-[#1a1a22]">
            <X size={16} />
          </button>
        </div>

        {/* Step Bar */}
        <div className="px-6 py-2.5 border-b border-[#1a1a22] bg-[#08080a] flex items-center gap-1.5 overflow-x-auto">
          {STAGES.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (idx <= step || (idx <= 5 && ia) || (idx === 7 && qaResults.length > 0)) setStep(idx);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                step === idx
                  ? 'bg-white text-black font-semibold'
                  : idx < step
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-[#14141c] text-[#666]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-red-300">
              <div className="flex items-center gap-2"><AlertCircle size={14} /><span>{error}</span></div>
              <button
                type="button"
                onClick={() => (step === 0 ? runStageAnalyze() : step === 1 ? runStagePlan() : runStageGenerate())}
                className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-[11px] font-semibold flex items-center gap-1"
              >
                <RotateCcw size={11} /> Retry
              </button>
            </div>
          )}

          {step === 0 && (
            <div className="space-y-4">
              <div
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
                }}
                onDragOver={(e) => e.preventDefault()}
                className="border-2 border-dashed border-[#2a2a35] rounded-xl p-10 flex flex-col items-center justify-center text-center hover:border-violet-500/50 cursor-pointer relative"
              >
                <input
                  type="file"
                  accept=".txt,.md,.json,.pdf,.docx"
                  onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
                <Upload size={24} className="text-[#888] mb-3" />
                <div className="text-sm font-medium text-white">
                  {file ? file.name : 'Click or drag your PRD document (PDF, DOCX, TXT, MD)'}
                </div>
                <div className="text-[11px] text-[#666] mt-1">
                  {file ? `${(file.size / 1024).toFixed(1)} KB ready for hierarchical extraction` : 'Supports multi-page 20–30+ page PRDs'}
                </div>
              </div>
              {parsedPages.length > 0 && (
                <div className="text-[11px] text-[#888]">Parsed {parsedPages.length} pages ({rawText.length.toLocaleString()} chars)</div>
              )}
            </div>
          )}

          {step === 1 && docIntel && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#121218] border border-[#22222e]">
                  <div className="text-[10px] text-[#777]">Pages</div>
                  <div className="text-lg font-bold text-white">{docIntel.totalPages}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#121218] border border-[#22222e]">
                  <div className="text-[10px] text-[#777]">Requirements</div>
                  <div className="text-lg font-bold text-white">{docIntel.requirements.length}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#121218] border border-[#22222e]">
                  <div className="text-[10px] text-[#777]">Roles</div>
                  <div className="text-lg font-bold text-white">{docIntel.roles.length}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#121218] border border-[#22222e]">
                  <div className="text-[10px] text-[#777]">Coverage</div>
                  <div className="text-lg font-bold text-emerald-400">{docIntel.coverage.coveragePercent}%</div>
                </div>
              </div>
              <div className="rounded-xl bg-[#101016] border border-[#22222e] p-3 max-h-72 overflow-y-auto space-y-2">
                {docIntel.requirements.map((req) => (
                  <div key={req.id} className="p-2.5 rounded-lg bg-[#16161f] border border-[#242432] flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-white">
                        <span className="font-mono text-violet-400 mr-2">{req.id}</span>
                        {req.title}
                      </div>
                      <div className="text-[11px] text-[#999] mt-0.5">{req.description}</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-black/50 border border-[#2c2c38] text-[#ccc] whitespace-nowrap">
                      {req.userRole} · {req.businessModule}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && ia && (
            <div className="space-y-3">
              {researchBrief && (
                <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-violet-300">Perplexity Research Brief</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-violet-500/20 text-violet-200">
                      Completed before planning
                    </span>
                  </div>
                  <div className="text-[11px] text-[#d4d4e0] whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                    {researchBrief}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Layers size={15} className="text-violet-400" /> Role-Based Portals ({ia.portals.length}) &amp; Screens ({ia.screens.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                {ia.portals.map((p) => (
                  <div key={p.portalId} className="p-3.5 rounded-xl bg-[#121218] border border-[#242430] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{p.portalName}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-violet-500/15 text-violet-300">{p.userRole}</span>
                    </div>
                    <div className="space-y-1 text-[11px] text-[#aaa]">
                      {p.modules.map((m) => (
                        <div key={m.moduleName}>• {m.moduleName} ({m.screenIds.length} screens)</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && flows && (
            <div className="space-y-3 max-h-80 overflow-y-auto">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <GitBranch size={15} className="text-cyan-400" /> User Flows ({flows.flows.length})
              </div>
              {flows.flows.map((f) => (
                <div key={f.flowId} className="p-3.5 rounded-xl bg-[#121218] border border-[#242430] space-y-2">
                  <div className="font-semibold text-white">{f.flowName} ({f.userRole})</div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#bbb]">
                    {f.steps.map((st, idx) => (
                      <span key={st.stepNumber} className="flex items-center gap-1">
                        <span className="px-2 py-0.5 rounded bg-[#1c1c26] border border-[#2e2e3c]">{st.screenName}</span>
                        {idx < f.steps.length - 1 && <ChevronRight size={12} className="text-[#666]" />}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 4 && designSystem && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Palette size={15} className="text-emerald-400" /> Shared Design System ({designSystem.themeMode})
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Light / Dark Theme Switcher */}
                  <div className="inline-flex items-center rounded-lg bg-[#16161f] border border-[#2c2c38] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        const updated = switchDesignSystemTheme(designSystem, 'light');
                        setDesignSystem(updated);
                        if (prdMemory) {
                          setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                        }
                        toast.success('Switched Design System to Light Theme');
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors ${
                        designSystem.themeMode === 'light'
                          ? 'bg-white text-black font-semibold'
                          : 'text-[#999] hover:text-white'
                      }`}
                    >
                      <Sun size={11} />
                      <span>Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = switchDesignSystemTheme(designSystem, 'dark');
                        setDesignSystem(updated);
                        if (prdMemory) {
                          setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                        }
                        toast.success('Switched Design System to Dark Theme');
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors ${
                        designSystem.themeMode === 'dark'
                          ? 'bg-violet-600 text-white font-semibold'
                          : 'text-[#999] hover:text-white'
                      }`}
                    >
                      <Moon size={11} />
                      <span>Dark</span>
                    </button>
                  </div>

                  <label className="px-3 py-1.5 rounded-lg bg-[#16161f] hover:bg-[#222230] border border-[#2c2c38] text-[11px] font-medium text-white flex items-center gap-1.5 cursor-pointer transition-colors">
                    <ImageIcon size={12} className="text-cyan-400" />
                    <span>Upload Logo / Palette</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const imgFile = e.target.files?.[0];
                        if (!imgFile) return;
                        try {
                          const extracted = await extractPaletteFromImageFile(imgFile);
                          setBrandImagePreview(extracted.dataUrl);
                          setExtractedSwatches(extracted.swatches);
                          const nextColors = {
                            ...designSystem.tokens.colors,
                            primary: extracted.primary,
                            primaryHover: extracted.primaryHover,
                            secondary: extracted.secondary,
                          };
                          const updated = rebuildDesignSystemWithColors(designSystem, nextColors);
                          setDesignSystem(updated);
                          if (prdMemory) {
                            setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                          }
                          toast.success('Design system colors updated from uploaded image!');
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Failed to extract palette');
                        }
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setEditingPalette((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                      editingPalette
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-[#16161f] hover:bg-[#222230] border-[#2c2c38] text-white'
                    }`}
                  >
                    <Edit2 size={12} />
                    <span>{editingPalette ? 'Done Editing' : 'Edit Palette'}</span>
                  </button>
                </div>
              </div>

              {brandImagePreview && (
                <div className="p-3 rounded-xl bg-[#121218] border border-[#242430] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={brandImagePreview}
                      alt="Uploaded logo or palette"
                      className="w-10 h-10 rounded-lg object-contain bg-black/40 border border-[#2a2a35] p-1"
                    />
                    <div>
                      <div className="text-[11px] font-semibold text-white">Extracted Brand Palette</div>
                      <div className="text-[10px] text-[#777]">Applied primary &amp; secondary tokens from your upload</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {extractedSwatches.map((sw) => (
                      <button
                        key={sw}
                        type="button"
                        title={`Set Primary to ${sw}`}
                        onClick={() => {
                          const updated = rebuildDesignSystemWithColors(designSystem, {
                            ...designSystem.tokens.colors,
                            primary: sw,
                            primaryHover: sw,
                          });
                          setDesignSystem(updated);
                          if (prdMemory) {
                            setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                          }
                          toast.success(`Primary color set to ${sw}`);
                        }}
                        className="w-6 h-6 rounded-md border border-white/25 hover:scale-110 transition-transform"
                        style={{ background: sw }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {Object.entries(designSystem.tokens.colors)
                  .filter(([k]) => !removedColorKeys.includes(k))
                  .slice(0, editingPalette ? 14 : 8)
                  .map(([k, hex]) => (
                  <div key={k} className="p-2.5 rounded-xl bg-[#121218] border border-[#242430] flex items-center gap-2.5 relative group">
                    {editingPalette ? (
                      <input
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#7c3aed'}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          const nextColors = {
                            ...designSystem.tokens.colors,
                            [k]: nextVal,
                          };
                          const updated = rebuildDesignSystemWithColors(designSystem, nextColors);
                          setDesignSystem(updated);
                          if (prdMemory) {
                            setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                          }
                        }}
                        className="w-7 h-7 rounded-md border border-white/20 bg-transparent cursor-pointer flex-shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-md border border-white/20 flex-shrink-0" style={{ background: hex }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="text-[11px] font-medium text-white truncate">{k}</div>
                        <button
                          type="button"
                          title={`Delete ${k} color`}
                          onClick={() => {
                            setRemovedColorKeys((prev) => (prev.includes(k) ? prev : [...prev, k]));
                          }}
                          className="p-1 rounded text-[#666] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                      {editingPalette ? (
                        <input
                          type="text"
                          value={hex}
                          onChange={(e) => {
                            const nextColors = {
                              ...designSystem.tokens.colors,
                              [k]: e.target.value,
                            };
                            const updated = rebuildDesignSystemWithColors(designSystem, nextColors);
                            setDesignSystem(updated);
                            if (prdMemory) {
                              setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                            }
                          }}
                          className="w-full mt-0.5 bg-black/50 border border-[#2a2a35] rounded px-1.5 py-0.5 text-[10px] font-mono text-white outline-none focus:border-white/40"
                        />
                      ) : (
                        <div className="text-[10px] font-mono text-[#777]">{hex}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {removedColorKeys.length > 0 && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#121218] border border-[#242430] text-[11px]">
                  <span className="text-[#888]">Removed {removedColorKeys.length} color token(s) from palette</span>
                  <button
                    type="button"
                    onClick={() => setRemovedColorKeys([])}
                    className="text-violet-400 hover:text-violet-300 font-medium flex items-center gap-1"
                  >
                    <RotateCcw size={11} />
                    <span>Restore All</span>
                  </button>
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#121218] border border-[#242430] space-y-1.5">
                <label className="block text-[11px] font-semibold text-white">
                  Color Palette &amp; Style Specification
                </label>
                <textarea
                  rows={2}
                  value={designSystem.paletteDescription || ''}
                  onChange={(e) => {
                    const updated: DesignSystem = {
                      ...designSystem,
                      paletteDescription: e.target.value,
                    };
                    setDesignSystem(updated);
                    if (prdMemory) {
                      setPrdMemory({ ...prdMemory, designSystem: updated, updatedAt: new Date().toISOString() });
                    }
                  }}
                  placeholder="Describe any custom color palette or visual rules (e.g. Use warm slate surfaces, emerald primary buttons, high-contrast tables, subtle gradients)..."
                  className="w-full bg-black/40 border border-[#2a2a35] rounded-lg px-3 py-2 text-[11px] text-white placeholder-[#555] outline-none focus:border-violet-500/60 resize-y"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#121218] border border-[#242430] text-[11px] text-[#aaa]">
                Shared Portal Shells: {designSystem.portalLayouts.map((l) => l.layoutName).join(', ')} · Header: {designSystem.tokens.layoutDimensions.headerHeight} · Sidebar: {designSystem.tokens.layoutDimensions.sidebarWidth}
              </div>
            </div>
          )}

          {step === 5 && specs && (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ClipboardList size={15} className="text-amber-400" /> Screen Specifications ({specs.length})
              </div>
              {specs.map((sp) => (
                <div key={sp.screenId} className="p-3 rounded-xl bg-[#121218] border border-[#242430] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{sp.screenName}</span>
                    <span className="text-[10px] text-[#888]">{sp.applicationShell} · {sp.targetUser}</span>
                  </div>
                  <div className="text-[11px] text-[#999]">{sp.screenObjective}</div>
                  <div className="text-[10px] font-mono text-violet-300">Reqs: {sp.requirementIds.join(', ') || 'Portal Core'}</div>
                </div>
              ))}
            </div>
          )}

          {step === 6 && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 size={28} className="text-violet-400 animate-spin" />
              <div className="text-sm font-semibold text-white">Generating Role-Based Portals &amp; Validating Design QA…</div>
              <div className="text-[11px] text-[#777]">Executing real backend stage with shared design system and context manager.</div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-3 max-h-80 overflow-y-auto">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck size={15} className="text-emerald-400" /> Design QA Validation Results ({qaResults.length} screens)
              </div>
              {qaResults.map((qa) => (
                <div key={qa.screenId} className="p-3 rounded-xl bg-[#121218] border border-[#242430] flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-white">{qa.screenName}</div>
                    <div className="text-[10px] text-[#888]">
                      {qa.issues.length === 0 ? 'All structural, shell, and navigation checks passed.' : qa.issues.map((i) => i.message).join(' ')}
                    </div>
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded uppercase ${
                    qa.status === 'passed'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : qa.status === 'fallback_generated'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-rose-500/15 text-rose-300'
                  }`}>
                    {qa.status} ({qa.score}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#1f1f26] flex items-center justify-between">
          <button onClick={close} className="px-4 py-2 rounded-lg text-xs text-[#888] hover:text-white">
            Close
          </button>
          <div className="flex items-center gap-2">
            {step === 0 && (
              <button
                type="button"
                disabled={!file || loading}
                onClick={() => runStageAnalyze()}
                className="px-4 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5"
              >
                {loading && <Loader2 size={12} className="animate-spin" />}
                Analyze PRD
              </button>
            )}
            {step === 1 && (
              <button
                type="button"
                disabled={loading}
                onClick={runStagePlan}
                className="px-4 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5"
              >
                {loading && <Loader2 size={12} className="animate-spin" />}
                Build Architecture &amp; Design System
              </button>
            )}
            {step >= 2 && step <= 4 && (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                className="px-4 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-semibold"
              >
                Next Stage →
              </button>
            )}
            {step === 5 && (
              <button
                type="button"
                disabled={loading}
                onClick={runStageGenerate}
                className="px-4 py-2 rounded-lg bg-violet-500 hover:bg-violet-600 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {loading && <Loader2 size={12} className="animate-spin" />}
                Generate Application &amp; Run Design QA
              </button>
            )}
            {step === 7 && (
              <button
                type="button"
                onClick={close}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-semibold flex items-center gap-1.5"
              >
                <CheckCircle2 size={13} /> Open Canvas
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

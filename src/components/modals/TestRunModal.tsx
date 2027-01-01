'use client';
import { useState, useRef, useMemo } from 'react';
import { useStore } from '@/store/useStore';
import type {
  DetectedProjectInfo,
  TestCategoryId,
  TestConfig,
  TestIssue,
  TestRunRecord,
} from '@/types/testRun';
import {
  X, FlaskConical, Play, Upload, CheckCircle2, AlertTriangle,
  Wrench, Code2, Copy, Check, Download, Loader2, Shield,
  Gauge, Search, Accessibility, Layers, RefreshCw, Sparkles,
  FileCode, History, Terminal, FileText, Eye, ThumbsUp, ThumbsDown,
  ChevronRight, Sliders, ArrowLeft, Bot, Send
} from 'lucide-react';
import toast from 'react-hot-toast';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

interface UploadedFile {
  path: string;
  content: string;
}

const ALL_CATEGORIES: { id: TestCategoryId; label: string }[] = [
  { id: 'functional', label: 'Functional Testing' },
  { id: 'performance', label: 'Performance Testing' },
  { id: 'code_quality', label: 'Code Quality Testing' },
  { id: 'seo', label: 'SEO Testing' },
  { id: 'security', label: 'Security Testing' },
  { id: 'compatibility', label: 'Compatibility Testing' },
  { id: 'accessibility', label: 'Accessibility Testing' },
  { id: 'regression', label: 'Regression Testing' },
];

const CODE_EXTENSIONS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'html', 'htm', 'css', 'scss',
  'json', 'md', 'vue', 'svelte', 'py', 'go', 'rs', 'java', 'php', 'rb',
]);
const SKIP_DIRS = ['node_modules/', '.next/', '.git/', 'dist/', 'build/', '.turbo/'];
const MAX_ARCHIVE_BYTES = 250 * 1024 * 1024;

const TESTING_MODELS = [
  { id: 'Flint 1.1', label: 'Flint 1.1 (Free — Coding & test generation)' },
  { id: 'Nemotron 3.5 Lightning', label: 'Nemotron 3.5 Lightning (Free — High-volume QA)' },
  { id: 'Nemotron 3 Nano Omni', label: 'Nemotron 3 Nano Omni (Free — Multimodal evidence)' },
  { id: 'Raven-1', label: 'Raven-1 (Free — Agent execution evaluation)' },
];

function getCategoryIcon(id: TestCategoryId) {
  switch (id) {
    case 'functional': return <Sparkles size={14} className="text-emerald-400" />;
    case 'performance': return <Gauge size={14} className="text-sky-400" />;
    case 'code_quality': return <Code2 size={14} className="text-violet-400" />;
    case 'seo': return <Search size={14} className="text-amber-400" />;
    case 'security': return <Shield size={14} className="text-rose-400" />;
    case 'compatibility': return <Layers size={14} className="text-cyan-400" />;
    case 'accessibility': return <Accessibility size={14} className="text-indigo-400" />;
    case 'regression': return <RefreshCw size={14} className="text-teal-400" />;
  }
}

function severityBadgeClass(sev: string) {
  if (sev === 'critical') return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  if (sev === 'high') return 'bg-orange-500/15 text-orange-400 border-orange-500/30';
  if (sev === 'medium') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
}

export default function TestRunModal({ standalone = false }: { standalone?: boolean }) {
  const {
    screens, projectName, activeProjectId, theme,
    testRuns, addTestRun, updateTestRun, setActiveModal, setTestRunMode,
    updateScreen, updateCustomProjectFile, pushHistory,
  } = useStore();

  const projectKey = activeProjectId || projectName || 'default';

  const [testModel, setTestModel] = useState<string>(TESTING_MODELS[0].id);
  const [showQaPanel, setShowQaPanel] = useState(true);
  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaMessages, setQaMessages] = useState<{ id: string; role: 'user' | 'assistant'; content: string }[]>([]);
  const [activeTab, setActiveTab] = useState<'setup' | 'overview' | 'cases' | 'issues' | 'logs' | 'history'>('setup');
  const [sourceType, setSourceType] = useState<'aardha' | 'external'>(screens.length > 0 ? 'aardha' : 'external');
  const [externalFiles, setExternalFiles] = useState<UploadedFile[]>([]);
  const [externalProjectName, setExternalProjectName] = useState('External Project');

  const [config, setConfig] = useState<TestConfig>({
    categories: ALL_CATEGORIES.map(c => c.id),
    environment: 'preview',
    appUrl: '',
    browser: 'chromium',
    viewport: 'all',
    timeoutMs: 30000,
    headless: true,
    parallel: true,
  });

  const [running, setRunning] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [currentRun, setCurrentRun] = useState<TestRunRecord | null>(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<TestCategoryId | 'all'>('all');
  const [reviewingIssue, setReviewingIssue] = useState<TestIssue | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const projectHistory = useMemo(
    () => testRuns.filter(r => r.projectKey === projectKey),
    [testRuns, projectKey]
  );

  // Client-side preview of detected external project info before running
  const previewExternalInfo: DetectedProjectInfo | null = useMemo(() => {
    if (sourceType !== 'external' || externalFiles.length === 0) return null;
    const pkg = externalFiles.find(f => f.path.toLowerCase().endsWith('package.json'));
    let framework = 'Web App';
    let language = externalFiles.some(f => f.path.endsWith('.ts') || f.path.endsWith('.tsx')) ? 'TypeScript' : 'JavaScript / HTML';
    let scripts: string[] = ['dev', 'build'];
    if (pkg) {
      try {
        const parsed = JSON.parse(pkg.content);
        const deps = { ...(parsed.dependencies || {}), ...(parsed.devDependencies || {}) };
        if (deps.next) framework = 'Next.js';
        else if (deps.react) framework = 'React';
        else if (deps.vue) framework = 'Vue.js';
        if (parsed.scripts) scripts = Object.keys(parsed.scripts);
      } catch { /* ignore */ }
    } else if (externalFiles.some(f => f.path.endsWith('.py'))) {
      language = 'Python';
      framework = 'Python';
    }
    const pm = externalFiles.some(f => f.path.endsWith('pnpm-lock.yaml'))
      ? 'pnpm'
      : externalFiles.some(f => f.path.endsWith('yarn.lock'))
      ? 'yarn'
      : 'npm';
    return {
      name: externalProjectName,
      language,
      framework,
      packageManager: pm,
      scripts,
      fileCount: externalFiles.length,
      totalSizeBytes: externalFiles.reduce((a, b) => a + b.content.length, 0),
      routes: [],
      apis: [],
    };
  }, [sourceType, externalFiles, externalProjectName]);

  const close = () => {
    if (running) return;
    if (standalone) {
      setTestRunMode(false);
    } else {
      setActiveModal('none');
    }
  };

  const toggleCategory = (id: TestCategoryId) => {
    setConfig(prev => {
      const exists = prev.categories.includes(id);
      const next = exists ? prev.categories.filter(c => c !== id) : [...prev.categories, id];
      return { ...prev, categories: next };
    });
  };

  const handleUploadZipOrFiles = async (fileList: FileList) => {
    setError('');
    const collected: UploadedFile[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (f.size > MAX_ARCHIVE_BYTES) {
        setError(`File "${f.name}" exceeds the 250 MB limit.`);
        return;
      }

      if (f.name.toLowerCase().endsWith('.zip')) {
        setExternalProjectName(f.name.replace(/\.zip$/i, ''));
        try {
          const zip = await JSZip.loadAsync(await f.arrayBuffer());
          for (const entry of Object.values(zip.files)) {
            if (entry.dir) continue;
            const norm = entry.name.replace(/\\/g, '/');
            if (norm.startsWith('/') || norm.includes('..')) continue; // Block zip-slip traversal
            if (SKIP_DIRS.some(d => norm.toLowerCase().includes(d))) continue;
            const ext = norm.toLowerCase().split('.').pop() || '';
            if (!CODE_EXTENSIONS.has(ext)) continue;
            const content = await entry.async('string');
            if (content.trim()) collected.push({ path: norm, content });
          }
        } catch {
          setError(`Failed to extract archive "${f.name}". Ensure it is a valid .zip file.`);
          return;
        }
      } else {
        const relPath = ((f as any).webkitRelativePath || f.name).replace(/\\/g, '/');
        if (relPath.includes('..')) continue;
        const content = await f.text();
        if (content.trim()) collected.push({ path: relPath, content });
      }
    }

    if (collected.length === 0) {
      setError('No valid source files found. Upload a project .zip or code files (.tsx, .ts, .js, .html, .css, .json, .py).');
      return;
    }

    setExternalFiles(collected.slice(0, 200));
    setSourceType('external');
    toast.success(`Extracted ${collected.length} files into isolated workspace`);
  };

  const executeTestRun = async (
    overrideScreens?: typeof screens,
    overrideFiles?: UploadedFile[],
    prevFailed: string[] = [],
    overrideCategories?: TestCategoryId[]
  ) => {
    if (running) return;
    const runConfig = overrideCategories ? { ...config, categories: overrideCategories } : config;
    if (runConfig.categories.length === 0) {
      setError('Select at least one testing category.');
      return;
    }

    const activeScreens = overrideScreens || screens;
    const activeFiles = overrideFiles || externalFiles;

    if (sourceType === 'aardha' && activeScreens.length === 0) {
      setError('Current Ardra project has no screens. Generate screens first or upload an external project.');
      return;
    }
    if (sourceType === 'external' && activeFiles.length === 0) {
      setError('Please upload an external project .zip or code files first.');
      return;
    }

    setRunning(true);
    setError('');
    setActiveStage(0);
    setActiveTab('overview');

    const timer = setInterval(() => {
      setActiveStage(prev => (prev < config.categories.length - 1 ? prev + 1 : prev));
    }, 550);

    try {
      const res = await fetch('/api/test-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType,
          screens: sourceType === 'aardha' ? activeScreens : [],
          files: sourceType === 'external' ? activeFiles : [],
          projectName: sourceType === 'aardha' ? projectName : externalProjectName,
          projectKey,
          selectedModel: testModel,
          config: runConfig,
          previousFailedNames: prevFailed,
        }),
      });

      clearInterval(timer);
      const data: TestRunRecord & { error?: string } = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || `Server error: ${res.status}`);

      setCurrentRun(data);
      addTestRun(data);
      toast.success(`Test Run complete — Quality Score ${data.overallScore}%`);
    } catch (err) {
      clearInterval(timer);
      setError(err instanceof Error ? err.message : 'Test execution failed');
    } finally {
      clearInterval(timer);
      setRunning(false);
    }
  };

  const setIssueFixStatus = (issueId: string, status: 'approved' | 'rejected') => {
    if (!currentRun) return;
    const updatedIssues = currentRun.issues.map(iss =>
      iss.id === issueId ? { ...iss, fixStatus: status } : iss
    );
    const updatedRun = { ...currentRun, issues: updatedIssues };
    setCurrentRun(updatedRun);
    updateTestRun(currentRun.id, { issues: updatedIssues });
    if (reviewingIssue?.id === issueId) {
      setReviewingIssue({ ...reviewingIssue, fixStatus: status });
    }
  };

  const applyApprovedFixesAndRerun = async (overrideIssues?: TestIssue[]) => {
    if (!currentRun) return;
    const issuesList = overrideIssues || currentRun.issues;
    const approved = issuesList.filter(i => i.fixStatus === 'approved' && i.proposedCode);
    if (approved.length === 0) {
      toast.error('Approve at least one fix with a code patch first.');
      return;
    }

    // Always create a recoverable backup snapshot before modifying project
    pushHistory('Backup before AI Auto-Fix');

    let nextScreens = [...screens];
    let nextFiles = [...externalFiles];

    for (const iss of approved) {
      if (iss.targetType === 'screen' && iss.proposedCode) {
        updateScreen(iss.targetId, { html: iss.proposedCode });
        nextScreens = nextScreens.map(s => (s.id === iss.targetId ? { ...s, html: iss.proposedCode! } : s));
      } else if (iss.targetType === 'file' && iss.proposedCode) {
        updateCustomProjectFile(iss.targetId, iss.proposedCode);
        nextFiles = nextFiles.map(f => (f.path === iss.targetId ? { ...f, content: iss.proposedCode! } : f));
      }
    }

    if (sourceType === 'external') {
      setExternalFiles(nextFiles);
    }

    const updatedIssues = issuesList.map(iss =>
      iss.fixStatus === 'approved' && iss.proposedCode ? { ...iss, fixStatus: 'applied' as const } : iss
    );
    updateTestRun(currentRun.id, { issues: updatedIssues });
    setCurrentRun({ ...currentRun, issues: updatedIssues });

    toast.success(`Backup saved & ${approved.length} approved fix(es) applied! Re-running tests…`);
    const prevFailed = currentRun.categories.flatMap(c => c.testCases.filter(tc => tc.status === 'failed').map(tc => tc.name));
    await executeTestRun(nextScreens, nextFiles, prevFailed);
  };

  const handleQaSend = async (customPrompt?: string) => {
    const text = (customPrompt ?? qaInput).trim();
    if (!text || qaLoading) return;

    const userMsg = { id: Date.now().toString(), role: 'user' as const, content: text };
    setQaMessages(prev => [...prev, userMsg]);
    if (!customPrompt) setQaInput('');
    setQaLoading(true);

    const pushReply = (content: string) => {
      setQaMessages(prev => [...prev, { id: `${Date.now()}-a`, role: 'assistant', content }]);
    };

    try {
      const lower = text.toLowerCase();

      // 1. Run / Re-run tests action
      if (/\b(run|start|execute|re-?run)\b.*\b(test|tests|suite|qa|security|seo|performance|functional|accessibility|compatibility|regression)\b/i.test(lower)) {
        const matchedCats = ALL_CATEGORIES.filter(c =>
          lower.includes(c.id.replace('_', ' ')) || lower.includes(c.label.toLowerCase().split(' ')[0])
        ).map(c => c.id);
        const catsToRun = matchedCats.length > 0 ? matchedCats : ALL_CATEGORIES.map(c => c.id);
        if (matchedCats.length > 0) {
          setConfig(prev => ({ ...prev, categories: catsToRun }));
        }
        pushReply(`Starting **${catsToRun.length} test suite(s)** (${catsToRun.join(', ')}) using **${testModel}**...`);
        await executeTestRun(undefined, undefined, [], catsToRun);
        return;
      }

      // 2. Auto-fix issues action
      if (/\b(fix|auto-?fix|approve|apply)\b.*\b(issue|issues|error|errors|bug|bugs|fix|fixes|critical|high|all)\b/i.test(lower)) {
        if (!currentRun) {
          pushReply('No test run results yet. Say **"Run all tests"** first so I can detect and fix issues.');
          return;
        }
        const onlyCritical = /\bcritical\b/.test(lower);
        const fixable = currentRun.issues.filter(i =>
          i.proposedCode && i.fixStatus !== 'applied' && (!onlyCritical || i.severity === 'critical')
        );
        if (fixable.length === 0) {
          pushReply('No pending auto-fixable issues found in the current test run.');
          return;
        }
        const fixIds = new Set(fixable.map(f => f.id));
        const approvedList = currentRun.issues.map(i =>
          fixIds.has(i.id) ? { ...i, fixStatus: 'approved' as const } : i
        );
        setCurrentRun({ ...currentRun, issues: approvedList });
        updateTestRun(currentRun.id, { issues: approvedList });
        pushReply(`Applying **${fixable.length} fix(es)** (backup saved first) and re-running tests to verify...`);
        await applyApprovedFixesAndRerun(approvedList);
        return;
      }

      // 3. Export PDF / Download Scripts
      if (/\b(export|download)\b.*\b(pdf|report|script|scripts|zip)\b/i.test(lower)) {
        if (!currentRun) {
          pushReply('Run tests first before exporting a report or downloading scripts.');
          return;
        }
        if (/pdf|report/.test(lower)) {
          exportPdfReport();
          pushReply('Opened the **PDF Test Report** export view.');
        } else {
          await downloadTestSuite();
          pushReply('Downloaded the **test scripts & report ZIP**.');
        }
        return;
      }

      // 4. General QA chat / script generation / issue explanation via selected Testing Model
      const runSummary = currentRun
        ? `\n\nActive Test Run Summary:\n- Score: ${currentRun.overallScore}%\n- Passed: ${currentRun.passedTests}/${currentRun.totalTests}, Failed: ${currentRun.failedTests}\n- Issues (${currentRun.issues.length}): ${currentRun.issues.slice(0, 8).map(i => `[${i.severity}] ${i.title} (${i.affectedTarget})`).join('; ')}`
        : '\n\nNo test run executed yet.';

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            ...qaMessages.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content: `${text}${runSummary}` },
          ],
          screens: sourceType === 'aardha' ? screens : [],
          projectName: sourceType === 'aardha' ? projectName : externalProjectName,
          techStack: currentRun?.detectedInfo?.framework || 'Next.js',
          selectedModel: testModel,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Assistant request failed');
      pushReply(data.message);
    } catch (err) {
      pushReply(`Error: ${err instanceof Error ? err.message : 'Could not complete request.'}`);
    } finally {
      setQaLoading(false);
    }
  };

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 1600);
  };

  const exportPdfReport = () => {
    if (!currentRun) return;
    const win = window.open('', '_blank', 'width=1000,height=800');
    if (!win) {
      toast.error('Please allow popups to export the PDF report.');
      return;
    }

    const appliedFixes = currentRun.issues.filter(i => i.fixStatus === 'applied');
    const remainingIssues = currentRun.issues.filter(i => i.fixStatus !== 'applied');
    const failedCases = currentRun.categories.flatMap(c => c.testCases.filter(tc => tc.status === 'failed'));

    win.document.write(`<!DOCTYPE html><html><head><title>${currentRun.projectName} — Test Report</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; color: #111827; padding: 32px; line-height: 1.5; }
        h1 { margin: 0 0 4px 0; font-size: 22px; }
        h2 { margin: 24px 0 10px 0; font-size: 16px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
        .meta { color: #6b7280; font-size: 12px; margin-bottom: 20px; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
        .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
        .val { font-size: 20px; font-weight: 700; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
        th, td { border: 1px solid #e5e7eb; padding: 8px; text-align: left; }
        th { background: #f9fafb; }
        pre { background: #f3f4f6; padding: 10px; border-radius: 6px; font-size: 11px; overflow-x: auto; }
      </style></head><body>
      <h1>Test Run Report — ${currentRun.projectName}</h1>
      <div class="meta">Source: ${currentRun.sourceType.toUpperCase()} | Framework: ${currentRun.detectedInfo.framework} (${currentRun.detectedInfo.language}) | Browser: ${currentRun.config.browser} | Viewport: ${currentRun.config.viewport} | Date: ${new Date(currentRun.completedAt).toLocaleString()}</div>
      <div class="grid">
        <div class="card"><div>Quality Score</div><div class="val">${currentRun.overallScore}%</div></div>
        <div class="card"><div>Total Tests</div><div class="val">${currentRun.totalTests}</div></div>
        <div class="card"><div>Passed / Failed</div><div class="val">${currentRun.passedTests} / ${currentRun.failedTests}</div></div>
        <div class="card"><div>Applied Fixes</div><div class="val">${appliedFixes.length}</div></div>
      </div>
      <h2>Category Results</h2>
      <table><tr><th>Category</th><th>Tests</th><th>Passed</th><th>Failed</th><th>Score</th><th>Summary</th></tr>
      ${currentRun.categories.map(c => `<tr><td>${c.name}</td><td>${c.totalTests}</td><td>${c.passedTests}</td><td>${c.failedTests}</td><td>${c.score}%</td><td>${c.summary}</td></tr>`).join('')}
      </table>
      <h2>Failed Test Cases (${failedCases.length})</h2>
      ${failedCases.length ? failedCases.map(fc => `<p><strong>${fc.name}</strong> (${fc.categoryId}): ${fc.errorDetails || 'Failed'}</p>`).join('') : '<p>No failed test cases.</p>'}
      <h2>Identified &amp; Remaining Issues (${remainingIssues.length})</h2>
      ${remainingIssues.map(i => `<p><strong>[${i.severity.toUpperCase()}] ${i.title}</strong> (${i.affectedTarget}) — ${i.recommendedSolution}</p>`).join('') || '<p>None</p>'}
      <h2>Applied Fixes (${appliedFixes.length})</h2>
      ${appliedFixes.map(i => `<p><strong>${i.title}</strong> (${i.affectedTarget}) — ${i.recommendedSolution}</p>`).join('') || '<p>None applied yet.</p>'}
      <h2>Generated Automation Test Scripts</h2>
      ${currentRun.categories.flatMap(c => c.testCases.map(tc => `<div><strong>${tc.name}</strong><pre>${tc.script.replace(/</g, '&lt;')}</pre></div>`)).join('')}
      <script>window.onload = function(){ window.print(); };</script>
      </body></html>`);
    win.document.close();
  };

  const downloadTestSuite = async () => {
    if (!currentRun) return;
    const zip = new JSZip();
    currentRun.categories.forEach(cat => {
      cat.testCases.forEach(tc => {
        zip.file(`tests/${cat.id}/${tc.id}.spec.ts`, tc.script);
      });
    });
    zip.file('test-report.json', JSON.stringify(currentRun, null, 2));
    const blob = await zip.generateAsync({ type: 'blob' });
    saveAs(blob, `${currentRun.projectName.toLowerCase().replace(/\s+/g, '-')}-tests.zip`);
    toast.success('Downloaded test scripts & report!');
  };

  const isLight = !standalone && theme === 'light';
  const bgModal = standalone ? 'bg-black text-white' : 'bg-[#0e0e12] border-[#262630] text-white';
  const bgPanel = standalone ? 'bg-[#0a0a0f] border-[#22222d]' : 'bg-[#13131a] border-[#22222d]';

  const innerContent = (
    <div
      className={
        standalone
          ? `w-full h-full flex flex-col overflow-hidden ${bgModal}`
          : `w-full max-w-6xl h-[92vh] border rounded-2xl shadow-2xl flex flex-col overflow-hidden ${bgModal}`
      }
      onClick={(e) => e.stopPropagation()}
    >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1f1f28] bg-black flex-shrink-0">
          <div className="flex items-center gap-3">
            {standalone && (
              <button
                onClick={close}
                disabled={running}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#14141a] border border-[#2a2a36] text-white hover:border-white/30 transition-colors disabled:opacity-30"
              >
                <ArrowLeft size={13} />
                <span>Back to Canvas</span>
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-[#14141a] border border-[#2c2c38] flex items-center justify-center">
              <FlaskConical size={17} className="text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Test Run — AI Application Testing &amp; Auto-Fix</h2>
              <p className="text-[11px] text-[#888]">
                Automated QA suite, script generator, safe review/apply fixes &amp; PDF reporting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowQaPanel(v => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                showQaPanel
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#1a1a22] hover:bg-[#242430] text-[#ddd] border-[#2e2e3a]'
              }`}
            >
              <Bot size={13} />
              <span className="hidden sm:inline">QA Assistant</span>
            </button>
            {currentRun && (
              <>
                <button
                  onClick={exportPdfReport}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1a1a22] hover:bg-[#242430] text-[#ddd] border border-[#2e2e3a] transition-colors"
                >
                  <FileText size={13} />
                  <span className="hidden sm:inline">Export PDF</span>
                </button>
                <button
                  onClick={downloadTestSuite}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1a1a22] hover:bg-[#242430] text-[#ddd] border border-[#2e2e3a] transition-colors"
                >
                  <Download size={13} />
                  <span className="hidden sm:inline">Download Scripts</span>
                </button>
              </>
            )}
            <button
              onClick={close}
              disabled={running}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-[#666] hover:text-white hover:bg-[#222] transition-colors disabled:opacity-30"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2 border-b border-[#1c1c24] bg-black flex flex-wrap items-center justify-between gap-2 overflow-x-auto flex-shrink-0">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'setup', label: 'Setup & Config', icon: Sliders },
              { id: 'overview', label: 'Dashboard', icon: Gauge, disabled: !currentRun && !running },
              { id: 'cases', label: `Test Cases${currentRun ? ` (${currentRun.totalTests})` : ''}`, icon: Code2, disabled: !currentRun },
              { id: 'issues', label: `Issues & Auto-Fix${currentRun ? ` (${currentRun.issues.length})` : ''}`, icon: Wrench, disabled: !currentRun },
              { id: 'logs', label: 'Execution Logs', icon: Terminal, disabled: !currentRun && !running },
              { id: 'history', label: `History (${projectHistory.length})`, icon: History },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  disabled={t.disabled}
                  onClick={() => setActiveTab(t.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-35 disabled:pointer-events-none ${
                    active
                      ? 'bg-violet-600 text-white'
                      : 'text-[#888] hover:text-white hover:bg-[#1b1b24]'
                  }`}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <select
              value={testModel}
              onChange={(e) => setTestModel(e.target.value)}
              disabled={running}
              title="Select Testing Model"
              className="h-8 px-2.5 rounded-lg text-xs bg-[#111116] border border-[#2a2a36] text-white outline-none focus:border-emerald-500/60 max-w-[230px]"
            >
              {TESTING_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              onClick={() => executeTestRun()}
              disabled={running}
              className="flex items-center gap-2 h-8 px-4 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors flex-shrink-0 whitespace-nowrap"
            >
              {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} className="fill-white" />}
              <span>{running ? 'Running Tests…' : 'Run the Test'}</span>
            </button>
          </div>
        </div>

        {/* Body + Right QA Assistant Prompt Panel */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
              {error}
            </div>
          )}

          {/* ── TAB 1: SETUP & CONFIGURATION ──────────────────────────────── */}
          {activeTab === 'setup' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Source Selection */}
              <div className={`border rounded-xl p-5 space-y-4 ${bgPanel}`}>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#888]">1. Application Source</div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => setSourceType('aardha')}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      sourceType === 'aardha'
                        ? 'bg-violet-600/15 border-violet-500/60'
                        : 'bg-[#0e0e13] border-[#252530] hover:border-[#3a3a48]'
                    }`}
                  >
                    <div className="text-xs font-semibold">Current Ardra Project</div>
                    <div className="text-[11px] text-[#777] mt-0.5">{projectName} ({screens.length} screens)</div>
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      sourceType === 'external'
                        ? 'bg-emerald-600/15 border-emerald-500/60'
                        : 'bg-[#0e0e13] border-[#252530] hover:border-[#3a3a48]'
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <Upload size={13} className="text-emerald-400" />
                      <span>Upload Project (.zip / code)</span>
                    </div>
                    <div className="text-[11px] text-[#777] mt-0.5">
                      {externalFiles.length > 0 ? `${externalFiles.length} files ready` : 'External app up to 250 MB'}
                    </div>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".zip,.tsx,.ts,.jsx,.js,.html,.htm,.css,.scss,.json,.vue,.svelte,.py,.md"
                  onChange={(e) => e.target.files && handleUploadZipOrFiles(e.target.files)}
                  className="hidden"
                />

                {sourceType === 'external' && previewExternalInfo && (
                  <div className="bg-[#0b0b10] border border-[#22222c] rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="font-semibold text-emerald-400">Detected External Project</div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[#bbb]">
                      <div>Language: <span className="text-white">{previewExternalInfo.language}</span></div>
                      <div>Framework: <span className="text-white">{previewExternalInfo.framework}</span></div>
                      <div>Package Mgr: <span className="text-white">{previewExternalInfo.packageManager}</span></div>
                      <div>Files: <span className="text-white">{previewExternalInfo.fileCount}</span></div>
                    </div>
                    <div className="text-[11px] text-[#888]">
                      Scripts: <span className="font-mono text-[#ccc]">{previewExternalInfo.scripts.join(', ')}</span>
                    </div>
                  </div>
                )}

                {sourceType === 'aardha' && (
                  <div className="bg-[#0b0b10] border border-[#22222c] rounded-xl p-3.5 text-xs space-y-1.5">
                    <div className="font-semibold text-violet-300">Active Ardra Workspace</div>
                    <div className="text-[11px] text-[#aaa]">
                      Project: <span className="text-white">{projectName}</span> • Screens: <span className="text-white">{screens.length}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {screens.slice(0, 8).map(s => (
                        <span key={s.id} className="px-2 py-0.5 rounded bg-[#181822] text-[10px] text-[#bbb] border border-[#282834]">
                          {s.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Configuration */}
              <div className={`border rounded-xl p-5 space-y-4 ${bgPanel}`}>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#888]">2. Testing Configuration</div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium">Testing Categories</span>
                    <button
                      onClick={() => setConfig(p => ({ ...p, categories: p.categories.length === ALL_CATEGORIES.length ? [] : ALL_CATEGORIES.map(c => c.id) }))}
                      className="text-[11px] text-violet-400 hover:underline"
                    >
                      {config.categories.length === ALL_CATEGORIES.length ? 'Deselect all' : 'Select all'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ALL_CATEGORIES.map(cat => {
                      const checked = config.categories.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] text-left transition-colors ${
                            checked
                              ? 'bg-violet-500/15 border-violet-500/40 text-white'
                              : 'bg-[#0e0e13] border-[#252530] text-[#777]'
                          }`}
                        >
                          {getCategoryIcon(cat.id)}
                          <span className="truncate">{cat.label.replace(' Testing', '')}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[10px] text-[#888] mb-1">Environment</label>
                    <select
                      value={config.environment}
                      onChange={e => setConfig(p => ({ ...p, environment: e.target.value as any }))}
                      className="w-full bg-[#0c0c11] border border-[#252530] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    >
                      <option value="preview">Preview Sandbox</option>
                      <option value="local">Local Dev</option>
                      <option value="staging">Staging</option>
                      <option value="production">Production (Read-Only)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#888] mb-1">Browser Engine</label>
                    <select
                      value={config.browser}
                      onChange={e => setConfig(p => ({ ...p, browser: e.target.value as any }))}
                      className="w-full bg-[#0c0c11] border border-[#252530] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    >
                      <option value="chromium">Chromium</option>
                      <option value="firefox">Firefox</option>
                      <option value="webkit">WebKit (Safari)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#888] mb-1">Viewport</label>
                    <select
                      value={config.viewport}
                      onChange={e => setConfig(p => ({ ...p, viewport: e.target.value as any }))}
                      className="w-full bg-[#0c0c11] border border-[#252530] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    >
                      <option value="all">All Viewports</option>
                      <option value="desktop">Desktop (1440×900)</option>
                      <option value="tablet">Tablet (768×1024)</option>
                      <option value="mobile">Mobile (375×812)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#888] mb-1">Application URL (optional)</label>
                    <input
                      value={config.appUrl}
                      onChange={e => setConfig(p => ({ ...p, appUrl: e.target.value }))}
                      placeholder="https://..."
                      className="w-full bg-[#0c0c11] border border-[#252530] rounded-lg px-2.5 py-1.5 text-xs outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── RUNNING ANIMATION & PIPELINE ──────────────────────────────── */}
          {activeTab === 'overview' && running && (
            <div className="max-w-2xl mx-auto py-10 space-y-6">
              <div className="flex flex-col items-center text-center space-y-2">
                <Loader2 size={28} className="text-emerald-400 animate-spin" />
                <div className="text-sm font-semibold">Executing Automated QA Pipeline…</div>
                <div className="w-full bg-[#181822] h-2 rounded-full overflow-hidden border border-[#242432]">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-500"
                    style={{ width: `${Math.round(((activeStage + 1) / Math.max(1, config.categories.length)) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {config.categories.map((cid, idx) => {
                  const done = idx < activeStage;
                  const curr = idx === activeStage;
                  const label = ALL_CATEGORIES.find(c => c.id === cid)?.label.replace(' Testing', '') || cid;
                  return (
                    <div key={cid} className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                      done ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' :
                      curr ? 'bg-sky-500/10 border-sky-500/40 text-sky-300' :
                      'bg-[#121218] border-[#1f1f29] text-[#555]'
                    }`}>
                      {done ? <CheckCircle2 size={13} /> : curr ? <Loader2 size={13} className="animate-spin" /> : <span className="w-3 h-3 rounded-full border border-[#333]" />}
                      <span className="truncate">{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── TAB 2: OVERVIEW DASHBOARD ─────────────────────────────────── */}
          {activeTab === 'overview' && !running && currentRun && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className={`border rounded-xl p-3.5 ${bgPanel}`}>
                  <div className="text-[10px] text-[#777] uppercase">Total Tests</div>
                  <div className="text-xl font-bold mt-1">{currentRun.totalTests}</div>
                </div>
                <div className={`border rounded-xl p-3.5 ${bgPanel}`}>
                  <div className="text-[10px] text-[#777] uppercase">Passed</div>
                  <div className="text-xl font-bold text-emerald-400 mt-1">{currentRun.passedTests}</div>
                </div>
                <div className={`border rounded-xl p-3.5 ${bgPanel}`}>
                  <div className="text-[10px] text-[#777] uppercase">Failed</div>
                  <div className="text-xl font-bold text-rose-400 mt-1">{currentRun.failedTests}</div>
                </div>
                <div className={`border rounded-xl p-3.5 ${bgPanel}`}>
                  <div className="text-[10px] text-[#777] uppercase">Skipped</div>
                  <div className="text-xl font-bold text-[#888] mt-1">{currentRun.skippedTests}</div>
                </div>
                <div className={`border rounded-xl p-3.5 ${bgPanel}`}>
                  <div className="text-[10px] text-[#777] uppercase">Issues by Severity</div>
                  <div className="flex items-center gap-2 mt-1.5 text-[11px] font-mono">
                    <span className="text-rose-400">C:{currentRun.severityCounts.critical}</span>
                    <span className="text-orange-400">H:{currentRun.severityCounts.high}</span>
                    <span className="text-amber-300">M:{currentRun.severityCounts.medium}</span>
                    <span className="text-sky-300">L:{currentRun.severityCounts.low}</span>
                  </div>
                </div>
              </div>

              {/* Visual Graphs: Radial Gauge + Score Bars */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className={`border rounded-xl p-5 flex items-center gap-5 ${bgPanel}`}>
                  <div className="relative w-28 h-28 flex-shrink-0">
                    <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                      <circle cx="60" cy="60" r="48" fill="none" stroke="#1e1e2a" strokeWidth="12" />
                      <circle
                        cx="60" cy="60" r="48" fill="none" stroke="#10b981" strokeWidth="12" strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 48}
                        strokeDashoffset={2 * Math.PI * 48 * (1 - currentRun.overallScore / 100)}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-xl font-bold">{currentRun.overallScore}%</span>
                      <span className="text-[9px] text-[#777] uppercase">Quality</span>
                    </div>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold">{currentRun.detectedInfo.name}</div>
                    <div className="text-[11px] text-[#888]">{currentRun.detectedInfo.framework} • {currentRun.detectedInfo.language}</div>
                    <div className="text-[11px] text-[#888]">Browser: {currentRun.config.browser}</div>
                    <div className="text-[11px] text-[#888]">Issues: {currentRun.issues.length}</div>
                  </div>
                </div>

                <div className={`lg:col-span-2 border rounded-xl p-5 ${bgPanel}`}>
                  <div className="text-xs font-semibold mb-3">Category Score Breakdown</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                    {currentRun.categories.map(cat => (
                      <div key={cat.id} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="truncate">{cat.name.replace(' Testing', '')}</span>
                          <span className="font-mono font-semibold">{cat.score}%</span>
                        </div>
                        <div className="h-2 bg-[#1c1c26] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${cat.score >= 90 ? 'bg-emerald-500' : cat.score >= 70 ? 'bg-sky-500' : 'bg-amber-500'}`}
                            style={{ width: `${cat.score}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Category Report Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {currentRun.categories.map(cat => (
                  <div key={cat.id} className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${bgPanel}`}>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {getCategoryIcon(cat.id)}
                          <span className="text-xs font-semibold truncate">{cat.name.replace(' Testing', '')}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          cat.status === 'passed' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                        }`}>
                          {cat.status === 'passed' ? 'Passed' : 'Failed'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#888]">
                        Tests: {cat.totalTests} • Pass: <span className="text-emerald-400">{cat.passedTests}</span> • Fail: <span className="text-rose-400">{cat.failedTests}</span>
                      </div>
                      <div className="text-lg font-bold font-mono">{cat.score}%</div>
                    </div>
                    <button
                      onClick={() => { setSelectedCategoryFilter(cat.id); setActiveTab('cases'); }}
                      className="flex items-center justify-between text-[11px] text-violet-400 hover:text-violet-300 pt-2 border-t border-[#20202a]"
                    >
                      <span>View details</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── TAB 3: DETAILED TEST RESULTS & GENERATED SCRIPTS ──────────── */}
          {activeTab === 'cases' && currentRun && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setSelectedCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs ${selectedCategoryFilter === 'all' ? 'bg-violet-600 text-white' : 'bg-[#17171f] text-[#888]'}`}
                >
                  All Categories
                </button>
                {currentRun.categories.map(c => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCategoryFilter(c.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs ${selectedCategoryFilter === c.id ? 'bg-violet-600 text-white' : 'bg-[#17171f] text-[#888]'}`}
                  >
                    {c.name.replace(' Testing', '')}
                  </button>
                ))}
              </div>

              {currentRun.categories
                .filter(c => selectedCategoryFilter === 'all' || c.id === selectedCategoryFilter)
                .flatMap(c => c.testCases)
                .map(tc => (
                  <div key={tc.id} className={`border rounded-xl p-4 space-y-3 ${bgPanel}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">{tc.name}</div>
                        <div className="text-[11px] text-[#888]">{tc.description}</div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-[11px] font-mono text-[#777]">{tc.durationMs}ms</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          tc.status === 'passed' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                        }`}>
                          {tc.status.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    {tc.errorDetails && (
                      <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-300">
                        <strong>Error:</strong> {tc.errorDetails} {tc.recommendedFix ? `— Recommended fix: ${tc.recommendedFix}` : ''}
                      </div>
                    )}

                    <div className="text-[11px] text-[#888] font-mono">
                      Logs: {tc.logs.join(' | ')}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] uppercase tracking-wider text-[#777]">Generated Test Script</span>
                        <button onClick={() => copyText(tc.id, tc.script)} className="flex items-center gap-1 text-[10px] text-[#888] hover:text-white">
                          {copiedId === tc.id ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                          <span>{copiedId === tc.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <pre className="bg-[#09090d] border border-[#22222c] rounded-lg p-3 text-[11px] text-emerald-300 font-mono overflow-x-auto">
                        <code>{tc.script}</code>
                      </pre>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* ── TAB 4: ISSUE MANAGEMENT & SAFE AI AUTO-FIX ENGINE ─────────── */}
          {activeTab === 'issues' && currentRun && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-violet-500/10 border border-violet-500/25">
                <div className="text-xs">
                  <div className="font-semibold text-violet-300">AI Auto-Fix Engine (Safe Mode)</div>
                  <div className="text-[11px] text-[#aaa]">
                    Review and approve fixes below. Ardra creates a recoverable backup before applying approved fixes and never auto-deploys.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => applyApprovedFixesAndRerun()}
                    disabled={running}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors"
                  >
                    Apply Approved Fixes &amp; Re-run Tests
                  </button>
                </div>
              </div>

              {currentRun.issues.length === 0 ? (
                <div className="text-center py-12 text-xs text-[#777]">
                  <CheckCircle2 size={28} className="mx-auto mb-2 text-emerald-400" />
                  No issues detected! All automated checks passed.
                </div>
              ) : (
                currentRun.issues.map(iss => (
                  <div key={iss.id} className={`border rounded-xl p-4 space-y-2.5 ${bgPanel}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${severityBadgeClass(iss.severity)}`}>
                            {iss.severity}
                          </span>
                          <span className="text-xs font-semibold">{iss.title}</span>
                        </div>
                        <div className="text-[11px] text-[#888] mt-1">Affected: <span className="font-mono text-[#ccc]">{iss.affectedTarget}</span></div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase bg-[#1a1a24] text-[#bbb] border border-[#2a2a36]">
                        {iss.fixStatus}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#aaa]"><strong>Root Cause:</strong> {iss.rootCause}</div>
                    <div className="text-[11px] text-emerald-400"><strong>Recommended Solution:</strong> {iss.recommendedSolution}</div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#20202a]">
                      {iss.proposedCode && (
                        <button
                          onClick={() => setReviewingIssue(reviewingIssue?.id === iss.id ? null : iss)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-[#1a1a24] hover:bg-[#242432] text-[#ddd] border border-[#2c2c38]"
                        >
                          <Eye size={11} />
                          <span>{reviewingIssue?.id === iss.id ? 'Hide Diff' : 'Review Fix'}</span>
                        </button>
                      )}
                      {iss.fixStatus !== 'applied' && (
                        <>
                          <button
                            onClick={() => setIssueFixStatus(iss.id, 'approved')}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border ${
                              iss.fixStatus === 'approved'
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : 'bg-[#1a1a24] text-emerald-300 border-[#2c2c38] hover:border-emerald-500/40'
                            }`}
                          >
                            <ThumbsUp size={11} />
                            <span>Approve Fix</span>
                          </button>
                          <button
                            onClick={() => setIssueFixStatus(iss.id, 'rejected')}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border ${
                              iss.fixStatus === 'rejected'
                                ? 'bg-rose-600 text-white border-rose-500'
                                : 'bg-[#1a1a24] text-rose-300 border-[#2c2c38] hover:border-rose-500/40'
                            }`}
                          >
                            <ThumbsDown size={11} />
                            <span>Reject Fix</span>
                          </button>
                        </>
                      )}
                    </div>

                    {reviewingIssue?.id === iss.id && iss.proposedCode && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
                        <div>
                          <div className="text-[10px] text-rose-400 mb-1">Original</div>
                          <pre className="bg-[#09090d] border border-rose-500/20 rounded-lg p-2.5 text-[10px] text-[#bbb] font-mono overflow-x-auto max-h-40">
                            <code>{iss.originalSnippet || 'See target file'}</code>
                          </pre>
                        </div>
                        <div>
                          <div className="text-[10px] text-emerald-400 mb-1">Proposed Fix</div>
                          <pre className="bg-[#09090d] border border-emerald-500/20 rounded-lg p-2.5 text-[10px] text-emerald-300 font-mono overflow-x-auto max-h-40">
                            <code>{iss.proposedCode.slice(0, 1200)}</code>
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ── TAB 5: EXECUTION LOGS ─────────────────────────────────────── */}
          {activeTab === 'logs' && (running || currentRun) && (
            <div className="bg-[#09090d] border border-[#22222c] rounded-xl p-4 font-mono text-xs text-emerald-300 space-y-1.5 max-h-[60vh] overflow-y-auto">
              {running ? (
                <>
                  <div>[engine] Starting isolated test run ({config.categories.length} categories)...</div>
                  {config.categories.slice(0, activeStage + 1).map((cat, idx) => (
                    <div key={cat} className={idx === activeStage ? 'text-amber-300' : 'text-emerald-300'}>
                      [{idx === activeStage ? 'running' : 'done'}] Executing {cat} tests...
                    </div>
                  ))}
                </>
              ) : currentRun && currentRun.executionLogs.length > 0 ? (
                currentRun.executionLogs.map((line, i) => (
                  <div key={i}>{line}</div>
                ))
              ) : (
                <div className="text-[#888]">No execution logs recorded for this run.</div>
              )}
            </div>
          )}

          {/* ── TAB 6: TESTING HISTORY ────────────────────────────────────── */}
          {activeTab === 'history' && (
            <div className="space-y-3">
              {projectHistory.length === 0 ? (
                <div className="text-center py-12 text-xs text-[#777]">No previous test runs recorded for this project yet.</div>
              ) : (
                projectHistory.map((run, idx) => {
                  const prev = projectHistory[idx + 1];
                  const delta = prev ? run.overallScore - prev.overallScore : null;
                  const fixedCount = run.issues.filter(i => i.fixStatus === 'applied').length;
                  return (
                    <div key={run.id} className={`border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 ${bgPanel}`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <span>{run.projectName}</span>
                          <span className="text-emerald-400 font-mono">{run.overallScore}%</span>
                          {delta !== null && (
                            <span className={`text-[10px] font-mono ${delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              ({delta >= 0 ? `+${delta}` : delta}% vs prev)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#888]">
                          {new Date(run.completedAt).toLocaleString()} • {run.totalTests} tests • {run.issues.length} issues detected • {fixedCount} fixed
                        </div>
                      </div>
                      <button
                        onClick={() => { setCurrentRun(run); setActiveTab('overview'); }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/40"
                      >
                        Open Report
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
          </div>

          {showQaPanel && (
            <aside className="w-80 border-l border-[#1f1f28] bg-black flex flex-col flex-shrink-0">
              <div className="px-3.5 py-2.5 border-b border-[#1f1f28] flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <Bot size={14} className="text-emerald-400 flex-shrink-0" />
                  <span className="text-xs font-semibold text-white">QA Assistant</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#14141c] border border-[#262632] text-[#999] truncate">
                    {testModel}
                  </span>
                </div>
                <button
                  onClick={() => setShowQaPanel(false)}
                  className="text-[#666] hover:text-white p-1"
                  title="Hide QA Assistant"
                >
                  <X size={13} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                {qaMessages.length === 0 ? (
                  <div className="space-y-2 pt-2">
                    <p className="text-[11px] text-[#777] leading-relaxed">
                      Ask me to run specific tests, auto-fix detected issues, export reports, or write custom test scripts.
                    </p>
                    {[
                      'Run all tests',
                      'Run security and SEO tests',
                      'Fix all issues automatically',
                      'Export PDF report',
                    ].map(cmd => (
                      <button
                        key={cmd}
                        onClick={() => handleQaSend(cmd)}
                        className="w-full text-left px-2.5 py-2 rounded-lg bg-[#111117] hover:bg-[#191922] border border-[#22222c] text-[11px] text-[#ccc] hover:text-white transition-colors"
                      >
                        {cmd}
                      </button>
                    ))}
                  </div>
                ) : (
                  qaMessages.map(m => (
                    <div key={m.id} className={`flex flex-col gap-1 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                      <span className="text-[10px] text-[#666] px-1">{m.role === 'user' ? 'You' : 'QA Assistant'}</span>
                      <div
                        className={`px-2.5 py-2 rounded-xl max-w-[92%] text-[11.5px] leading-relaxed whitespace-pre-wrap break-words ${
                          m.role === 'user'
                            ? 'bg-[#1f1f29] border border-[#323242] text-white'
                            : 'bg-[#101016] border border-[#22222c] text-[#ddd]'
                        }`}
                      >
                        {m.content}
                      </div>
                    </div>
                  ))
                )}
                {qaLoading && (
                  <div className="flex items-center gap-2 text-[11px] text-[#888] px-1">
                    <Loader2 size={12} className="animate-spin text-emerald-400" />
                    <span>Processing...</span>
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-[#1f1f28] bg-black">
                <div className="bg-[#0e0e14] border border-[#262632] focus-within:border-emerald-500/50 rounded-xl p-2 flex flex-col gap-2">
                  <textarea
                    rows={2}
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleQaSend();
                      }
                    }}
                    placeholder="Ask QA Assistant to run, fix, or write tests..."
                    className="w-full bg-transparent text-xs text-white placeholder-[#555] resize-none outline-none"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#555]">↵ to send</span>
                    <button
                      type="button"
                      onClick={() => handleQaSend()}
                      disabled={!qaInput.trim() || qaLoading}
                      className="h-7 px-3 rounded-lg text-[11px] font-semibold bg-white text-black hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors"
                    >
                      <Send size={11} />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>
    </div>
  );

  if (standalone) {
    return <div className="h-screen w-screen bg-black text-white overflow-hidden">{innerContent}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4" onClick={close}>
      {innerContent}
    </div>
  );
}

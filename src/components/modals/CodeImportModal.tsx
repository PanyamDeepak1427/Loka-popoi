'use client';
import { useState, useRef } from 'react';
import { useStore } from '@/store/useStore';
import { X, FileCode, Upload, Loader2, FolderOpen, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { resolveActiveProviderCredentials } from '@/lib/clientProviderCreds';
import JSZip from 'jszip';

interface ParsedCodeFile {
  path: string;
  content: string;
}

const CODE_EXTENSIONS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs',
  'html', 'htm', 'css', 'scss', 'sass',
  'json', 'md', 'txt', 'vue', 'svelte',
  'py', 'go', 'rs', 'java', 'php', 'rb',
]);

const SKIP_DIRS = ['node_modules/', '.next/', '.git/', 'dist/', 'build/', '.turbo/', 'coverage/'];

function isAllowedCodePath(path: string): boolean {
  const lower = path.toLowerCase();
  if (SKIP_DIRS.some(dir => lower.includes(dir))) return false;
  const ext = lower.split('.').pop() || '';
  return CODE_EXTENSIONS.has(ext);
}

export default function CodeImportModal() {
  const { setActiveModal, applyGeneration, techStack, targetPlatform, selectedModel, theme, updateCustomProjectFile, myModels, providerModels, providerKeys } = useStore();
  const [parsedFiles, setParsedFiles] = useState<ParsedCodeFile[]>([]);
  const [instructions, setInstructions] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const close = () => {
    if (!loading) setActiveModal('none');
  };

  const extractFilesFromSelection = async (fileList: FileList) => {
    setError('');
    const collected: ParsedCodeFile[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (f.name.toLowerCase().endsWith('.zip')) {
        try {
          const zip = await JSZip.loadAsync(await f.arrayBuffer());
          const entries = Object.values(zip.files);
          for (const entry of entries) {
            if (entry.dir) continue;
            if (!isAllowedCodePath(entry.name)) continue;
            const content = await entry.async('string');
            if (content.trim()) {
              collected.push({ path: entry.name, content });
            }
          }
        } catch {
          setError(`Failed to extract zip archive "${f.name}".`);
        }
      } else {
        const relPath = (f as any).webkitRelativePath || f.name;
        if (isAllowedCodePath(relPath) || fileList.length === 1) {
          const content = await f.text();
          if (content.trim()) {
            collected.push({ path: relPath, content });
          }
        }
      }
    }

    if (collected.length === 0) {
      setError('No readable code files found. Upload .tsx, .ts, .jsx, .js, .html, .css, .json, or a .zip project.');
      return;
    }

    setParsedFiles(prev => {
      const map = new Map(prev.map(p => [p.path, p]));
      collected.forEach(c => map.set(c.path, c));
      return Array.from(map.values()).slice(0, 60);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      extractFilesFromSelection(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      extractFilesFromSelection(e.dataTransfer.files);
    }
  };

  const handleProcess = async () => {
    if (parsedFiles.length === 0 || loading) return;
    setLoading(true);
    setError('');
    setStatusText('Reading uploaded code files end-to-end…');

    try {
      // Save uploaded files into Code Mode workspace too
      parsedFiles.forEach(f => updateCustomProjectFile(f.path, f.content));

      setTimeout(() => setStatusText('Analyzing existing routes, components & incomplete features…'), 1200);
      setTimeout(() => setStatusText('Implementing complete product screens on canvas…'), 3200);

      const creds = resolveActiveProviderCredentials({
        selectedModel,
        myModels,
        providerModels,
        providerKeys,
      });

      const res = await fetch('/api/import-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: parsedFiles,
          instructions,
          techStack,
          targetPlatform,
          selectedModel: creds.effectiveModel,
          selectedProvider: creds.selectedProvider,
          selectedModelId: creds.selectedModelId,
          providerApiKey: creds.providerApiKey,
          theme,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `Server error: ${res.status}`);
      }

      applyGeneration(data.screens, data.connections, data.projectName, data.description);
      toast.success(`Implemented ${data.screens.length} screens from ${parsedFiles.length} code file${parsedFiles.length > 1 ? 's' : ''}!`);
      setActiveModal('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to implement code files');
    } finally {
      setLoading(false);
      setStatusText('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div
        className="absolute top-0 right-0 h-full w-full max-w-lg bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#222] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
              <FileCode size={18} className="text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Upload Code File</h2>
              <p className="text-[11px] text-[#666]">Import half-developed code (.zip, .tsx, .html, .js) to build on canvas</p>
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
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => !loading && fileInputRef.current?.click()}
            className="border-2 border-dashed border-[#2a2a2a] hover:border-emerald-500/50 rounded-xl p-6 text-center cursor-pointer transition-colors bg-[#0d0d0d]"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".zip,.tsx,.ts,.jsx,.js,.html,.htm,.css,.scss,.json,.vue,.svelte,.py,.md"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload size={24} className="mx-auto mb-2 text-emerald-400" />
            <p className="text-xs font-medium text-white">Click to upload or drag &amp; drop code files or a .zip</p>
            <p className="text-[10px] text-[#555] mt-1">Supports .zip projects, .tsx, .ts, .jsx, .js, .html, .css, .vue, .svelte, .json</p>
          </div>

          {/* Uploaded files list */}
          {parsedFiles.length > 0 && (
            <div className="bg-[#0d0d0d] border border-[#222] rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 size={13} />
                  {parsedFiles.length} code file{parsedFiles.length > 1 ? 's' : ''} ready
                </span>
                <button
                  onClick={() => setParsedFiles([])}
                  disabled={loading}
                  className="text-[10px] text-[#666] hover:text-red-400 transition-colors"
                >
                  Clear all
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {parsedFiles.map((f) => (
                  <div key={f.path} className="flex items-center justify-between text-[11px] text-[#bbb] bg-[#161616] px-2.5 py-1 rounded">
                    <span className="truncate font-mono max-w-[300px]">{f.path}</span>
                    <button
                      onClick={() => setParsedFiles(prev => prev.filter(p => p.path !== f.path))}
                      disabled={loading}
                      className="text-[#555] hover:text-red-400 ml-2"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Instructions */}
          <div>
            <label className="block text-xs font-medium text-[#999] mb-2">
              Completion Instructions <span className="text-[#555]">(optional)</span>
            </label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={loading}
              rows={3}
              placeholder="E.g. Complete the checkout & settings screens, keep the same theme, and connect all navigation..."
              className="w-full bg-[#0c0c0c] border border-[#222] rounded-lg px-3.5 py-2.5 text-xs text-[#ddd] placeholder-[#444] outline-none focus:border-emerald-500/50 resize-none disabled:opacity-50"
            />
          </div>

          {loading && (
            <div className="flex items-center gap-3 p-3.5 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-xs text-emerald-300">
              <Loader2 size={15} className="animate-spin flex-shrink-0" />
              <span>{statusText || 'Processing codebase…'}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/25 rounded-xl text-xs text-red-400">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#222] flex items-center justify-end gap-2.5 flex-shrink-0">
          <button
            onClick={close}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-xs text-[#888] hover:text-white hover:bg-[#222] transition-colors disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            onClick={handleProcess}
            disabled={loading || parsedFiles.length === 0}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-2"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <FolderOpen size={13} />}
            <span>{loading ? 'Implementing…' : 'Implement on Canvas'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

'use client';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import { X, Download, Code2, Package, CheckCircle, Loader, Copy } from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

const EXPORT_FORMATS = [
  { id: 'nextjs', label: 'Next.js 16', desc: 'App Router, TypeScript, Tailwind', icon: '▲', color: '#fff' },
  { id: 'react', label: 'React + Vite', desc: 'TypeScript, React Router, Tailwind', icon: '⚛', color: '#61dafb' },
  { id: 'vue', label: 'Vue 3', desc: 'Composition API, Vue Router, Tailwind', icon: '◈', color: '#42b883' },
  { id: 'nodejs', label: 'Node.js', desc: 'Express Server, API routes', icon: '⬢', color: '#68a063' },
  { id: 'python-fastapi', label: 'Python (FastAPI)', desc: 'FastAPI, Pydantic, Jinja2', icon: 'Py', color: '#3776ab' },
  { id: 'python-flask', label: 'Python (Flask)', desc: 'Flask, Blueprints, Jinja2', icon: 'Py', color: '#4B8BBE' },
  { id: 'html', label: 'Pure HTML', desc: 'Standalone HTML files, no framework', icon: '⟨/⟩', color: '#e34c26' },
  { id: 'json', label: 'JSON Schema', desc: 'Project data for import/backup', icon: '{}', color: '#888' },
];

export default function ExportModal() {
  const { screens, connections, projectName, techStack, setActiveModal } = useStore();
  const [format, setFormat] = useState('nextjs');
  const [exporting, setExporting] = useState(false);
  const [generated, setGenerated] = useState<{ files: { path: string; content: string; language: string }[]; instructions: string; dependencies: string[] } | null>(null);

  const close = () => setActiveModal('none');

  const handleExport = async () => {
    if (!screens.length) { toast.error('No screens to export!'); return; }
    setExporting(true);

    if (format === 'json') {
      const data = JSON.stringify({ projectName, techStack, screens, connections, exportedAt: new Date().toISOString() }, null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      saveAs(blob, `${projectName.toLowerCase().replace(/\s+/g, '-')}.json`);
      toast.success('JSON exported!');
      setExporting(false);
      return;
    }

    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screens, connections, projectName, techStack, format }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setGenerated(data);
    } catch (err) {
      toast.error('Export failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally { setExporting(false); }
  };

  const downloadZip = async () => {
    if (!generated) return;
    const zip = new JSZip();
    
    // Add all generated files
    generated.files.forEach((f: { path: string; content: any }) => {
      const content = typeof f.content === 'string' ? f.content : JSON.stringify(f.content, null, 2);
      zip.file(f.path, content);
    });

    // Add README
    zip.file('README.md', `# ${projectName}\n\n${generated.instructions}\n\n## Installation\n\`\`\`bash\nnpm install --legacy-peer-deps\n\`\`\`\n\n## Dependencies\n\`\`\`\nnpm install ${generated.dependencies?.join(' ')}\n\`\`\`\n`);

    // Safety check: ensure package.json exists and has essential dependencies
    const pkgFile = generated.files.find(f => f.path === 'package.json');
    const STABLE_REACT = '^19.2.6';
    const STABLE_NEXT = '^16.2.6';
    
    // Map of common dependencies to their stable versions to avoid ERESOLVE
    const STABLE_DEPS: Record<string, string> = {
      'lucide-react': '^0.378.0',
      'framer-motion': '^11.2.4',
      'recharts': '^2.12.7',
      'clsx': '^2.1.1',
      'tailwind-merge': '^2.3.0',
      'react-hot-toast': '^2.4.1',
      'axios': '^1.6.8',
      'zustand': '^4.5.2',
      'react-resizable-panels': '^2.0.19',
      'next-themes': '^0.3.0',
    };

    let pkg: any = null;

    if (!pkgFile) {
      pkg = {
        name: projectName.toLowerCase().replace(/\s+/g, '-'),
        version: '0.1.0',
        private: true,
        scripts: {
          dev: format === 'nextjs' ? 'next dev' : format === 'nodejs' ? 'npx tsx src/index.ts' : 'vite',
          build: format === 'nextjs' ? 'next build' : format === 'nodejs' ? 'tsc' : 'vite build',
          start: format === 'nextjs' ? 'next start' : format === 'nodejs' ? 'node dist/index.js' : 'vite preview'
        },
        dependencies: (generated.dependencies || []).reduce((acc: any, dep) => ({ 
          ...acc, 
          [dep]: STABLE_DEPS[dep] || 'latest' 
        }), {
          ...(format !== 'nodejs' && format !== 'html' ? { react: STABLE_REACT, 'react-dom': STABLE_REACT } : {}),
          ...(format === 'nextjs' ? { next: STABLE_NEXT } : {}),
          ...(format === 'nodejs' ? { express: '^4.19.2', cors: '^2.8.5' } : {})
        }),
        devDependencies: {
          typescript: '^5.4.5',
          ...(format !== 'nodejs' ? { tailwindcss: '^3.4.3', autoprefixer: '^10.4.19', postcss: '^8.5.10' } : {}),
          ...(format !== 'nodejs' && format !== 'html' ? { '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0' } : {}),
          ...(format === 'nodejs' ? { '@types/express': '^4.17.21', '@types/cors': '^2.8.17', 'tsx': '^4.11.0' } : {}),
          '@types/node': '^20.12.11'
        }
      };
    } else {
      // Ensure essential devDependencies exist and versions match in AI-generated package.json
      try {
        pkg = JSON.parse(pkgFile.content);
        
        // Force matching React/Next versions to avoid ERESOLVE
        pkg.dependencies = {
          ...(pkg.dependencies || {}),
          ...(format !== 'nodejs' && format !== 'html' ? { react: STABLE_REACT, 'react-dom': STABLE_REACT } : {}),
          ...(format === 'nextjs' ? { next: STABLE_NEXT } : {})
        };

        // Pin common dependencies to stable versions if they exist
        Object.keys(pkg.dependencies).forEach(dep => {
          if (STABLE_DEPS[dep]) {
            pkg.dependencies[dep] = STABLE_DEPS[dep];
          }
        });

        pkg.devDependencies = {
          ...(pkg.devDependencies || {}),
          typescript: '^5.4.5',
          ...(format !== 'nodejs' ? { tailwindcss: '^3.4.3', autoprefixer: '^10.4.19', postcss: '^8.5.10' } : {}),
          ...(format !== 'nodejs' && format !== 'html' ? { '@types/react': '^19.0.0', '@types/react-dom': '^19.0.0' } : {}),
          ...(format === 'nodejs' ? { '@types/express': '^4.17.21', '@types/cors': '^2.8.17', 'tsx': '^4.11.0' } : {}),
          '@types/node': '^20.12.11'
        };
      } catch (e) {
        console.error('Failed to patch package.json:', e);
      }
    }

    if (pkg) {
      // Auto-detect imports in generated files and inject missing dependencies
      const importsRegex = /import\s+.*?from\s+['"]([^'"]+)['"]/g;
      const dynamicImportsRegex = /import\(['"]([^'"]+)['"]\)/g;
      const requireRegex = /require\(['"]([^'"]+)['"]\)/g;
      
      const foundDeps = new Set<string>();
      
      generated.files.forEach(f => {
        if (typeof f.content !== 'string') return;
        
        const matchAll = (regex: RegExp) => {
          let m;
          while ((m = regex.exec(f.content)) !== null) {
            const moduleName = m[1];
            // Only capture external modules (not relative paths or aliases like @/)
            if (!moduleName.startsWith('.') && !moduleName.startsWith('@/') && !moduleName.startsWith('~/')) {
              // Extract package name (handle scoped packages like @radix-ui/react-icons)
              let pkgName = moduleName;
              if (moduleName.startsWith('@')) {
                const parts = moduleName.split('/');
                if (parts.length >= 2) pkgName = `${parts[0]}/${parts[1]}`;
              } else {
                pkgName = moduleName.split('/')[0];
              }
              // Ignore node built-ins and framework internals
              if (!['fs', 'path', 'crypto', 'http', 'https', 'stream', 'react', 'react-dom', 'next'].includes(pkgName)) {
                 foundDeps.add(pkgName);
              }
            }
          }
        };
        
        matchAll(importsRegex);
        matchAll(dynamicImportsRegex);
        matchAll(requireRegex);
      });

      // Add detected dependencies to package.json if they are missing
      foundDeps.forEach(dep => {
        if (!pkg.dependencies[dep] && !pkg.devDependencies?.[dep]) {
          pkg.dependencies[dep] = STABLE_DEPS[dep] || 'latest';
        }
      });

      // Sanitize package names to prevent npm EINVALIDPACKAGENAME errors
      const sanitizeDeps = (deps: any) => {
        if (!deps) return;
        Object.keys(deps).forEach(dep => {
          if ((dep.includes('/') && !dep.startsWith('@')) || dep.includes('postcss7-compat')) {
            delete deps[dep];
          }
        });
      };
      sanitizeDeps(pkg.dependencies);
      sanitizeDeps(pkg.devDependencies);

      zip.file('package.json', JSON.stringify(pkg, null, 2));
    }

    // Safety check: ensure tsconfig.json exists and is correct
    const hasTsConfig = generated.files.some(f => f.path === 'tsconfig.json');
    if (!hasTsConfig && (format === 'nextjs' || format === 'react' || format === 'nodejs')) {
      const tsconfig = format === 'nodejs' ? {
        compilerOptions: {
          target: "es2022",
          module: "commonjs",
          lib: ["es2022"],
          outDir: "./dist",
          rootDir: "./src",
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true
        },
        include: ["src/**/*"],
        exclude: ["node_modules", "dist"]
      } : {
        compilerOptions: {
          target: "es5",
          lib: ["dom", "dom.iterable", "esnext"],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          esModuleInterop: true,
          module: "esnext",
          moduleResolution: "node",
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: "preserve",
          incremental: true,
          plugins: [{ name: "next" }],
          paths: { "@/*": ["./src/*"] }
        },
        include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
        exclude: ["node_modules"]
      };
      zip.file('tsconfig.json', JSON.stringify(tsconfig, null, 2));
    }

    // Safety check: ensure tailwind.config.js exists
    const hasTailwind = generated.files.some(f => f.path === 'tailwind.config.js' || f.path === 'tailwind.config.ts');
    if (!hasTailwind && format !== 'html' && format !== 'json' && format !== 'nodejs') {
      const tailwind = `/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
      },
    },
  },
  plugins: [],
};`;
      zip.file('tailwind.config.js', tailwind);
    }

    // Safety check: ensure postcss.config.js exists
    const hasPostcss = generated.files.some(f => f.path === 'postcss.config.js' || f.path === 'postcss.config.mjs');
    if (!hasPostcss && format !== 'html' && format !== 'json' && format !== 'nodejs') {
      const postcss = `module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};`;
      zip.file('postcss.config.js', postcss);

    // Safety check: ensure global CSS exists at the path the AI expects
    const cssContent = `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n:root {\n  --background: #0a0a0a;\n  --foreground: #ededed;\n}\n\nbody {\n  color: var(--foreground);\n  background: var(--background);\n  font-family: system-ui, sans-serif;\n}`;

    let expectedCssPaths = new Set<string>();
    
    // Scan ALL generated files for CSS imports to be 100% sure
    generated.files.forEach(f => {
      if (typeof f.content !== 'string') return;
      
      // Regex to find: import './style.css', import "../style.css", import "@/styles/style.css"
      const matches = f.content.match(/import\s+['"]([^'"]+\.css)['"]/g);
      if (matches) {
        matches.forEach(m => {
          const relPath = m.match(/['"]([^'"]+\.css)['"]/)?.[1];
          if (relPath) {
            let resolved = '';
            
            if (relPath.startsWith('@/')) {
              // Handle @/ alias
              resolved = relPath.replace('@/', 'src/');
            } else if (relPath.startsWith('./') || relPath.startsWith('../')) {
              // Handle relative paths
              const parts = f.path.split('/');
              parts.pop(); // remove filename
              
              const relParts = relPath.split('/');
              while (relParts[0] === '..' || relParts[0] === '.') {
                if (relParts[0] === '..') parts.pop();
                relParts.shift();
              }
              resolved = [...parts, ...relParts].join('/');
            } else if (!relPath.includes(':')) {
              // Assume relative to src if no prefix
              resolved = relPath.startsWith('src/') ? relPath : `src/${relPath}`;
            }

            if (resolved) expectedCssPaths.add(resolved);
          }
        });
      }
    });

    // Create the files if they don't exist
    if (expectedCssPaths.size > 0) {
      expectedCssPaths.forEach(path => {
        if (!generated.files.some(f => f.path === path)) {
          zip.file(path, cssContent);
        }
      });
    } else {
      // Final fallback if absolutely no CSS imports were detected
      const fallbackPath = format === 'nextjs' ? 'src/app/globals.css' : 'src/index.css';
      if (!generated.files.some(f => f.path.endsWith('.css')) && format !== 'nodejs' && format !== 'json') {
        zip.file(fallbackPath, cssContent);
      }
    }
  }

    // Safety check: ensure next-env.d.ts for Next.js
    if (format === 'nextjs' && !generated.files.some(f => f.path === 'next-env.d.ts')) {
      zip.file('next-env.d.ts', '/// <reference types="next" />\n/// <reference types="next/navigation" />\n/// <reference types="next/image-types/global" />\n');
    }

    // Global fix for common AI typos (e.g. tsbuildInfoFile -> tsBuildInfoFile)
    generated.files.forEach(f => {
      if (typeof f.content === 'string' && f.content.includes('tsbuildInfoFile')) {
        const fixedContent = f.content.replace(/tsbuildInfoFile/g, 'tsBuildInfoFile');
        zip.file(f.path, fixedContent);
      }
    });

    const blob = await zip.generateAsync({ type: 'blob' });
    saveAs(blob, `${projectName.toLowerCase().replace(/\s+/g, '-')}-${format}.zip`);
    toast.success('Code downloaded!');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close}>
      <div className="absolute top-0 right-0 h-full w-full max-w-2xl bg-[#141414] border-l border-[#2a2a2a] shadow-2xl flex flex-col slide-in-right" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#222]">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Download size={16} className="text-sky-400" /> Export Code
            </h2>
            <p className="text-xs text-[#555] mt-0.5">{screens.length} screens · {projectName}</p>
          </div>
          <button onClick={() => setActiveModal('none')} className="w-8 h-8 flex items-center justify-center rounded-lg text-[#555] hover:text-white hover:bg-[#2a2a2a] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Format selection */}
          {!generated && (
            <>
              <div>
                <div className="text-xs font-semibold text-[#888] mb-3">Choose Export Format</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {EXPORT_FORMATS.map((fmt) => (
                    <button key={fmt.id} onClick={() => setFormat(fmt.id)}
                      className={`flex flex-col items-start p-3 rounded-xl border transition-all text-left ${
                        format === fmt.id ? 'border-sky-500/50 bg-sky-500/10' : 'border-[#222] bg-[#1a1a1a] hover:border-[#333]'
                      }`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base" style={{ color: fmt.color }}>{fmt.icon}</span>
                        {format === fmt.id && <CheckCircle size={12} className="text-sky-400" />}
                      </div>
                      <div className="text-xs font-medium text-white">{fmt.label}</div>
                      <div className="text-[9px] text-[#555] mt-0.5">{fmt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#1a1a1a] border border-[#222] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#888] mb-2 flex items-center gap-1.5">
                  <Package size={12} /> What gets exported
                </div>
                <ul className="space-y-1">
                  {['Full project structure & file organization', 'All screen components with TypeScript', 'Routing between screens', 'Tailwind CSS styling (dark theme)', 'README with setup instructions'].map(item => (
                    <li key={item} className="flex items-center gap-2 text-[11px] text-[#666]">
                      <CheckCircle size={10} className="text-green-500 flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {/* Generated files */}
          {generated && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-green-400 flex items-center gap-2">
                  <CheckCircle size={13} /> {generated.files.length} files generated
                </div>
                <button onClick={() => setGenerated(null)} className="text-[10px] text-[#555] hover:text-[#888]">← Change format</button>
              </div>

              <div className="bg-[#0d0d0d] border border-[#222] rounded-xl max-h-60 overflow-y-auto">
                {generated.files.map((f: { path: string; content: string; language: string }, i: number) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 border-b border-[#1a1a1a] last:border-0">
                    <Code2 size={11} className="text-[#555] flex-shrink-0" />
                    <span className="text-[11px] text-[#888] font-mono flex-1 truncate">{f.path}</span>
                    <button onClick={async () => { await navigator.clipboard.writeText(f.content); toast.success('Copied!'); }}
                      className="text-[#555] hover:text-[#888] transition-colors flex-shrink-0">
                      <Copy size={11} />
                    </button>
                  </div>
                ))}
              </div>

              {generated.instructions && (
                <div className="bg-[#1a1a1a] border border-[#222] rounded-xl p-3">
                  <div className="text-[10px] font-semibold text-[#666] mb-1">Setup Instructions</div>
                  <pre className="text-[10px] text-[#888] font-mono whitespace-pre-wrap">{generated.instructions}</pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-[#222]">
          <button onClick={() => setActiveModal('none')} className="px-4 py-2 text-sm text-[#666] hover:text-white transition-colors">
            Cancel
          </button>
          <div className="flex items-center gap-2">
            {generated && (
              <button onClick={downloadZip}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm rounded-lg font-medium transition-colors">
                <Download size={14} /> Download ZIP
              </button>
            )}
            {!generated && (
              <button onClick={handleExport} disabled={exporting}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                  !exporting ? 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white shadow-md shadow-sky-500/20' : 'bg-[#2a2a2a] text-[#555] cursor-not-allowed'
                }`}>
                {exporting ? <><Loader size={14} className="animate-spin" /> Generating…</> : <><Code2 size={14} /> Generate Code</>}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

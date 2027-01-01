import { NextRequest, NextResponse } from 'next/server';
import { geminiChat, mapSelectedModel } from '@/lib/gemini';
import { parseJSON } from '@/lib/groq';
import { authenticateRequest } from '@/services/auth/session';

interface ExportFile {
  path: string;
  content: string;
  language: string;
}

interface ExportResponse {
  files?: ExportFile[];
  instructions?: string;
  dependencies?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { screens, connections, projectName, techStack, format, selectedModel, selectedProvider, selectedModelId, providerApiKey, credentialRef } = await req.json();
    const providerOverride = {
      provider: selectedProvider,
      apiKey: providerApiKey,
      credentialRef,
      modelId: selectedModelId,
      userId: auth.userId,
    };

    if (!screens?.length) {
      return NextResponse.json({ error: 'No screens to export' }, { status: 400 });
    }

    const isPythonTarget = /\b(python|fastapi|flask|django)\b/i.test(`${techStack || ''} ${format || ''}`);
    const targetStackLabel = isPythonTarget
      ? (format === 'python-flask' || /flask/i.test(techStack || '')
          ? 'Python (Flask)'
          : /django/i.test(techStack || '')
            ? 'Python (Django)'
            : 'Python (FastAPI)')
      : techStack;

    const stackRequirements = isPythonTarget
      ? `- ALL Python configuration files including requirements.txt, README.md, and main entry point (${/flask/i.test(targetStackLabel) ? 'app.py' : 'main.py'})
- A global stylesheet at static/styles.css with shared CSS variables and base reset
- Separate Jinja2 HTML templates inside templates/<route>.html extending templates/base.html
- Clean Python 3.11+ code with type hints, Pydantic/request validation, and proper ${targetStackLabel} routing between all screens
- Real working route handlers and business logic (no placeholders)
- Matching the provided screen descriptions`
      : `- ALL configuration files including package.json, tsconfig.json, and tailwind.config.js
- A global stylesheet at src/app/globals.css with shared CSS variables and base reset
- Separate styles.css inside each screen/route folder (e.g. src/app/<route>/styles.css) imported via "import './styles.css';"
- TypeScript throughout
- Tailwind CSS for styling  
- Proper ${techStack} file structure
- Real working component code (no placeholders)
- Routing between all screens
- Responsive dark-theme design
- Matching the provided screen descriptions`;

    const systemPrompt = `You are an expert full-stack developer. Convert UI screen designs into production-ready ${targetStackLabel} code.

Return ONLY valid JSON (no markdown fences):
{
  "files": [
    {
      "path": "${isPythonTarget ? 'requirements.txt' : 'package.json'}",
      "content": "${isPythonTarget ? 'fastapi>=0.115.0\\nuvicorn>=0.30.0\\njinja2>=3.1.4' : '{ \\"name\\": \\"my-app\\", \\"version\\": \\"1.0.0\\" }'}",
      "language": "${isPythonTarget ? 'plaintext' : 'json'}"
    },
    {
      "path": "${isPythonTarget ? 'main.py' : 'src/app/page.tsx'}",
      "content": "complete file content here",
      "language": "${isPythonTarget ? 'python' : 'typescript'}"
    }
  ],
  "instructions": "Step-by-step setup instructions",
  "dependencies": ["package1", "package2"]
}

Generate complete, working code with:
${stackRequirements}`;

    const screenDescriptions = screens
      .map((s: { name: string; tech: string; description: string; connectsTo: string[] }, i: number) => `
Screen ${i + 1}: ${s.name} (${s.tech})
Description: ${s.description}
Connects to: ${s.connectsTo?.map((id: string) => screens.find((sc: { id: string; name: string }) => sc.id === id)?.name || id).join(', ') || 'none'}`)
      .join('\n');

    const connectionFlow = connections
      .map((c: { source: string; target: string }) => {
        const from = screens.find((s: { id: string; name: string }) => s.id === c.source)?.name;
        const to = screens.find((s: { id: string; name: string }) => s.id === c.target)?.name;
        return `${from} → ${to}`;
      })
      .join(', ');

    const userMessage = `Project: ${projectName}
Tech Stack: ${techStack}
Export Format: ${format || techStack}
Total Screens: ${screens.length}
Navigation Flow: ${connectionFlow || 'sequential'}

Screens:
${screenDescriptions}

Generate a complete, production-ready ${techStack} application with all screens and routing.`;

    const raw = await geminiChat(systemPrompt, userMessage, undefined, true, 8192, mapSelectedModel(selectedModel), providerOverride);
    const result = parseJSON<ExportResponse>(raw);

    return NextResponse.json({
      files: result.files || [],
      instructions:
        result.instructions ||
        (isPythonTarget
          ? `Run: pip install -r requirements.txt && ${/flask/i.test(targetStackLabel) ? 'python app.py' : 'uvicorn main:app --reload'}`
          : `Run: npm install && npm run dev`),
      dependencies: result.dependencies || [],
    });

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/export]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

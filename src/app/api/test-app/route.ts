import { NextRequest, NextResponse } from 'next/server';
import { geminiChat, mapSelectedModel } from '@/lib/gemini';
import { parseJSON } from '@/lib/groq';
import {
  detectProjectInfo,
  runDeterministicAudit,
  sanitizeArchivePath,
  type EngineFile,
  type EngineScreen,
} from '@/lib/testEngine';
import type { TestConfig, TestIssue, TestSeverity } from '@/types/testRun';
import { authenticateRequest } from '@/services/auth/session';

function mapModelToGemini(modelName?: string): string {
  if (modelName && modelName.toLowerCase().includes('qwen')) return 'qwen3-coder';
  return mapSelectedModel(modelName);
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const startedAt = new Date().toISOString();
    const {
      sourceType = 'aardha',
      screens = [],
      files = [],
      projectName = 'Application',
      projectKey = 'default',
      selectedModel,
      config,
      previousFailedNames = [],
    } = await req.json();

    const testConfig: TestConfig = {
      categories: config?.categories?.length
        ? config.categories
        : ['functional', 'performance', 'code_quality', 'seo', 'security', 'compatibility', 'accessibility', 'regression'],
      environment: config?.environment || 'preview',
      appUrl: config?.appUrl || '',
      browser: config?.browser || 'chromium',
      viewport: config?.viewport || 'all',
      timeoutMs: config?.timeoutMs || 30000,
      headless: config?.headless ?? true,
      parallel: config?.parallel ?? true,
    };

    const inputScreens = screens as EngineScreen[];
    // Validate & sanitize all uploaded paths to prevent traversal
    const safeFiles: EngineFile[] = (files as EngineFile[])
      .map(f => {
        const cleanPath = sanitizeArchivePath(f.path);
        return cleanPath ? { path: cleanPath, content: String(f.content || '').slice(0, 120000) } : null;
      })
      .filter((f): f is EngineFile => Boolean(f));

    if (sourceType === 'aardha' && inputScreens.length === 0) {
      return NextResponse.json({ error: 'No screens found in the active Ardra project.' }, { status: 400 });
    }
    if (sourceType === 'external' && safeFiles.length === 0) {
      return NextResponse.json({ error: 'Please upload a valid project .zip or code files.' }, { status: 400 });
    }

    const detectedInfo = detectProjectInfo(sourceType, projectName, inputScreens, safeFiles);
    const { categories, issues, executionLogs } = runDeterministicAudit(
      sourceType,
      inputScreens,
      safeFiles,
      testConfig,
      previousFailedNames
    );

    // Optional AI enrichment for deeper functional/security/code-quality insights
    const geminiModel = mapModelToGemini(selectedModel);
    const contextSnippet =
      sourceType === 'aardha'
        ? inputScreens.slice(0, 6).map(s => `Screen "${s.name}": ${(s.html || '').slice(0, 800)}`).join('\n')
        : safeFiles.slice(0, 10).map(f => `File "${f.path}": ${f.content.slice(0, 1000)}`).join('\n');

    try {
      const aiPrompt = `Analyse this ${detectedInfo.framework} (${detectedInfo.language}) project and provide up to 3 additional high-value QA/security/code-quality issues (if any exist) with root cause and recommended solution.
Return ONLY valid JSON:
{
  "extraIssues": [
    {
      "title": "Short issue title",
      "description": "What is wrong",
      "severity": "medium",
      "categoryId": "code_quality",
      "affectedTarget": "File or screen name",
      "rootCause": "Why it happens",
      "recommendedSolution": "How to fix it"
    }
  ]
}
PROJECT INFO: Routes=${detectedInfo.routes.join(', ')}, APIs=${detectedInfo.apis.join(', ')}
CODE SNIPPETS:
${contextSnippet}`;

      const raw = await geminiChat(
        'You are a senior QA & Security architect. Return ONLY valid JSON.',
        aiPrompt,
        undefined,
        true,
        2048,
        geminiModel,
        { userId: auth.userId }
      );
      const parsed = parseJSON<{ extraIssues?: Partial<TestIssue>[] }>(raw);
      if (Array.isArray(parsed.extraIssues)) {
        for (const ex of parsed.extraIssues.slice(0, 3)) {
          if (!ex.title || !ex.categoryId) continue;
          if (!testConfig.categories.includes(ex.categoryId)) continue;
          const dup = issues.some(i => i.title.toLowerCase() === ex.title!.toLowerCase());
          if (!dup) {
            issues.push({
              id: `iss-ai-${issues.length + 1}-${Date.now().toString(36)}`,
              title: ex.title,
              description: ex.description || '',
              severity: (['critical', 'high', 'medium', 'low'].includes(ex.severity || '') ? ex.severity : 'medium') as TestSeverity,
              categoryId: ex.categoryId,
              affectedTarget: ex.affectedTarget || detectedInfo.name,
              rootCause: ex.rootCause || 'Detected via AI static analysis',
              recommendedSolution: ex.recommendedSolution || 'Review and refactor affected code.',
              fixStatus: 'pending',
              targetType: sourceType === 'aardha' ? 'screen' : 'file',
              targetId: ex.affectedTarget || (inputScreens[0]?.id || safeFiles[0]?.path || 'app'),
            });
          }
        }
      }
      executionLogs.push(`[AI] Completed deep static & workflow inspection using ${geminiModel}.`);
    } catch {
      executionLogs.push(`[AI] Deterministic audit completed (AI enrichment skipped).`);
    }

    const totalTests = categories.reduce((acc, c) => acc + c.totalTests, 0);
    const passedTests = categories.reduce((acc, c) => acc + c.passedTests, 0);
    const failedTests = categories.reduce((acc, c) => acc + c.failedTests, 0);
    const skippedTests = categories.reduce((acc, c) => acc + c.skippedTests, 0);
    const overallScore =
      categories.length > 0
        ? Math.round(categories.reduce((acc, c) => acc + c.score, 0) / categories.length)
        : 100;

    const severityCounts: Record<TestSeverity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    issues.forEach(iss => {
      severityCounts[iss.severity] = (severityCounts[iss.severity] || 0) + 1;
    });

    return NextResponse.json({
      id: `run-${Date.now()}`,
      projectKey,
      projectName: detectedInfo.name,
      sourceType,
      startedAt,
      completedAt: new Date().toISOString(),
      config: testConfig,
      detectedInfo,
      overallScore,
      totalTests,
      passedTests,
      failedTests,
      skippedTests,
      severityCounts,
      categories,
      issues,
      executionLogs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[/api/test-app]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

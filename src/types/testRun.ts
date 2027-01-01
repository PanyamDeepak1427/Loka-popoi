export type TestCategoryId =
  | 'functional'
  | 'performance'
  | 'code_quality'
  | 'seo'
  | 'security'
  | 'compatibility'
  | 'accessibility'
  | 'regression';

export type TestSeverity = 'critical' | 'high' | 'medium' | 'low';
export type TestCaseStatus = 'passed' | 'failed' | 'running' | 'skipped';
export type FixStatus = 'pending' | 'approved' | 'rejected' | 'applied';

export interface TestConfig {
  categories: TestCategoryId[];
  environment: 'preview' | 'local' | 'staging' | 'production';
  appUrl: string;
  browser: 'chromium' | 'firefox' | 'webkit';
  viewport: 'desktop' | 'tablet' | 'mobile' | 'all';
  timeoutMs: number;
  headless: boolean;
  parallel: boolean;
}

export interface DetectedProjectInfo {
  name: string;
  language: string;
  framework: string;
  packageManager: string;
  scripts: string[];
  fileCount: number;
  totalSizeBytes: number;
  routes: string[];
  apis: string[];
}

export interface TestCaseResult {
  id: string;
  categoryId: TestCategoryId;
  name: string;
  description: string;
  status: TestCaseStatus;
  durationMs: number;
  script: string;
  scriptLanguage: string;
  logs: string[];
  errorDetails?: string;
  evidence?: string;
  recommendedFix?: string;
}

export interface TestIssue {
  id: string;
  title: string;
  description: string;
  severity: TestSeverity;
  categoryId: TestCategoryId;
  affectedTarget: string;
  rootCause: string;
  recommendedSolution: string;
  fixStatus: FixStatus;
  targetType: 'screen' | 'file';
  targetId: string;
  originalSnippet?: string;
  proposedCode?: string;
}

export interface TestCategoryReport {
  id: TestCategoryId;
  name: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  skippedTests: number;
  score: number;
  status: 'passed' | 'failed' | 'running' | 'skipped';
  summary: string;
  testCases: TestCaseResult[];
}

export interface TestRunRecord {
  id: string;
  projectKey: string;
  projectName: string;
  sourceType: 'aardha' | 'external';
  startedAt: string;
  completedAt: string;
  config: TestConfig;
  detectedInfo: DetectedProjectInfo;
  overallScore: number;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  skippedTests: number;
  severityCounts: Record<TestSeverity, number>;
  categories: TestCategoryReport[];
  issues: TestIssue[];
  executionLogs: string[];
}

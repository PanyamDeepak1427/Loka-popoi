import type {
  CodeOperationType,
  DesignOperationType,
  ExecutionLifecycleState,
  ExecutionResult,
  Screen,
} from '@/types';

export function classifyDesignOperation(prompt: string): DesignOperationType {
  const p = prompt.toLowerCase();
  if (/\b(completely\s+redesign|regenerate|recreate|rebuild\s+from\s+scratch|start\s+over)\b/.test(p)) {
    return 'regenerate_screen';
  }
  if (/\b(create|add)\s+(a\s+)?(new\s+)?(screen|page|view|route)\b/.test(p)) {
    return 'create_screen';
  }
  if (/\b(remove|delete|hide)\b/.test(p) && !/\b(screen|page)\b/.test(p)) {
    return 'remove_component';
  }
  if (/\b(add|insert|include)\b/.test(p) && !/\b(screen|page)\b/.test(p)) {
    return 'add_component';
  }
  if (
    /\b(color|colour|background|bg|spacing|padding|margin|gap|height|width|font|size|radius|border|shadow|text|label|title|button|hover)\b/.test(p) &&
    !/\b(redesign|entire\s+app|all\s+screens|whole\s+app|layout)\b/.test(p)
  ) {
    return 'modify_component_property';
  }
  return 'refine_screen';
}

export function classifyCodeOperation(prompt: string): CodeOperationType {
  const p = prompt.toLowerCase();
  if (/\b(new\s+file|new\s+page|create\s+file|create\s+a\s+new\s+page|add\s+page|add\s+file)\b/.test(p)) {
    return 'code_create';
  }
  if (/\b(refactor|clean\s*up|restructure|extract)\b/.test(p)) {
    return 'code_refactor';
  }
  if (/\b(fix|bug|error|issue|broken|typescript|ts\d+)\b/.test(p)) {
    return 'code_fix';
  }
  if (/\b((?:add|create|write)\s+(?:a\s+)?(?:new\s+)?(?:[\w$]+\s+)?function|helper|method|unit\s*test)\b/.test(p)) {
    return 'code_add_function';
  }
  return 'code_modify';
}

const COLOR_HEX_HINTS: Record<string, RegExp> = {
  blue: /#(?:2563eb|3b82f6|1d4ed8|1e40af|0284c7|0ea5e9|4f46e5)|rgb\(\s*37,\s*99,\s*235|\bblue\b/i,
  red: /#(?:ef4444|dc2626|b91c1c|f43f5e)|\bred\b/i,
  green: /#(?:10b981|22c55e|16a34a|059669)|\bgreen\b/i,
  purple: /#(?:7c3aed|8b5cf6|6d28d9|9333ea)|\bpurple\b/i,
  orange: /#(?:f97316|ea580c|f59e0b)|\borange\b/i,
};

export interface DesignVerificationOutput {
  verified: boolean;
  partial: boolean;
  changedScreenIds: string[];
  addedScreenIds: string[];
  propertyCheckPassed: boolean;
  details: string;
}

export function verifyDesignModification(opts: {
  beforeScreens: Screen[];
  afterScreens: Screen[];
  prompt: string;
}): DesignVerificationOutput {
  const { beforeScreens, afterScreens, prompt } = opts;
  const beforeMap = new Map(beforeScreens.map((s) => [s.id, s]));

  const changedScreenIds: string[] = [];
  const addedScreenIds: string[] = [];

  for (const sc of afterScreens) {
    const prev = beforeMap.get(sc.id);
    if (!prev) {
      addedScreenIds.push(sc.id);
    } else if ((prev.html || '').trim() !== (sc.html || '').trim()) {
      changedScreenIds.push(sc.id);
    }
  }

  let propertyCheckPassed = true;
  const dropdownRepair = /\b(dropdown|mega\s*menu|submenu)\b/i.test(prompt);
  const hexMatch = prompt.match(/#[0-9a-f]{3,6}\b/i);
  if (dropdownRepair) {
    const touched = afterScreens.filter((s) => changedScreenIds.includes(s.id));
    propertyCheckPassed = touched.some((s) =>
      /\baria-haspopup\b|\baria-expanded\b/i.test(s.html || '') &&
      /role=["']menu["']|\bdropdown\b|\bsubmenu\b|\bmega-menu\b/i.test(s.html || '')
    );
  } else if (hexMatch) {
    const targetHex = hexMatch[0].toLowerCase();
    propertyCheckPassed = afterScreens.some((s) => (s.html || '').toLowerCase().includes(targetHex));
  } else {
    for (const [colorName, regex] of Object.entries(COLOR_HEX_HINTS)) {
      if (new RegExp(`\\b${colorName}\\b`, 'i').test(prompt) && /\b(button|color|colour|bg|background|theme)\b/i.test(prompt)) {
        const touched = afterScreens.filter((s) => changedScreenIds.includes(s.id) || addedScreenIds.includes(s.id));
        if (touched.length > 0) {
          propertyCheckPassed = touched.some((s) => regex.test(s.html || ''));
        }
        break;
      }
    }
  }

  const anyDelta = changedScreenIds.length > 0 || addedScreenIds.length > 0;
  const verified = anyDelta && propertyCheckPassed;
  const partial = anyDelta && !propertyCheckPassed;

  return {
    verified,
    partial,
    changedScreenIds,
    addedScreenIds,
    propertyCheckPassed,
    details: !anyDelta
      ? 'No canvas screen HTML changed after execution.'
      : partial
        ? 'Screens changed, but requested property/color could not be verified in the resulting HTML.'
        : `Verified updates across ${changedScreenIds.length + addedScreenIds.length} screen(s).`,
  };
}

export interface CodeVerificationOutput {
  verified: boolean;
  details: string;
}

export function verifyCodeModification(opts: {
  filePath: string;
  beforeContent: string;
  afterContent: string;
  persistedContent?: string;
}): CodeVerificationOutput {
  const { filePath, beforeContent, afterContent, persistedContent } = opts;
  if (!afterContent.trim()) {
    return { verified: false, details: `Proposed content for ${filePath} is empty.` };
  }
  if (beforeContent === afterContent) {
    return { verified: false, details: `No code changes detected in ${filePath}.` };
  }
  if (persistedContent !== undefined && persistedContent !== afterContent) {
    return { verified: false, details: `Persisted store content for ${filePath} does not match applied diff.` };
  }
  return { verified: true, details: `Verified code update and persistence for ${filePath}.` };
}

export function buildExecutionResult(params: {
  operationId: string;
  mode: 'design' | 'code';
  operationType: DesignOperationType | CodeOperationType;
  requestedAction: string;
  target: string;
  state: ExecutionLifecycleState;
  actualModifications: string[];
  verificationStatus: 'verified' | 'partial' | 'failed';
  persistenceVerified: boolean;
  syncStatus: 'synced' | 'partial' | 'skipped';
  errorDetails?: string;
  revisionId?: number;
}): ExecutionResult {
  return params;
}

import type { WebsiteBlueprint } from '@/services/website-cloner/types';

export interface Screen {
  id: string;
  name: string;
  tech: string;
  description: string;
  html: string;
  x: number;
  y: number;
  connectsTo: string[];
  color?: string;
  notes?: string;
  createdAt?: string;
  figmaNodeId?: string;
  figmaImageUrl?: string;
  source?: 'ai' | 'figma' | 'manual';
  generationStatus?: 'pending' | 'generating' | 'generated' | 'validating' | 'passed' | 'needs_correction' | 'failed' | 'fallback_generated';
  /** Real viewport width of the source website (px). Defaults to 1440 for desktop, 375 for mobile. */
  viewportWidth?: number;
  /** Real viewport height of the source website (px). Defaults to 900 for desktop, 812 for mobile. */
  viewportHeight?: number;
  /** Google Stitch style design variations (A/B variants) */
  variants?: { id: string; name: string; html: string }[];
  activeVariantIndex?: number;
  revisionId?: number;
}

export interface Connection {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
  animationType?: string;
  animationDuration?: number;
  animationEasing?: string;
}

export interface TeamMember {
  id: string;
  email: string;
  role: 'viewer' | 'commenter' | 'editor';
  status: 'pending' | 'accepted';
  invitedAt: string;
  projectId?: string;
}

export interface Project {
  id: string;
  name: string;
  companyName?: string;
  description: string;
  screens: Screen[];
  connections: Connection[];
  techStack: string;
  createdAt: string;
  updatedAt: string;
  thumbnail?: string;
  ownerName?: string;
  teamMemberCount?: number;
  chatMessages?: ChatMessage[];
  revisionId?: number;
  customProjectFiles?: Record<string, string>;
  fileRevisions?: Record<string, number>;
  websiteBlueprint?: WebsiteBlueprint | null;
}

export type DesignOperationType =
  | 'modify_component_property'
  | 'add_component'
  | 'remove_component'
  | 'create_screen'
  | 'refine_screen'
  | 'regenerate_screen';

export type CodeOperationType =
  | 'code_modify'
  | 'code_create'
  | 'code_refactor'
  | 'code_fix'
  | 'code_add_function';

export type ExecutionLifecycleState =
  | 'PLANNING'
  | 'READY'
  | 'EXECUTING'
  | 'VERIFYING'
  | 'SUCCESS'
  | 'FAILED'
  | 'PARTIAL';

export interface ExecutionResult {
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
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  screens?: Screen[];
}

export interface GenerateResult {
  projectName: string;
  description: string;
  screens: Screen[];
  connections: Connection[];
}

export type Tool = 'cursor' | 'hand' | 'connect' | 'comment' | 'delete';
export type ActiveModal = 'none' | 'prototype' | 'code' | 'export' | 'editor' | 'chat' | 'settings' | 'profile' | 'feedback' | 'history' | 'templates' | 'figma' | 'share' | 'invite' | 'prd' | 'website' | 'codeimport' | 'testrun' | 'workplace';
export type ExportFormat = 'nextjs' | 'react' | 'vue' | 'html' | 'json';
export type TargetPlatform = 'web' | 'mobile' | 'all';
export type DesignMode = '2d' | '3d';

export interface FigmaFrame {
  id: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
}

export interface FigmaImportResult {
  projectName: string;
  frames: FigmaFrame[];
}

export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  screens: Screen[];
  connections: Connection[];
  techStack: string;
  tags: string[];
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  screens: Screen[];
  connections: Connection[];
}

export interface Comment {
  id: string;
  screenId: string;
  x: number;
  y: number;
  text: string;
  author: string;
  createdAt: string;
  resolved: boolean;
}

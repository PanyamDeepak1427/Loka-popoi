import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { indexedDbStorage } from '@/lib/indexedDbStorage';
import {
  Screen, Connection, Project, ChatMessage, TeamMember,
  Tool, ActiveModal, HistoryEntry, Comment, TargetPlatform, DesignMode
} from '@/types';
import type { TestRunRecord } from '@/types/testRun';
import type { WebsiteBlueprint } from '@/services/website-cloner/types';
import { layoutScreens } from '@/lib/layoutScreens';

interface AppState {
  // Projects
  projects: Project[];
  activeProjectId: string | null;

  // Canvas state
  screens: Screen[];
  connections: Connection[];
  selectedIds: string[];
  activeTool: Tool;
  canvasLocked: boolean;
  canvasScale: number;

  // UI state
  activeModal: ActiveModal;
  pendingPrdFile: File | null;
  activePanel: 'none' | 'chat' | 'code' | 'inspector' | 'screens';
  editingScreenId: string | null;
  protoScreenId: string | null;
  techStack: string;
  targetPlatform: TargetPlatform;
  designMode: DesignMode;
  showGrid: boolean;
  showMinimap: boolean;
  canvasMaximized: boolean;
  theme: 'dark' | 'light';
  userName: string;
  userEmail: string;
  selectedModel: string;
  autoModelRouting: boolean;
  enabledPlugins: string[];
  routingStatus: {
    selectedModel: string;
    actualModelUsed: string;
    provider: string;
    taskType: string;
    selectionReason: string;
    backupCount: number;
    fallbackActivity: string;
    healthStatus: 'healthy' | 'degraded' | 'cooldown';
  } | null;
  routingHistory: {
    id: string;
    timestamp: string;
    taskType: string;
    selectedModel: string;
    actualModelUsed: string;
    provider: string;
    fallbackUsed: boolean;
    statusMessage: string;
  }[];
  connectedProviders: string[];
  providerKeys: Record<string, string>;
  providerCredentialRefs: Record<string, { credentialRef: string; masked: string }>;
  providerModels: Record<string, { id: string; name: string }[]>;
  myModels: {
    id: string;
    provider: string;
    modelName: string;
    modelId: string;
    assignedWork: string;
    createdAt: string;
  }[];
  defaultPerplexityDismissed: boolean;
  savedModelLists: {
    id: string;
    listName: string;
    projectName: string;
    models: {
      id: string;
      provider: string;
      modelName: string;
      modelId: string;
      assignedWork: string;
      createdAt: string;
    }[];
    updatedAt: string;
  }[];
  activeModelListId: string | null;
  tokenUsage: {
    totalInputTokens: number;
    totalOutputTokens: number;
    totalRequests: number;
    successCount: number;
    errorCount: number;
    byProvider: Record<string, { input: number; output: number; requests: number; errors?: number }>;
    byProject?: Record<string, {
      projectName: string;
      requests: number;
      successCount: number;
      errorCount: number;
      totalLatencyMs: number;
      inputTokens: number;
      outputTokens: number;
      modelsUsed: Record<string, { requests: number; successCount: number; totalLatencyMs: number; tokens: number }>;
    }>;
    recentLogs: {
      id: string;
      provider: string;
      model: string;
      inputTokens: number;
      outputTokens: number;
      status: 'success' | 'error';
      errorMessage?: string;
      projectId?: string;
      projectName?: string;
      taskType?: string;
      latencyMs?: number;
      timestamp: string;
    }[];
  };
  lastModelSwitch: {
    fromModel: string;
    toModel: string;
    reason?: string;
    screensCount: number;
    messagesCount: number;
    timestamp: string;
  } | null;
  prdMemory: {
    fileName: string;
    completedStage: number;
    docIntel?: unknown;
    understanding?: unknown;
    ia?: unknown;
    flows?: unknown;
    inventory?: unknown;
    specs?: unknown;
    designSystem?: unknown;
    qaResults?: unknown[];
    traceMap?: Record<string, string[]>;
    updatedAt: string;
  } | null;
  codeMode: boolean;
  workplaceMode: boolean;
  testRunMode: boolean;
  providerSettingsMode: boolean;
  documentationMode: boolean;
  customProjectFiles: Record<string, string>;
  fileRevisions: Record<string, number>;
  projectRevisionId: number;
  executedOperationIds: string[];
  lastExecutionResult: import('@/types').ExecutionResult | null;
  codeEditorContext: {
    activeFilePath: string;
    language: string;
    selectedText: string;
    selectionLineCount: number;
    cursorLine: number;
    cursorColumn: number;
    fileContent: string;
  } | null;
  pendingCodeDiff: {
    id: string;
    filePath: string;
    originalContent: string;
    proposedContent: string;
    summary: string;
  } | null;

  // Generation state
  generating: boolean;
  generationProgress: string;
  chatMessages: ChatMessage[];
  chatSessions: { id: string; title: string; messages: ChatMessage[]; updatedAt: string }[];
  projectName: string;
  companyName: string;
  projectDescription: string;
  websiteBlueprint: WebsiteBlueprint | null;

  // History
  history: HistoryEntry[];
  historyIndex: number;

  // Comments
  comments: Comment[];

  // Actions - Canvas
  setScreens: (screens: Screen[]) => void;
  addScreen: (screen: Screen) => void;
  updateScreen: (id: string, updates: Partial<Screen>) => void;
  deleteScreen: (id: string) => void;
  deleteSelected: () => void;
  setSelectedIds: (ids: string[]) => void;
  selectAll: () => void;
  deselectAll: () => void;

  // Actions - Connections
  setConnections: (connections: Connection[]) => void;
  addConnection: (conn: Connection) => void;
  updateConnection: (id: string, updates: Partial<Connection>) => void;
  removeConnection: (id: string) => void;

  // Actions - Generation
  setGenerating: (v: boolean) => void;
  setGenerationProgress: (v: string) => void;
  applyGeneration: (screens: Screen[], connections: Connection[], name?: string, desc?: string) => void;
  addChatMessage: (msg: ChatMessage) => void;
  clearChat: () => void;
  restoreChatSession: (id: string) => void;
  deleteChatSession: (id: string) => void;

  // Actions - Projects
  saveProject: () => void;
  createProjectWithDetails: (details: {
    name: string;
    companyName?: string;
    description?: string;
    techStack?: string;
    members?: { email: string; role: TeamMember['role'] }[];
  }) => void;
  loadProject: (id: string) => void;
  newProject: () => void;
  deleteProject: (id: string) => void;
  updateProjectName: (name: string) => void;
  setWebsiteBlueprint: (blueprint: WebsiteBlueprint | null) => void;

  // Actions - UI
  setActiveTool: (tool: Tool) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setPendingPrdFile: (file: File | null) => void;
  setActivePanel: (panel: 'none' | 'chat' | 'code' | 'inspector' | 'screens') => void;
  setEditingScreenId: (id: string | null) => void;
  setProtoScreenId: (id: string | null) => void;
  setTechStack: (tech: string) => void;
  setTargetPlatform: (platform: TargetPlatform) => void;
  setDesignMode: (mode: DesignMode) => void;
  toggleGrid: () => void;
  toggleMinimap: () => void;
  toggleCanvasMaximized: () => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setUserName: (name: string) => void;
  setUserEmail: (email: string) => void;
  setCanvasScale: (scale: number) => void;
  setSelectedModel: (model: string) => void;
  setAutoModelRouting: (enabled: boolean) => void;
  togglePlugin: (pluginId: string) => void;
  recordRoutingExecution: (entry: {
    taskType: string;
    selectedModel: string;
    actualModelUsed: string;
    provider: string;
    selectionReason: string;
    backupCount: number;
    fallbackUsed: boolean;
    fallbackActivity: string;
    healthStatus: 'healthy' | 'degraded' | 'cooldown';
    statusMessage: string;
  }) => void;
  connectProvider: (provider: string) => void;
  setProviderConnection: (provider: string, apiKey: string, models: { id: string; name: string }[]) => void;
  setProviderModels: (provider: string, models: { id: string; name: string }[]) => void;
  setProviderCredentialRef: (provider: string, credentialRef: string, masked: string) => void;
  migrateProviderKeysToVault: () => Promise<void>;
  setCodeMode: (enabled: boolean) => void;
  setWorkplaceMode: (enabled: boolean) => void;
  setTestRunMode: (enabled: boolean) => void;
  setProviderSettingsMode: (enabled: boolean) => void;
  setDocumentationMode: (enabled: boolean) => void;
  disconnectProvider: (provider: string) => void;
  addMyModel: (entry: { provider: string; modelName: string; modelId: string; assignedWork: string }) => void;
  updateMyModelWork: (id: string, assignedWork: string) => void;
  removeMyModel: (id: string) => void;
  ensureDefaultPerplexityModel: () => void;
  createModelList: (listName: string, projectName: string) => void;
  saveActiveModelList: () => void;
  selectModelList: (id: string) => void;
  deleteModelList: (id: string) => void;
  recordTokenUsage: (entry: {
    provider: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    status?: 'success' | 'error';
    errorMessage?: string;
    projectId?: string;
    projectName?: string;
    taskType?: string;
    latencyMs?: number;
  }) => void;
  switchModelWithContext: (newModel: string, reason?: string) => void;
  setPrdMemory: (memory: AppState['prdMemory']) => void;
  updateCustomProjectFile: (path: string, content: string, expectedRevisionId?: number) => { ok: boolean; revisionId: number; conflict?: boolean };
  setLastExecutionResult: (result: import('@/types').ExecutionResult | null) => void;
  recordExecutedOperation: (operationId: string) => boolean;
  deleteCustomProjectFile: (path: string) => void;
  renameCustomProjectFile: (oldPath: string, newPath: string) => void;
  setCodeEditorContext: (ctx: AppState['codeEditorContext']) => void;
  setPendingCodeDiff: (diff: AppState['pendingCodeDiff']) => void;

  // History
  pushHistory: (action: string) => void;
  undo: () => void;
  redo: () => void;

  // Comments
  addComment: (comment: Comment) => void;
  resolveComment: (id: string) => void;
  deleteComment: (id: string) => void;

  // Test Runs (History)
  testRuns: TestRunRecord[];
  addTestRun: (run: TestRunRecord) => void;
  updateTestRun: (id: string, updates: Partial<TestRunRecord>) => void;

  // Team Members
  teamMembers: TeamMember[];
  addTeamMember: (member: TeamMember) => void;
  removeTeamMember: (id: string) => void;
  updateTeamMemberRole: (id: string, role: TeamMember['role']) => void;

  // Clear
  clearCanvas: () => void;
  abortGeneration: () => void;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Initial state
      projects: [],
      activeProjectId: null,
      screens: [],
      connections: [],
      selectedIds: [],
      activeTool: 'cursor',
      canvasLocked: false,
      canvasScale: 0.8,
      activeModal: 'none',
      pendingPrdFile: null,
      activePanel: 'none',
      editingScreenId: null,
      protoScreenId: null,
      techStack: 'Next.js',
      targetPlatform: 'web' as TargetPlatform,
      designMode: '2d' as DesignMode,
      showGrid: true,
      showMinimap: false,
      canvasMaximized: false,
      theme: 'dark',
      userName: 'Alex Developer',
      userEmail: 'alex@example.com',
      selectedModel: 'Gemini 3 Flash Preview',
      autoModelRouting: false,
      enabledPlugins: ['frontend-design', 'security-guidance', 'code-review'],
      routingStatus: null,
      routingHistory: [],
      connectedProviders: [],
      providerKeys: {},
      providerCredentialRefs: {},
      providerModels: {},
      myModels: [
        {
          id: 'default-perplexity-web-app',
          provider: 'Perplexity',
          modelName: 'Perplexity web application (Free plan)',
          modelId: 'openrouter:perplexity/pplx-decider-v1.3:free',
          assignedWork: 'For all',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      defaultPerplexityDismissed: false,
      savedModelLists: [],
      activeModelListId: null,
      tokenUsage: {
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalRequests: 0,
        successCount: 0,
        errorCount: 0,
        byProvider: {},
        byProject: {},
        recentLogs: [],
      },
      lastModelSwitch: null,
      prdMemory: null,
      codeMode: false,
      workplaceMode: true,
      testRunMode: false,
      providerSettingsMode: false,
      documentationMode: false,
      customProjectFiles: {},
      fileRevisions: {},
      projectRevisionId: 1,
      executedOperationIds: [],
      lastExecutionResult: null,
      codeEditorContext: null,
      pendingCodeDiff: null,
      generating: false,
      generationProgress: '',
      chatMessages: [],
      chatSessions: [],
      projectName: 'My Application',
      companyName: '',
      projectDescription: '',
      websiteBlueprint: null,
      history: [],
      historyIndex: -1,
      comments: [],
      testRuns: [],

      // Canvas actions
      setScreens: (screens) => set({ screens }),
      addScreen: (screen) => {
        get().pushHistory('Add screen');
        set((s) => ({ screens: [...s.screens, screen] }));
      },
      updateScreen: (id, updates) => {
        set((s) => ({ screens: s.screens.map((sc) => sc.id === id ? { ...sc, ...updates } : sc) }));
      },
      deleteScreen: (id) => {
        get().pushHistory('Delete screen');
        set((s) => ({
          screens: s.screens.filter((sc) => sc.id !== id),
          connections: s.connections.filter((c) => c.source !== id && c.target !== id),
          selectedIds: s.selectedIds.filter((sid) => sid !== id),
        }));
      },
      deleteSelected: () => {
        const { selectedIds } = get();
        if (!selectedIds.length) return;
        get().pushHistory('Delete selected');
        set((s) => ({
          screens: s.screens.filter((sc) => !selectedIds.includes(sc.id)),
          connections: s.connections.filter((c) => !selectedIds.includes(c.source) && !selectedIds.includes(c.target)),
          selectedIds: [],
        }));
      },
      setSelectedIds: (ids) => set({ selectedIds: ids }),
      selectAll: () => set((s) => ({ selectedIds: s.screens.map((sc) => sc.id) })),
      deselectAll: () => set({ selectedIds: [] }),

      // Connection actions
      setConnections: (connections) => set({ connections }),
      addConnection: (conn) => {
        const { connections } = get();
        const exists = connections.some((c) => c.source === conn.source && c.target === conn.target);
        if (!exists) {
          get().pushHistory('Add connection');
          set((s) => ({ connections: [...s.connections, conn] }));
        }
      },
      updateConnection: (id, updates) => set((s) => ({
        connections: s.connections.map((c) => c.id === id ? { ...c, ...updates } : c),
      })),
      removeConnection: (id) => set((s) => ({ connections: s.connections.filter((c) => c.id !== id) })),

      // Generation actions
      setGenerating: (v) => set({ generating: v }),
      setGenerationProgress: (v) => set({ generationProgress: v }),
      applyGeneration: (screens, connections, name, desc) => {
        get().pushHistory('AI Generation');
        // Auto-arrange screens in a left-to-right hierarchical flow
        // based on the connection graph so the canvas reads like a user journey.
        const laidOut = layoutScreens(screens, connections);
        const { activeProjectId, projectName, projectDescription } = get();
        const isDefaultName =
          !projectName.trim() ||
          projectName === 'Untitled Project' ||
          projectName === 'New Project';
        const shouldKeepUserProjectName = Boolean(activeProjectId) || !isDefaultName;

        set({
          screens: laidOut,
          connections,
          selectedIds: [],
          ...(!shouldKeepUserProjectName && name ? { projectName: name } : {}),
          ...(!projectDescription.trim() && desc ? { projectDescription: desc } : {}),
        });
        if (laidOut.length > 0) {
          get().saveProject();
        }
      },
      addChatMessage: (msg) =>
        set((s) => {
          const nextMessages = [...s.chatMessages, msg];
          return {
            chatMessages: nextMessages,
            projects: s.activeProjectId
              ? s.projects.map((p) =>
                  p.id === s.activeProjectId ? { ...p, chatMessages: nextMessages.slice(-100) } : p
                )
              : s.projects,
          };
        }),
      clearChat: () =>
        set((s) => {
          if (s.chatMessages.length === 0) return s;
          const firstUser = s.chatMessages.find((m) => m.role === 'user')?.content || 'Conversation';
          const session = {
            id: generateId(),
            title: firstUser.slice(0, 60),
            messages: s.chatMessages,
            updatedAt: new Date().toISOString(),
          };
          return {
            chatMessages: [],
            chatSessions: [session, ...s.chatSessions].slice(0, 30),
            projects: s.activeProjectId
              ? s.projects.map((p) =>
                  p.id === s.activeProjectId ? { ...p, chatMessages: [] } : p
                )
              : s.projects,
          };
        }),
      restoreChatSession: (id) =>
        set((s) => {
          const target = s.chatSessions.find((cs) => cs.id === id);
          if (!target) return s;
          return {
            chatMessages: target.messages,
            projects: s.activeProjectId
              ? s.projects.map((p) =>
                  p.id === s.activeProjectId ? { ...p, chatMessages: target.messages.slice(-100) } : p
                )
              : s.projects,
          };
        }),
      deleteChatSession: (id) =>
        set((s) => ({
          chatSessions: s.chatSessions.filter((cs) => cs.id !== id),
        })),

      // Project actions
      saveProject: () => {
        const { screens, connections, projectName, projectDescription, techStack, projects, activeProjectId, userName, teamMembers, chatMessages, customProjectFiles, fileRevisions, projectRevisionId, websiteBlueprint } = get();
        const now = new Date().toISOString();
        const nextRev = projectRevisionId + 1;
        if (activeProjectId) {
          set((s) => ({
            projectRevisionId: nextRev,
            projects: s.projects.map((p) =>
              p.id === activeProjectId
                ? {
                    ...p,
                    screens,
                    connections,
                    name: projectName,
                    description: projectDescription,
                    techStack,
                    updatedAt: now,
                    ownerName: p.ownerName || userName,
                    teamMemberCount: teamMembers.length,
                    chatMessages: chatMessages.slice(-100),
                    customProjectFiles: { ...customProjectFiles },
                    fileRevisions: { ...fileRevisions },
                    websiteBlueprint,
                    revisionId: nextRev,
                  }
                : p
            ),
          }));
        } else {
          const newProject: Project = {
            id: generateId(),
            name: projectName,
            description: projectDescription,
            screens,
            connections,
            techStack,
            createdAt: now,
            updatedAt: now,
            ownerName: userName,
            teamMemberCount: teamMembers.length,
            chatMessages: chatMessages.slice(-100),
            customProjectFiles: { ...customProjectFiles },
            fileRevisions: { ...fileRevisions },
            websiteBlueprint,
            revisionId: nextRev,
          };
          set((s) => ({ projects: [...s.projects, newProject], activeProjectId: newProject.id, projectRevisionId: nextRev }));
        }
      },
      createProjectWithDetails: ({ name, companyName = '', description = '', techStack: stack, members = [] }) => {
        const { teamMembers, userName, techStack: currentStack } = get();
        const now = new Date().toISOString();
        const existingEmails = new Set(teamMembers.map((m) => m.email.toLowerCase()));
        const addedMembers: TeamMember[] = members
          .filter((m) => m.email.trim() && !existingEmails.has(m.email.trim().toLowerCase()))
          .map((m) => ({
            id: generateId(),
            email: m.email.trim(),
            role: m.role,
            status: 'pending',
            invitedAt: now,
          }));
        const nextTeamMembers = [...teamMembers, ...addedMembers];
        const nextTech = stack || currentStack || 'Next.js';
        const newId = generateId();
        const newProject: Project = {
          id: newId,
          name: name.trim(),
          companyName: companyName.trim(),
          description: description.trim(),
          screens: [],
          connections: [],
          techStack: nextTech,
          createdAt: now,
          updatedAt: now,
          ownerName: userName,
          teamMemberCount: nextTeamMembers.length,
          chatMessages: [],
        };
        set((s) => ({
          projects: [newProject, ...s.projects],
          activeProjectId: newId,
          projectName: newProject.name,
          companyName: newProject.companyName || '',
          projectDescription: newProject.description,
          techStack: nextTech,
          websiteBlueprint: null,
          screens: [],
          connections: [],
          selectedIds: [],
          chatMessages: [],
          history: [],
          historyIndex: -1,
          comments: [],
          teamMembers: nextTeamMembers,
          workplaceMode: false,
          testRunMode: false,
          providerSettingsMode: false,
          documentationMode: false,
        }));
      },
      loadProject: (id) => {
        const { projects, activeProjectId, chatMessages, customProjectFiles, fileRevisions, projectRevisionId, websiteBlueprint } = get();
        const syncedProjects = activeProjectId
          ? projects.map((p) =>
              p.id === activeProjectId
                ? {
                    ...p,
                    chatMessages: chatMessages.slice(-100),
                    customProjectFiles: { ...customProjectFiles },
                    fileRevisions: { ...fileRevisions },
                    websiteBlueprint,
                    revisionId: projectRevisionId,
                  }
                : p
            )
          : projects;
        const project = syncedProjects.find((p) => p.id === id);
        if (project) {
          set({
            projects: syncedProjects,
            screens: project.screens,
            connections: project.connections,
            projectName: project.name,
            companyName: project.companyName || '',
            projectDescription: project.description,
            techStack: project.techStack,
            activeProjectId: id,
            selectedIds: [],
            chatMessages: project.chatMessages ? [...project.chatMessages] : [],
            customProjectFiles: project.customProjectFiles ? { ...project.customProjectFiles } : {},
            fileRevisions: project.fileRevisions ? { ...project.fileRevisions } : {},
            websiteBlueprint: project.websiteBlueprint || null,
            projectRevisionId: project.revisionId ?? 1,
            activeModal: 'none',
            pendingPrdFile: null,
            workplaceMode: false,
            testRunMode: false,
            providerSettingsMode: false,
            documentationMode: false,
          });
        }
      },
      newProject: () => {
        set({
          screens: [],
          connections: [],
          projectName: 'New Project',
          projectDescription: '',
          activeProjectId: null,
          selectedIds: [],
          chatMessages: [],
          history: [],
          historyIndex: -1,
          comments: [],
          customProjectFiles: {},
          fileRevisions: {},
          websiteBlueprint: null,
          projectRevisionId: 1,
          pendingCodeDiff: null,
          lastExecutionResult: null,
          workplaceMode: false,
          testRunMode: false,
          providerSettingsMode: false,
          documentationMode: false,
        });
      },
      deleteProject: (id) => {
        set((s) => ({
          projects: s.projects.filter((p) => p.id !== id),
          ...(s.activeProjectId === id && { activeProjectId: null, chatMessages: [] }),
        }));
      },
      updateProjectName: (name) => set({ projectName: name }),
      setWebsiteBlueprint: (websiteBlueprint) => set((s) => ({
        websiteBlueprint,
        projects: s.activeProjectId
          ? s.projects.map((p) => p.id === s.activeProjectId ? { ...p, websiteBlueprint } : p)
          : s.projects,
      })),

      // UI actions
      setActiveTool: (tool) => set({ activeTool: tool }),
      setActiveModal: (modal) => set({ activeModal: modal }),
      setPendingPrdFile: (file) => set({ pendingPrdFile: file }),
      setActivePanel: (panel) => set((s) => ({ activePanel: s.activePanel === panel ? 'none' : panel })),
      setEditingScreenId: (id) => set({ editingScreenId: id }),
      setProtoScreenId: (id) => set({ protoScreenId: id }),
      setTechStack: (tech) => set({ techStack: tech }),
      setTargetPlatform: (platform) => set({ targetPlatform: platform }),
      setDesignMode: (mode) => set({ designMode: mode }),
      toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
      toggleCanvasMaximized: () => set((s) => ({ canvasMaximized: !s.canvasMaximized })),
      setTheme: () => set({ theme: 'dark' }),
      setUserName: (name) => set({ userName: name }),
      setUserEmail: (email) => set({ userEmail: email }),
      setCanvasScale: (scale) => set({ canvasScale: scale }),
      setSelectedModel: (model) => set({ selectedModel: model }),
      setAutoModelRouting: (enabled) => set({ autoModelRouting: enabled }),
      togglePlugin: (pluginId) =>
        set((s) => ({
          enabledPlugins: s.enabledPlugins.includes(pluginId)
            ? s.enabledPlugins.filter((id) => id !== pluginId)
            : [...s.enabledPlugins, pluginId],
        })),
      recordRoutingExecution: (entry) =>
        set((s) => ({
          routingStatus: {
            selectedModel: entry.selectedModel,
            actualModelUsed: entry.actualModelUsed,
            provider: entry.provider,
            taskType: entry.taskType,
            selectionReason: entry.selectionReason,
            backupCount: entry.backupCount,
            fallbackActivity: entry.fallbackActivity,
            healthStatus: entry.healthStatus,
          },
          routingHistory: [
            {
              id: `rh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              timestamp: new Date().toISOString(),
              taskType: entry.taskType,
              selectedModel: entry.selectedModel,
              actualModelUsed: entry.actualModelUsed,
              provider: entry.provider,
              fallbackUsed: entry.fallbackUsed,
              statusMessage: entry.statusMessage,
            },
            ...s.routingHistory,
          ].slice(0, 20),
        })),
      connectProvider: (provider) =>
        set((s) => ({
          connectedProviders: s.connectedProviders.includes(provider)
            ? s.connectedProviders
            : [...s.connectedProviders, provider],
        })),
      setProviderConnection: (provider, apiKey, models) => {
        set((s) => ({
          providerKeys: { ...s.providerKeys, [provider]: apiKey },
          providerModels: { ...s.providerModels, [provider]: models },
          connectedProviders: s.connectedProviders.includes(provider)
            ? s.connectedProviders
            : [...s.connectedProviders, provider],
        }));
        if (typeof window !== 'undefined' && apiKey.trim()) {
          void fetch('/api/credentials', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider, apiKey: apiKey.trim() }),
          })
            .then((r) => r.json())
            .then((data) => {
              if (data?.ok && data?.credentialRef) {
                get().setProviderCredentialRef(provider, data.credentialRef, data.masked || '****');
              }
            })
            .catch(() => {});
        }
      },
      setProviderModels: (provider, models) =>
        set((s) => ({ providerModels: { ...s.providerModels, [provider]: models } })),
      setProviderCredentialRef: (provider, credentialRef, masked) =>
        set((s) => {
          const nextKeys = { ...s.providerKeys };
          delete nextKeys[provider];
          return {
            providerKeys: nextKeys,
            providerCredentialRefs: {
              ...s.providerCredentialRefs,
              [provider]: { credentialRef, masked },
            },
          };
        }),
      migrateProviderKeysToVault: async () => {
        if (typeof window === 'undefined') return;
        const { providerKeys } = get();
        const entries = Object.entries(providerKeys).filter(([, k]) => Boolean(k?.trim()));
        for (const [provider, apiKey] of entries) {
          try {
            const res = await fetch('/api/credentials', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ provider, apiKey: apiKey.trim() }),
            });
            const data = await res.json();
            if (res.ok && data?.ok && data?.credentialRef) {
              get().setProviderCredentialRef(provider, data.credentialRef, data.masked || '****');
            }
          } catch {
            // Keep existing key until migration succeeds
          }
        }
      },
      setCodeMode: (enabled) => set({ codeMode: enabled }),
      setWorkplaceMode: (enabled) => set({ workplaceMode: enabled }),
      setTestRunMode: (enabled) => set({ testRunMode: enabled }),
      setProviderSettingsMode: (enabled) => set({ providerSettingsMode: enabled }),
      setDocumentationMode: (enabled) => set({ documentationMode: enabled }),
      disconnectProvider: (provider) =>
        set((s) => {
          const nextKeys = { ...s.providerKeys };
          delete nextKeys[provider];
          const nextRefs = { ...s.providerCredentialRefs };
          const existingRef = nextRefs[provider]?.credentialRef;
          delete nextRefs[provider];
          if (typeof window !== 'undefined' && existingRef) {
            void fetch('/api/credentials', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ credentialRef: existingRef }),
            }).catch(() => {});
          }
          const nextModels = { ...s.providerModels };
          delete nextModels[provider];
          return {
            providerKeys: nextKeys,
            providerCredentialRefs: nextRefs,
            providerModels: nextModels,
            connectedProviders: s.connectedProviders.filter((p) => p !== provider),
          };
        }),
      addMyModel: ({ provider, modelName, modelId, assignedWork }) =>
        set((s) => {
          const nextModels = [
            {
              id: generateId(),
              provider,
              modelName,
              modelId,
              assignedWork,
              createdAt: new Date().toISOString(),
            },
            ...s.myModels,
          ];
          return {
            myModels: nextModels,
            savedModelLists: s.activeModelListId
              ? s.savedModelLists.map((lst) =>
                  lst.id === s.activeModelListId
                    ? { ...lst, models: nextModels, updatedAt: new Date().toISOString() }
                    : lst
                )
              : s.savedModelLists,
          };
        }),
      updateMyModelWork: (id, assignedWork) =>
        set((s) => {
          const nextModels = s.myModels.map((m) => (m.id === id ? { ...m, assignedWork } : m));
          return {
            myModels: nextModels,
            savedModelLists: s.activeModelListId
              ? s.savedModelLists.map((lst) =>
                  lst.id === s.activeModelListId
                    ? { ...lst, models: nextModels, updatedAt: new Date().toISOString() }
                    : lst
                )
              : s.savedModelLists,
          };
        }),
      removeMyModel: (id) =>
        set((s) => {
          const nextModels = s.myModels.filter((m) => m.id !== id);
          return {
            myModels: nextModels,
            defaultPerplexityDismissed:
              id === 'default-perplexity-web-app' ? true : s.defaultPerplexityDismissed,
            savedModelLists: s.activeModelListId
              ? s.savedModelLists.map((lst) =>
                  lst.id === s.activeModelListId
                    ? { ...lst, models: nextModels, updatedAt: new Date().toISOString() }
                    : lst
                )
              : s.savedModelLists,
          };
        }),
      ensureDefaultPerplexityModel: () =>
        set((s) => {
          if (
            s.defaultPerplexityDismissed ||
            s.myModels.some((m) => m.id === 'default-perplexity-web-app')
          ) {
            return s;
          }
          const defaultEntry = {
            id: 'default-perplexity-web-app',
            provider: 'Perplexity',
            modelName: 'Perplexity web application (Free plan)',
            modelId: 'openrouter:perplexity/pplx-decider-v1.3:free',
            assignedWork: 'For all',
            createdAt: '2026-01-01T00:00:00.000Z',
          };
          return {
            myModels: [defaultEntry, ...s.myModels],
          };
        }),
      createModelList: (listName, projectName) =>
        set((s) => {
          const newId = generateId();
          const newList = {
            id: newId,
            listName: listName.trim(),
            projectName: projectName.trim(),
            models: [],
            updatedAt: new Date().toISOString(),
          };
          return {
            savedModelLists: [newList, ...s.savedModelLists],
            activeModelListId: newId,
            myModels: [
        {
          id: 'default-perplexity-web-app',
          provider: 'Perplexity',
          modelName: 'Perplexity web application (Free plan)',
          modelId: 'openrouter:perplexity/pplx-decider-v1.3:free',
          assignedWork: 'For all',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      defaultPerplexityDismissed: false,
          };
        }),
      saveActiveModelList: () =>
        set((s) => {
          const now = new Date().toISOString();
          if (s.activeModelListId) {
            return {
              savedModelLists: s.savedModelLists.map((lst) =>
                lst.id === s.activeModelListId
                  ? { ...lst, models: s.myModels, updatedAt: now }
                  : lst
              ),
            };
          }
          const newId = generateId();
          const newList = {
            id: newId,
            listName: 'My List',
            projectName: s.projectName || 'My Application',
            models: s.myModels,
            updatedAt: now,
          };
          return {
            savedModelLists: [newList, ...s.savedModelLists],
            activeModelListId: newId,
          };
        }),
      selectModelList: (id) =>
        set((s) => {
          const target = s.savedModelLists.find((l) => l.id === id);
          if (!target) return s;
          return {
            activeModelListId: id,
            myModels: target.models,
          };
        }),
      deleteModelList: (id) =>
        set((s) => {
          const next = s.savedModelLists.filter((l) => l.id !== id);
          if (s.activeModelListId === id) {
            return {
              savedModelLists: next,
              activeModelListId: next[0]?.id || null,
              myModels: next[0]?.models || [],
            };
          }
          return { savedModelLists: next };
        }),
      recordTokenUsage: ({ provider, model, inputTokens, outputTokens, status = 'success', errorMessage, projectId, projectName, taskType, latencyMs }) =>
        set((s) => {
          const prev = s.tokenUsage.byProvider[provider] || { input: 0, output: 0, requests: 0, errors: 0 };
          const isErr = status === 'error';
          const projKey = projectId || s.activeProjectId || s.projectName || 'default-project';
          const projLabel = projectName || s.projectName || 'My Application';
          const prevByProject = s.tokenUsage.byProject || {};
          const prevProj = prevByProject[projKey] || {
            projectName: projLabel,
            requests: 0,
            successCount: 0,
            errorCount: 0,
            totalLatencyMs: 0,
            inputTokens: 0,
            outputTokens: 0,
            modelsUsed: {},
          };
          const prevModelStats = prevProj.modelsUsed[model] || { requests: 0, successCount: 0, totalLatencyMs: 0, tokens: 0 };
          const safeLatency = latencyMs || 0;
          return {
            tokenUsage: {
              totalInputTokens: s.tokenUsage.totalInputTokens + inputTokens,
              totalOutputTokens: s.tokenUsage.totalOutputTokens + outputTokens,
              totalRequests: s.tokenUsage.totalRequests + 1,
              successCount: (s.tokenUsage.successCount || 0) + (isErr ? 0 : 1),
              errorCount: (s.tokenUsage.errorCount || 0) + (isErr ? 1 : 0),
              byProvider: {
                ...s.tokenUsage.byProvider,
                [provider]: {
                  input: prev.input + inputTokens,
                  output: prev.output + outputTokens,
                  requests: prev.requests + 1,
                  errors: (prev.errors || 0) + (isErr ? 1 : 0),
                },
              },
              byProject: {
                ...prevByProject,
                [projKey]: {
                  projectName: projLabel,
                  requests: prevProj.requests + 1,
                  successCount: prevProj.successCount + (isErr ? 0 : 1),
                  errorCount: prevProj.errorCount + (isErr ? 1 : 0),
                  totalLatencyMs: prevProj.totalLatencyMs + safeLatency,
                  inputTokens: prevProj.inputTokens + inputTokens,
                  outputTokens: prevProj.outputTokens + outputTokens,
                  modelsUsed: {
                    ...prevProj.modelsUsed,
                    [model]: {
                      requests: prevModelStats.requests + 1,
                      successCount: prevModelStats.successCount + (isErr ? 0 : 1),
                      totalLatencyMs: prevModelStats.totalLatencyMs + safeLatency,
                      tokens: prevModelStats.tokens + inputTokens + outputTokens,
                    },
                  },
                },
              },
              recentLogs: [
                {
                  id: generateId(),
                  provider,
                  model,
                  inputTokens,
                  outputTokens,
                  status,
                  errorMessage,
                  projectId: projKey,
                  projectName: projLabel,
                  taskType,
                  latencyMs: safeLatency,
                  timestamp: new Date().toISOString(),
                },
                ...s.tokenUsage.recentLogs,
              ].slice(0, 50),
            },
          };
        }),
      switchModelWithContext: (newModel, reason) =>
        set((s) => {
          if (s.selectedModel === newModel) return s;
          return {
            selectedModel: newModel,
            lastModelSwitch: {
              fromModel: s.selectedModel,
              toModel: newModel,
              reason,
              screensCount: s.screens.length,
              messagesCount: s.chatMessages.length,
              timestamp: new Date().toISOString(),
            },
          };
        }),
      setPrdMemory: (memory) => set({ prdMemory: memory }),
      updateCustomProjectFile: (path, content, expectedRevisionId) => {
        const state = get();
        const currentRev = state.fileRevisions[path] ?? 0;
        if (expectedRevisionId !== undefined && expectedRevisionId !== currentRev) {
          return { ok: false, revisionId: currentRev, conflict: true };
        }
        const nextRev = currentRev + 1;
        set((s) => ({
          customProjectFiles: { ...s.customProjectFiles, [path]: content },
          fileRevisions: { ...s.fileRevisions, [path]: nextRev },
        }));
        get().saveProject();
        return { ok: true, revisionId: nextRev };
      },
      setLastExecutionResult: (result) => set({ lastExecutionResult: result }),
      recordExecutedOperation: (operationId) => {
        const { executedOperationIds } = get();
        if (executedOperationIds.includes(operationId)) return false;
        set({ executedOperationIds: [...executedOperationIds.slice(-49), operationId] });
        return true;
      },
      deleteCustomProjectFile: (path) => set((s) => {
        const next = { ...s.customProjectFiles };
        delete next[path];
        return { customProjectFiles: next };
      }),
      renameCustomProjectFile: (oldPath, newPath) => set((s) => {
        const next = { ...s.customProjectFiles };
        if (next[oldPath] !== undefined) {
          next[newPath] = next[oldPath];
          delete next[oldPath];
        }
        return { customProjectFiles: next };
      }),
      setCodeEditorContext: (ctx) => set({ codeEditorContext: ctx }),
      setPendingCodeDiff: (diff) => set({ pendingCodeDiff: diff }),

      // History
      pushHistory: (action) => {
        const { screens, connections, history, historyIndex } = get();
        const entry: HistoryEntry = {
          id: generateId(),
          timestamp: new Date().toISOString(),
          action,
          screens: JSON.parse(JSON.stringify(screens)),
          connections: JSON.parse(JSON.stringify(connections)),
        };
        const newHistory = [...history.slice(0, historyIndex + 1), entry].slice(-50);
        set({ history: newHistory, historyIndex: newHistory.length - 1 });
      },
      undo: () => {
        const { history, historyIndex } = get();
        if (historyIndex <= 0) return;
        const entry = history[historyIndex - 1];
        set({ screens: entry.screens, connections: entry.connections, historyIndex: historyIndex - 1, selectedIds: [] });
      },
      redo: () => {
        const { history, historyIndex } = get();
        if (historyIndex >= history.length - 1) return;
        const entry = history[historyIndex + 1];
        set({ screens: entry.screens, connections: entry.connections, historyIndex: historyIndex + 1, selectedIds: [] });
      },

      // Comments
      addComment: (comment) => set((s) => ({ comments: [...s.comments, comment] })),
      resolveComment: (id) => set((s) => ({ comments: s.comments.map((c) => c.id === id ? { ...c, resolved: true } : c) })),
      deleteComment: (id) => set((s) => ({ comments: s.comments.filter((c) => c.id !== id) })),

      // Test Runs
      addTestRun: (run) => set((s) => ({ testRuns: [run, ...s.testRuns].slice(0, 25) })),
      updateTestRun: (id, updates) => set((s) => ({
        testRuns: s.testRuns.map((r) => r.id === id ? { ...r, ...updates } : r),
      })),

      // Team Members
      teamMembers: [
        { id: '1', email: 'design@team.com', role: 'editor', status: 'accepted', invitedAt: new Date().toISOString() },
      ],
      addTeamMember: (member) => set((s) => ({ teamMembers: [...s.teamMembers, member] })),
      removeTeamMember: (id) => set((s) => ({ teamMembers: s.teamMembers.filter((m) => m.id !== id) })),
      updateTeamMemberRole: (id, role) => set((s) => ({
        teamMembers: s.teamMembers.map((m) => (m.id === id ? { ...m, role } : m)),
      })),

      // Clear
      clearCanvas: () => {
        get().pushHistory('Clear canvas');
        set({ screens: [], connections: [], selectedIds: [], comments: [] });
      },
      abortGeneration: () => {
        window.dispatchEvent(new CustomEvent('generation:abort'));
        set({ generating: false, generationProgress: '' });
      },
    }),
    {
      name: 'stitch-app-storage',
      storage: createJSONStorage(() => indexedDbStorage),
      partialize: (state) => ({
        projects: state.projects,
        activeProjectId: state.activeProjectId,
        projectName: state.projectName,
        projectDescription: state.projectDescription,
        websiteBlueprint: state.websiteBlueprint,
        screens: state.screens,
        connections: state.connections,
        theme: state.theme,
        userName: state.userName,
        userEmail: state.userEmail,
        showGrid: state.showGrid,
        showMinimap: state.showMinimap,
        techStack: state.techStack,
        targetPlatform: state.targetPlatform,
        designMode: state.designMode,
        selectedModel: state.selectedModel,
        autoModelRouting: state.autoModelRouting,
        enabledPlugins: state.enabledPlugins,
        connectedProviders: state.connectedProviders,
        providerKeys: state.providerKeys,
        providerCredentialRefs: state.providerCredentialRefs,
        providerModels: state.providerModels,
        myModels: state.myModels,
        defaultPerplexityDismissed: state.defaultPerplexityDismissed,
        savedModelLists: state.savedModelLists,
        activeModelListId: state.activeModelListId,
        tokenUsage: state.tokenUsage,
        codeMode: state.codeMode,
        testRunMode: state.testRunMode,
        providerSettingsMode: state.providerSettingsMode,
        documentationMode: state.documentationMode,
        customProjectFiles: state.customProjectFiles,
        testRuns: state.testRuns,
        teamMembers: state.teamMembers,
        chatMessages: state.chatMessages.slice(-100),
        chatSessions: state.chatSessions,
      }),
    }
  )
);

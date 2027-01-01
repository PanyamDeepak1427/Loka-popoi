'use client';
import { useEffect, useCallback } from 'react';
import { useStore } from '@/store/useStore';
import { Maximize2, Minimize2 } from 'lucide-react';
import Canvas from './canvas/Canvas';
import Toolbar from './canvas/Toolbar';
import CodeWorkspace from './canvas/CodeWorkspace';
import TopBar from './canvas/TopBar';
import BottomPrompt from './canvas/BottomPrompt';
import ScreensPanel from './panels/ScreensPanel';
import ChatPanel from './panels/ChatPanel';
import CodePanel from './panels/CodePanel';
import InspectorPanel from './panels/InspectorPanel';
import PrototypeModal from './modals/PrototypeModal';
import ExportModal from './modals/ExportModal';
import ScreenEditorModal from './modals/ScreenEditorModal';
import SettingsModal from './modals/SettingsModal';
import TemplatesModal from './modals/TemplatesModal';
import HistoryModal from './modals/HistoryModal';
import FigmaImportModal from './modals/FigmaImportModal';
import ShareModal from './modals/ShareModal';
import InviteModal from './modals/InviteModal';
import WorkPlaceDashboard from './dashboard/WorkPlaceDashboard';
import ProviderSettingsDashboard from './dashboard/ProviderSettingsDashboard';
import DocumentationDashboard from './dashboard/DocumentationDashboard';
import KeyboardShortcuts from './ui/KeyboardShortcuts';

import PRDImportModal from './modals/PRDImportModal';
import WebsiteImportModal from './modals/WebsiteImportModal';
import CodeImportModal from './modals/CodeImportModal';
import TestRunModal from './modals/TestRunModal';
import FeedbackModal from './modals/FeedbackModal';

export default function StitchApp() {
  const { activeModal, activePanel, editingScreenId, undo, redo, deleteSelected, selectAll, saveProject, canvasMaximized, toggleCanvasMaximized, codeMode, workplaceMode, testRunMode, providerSettingsMode, documentationMode, migrateProviderKeysToVault } = useStore();

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    if ((e.metaKey || e.ctrlKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'a') { e.preventDefault(); selectAll(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveProject(); }
    if (e.key === 'Backspace' || e.key === 'Delete') { deleteSelected(); }
    if (e.key === 'Escape' && canvasMaximized) { toggleCanvasMaximized(); }
    if (e.key === 'f' && !e.metaKey && !e.ctrlKey) { toggleCanvasMaximized(); }
  }, [undo, redo, deleteSelected, selectAll, saveProject, canvasMaximized, toggleCanvasMaximized]);

  useEffect(() => {
    void migrateProviderKeysToVault();
  }, [migrateProviderKeysToVault]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);




  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-black text-white select-none relative">
      {workplaceMode ? (
        <WorkPlaceDashboard />
      ) : testRunMode ? (
        <TestRunModal standalone />
      ) : providerSettingsMode ? (
        <ProviderSettingsDashboard />
      ) : documentationMode ? (
        <DocumentationDashboard />
      ) : (
        <>
          {!canvasMaximized && <TopBar />}
          <div className="flex flex-1 overflow-hidden">
            {!canvasMaximized && !codeMode && <Toolbar />}
            {codeMode ? (
              <div className="flex flex-1 overflow-hidden relative">
                <CodeWorkspace />
                {!canvasMaximized && <BottomPrompt isCodeMode={true} />}
              </div>
            ) : (
              <div className="flex flex-1 overflow-hidden relative">
                {!canvasMaximized && activePanel === 'screens' && <ScreensPanel />}
                {!canvasMaximized && activePanel === 'inspector' && <InspectorPanel />}
                {!canvasMaximized && activePanel === 'chat' && <ChatPanel />}
                {!canvasMaximized && activePanel === 'code' && <CodePanel />}
                <Canvas />
                {!canvasMaximized && <BottomPrompt isCodeMode={false} dockSide="right" />}
              </div>
            )}
          </div>
        </>
      )}

      {activeModal === 'prototype' && <PrototypeModal />}
      {activeModal === 'export' && <ExportModal />}
      {activeModal === 'editor' && editingScreenId && <ScreenEditorModal />}
      {(activeModal === 'settings' || activeModal === 'profile') && (
        <SettingsModal initialTab={activeModal === 'profile' ? 'Profile' : undefined} />
      )}
      {activeModal === 'feedback' && <FeedbackModal />}
      {activeModal === 'templates' && <TemplatesModal />}
      {activeModal === 'history' && <HistoryModal />}
      {activeModal === 'figma' && <FigmaImportModal />}
      {activeModal === 'share' && <ShareModal />}
      {activeModal === 'invite' && <InviteModal />}
      {activeModal === 'prd' && <PRDImportModal />}
      {activeModal === 'website' && <WebsiteImportModal />}
      {activeModal === 'codeimport' && <CodeImportModal />}
      {activeModal === 'testrun' && <TestRunModal />}
      <KeyboardShortcuts />

    </div>
  );
}

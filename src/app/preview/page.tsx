'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useStore } from '@/store/useStore';
import {
  LIVE_PREVIEW_STORAGE_KEY,
  PREVIEW_CHANNEL_NAME,
  LivePreviewSnapshot,
  loadPreviewSnapshotFromIDB,
} from '@/lib/previewSession';
import {
  bindPreviewIframeEvents,
  buildPreviewSrcDoc,
  resolvePrototypeClickTarget,
} from '@/lib/previewRenderer';

export default function PreviewPage() {
  const { screens, connections, projectName, protoScreenId, setProtoScreenId } = useStore();
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let active = true;
    const requestedScreenId = new URLSearchParams(window.location.search).get('screenId');

    const applySnapshot = (data: LivePreviewSnapshot | null, preferRequestedId: boolean): boolean => {
      if (!data || !Array.isArray(data.screens) || data.screens.length === 0) return false;
      const targetId =
        (preferRequestedId && requestedScreenId && data.screens.some((s) => s.id === requestedScreenId)
          ? requestedScreenId
          : null) ||
        (data.protoScreenId && data.screens.some((s) => s.id === data.protoScreenId)
          ? data.protoScreenId
          : null) ||
        data.screens[0].id;

      useStore.setState({
        screens: data.screens,
        connections: Array.isArray(data.connections) ? data.connections : [],
        targetPlatform: data.targetPlatform || 'web',
        projectName: data.projectName || 'My Application',
        protoScreenId: targetId,
      });
      setHistory([targetId]);
      document.title = data.projectName || 'Live Preview';
      return true;
    };

    const loadFromStorageString = (raw: string | null, preferRequestedId: boolean): boolean => {
      if (!raw) return false;
      try {
        return applySnapshot(JSON.parse(raw) as LivePreviewSnapshot, preferRequestedId);
      } catch {
        return false;
      }
    };

    // 1. Try fast localStorage first
    const loadedSync = loadFromStorageString(localStorage.getItem(LIVE_PREVIEW_STORAGE_KEY), true);
    if (loadedSync) {
      setReady(true);
    }

    // 2. Listen via BroadcastChannel for large cloned websites that exceed localStorage 5MB quota
    let channel: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      try {
        channel = new BroadcastChannel(PREVIEW_CHANNEL_NAME);
        channel.onmessage = (ev) => {
          if (!active) return;
          if (ev.data?.type === 'SNAPSHOT' && ev.data.snapshot) {
            if (applySnapshot(ev.data.snapshot as LivePreviewSnapshot, true)) {
              setReady(true);
            }
          }
        };
        channel.postMessage({ type: 'REQUEST_SNAPSHOT' });
      } catch {
        // Ignore BroadcastChannel errors
      }
    }

    // 3. Also load from IndexedDB (supports large multi-page cloned websites)
    void loadPreviewSnapshotFromIDB().then((idbData) => {
      if (!active) return;
      if (idbData) {
        applySnapshot(idbData, true);
      }
      setReady(true);
    });

    const onStorage = (e: StorageEvent) => {
      if (e.key === LIVE_PREVIEW_STORAGE_KEY) {
        loadFromStorageString(e.newValue, false);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, []);

  const current = screens.find((s) => s.id === protoScreenId) || screens[0];

  useEffect(() => {
    if (!current) return;
    document.title = `${projectName ? `${projectName} — ` : ''}${current.name}`;
  }, [current?.id, current?.name, projectName]);

  const navigateTo = (targetId: string) => {
    if (!targetId || targetId === protoScreenId) return;
    const target = screens.find((s) => s.id === targetId);
    if (!target) return;
    setProtoScreenId(targetId);
    setHistory((prev) => [...prev, targetId]);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('screenId', targetId);
      window.history.pushState({ screenId: targetId }, '', url.toString());
    } catch {
      // Ignore history errors
    }
  };

  const goBack = () => {
    if (history.length > 1) {
      const nextHistory = history.slice(0, -1);
      const prevId = nextHistory[nextHistory.length - 1];
      setHistory(nextHistory);
      setProtoScreenId(prevId);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const id = new URLSearchParams(window.location.search).get('screenId');
      if (id && screens.some((s) => s.id === id)) {
        setProtoScreenId(id);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [screens, setProtoScreenId]);

  useEffect(() => {
    if (!current) return;
    const handler = (e: MessageEvent) => {
      const result = resolvePrototypeClickTarget({
        data: e.data,
        currentScreenId: current.id,
        screens,
        connections,
        historyLength: history.length,
      });
      if (!result) return;
      if (result.action === 'back') {
        goBack();
      } else {
        navigateTo(result.targetId);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [current?.id, screens, connections, history]);

  if (!ready) {
    return <div className="w-screen h-screen bg-[#0f0f0f]" />;
  }

  if (!current) {
    return (
      <div className="min-h-screen bg-[#060608] text-white flex flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="text-lg font-semibold">No Application Found</div>
        <p className="text-sm text-white/50 max-w-md">
          Build or open a project in POPOI and click <strong>Preview</strong> to run it on localhost.
        </p>
        <Link
          href="/"
          className="px-4 py-2 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
        >
          Back to POPOI
        </Link>
      </div>
    );
  }

  const isMobileScreen = Boolean(current.viewportWidth && current.viewportWidth <= 480);
  const mobileWidth = current.viewportWidth || 390;

  if (isMobileScreen) {
    return (
      <div className="w-screen h-screen bg-[#08080c] flex items-center justify-center overflow-hidden">
        <div
          className="h-full max-h-[920px] border-x border-white/10 shadow-2xl overflow-hidden bg-white"
          style={{ width: `${mobileWidth}px`, maxWidth: '100vw' }}
        >
          <iframe
            ref={iframeRef}
            key={current.id}
            srcDoc={buildPreviewSrcDoc(current.html, false)}
            title={current.name}
            className="w-full h-full border-none block"
            style={{ background: current.html?.includes('<html') ? '#ffffff' : '#0f0f0f' }}
            onLoad={(e) => bindPreviewIframeEvents(e.currentTarget)}
          />
        </div>
      </div>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      key={current.id}
      srcDoc={buildPreviewSrcDoc(current.html, false)}
      title={current.name}
      className="w-screen h-screen border-none block"
      style={{ background: current.html?.includes('<html') ? '#ffffff' : '#0f0f0f' }}
      onLoad={(e) => bindPreviewIframeEvents(e.currentTarget)}
    />
  );
}

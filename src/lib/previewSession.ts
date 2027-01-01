import { useStore } from '@/store/useStore';
import { Connection, Screen, TargetPlatform } from '@/types';

export const LIVE_PREVIEW_STORAGE_KEY = 'ardha_live_preview';
export const PREVIEW_CHANNEL_NAME = 'popoi_preview_channel';
const IDB_NAME = 'popoi_preview_db';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'latest';

export interface LivePreviewSnapshot {
  screens: Screen[];
  connections: Connection[];
  targetPlatform: TargetPlatform;
  projectName: string;
  protoScreenId: string | null;
  updatedAt: number;
}

let latestInMemorySnapshot: LivePreviewSnapshot | null = null;
let channelInitialized = false;

function ensurePreviewChannelResponder() {
  if (channelInitialized || typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
  channelInitialized = true;
  try {
    const ch = new BroadcastChannel(PREVIEW_CHANNEL_NAME);
    ch.onmessage = (ev) => {
      if (ev.data?.type === 'REQUEST_SNAPSHOT') {
        const state = useStore.getState();
        const snapshot: LivePreviewSnapshot =
          latestInMemorySnapshot || {
            screens: state.screens,
            connections: state.connections,
            targetPlatform: state.targetPlatform,
            projectName: state.projectName,
            protoScreenId: state.protoScreenId || state.screens[0]?.id || null,
            updatedAt: Date.now(),
          };
        if (snapshot.screens.length > 0) {
          ch.postMessage({ type: 'SNAPSHOT', snapshot });
        }
      }
    };
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function savePreviewSnapshotToIDB(snapshot: LivePreviewSnapshot): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve();
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
        } catch {
          resolve();
        }
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadPreviewSnapshotFromIDB(): Promise<LivePreviewSnapshot | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get(IDB_KEY);
          getReq.onsuccess = () => {
            db.close();
            resolve((getReq.result as LivePreviewSnapshot) || null);
          };
          getReq.onerror = () => {
            db.close();
            resolve(null);
          };
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Persists the current canvas screens & connections to localStorage + IndexedDB,
 * registers a BroadcastChannel responder for large cloned websites, and opens
 * the standalone `/preview` localhost route in a new browser tab.
 */
export function openPreviewInNewTab(screenId?: string): boolean {
  const state = useStore.getState();
  const targetScreenId = screenId || state.screens[0]?.id || null;

  const snapshot: LivePreviewSnapshot = {
    screens: state.screens,
    connections: state.connections,
    targetPlatform: state.targetPlatform,
    projectName: state.projectName,
    protoScreenId: targetScreenId,
    updatedAt: Date.now(),
  };

  latestInMemorySnapshot = snapshot;
  ensurePreviewChannelResponder();

  // Persist to IndexedDB (handles large cloned websites > 5MB)
  void savePreviewSnapshotToIDB(snapshot);

  // Best-effort fast sync to localStorage for smaller projects
  try {
    localStorage.setItem(LIVE_PREVIEW_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // QuotaExceededError for large cloned websites is handled via IndexedDB + BroadcastChannel
  }

  const query = targetScreenId ? `?screenId=${encodeURIComponent(targetScreenId)}` : '';
  const url = `${window.location.origin}/preview${query}`;
  const win = window.open(url, '_blank');
  return Boolean(win);
}

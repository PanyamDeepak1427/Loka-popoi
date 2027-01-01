import type { StateStorage } from 'zustand/middleware';

const DB_NAME = 'popoi_app_storage';
const STORE_NAME = 'zustand_store';

function openStorageDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openStorageDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        resolve(typeof req.result === 'string' ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<boolean> {
  const db = await openStorageDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openStorageDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

let writeQueue: Promise<void> = Promise.resolve();

/**
 * High-capacity IndexedDB StateStorage for Zustand persist.
 * Uses a sequential write queue so rapid state updates during generation
 * never race or get overwritten by older writes on page refresh.
 */
export const indexedDbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    await writeQueue.catch(() => {});
    const fromIdb = await idbGet(name);
    if (fromIdb !== null) return fromIdb;

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const legacy = window.localStorage.getItem(name);
        if (legacy !== null) {
          const saved = await idbSet(name, legacy);
          if (saved) {
            try {
              window.localStorage.removeItem(name);
            } catch {
              // Ignore cleanup error
            }
          }
          return legacy;
        }
      } catch {
        // Ignore storage read errors
      }
    }
    return null;
  },

  setItem: async (name: string, value: string): Promise<void> => {
    const task = writeQueue.then(async () => {
      const saved = await idbSet(name, value);
      if (!saved && typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(name, value);
        } catch {
          // Prevent uncaught QuotaExceededError crash if both storages are unavailable
        }
      } else if (saved && typeof window !== 'undefined' && window.localStorage) {
        try {
          if (window.localStorage.getItem(name) !== null) {
            window.localStorage.removeItem(name);
          }
        } catch {
          // Ignore cleanup error
        }
      }
    });
    writeQueue = task.catch(() => {});
    return task;
  },

  removeItem: async (name: string): Promise<void> => {
    const task = writeQueue.then(async () => {
      await idbDelete(name);
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(name);
        } catch {
          // Ignore cleanup error
        }
      }
    });
    writeQueue = task.catch(() => {});
    return task;
  },
};

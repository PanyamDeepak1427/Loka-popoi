import { contextBridge, ipcRenderer } from 'electron';

export interface PopoiDesktopBridge {
  startBrowserLogin: () => Promise<{ ok: boolean }>;
  getSession: () => Promise<{
    authenticated: boolean;
    deviceId?: string;
    user?: { id: string; email: string };
  }>;
  logout: () => Promise<{ ok: boolean }>;
  getDeviceInfo: () => Promise<{
    hostname: string;
    platform: string;
    arch: string;
    appVersion: string;
  }>;
  getVersion: () => Promise<string>;
  getCloudApiBase: () => Promise<string>;
  workspace: {
    selectRoot: () => Promise<{ ok: boolean; root?: string; canceled?: boolean }>;
    readFile: (relPath: string) => Promise<{ ok: boolean; content?: string; mtimeMs?: number; error?: string }>;
    writeFile: (
      relPath: string,
      content: string,
      expectedMtimeMs?: number
    ) => Promise<{ ok: boolean; mtimeMs?: number; conflict?: boolean; skipped?: boolean; error?: string }>;
    deleteFile: (relPath: string) => Promise<{ ok: boolean; error?: string }>;
    renameFile: (oldRelPath: string, newRelPath: string) => Promise<{ ok: boolean; error?: string }>;
  };
  onAuthUpdated: (cb: (data: unknown) => void) => () => void;
  onAuthError: (cb: (err: string) => void) => () => void;
}

const bridge: PopoiDesktopBridge = {
  startBrowserLogin: () => ipcRenderer.invoke('auth:startBrowserLogin'),
  getSession: () => ipcRenderer.invoke('auth:getSession'),
  logout: () => ipcRenderer.invoke('auth:logout'),
  getDeviceInfo: () => ipcRenderer.invoke('device:getInfo'),
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  getCloudApiBase: () => ipcRenderer.invoke('app:getCloudApiBase'),
  workspace: {
    selectRoot: () => ipcRenderer.invoke('workspace:selectRoot'),
    readFile: (relPath) => ipcRenderer.invoke('workspace:readFile', relPath),
    writeFile: (relPath, content, expectedMtimeMs) =>
      ipcRenderer.invoke('workspace:writeFile', relPath, content, expectedMtimeMs),
    deleteFile: (relPath) => ipcRenderer.invoke('workspace:deleteFile', relPath),
    renameFile: (oldRelPath, newRelPath) => ipcRenderer.invoke('workspace:renameFile', oldRelPath, newRelPath),
  },
  onAuthUpdated: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, data: unknown) => cb(data);
    ipcRenderer.on('auth:updated', listener);
    return () => ipcRenderer.removeListener('auth:updated', listener);
  },
  onAuthError: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, msg: string) => cb(msg);
    ipcRenderer.on('auth:error', listener);
    return () => ipcRenderer.removeListener('auth:error', listener);
  },
};

contextBridge.exposeInMainWorld('popoiDesktop', bridge);

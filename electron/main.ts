import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron';
import { spawn, type ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import net from 'net';
import os from 'os';
import path from 'path';

const PROTOCOL = 'popoi';
const LOKA_AUTH_URL = process.env.LOKA_AUTH_URL || 'https://loka-ai.in/auth/desktop';
const CLOUD_API_BASE =
  process.env.POPOI_CLOUD_URL || (app.isPackaged ? 'https://loka-ai.in' : 'http://localhost:3000');
const AUTH_FILE = path.join(app.getPath('userData'), 'popoi-session.bin');

let mainWindow: BrowserWindow | null = null;
let pendingPkceState: { state: string; verifier: string } | null = null;
let standaloneServerProcess: ChildProcess | null = null;
let localServerOrigin: string | null = null;
let authorizedWorkspaceRoot: string | null = null;
let isQuitting = false;
let serverFailureReported = false;

function resolveAuthorizedWorkspacePath(relPath: string): string {
  if (!authorizedWorkspaceRoot) {
    throw new Error('No authorized workspace directory selected.');
  }
  const normalizedRel = relPath.replace(/^[/\\]+/, '');
  const baseName = path.basename(normalizedRel).toLowerCase();
  if (
    baseName.startsWith('.env') ||
    baseName.startsWith('.popoi-')
  ) {
    throw new Error('Access to sensitive credential or environment files is blocked.');
  }
  const resolvedRoot = fs.realpathSync(authorizedWorkspaceRoot);
  const candidate = path.resolve(resolvedRoot, normalizedRel);
  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Path traversal outside the authorized workspace is blocked.');
  }
  if (fs.existsSync(candidate)) {
    const realCandidate = fs.realpathSync(candidate);
    if (realCandidate !== resolvedRoot && !realCandidate.startsWith(resolvedRoot + path.sep)) {
      throw new Error('Symlink target outside the authorized workspace is blocked.');
    }
  }
  return candidate;
}

interface StoredDesktopSession {
  accessToken: string;
  refreshToken: string;
  deviceId: string;
  user: { id: string; email: string };
}

function saveEncryptedSession(session: StoredDesktopSession): void {
  const json = JSON.stringify(session);
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(json);
    fs.writeFileSync(AUTH_FILE, encrypted, { mode: 0o600 });
  } else {
    throw new Error('OS secure credential storage is unavailable.');
  }
}

function loadEncryptedSession(): StoredDesktopSession | null {
  try {
    if (!fs.existsSync(AUTH_FILE) || !safeStorage.isEncryptionAvailable()) return null;
    const raw = fs.readFileSync(AUTH_FILE);
    const json = safeStorage.decryptString(raw);
    return JSON.parse(json) as StoredDesktopSession;
  } catch {
    return null;
  }
}

function clearEncryptedSession(): void {
  if (fs.existsSync(AUTH_FILE)) fs.unlinkSync(AUTH_FILE);
}

function isAllowedOrigin(url: string): boolean {
  if (localServerOrigin && url.startsWith(localServerOrigin)) return true;
  return !app.isPackaged &&
    (url.startsWith('http://localhost:3000') || url.startsWith('http://127.0.0.1:3000'));
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function waitForLocalServer(url: string, child: ChildProcess, timeoutMs = 30000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    let settled = false;
    let retryTimer: NodeJS.Timeout | null = null;
    let activeRequest: http.ClientRequest | null = null;
    const cleanup = () => {
      if (retryTimer) clearTimeout(retryTimer);
      clearTimeout(deadlineTimer);
      child.removeListener('error', onChildError);
      child.removeListener('exit', onChildExit);
    };
    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      activeRequest?.destroy();
      reject(new Error(message));
    };
    const onChildError = (error: Error) => fail(`Could not launch the packaged Next.js server: ${error.message}`);
    const onChildExit = (code: number | null, signal: NodeJS.Signals | null) =>
      fail(`The packaged Next.js server exited before becoming healthy (code ${code ?? 'unknown'}, signal ${signal ?? 'none'}).`);
    const retry = () => {
      if (settled) return;
      if (Date.now() >= deadline) {
        fail(`Timed out waiting for a healthy local UI server at ${url}`);
        return;
      }
      retryTimer = setTimeout(probe, 200);
    };
    const probe = () => {
      if (settled) return;
      activeRequest = http.get(url, (res) => {
        res.resume();
        if (res.statusCode !== undefined && res.statusCode >= 200 && res.statusCode < 400) {
          succeed();
        } else {
          retry();
        }
      });
      activeRequest.on('error', retry);
      activeRequest.setTimeout(2000, () => activeRequest?.destroy());
    };
    const deadlineTimer = setTimeout(
      () => fail(`Timed out waiting for a healthy local UI server at ${url}`),
      timeoutMs
    );
    child.once('error', onChildError);
    child.once('exit', onChildExit);
    probe();
  });
}

function getOrCreateVaultSecret(): string {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS secure credential storage is unavailable.');
  }
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });
  const secretPath = path.join(userDataDir, 'popoi-vault-master-key.bin');
  if (fs.existsSync(secretPath)) {
    return safeStorage.decryptString(fs.readFileSync(secretPath));
  }
  const secret = crypto.randomBytes(32).toString('base64url');
  fs.writeFileSync(secretPath, safeStorage.encryptString(secret), { flag: 'wx', mode: 0o600 });
  return secret;
}

function reportStandaloneServerFailure(message: string): void {
  if (isQuitting || serverFailureReported) return;
  serverFailureReported = true;
  dialog.showErrorBox('POPOI local server stopped', message);
  app.quit();
}

function stopStandaloneServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(forceExitTimer);
      child.removeListener('exit', finish);
      resolve();
    };
    const forceExitTimer = setTimeout(() => {
      child.kill();
      finish();
    }, 5000);
    child.once('exit', finish);
    child.kill();
  });
}

async function startPackagedStandaloneServer(): Promise<string> {
  const resourcesCandidate = path.join(process.resourcesPath, 'standalone');
  const appPathCandidate = path.join(app.getAppPath(), '.next', 'standalone');
  const standaloneDir = fs.existsSync(path.join(resourcesCandidate, 'server.js'))
    ? resourcesCandidate
    : appPathCandidate;
  const serverPath = path.join(standaloneDir, 'server.js');

  if (!fs.existsSync(serverPath)) {
    throw new Error(`Packaged Next.js standalone server not found at ${serverPath}`);
  }

  const port = await getFreePort();
  const origin = `http://127.0.0.1:${port}`;
  localServerOrigin = origin;

  standaloneServerProcess = spawn(process.execPath, [serverPath], {
    cwd: standaloneDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      POPOI_DATA_DIR: app.getPath('userData'),
      POPOI_VAULT_SECRET: getOrCreateVaultSecret(),
    },
    stdio: 'ignore',
  });

  const child = standaloneServerProcess;
  await waitForLocalServer(origin, child);
  if (child.exitCode !== null || child.signalCode !== null) {
    throw new Error('The packaged Next.js server stopped immediately after startup.');
  }
  child.on('error', (error) => reportStandaloneServerFailure(error.message));
  child.on('exit', (code, signal) => {
    standaloneServerProcess = null;
    if (!isQuitting) {
      reportStandaloneServerFailure(
        `The packaged Next.js server exited unexpectedly (code ${code ?? 'unknown'}, signal ${signal ?? 'none'}).`
      );
    }
  });
  return origin;
}

async function handleProtocolCallback(deepLink: string): Promise<void> {
  try {
    const parsed = new URL(deepLink);
    if (parsed.protocol !== `${PROTOCOL}:`) return;
    const code = parsed.searchParams.get('code');
    const state = parsed.searchParams.get('state');
    if (!code || !state || !pendingPkceState || state !== pendingPkceState.state) {
      mainWindow?.webContents.send('auth:error', 'Invalid or expired authentication state.');
      return;
    }

    const res = await fetch(`${CLOUD_API_BASE}/api/auth/desktop/exchange`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${code}`,
      },
      body: JSON.stringify({
        deviceName: os.hostname(),
        platform: process.platform,
        appVersion: app.getVersion(),
        codeVerifier: pendingPkceState.verifier,
      }),
    });
    pendingPkceState = null;

    const data = await res.json();
    if (!res.ok || !data?.ok) {
      mainWindow?.webContents.send('auth:error', data?.error || 'Desktop login exchange failed.');
      return;
    }

    const session: StoredDesktopSession = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      deviceId: data.deviceId,
      user: data.user,
    };
    saveEncryptedSession(session);
    mainWindow?.webContents.send('auth:updated', {
      authenticated: true,
      deviceId: session.deviceId,
      user: session.user,
    });
  } catch (err) {
    mainWindow?.webContents.send(
      'auth:error',
      err instanceof Error ? err.message : 'Auth callback error'
    );
  }
}

function createWindow(startUrl: string): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedOrigin(url)) {
      event.preventDefault();
      if (url.startsWith('https://')) {
        void shell.openExternal(url);
      }
    }
  });

  void mainWindow.loadURL(startUrl);
}

if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const link = argv.find((a) => a.startsWith(`${PROTOCOL}://`));
    if (link) void handleProtocolCallback(link);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    ipcMain.handle('auth:startBrowserLogin', async () => {
      const state = crypto.randomBytes(16).toString('hex');
      const verifier = crypto.randomBytes(32).toString('base64url');
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      pendingPkceState = { state, verifier };
      const target = `${LOKA_AUTH_URL}?state=${encodeURIComponent(state)}&code_challenge=${encodeURIComponent(challenge)}&redirect_uri=${encodeURIComponent(`${PROTOCOL}://auth-callback`)}`;
      await shell.openExternal(target);
      return { ok: true };
    });

    ipcMain.handle('auth:getSession', () => {
      const session = loadEncryptedSession();
      if (!session) return { authenticated: false };
      return {
        authenticated: true,
        deviceId: session.deviceId,
        user: session.user,
      };
    });

    ipcMain.handle('auth:logout', async () => {
      const session = loadEncryptedSession();
      if (session?.accessToken && session?.deviceId) {
        try {
          await fetch(`${CLOUD_API_BASE}/api/devices`, {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.accessToken}`,
            },
            body: JSON.stringify({ deviceId: session.deviceId }),
          });
        } catch {
          // Best-effort server revocation
        }
      }
      clearEncryptedSession();
      return { ok: true };
    });

    ipcMain.handle('device:getInfo', () => ({
      hostname: os.hostname(),
      platform: process.platform,
      arch: process.arch,
      appVersion: app.getVersion(),
    }));

    ipcMain.handle('app:getVersion', () => app.getVersion());
    ipcMain.handle('app:getCloudApiBase', () => CLOUD_API_BASE);

    ipcMain.handle('workspace:selectRoot', async () => {
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory'],
        title: 'Select Project Workspace Folder',
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }
      authorizedWorkspaceRoot = result.filePaths[0];
      return { ok: true, root: authorizedWorkspaceRoot };
    });

    ipcMain.handle('workspace:readFile', async (_e, relPath: string) => {
      try {
        const target = resolveAuthorizedWorkspacePath(relPath);
        const stat = fs.statSync(target);
        const content = fs.readFileSync(target, 'utf8');
        return { ok: true, content, mtimeMs: stat.mtimeMs };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Read failed' };
      }
    });

    ipcMain.handle(
      'workspace:writeFile',
      async (_e, relPath: string, content: string, expectedMtimeMs?: number) => {
        try {
          if (!authorizedWorkspaceRoot) {
            return { ok: false, skipped: true };
          }
          const target = resolveAuthorizedWorkspacePath(relPath);
          if (expectedMtimeMs && fs.existsSync(target)) {
            const currentMtime = fs.statSync(target).mtimeMs;
            if (Math.abs(currentMtime - expectedMtimeMs) > 50) {
              return {
                ok: false,
                conflict: true,
                error: 'File was modified externally on disk since it was opened.',
              };
            }
          }
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, content, 'utf8');
          const newStat = fs.statSync(target);
          return { ok: true, mtimeMs: newStat.mtimeMs };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Write failed' };
        }
      }
    );

    ipcMain.handle('workspace:deleteFile', async (_e, relPath: string) => {
      try {
        const target = resolveAuthorizedWorkspacePath(relPath);
        if (fs.existsSync(target)) fs.unlinkSync(target);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Delete failed' };
      }
    });

    ipcMain.handle('workspace:renameFile', async (_e, oldRelPath: string, newRelPath: string) => {
      try {
        const src = resolveAuthorizedWorkspacePath(oldRelPath);
        const dst = resolveAuthorizedWorkspacePath(newRelPath);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.renameSync(src, dst);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Rename failed' };
      }
    });

    const startUrl = app.isPackaged
      ? await startPackagedStandaloneServer()
      : process.env.POPOI_START_URL || 'http://localhost:3000';
    createWindow(startUrl);

    const coldStartLink = process.argv.find((a) => a.startsWith(`${PROTOCOL}://`));
    if (coldStartLink) {
      void handleProtocolCallback(coldStartLink);
    }
  }).catch((err: unknown) => {
    dialog.showErrorBox(
      'POPOI could not start',
      err instanceof Error ? err.message : 'The local application server failed to start.'
    );
    app.quit();
  });
}

app.on('before-quit', (event) => {
  const child = standaloneServerProcess;
  if (isQuitting || !child) return;
  event.preventDefault();
  isQuitting = true;
  void stopStandaloneServer(child).finally(() => {
    standaloneServerProcess = null;
    app.quit();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

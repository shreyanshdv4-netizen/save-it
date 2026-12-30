import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import path from 'node:path';
import type {
  AppPathsInfo,
  BackupExportResult,
  BackupImportMode,
  BackupImportResult,
  FirebaseRuntimeConfig,
  GoogleOAuthTokens,
  InstallProfile,
  SaveItEdition,
  SnippetCategory,
  SnippetItem,
  SnippetLanguage,
  VaultData,
} from '../src/types/shared';

declare const __BUILD_GOOGLE_CLIENT_ID__: string;
declare const __BUILD_GOOGLE_CLIENT_SECRET__: string;

const APP_ID = 'com.saveit.desktop';
const VAULT_FILENAME = 'save-it-vault.json';
const FIREBASE_CONFIG_FILENAME = 'firebase-config.json';

const VALID_CATEGORIES = new Set<SnippetCategory>(['prompt', 'command', 'snippet']);
const VALID_LANGUAGES = new Set<SnippetLanguage>([
  'markdown',
  'bash',
  'powershell',
  'cmd',
  'javascript',
  'typescript',
  'python',
  'sql',
  'json',
  'html',
  'css',
  'csharp',
  'java',
  'go',
  'plaintext',
]);

let mainWindow: BrowserWindow | null = null;
let activeOAuthCancel: (() => void) | null = null;

// Serialized write mutex so concurrent IPC saves never collide on disk
let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function getVaultFilePath(): string {
  return path.join(app.getPath('userData'), VAULT_FILENAME);
}

function getFirebaseConfigPath(): string {
  return path.join(app.getPath('userData'), FIREBASE_CONFIG_FILENAME);
}

function getWindowIconPath(): string {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  return path.join(__dirname, '..', 'build', iconFile);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Atomically writes JSON to disk via temp file + fsync + rename, with Windows
 * transient EPERM/EACCES retry safety.
 */
async function writeJsonAtomically(targetPath: string, payload: unknown): Promise<void> {
  return enqueueWrite(async () => {
    const dir = path.dirname(targetPath);
    await fs.promises.mkdir(dir, { recursive: true });

    const serialized = JSON.stringify(payload, null, 2);
    const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${crypto
      .randomBytes(4)
      .toString('hex')}`;

    const handle = await fs.promises.open(tmpPath, 'w', 0o600);
    try {
      await handle.writeFile(serialized, 'utf-8');
      await handle.sync();
    } finally {
      await handle.close();
    }

    let lastErr: unknown;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await fs.promises.rename(tmpPath, targetPath);
        return;
      } catch (err) {
        lastErr = err;
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY') {
          await sleep(50 * (attempt + 1));
          continue;
        }
        break;
      }
    }

    // Fallback for Windows antivirus lock edge cases
    try {
      await fs.promises.copyFile(tmpPath, targetPath);
      await fs.promises.unlink(tmpPath).catch(() => undefined);
    } catch {
      await fs.promises.unlink(tmpPath).catch(() => undefined);
      throw lastErr;
    }
  });
}

function sanitizeSnippet(raw: unknown): SnippetItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const content = typeof obj.content === 'string' ? obj.content : '';
  if (!title && !content) return null;

  const now = Date.now();
  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id.trim().slice(0, 128)
      : crypto.randomUUID();

  const category: SnippetCategory =
    typeof obj.category === 'string' && VALID_CATEGORIES.has(obj.category as SnippetCategory)
      ? (obj.category as SnippetCategory)
      : 'snippet';

  const language: SnippetLanguage =
    typeof obj.language === 'string' && VALID_LANGUAGES.has(obj.language as SnippetLanguage)
      ? (obj.language as SnippetLanguage)
      : category === 'prompt'
        ? 'markdown'
        : category === 'command'
          ? 'powershell'
          : 'plaintext';

  const tagsRaw = Array.isArray(obj.tags) ? obj.tags : [];
  const seenTags = new Set<string>();
  const tags: string[] = [];
  for (const tagItem of tagsRaw) {
    if (typeof tagItem !== 'string') continue;
    const normalized = tagItem.trim().toLowerCase().slice(0, 50);
    if (normalized && !seenTags.has(normalized) && tags.length < 25) {
      seenTags.add(normalized);
      tags.push(normalized);
    }
  }

  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) && obj.createdAt > 0
      ? Math.trunc(obj.createdAt)
      : now;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? Math.trunc(obj.updatedAt)
      : createdAt;
  const usageCount =
    typeof obj.usageCount === 'number' && Number.isFinite(obj.usageCount) && obj.usageCount >= 0
      ? Math.trunc(obj.usageCount)
      : 0;

  return {
    id,
    title: (title || 'Untitled Item').slice(0, 200),
    description: typeof obj.description === 'string' ? obj.description.slice(0, 1000) : '',
    content: content.slice(0, 200_000),
    category,
    language,
    tags,
    favorite: Boolean(obj.favorite),
    usageCount,
    createdAt,
    updatedAt,
  };
}

const LEGACY_DEMO_IDS = new Set<string>([
  'starter-prompt-code-review',
  'starter-prompt-pr-summary',
  'starter-cmd-powershell-port',
  'starter-cmd-git-prune-merged',
  'starter-code-ts-retry',
  'starter-code-sql-keyset-cte',
]);

function normalizeVaultData(raw: unknown): VaultData {
  if (Array.isArray(raw)) {
    const snippets = raw
      .map(sanitizeSnippet)
      .filter((item): item is SnippetItem => item !== null && !LEGACY_DEMO_IDS.has(item.id));
    return {
      version: 2,
      snippets,
      deletedSnippets: {},
    };
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const rawVersion = typeof obj.version === 'number' ? obj.version : 1;
    const rawSnippets = Array.isArray(obj.snippets) ? obj.snippets : [];
    const snippets = rawSnippets
      .map(sanitizeSnippet)
      .filter(
        (item): item is SnippetItem =>
          item !== null && (rawVersion >= 2 || !LEGACY_DEMO_IDS.has(item.id))
      );

    const deletedSnippets: Record<string, number> = {};
    if (obj.deletedSnippets && typeof obj.deletedSnippets === 'object') {
      for (const [k, v] of Object.entries(obj.deletedSnippets as Record<string, unknown>)) {
        if (k && typeof v === 'number' && Number.isFinite(v) && v > 0) {
          deletedSnippets[k] = Math.trunc(v);
        }
      }
    }

    if (rawVersion < 2) {
      const now = Date.now();
      for (const demoId of LEGACY_DEMO_IDS) {
        deletedSnippets[demoId] = now;
      }
    }

    const lastSyncedAt =
      typeof obj.lastSyncedAt === 'number' && Number.isFinite(obj.lastSyncedAt)
        ? Math.trunc(obj.lastSyncedAt)
        : undefined;

    return {
      version: 2,
      snippets,
      deletedSnippets,
      ...(lastSyncedAt ? { lastSyncedAt } : {}),
    };
  }

  return {
    version: 2,
    snippets: [],
    deletedSnippets: {},
  };
}

async function loadOrInitializeVault(): Promise<VaultData> {
  const vaultPath = getVaultFilePath();
  if (!fs.existsSync(vaultPath)) {
    const emptyVault: VaultData = {
      version: 2,
      snippets: [],
      deletedSnippets: {},
    };
    await writeJsonAtomically(vaultPath, emptyVault);
    return emptyVault;
  }

  try {
    const rawText = await fs.promises.readFile(vaultPath, 'utf-8');
    const parsed = JSON.parse(rawText) as { version?: number };
    const wasLegacyVersion = typeof parsed?.version !== 'number' || parsed.version < 2;
    const normalized = normalizeVaultData(parsed);
    if (wasLegacyVersion) {
      await writeJsonAtomically(vaultPath, normalized);
    }
    return normalized;
  } catch (err) {
    // Preserve corrupted file as .bak before re-initializing so user data is never silently lost
    const backupPath = `${vaultPath}.corrupt-${Date.now()}.bak`;
    await fs.promises.copyFile(vaultPath, backupPath).catch(() => undefined);
    console.error('Vault file unreadable; backed up to', backupPath, err);
    const fallback: VaultData = {
      version: 2,
      snippets: [],
      deletedSnippets: {},
    };
    await writeJsonAtomically(vaultPath, fallback);
    return fallback;
  }
}

async function loadLocalFirebaseConfig(): Promise<FirebaseRuntimeConfig | null> {
  const cfgPath = getFirebaseConfigPath();
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const raw = JSON.parse(await fs.promises.readFile(cfgPath, 'utf-8')) as Record<string, unknown>;
    return {
      apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
      authDomain: typeof raw.authDomain === 'string' ? raw.authDomain.trim() : '',
      projectId: typeof raw.projectId === 'string' ? raw.projectId.trim() : '',
      storageBucket: typeof raw.storageBucket === 'string' ? raw.storageBucket.trim() : '',
      messagingSenderId:
        typeof raw.messagingSenderId === 'string' ? raw.messagingSenderId.trim() : '',
      appId: typeof raw.appId === 'string' ? raw.appId.trim() : '',
      googleClientId: typeof raw.googleClientId === 'string' ? raw.googleClientId.trim() : '',
      googleClientSecret:
        typeof raw.googleClientSecret === 'string' ? raw.googleClientSecret.trim() : '',
    };
  } catch {
    return null;
  }
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function buildOAuthCallbackHtml(success: boolean, message: string): string {
  const badgeColor = success ? '#10B981' : '#EF4444';
  const heading = success
    ? 'Signed in! You can close this tab and return to Save It.'
    : 'Google Sign-In could not be completed';
  const safeMsg = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Save It — Authentication</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #14171C;
      color: #F1F5F9;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    .card {
      max-width: 460px;
      margin: 24px;
      padding: 32px;
      background: #1B1F26;
      border: 1px solid #2D333F;
      border-radius: 14px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.45);
      text-align: center;
    }
    .icon {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      margin: 0 auto 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: ${badgeColor}20;
      color: ${badgeColor};
      font-size: 24px;
      font-weight: 700;
    }
    h1 {
      font-size: 19px;
      line-height: 1.4;
      margin: 0 0 10px;
      font-weight: 600;
    }
    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
      color: #94A3B8;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${success ? '✓' : '!'}</div>
    <h1>${heading}</h1>
    <p>${safeMsg}</p>
  </div>
</body>
</html>`;
}

function focusMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

async function runSystemBrowserGoogleOAuth(params: {
  clientId?: string;
  clientSecret?: string;
}): Promise<GoogleOAuthTokens> {
  if (activeOAuthCancel) {
    activeOAuthCancel();
    activeOAuthCancel = null;
  }

  const savedConfig = await loadLocalFirebaseConfig();
  const clientId = (
    params?.clientId ||
    savedConfig?.googleClientId ||
    (typeof __BUILD_GOOGLE_CLIENT_ID__ === 'string' ? __BUILD_GOOGLE_CLIENT_ID__ : '')
  ).trim();

  const clientSecret = (
    params?.clientSecret ||
    savedConfig?.googleClientSecret ||
    (typeof __BUILD_GOOGLE_CLIENT_SECRET__ === 'string' ? __BUILD_GOOGLE_CLIENT_SECRET__ : '')
  ).trim();

  if (!clientId) {
    throw new Error(
      'Google OAuth Desktop Client ID is missing. Add it in Settings -> Firebase & Google Login.'
    );
  }

  const codeVerifier = base64UrlEncode(crypto.randomBytes(64));
  const codeChallenge = base64UrlEncode(
    crypto.createHash('sha256').update(codeVerifier).digest()
  );
  const expectedState = crypto.randomBytes(24).toString('hex');

  return new Promise<GoogleOAuthTokens>((resolve, reject) => {
    const sockets = new Set<Socket>();
    let settled = false;

    const server = http.createServer();

    const cleanupServer = () => {
      activeOAuthCancel = null;
      clearTimeout(timeoutHandle);
      for (const sock of sockets) {
        sock.destroy();
      }
      sockets.clear();
      try {
        server.close();
      } catch {
        // already closed
      }
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanupServer();
      reject(err);
    };

    const timeoutHandle = setTimeout(() => {
      fail(new Error('Google Sign-In timed out after 3 minutes. Please try again.'));
    }, 180_000);

    activeOAuthCancel = () => {
      fail(new Error('Google Sign-In was canceled.'));
    };

    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });

    server.on('error', (err) => {
      fail(new Error(`Failed to start local OAuth callback server: ${err.message}`));
    });

    server.on('request', async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname !== '/oauth/callback') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }

        const oauthError = reqUrl.searchParams.get('error');
        const returnedState = reqUrl.searchParams.get('state');
        const code = reqUrl.searchParams.get('code');

        if (oauthError) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            Connection: 'close',
          });
          res.end(
            buildOAuthCallbackHtml(
              false,
              `Google returned "${oauthError}". Return to Save It if you would like to try again.`
            )
          );
          focusMainWindow();
          fail(new Error(`Google Sign-In canceled or denied (${oauthError}).`));
          return;
        }

        if (!code || returnedState !== expectedState) {
          res.writeHead(400, {
            'Content-Type': 'text/html; charset=utf-8',
            Connection: 'close',
          });
          res.end(
            buildOAuthCallbackHtml(
              false,
              'Invalid OAuth callback state or missing authorization code.'
            )
          );
          fail(new Error('Invalid OAuth state or missing authorization code.'));
          return;
        }

        const address = server.address() as AddressInfo;
        const redirectUri = `http://127.0.0.1:${address.port}/oauth/callback`;

        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          Connection: 'close',
        });
        res.end(
          buildOAuthCallbackHtml(
            true,
            'Your Google account has been verified. Save It is syncing your personal library now.'
          )
        );

        // Shut down the temporary loopback HTTP server immediately after serving callback HTML
        cleanupServer();

        const tokenParams = new URLSearchParams({
          code,
          client_id: clientId,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        });
        if (clientSecret) {
          tokenParams.set('client_secret', clientSecret);
        }

        const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: tokenParams.toString(),
        });

        const tokenJson = (await tokenResp.json()) as Record<string, unknown>;
        if (!tokenResp.ok || typeof tokenJson.id_token !== 'string') {
          const detail =
            typeof tokenJson.error_description === 'string'
              ? tokenJson.error_description
              : typeof tokenJson.error === 'string'
                ? tokenJson.error
                : `HTTP ${tokenResp.status}`;
          throw new Error(
            `Google OAuth token exchange failed: ${detail}. Check your Desktop OAuth Client ID / Client Secret.`
          );
        }

        focusMainWindow();

        if (!settled) {
          settled = true;
          resolve({
            idToken: tokenJson.id_token,
            accessToken:
              typeof tokenJson.access_token === 'string' ? tokenJson.access_token : undefined,
          });
        }
      } catch (err) {
        focusMainWindow();
        fail(err instanceof Error ? err : new Error(String(err)));
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      const redirectUri = `http://127.0.0.1:${address.port}/oauth/callback`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('state', expectedState);
      authUrl.searchParams.set('prompt', 'select_account');

      shell.openExternal(authUrl.toString()).catch((err) => {
        fail(
          new Error(
            `Could not open default system browser for Google Sign-In: ${
              err instanceof Error ? err.message : String(err)
            }`
          )
        );
      });
    });
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('vault:load', async (): Promise<VaultData> => {
    return loadOrInitializeVault();
  });

  ipcMain.handle('vault:save', async (_event, incoming: unknown): Promise<VaultData> => {
    const normalized = normalizeVaultData(incoming);
    await writeJsonAtomically(getVaultFilePath(), normalized);
    return normalized;
  });

  ipcMain.handle('vault:export', async (_event, incoming: unknown): Promise<BackupExportResult> => {
    const vault = normalizeVaultData(incoming);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const dialogOpts = {
      title: 'Export Save It Backup',
      defaultPath: path.join(app.getPath('documents'), `save-it-backup-${dateStamp}.json`),
      filters: [{ name: 'Save It JSON Backup', extensions: ['json'] }],
    };

    const result = mainWindow
      ? await dialog.showSaveDialog(mainWindow, dialogOpts)
      : await dialog.showSaveDialog(dialogOpts);

    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }

    try {
      const exportPayload = {
        exportedAt: new Date().toISOString(),
        app: 'Save It',
        version: vault.version,
        snippets: vault.snippets,
      };
      await writeJsonAtomically(result.filePath, exportPayload);
      return { canceled: false, filePath: result.filePath };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Failed to write backup file.',
      };
    }
  });

  ipcMain.handle(
    'vault:import',
    async (_event, mode: BackupImportMode): Promise<BackupImportResult> => {
      const dialogOpts = {
        title: `Import Save It Backup (${mode === 'replace' ? 'Replace Library' : 'Merge Library'})`,
        properties: ['openFile' as const],
        filters: [{ name: 'Save It JSON Backup', extensions: ['json'] }],
      };

      const result = mainWindow
        ? await dialog.showOpenDialog(mainWindow, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);

      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }

      try {
        const rawText = await fs.promises.readFile(result.filePaths[0], 'utf-8');
        const parsed = JSON.parse(rawText);
        const importedVault = normalizeVaultData(parsed);

        if (
          !Array.isArray(parsed) &&
          (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as VaultData).snippets))
        ) {
          return {
            canceled: false,
            error: 'Selected JSON file does not contain a valid Save It snippets list.',
          };
        }

        const currentVault = await loadOrInitializeVault();
        const now = Date.now();
        let nextSnippets: SnippetItem[];
        const nextDeleted: Record<string, number> = { ...currentVault.deletedSnippets };

        if (mode === 'replace') {
          for (const existing of currentVault.snippets) {
            nextDeleted[existing.id] = now;
          }
          for (const incoming of importedVault.snippets) {
            delete nextDeleted[incoming.id];
          }
          nextSnippets = importedVault.snippets;
        } else {
          const map = new Map<string, SnippetItem>();
          for (const existing of currentVault.snippets) {
            map.set(existing.id, existing);
          }
          for (const incoming of importedVault.snippets) {
            delete nextDeleted[incoming.id];
            const prev = map.get(incoming.id);
            if (!prev || incoming.updatedAt >= prev.updatedAt) {
              map.set(incoming.id, incoming);
            }
          }
          nextSnippets = Array.from(map.values());
        }

        const updatedVault: VaultData = {
          version: 2,
          snippets: nextSnippets,
          deletedSnippets: nextDeleted,
          ...(currentVault.lastSyncedAt ? { lastSyncedAt: currentVault.lastSyncedAt } : {}),
        };

        await writeJsonAtomically(getVaultFilePath(), updatedVault);
        return {
          canceled: false,
          vault: updatedVault,
          importedCount: importedVault.snippets.length,
        };
      } catch (err) {
        return {
          canceled: false,
          error: err instanceof Error ? err.message : 'Could not parse JSON backup file.',
        };
      }
    }
  );

  ipcMain.handle('config:load-firebase', async (): Promise<FirebaseRuntimeConfig | null> => {
    return loadLocalFirebaseConfig();
  });

  ipcMain.handle(
    'config:save-firebase',
    async (_event, config: FirebaseRuntimeConfig): Promise<void> => {
      const cleaned: FirebaseRuntimeConfig = {
        apiKey: String(config?.apiKey ?? '').trim(),
        authDomain: String(config?.authDomain ?? '').trim(),
        projectId: String(config?.projectId ?? '').trim(),
        storageBucket: String(config?.storageBucket ?? '').trim(),
        messagingSenderId: String(config?.messagingSenderId ?? '').trim(),
        appId: String(config?.appId ?? '').trim(),
        googleClientId: String(config?.googleClientId ?? '').trim(),
        googleClientSecret: String(config?.googleClientSecret ?? '').trim(),
      };
      await writeJsonAtomically(getFirebaseConfigPath(), cleaned);
    }
  );

  ipcMain.handle('config:clear-firebase', async (): Promise<void> => {
    const cfgPath = getFirebaseConfigPath();
    if (fs.existsSync(cfgPath)) {
      await fs.promises.unlink(cfgPath).catch(() => undefined);
    }
  });

  ipcMain.handle('config:load-install-profile', async (): Promise<InstallProfile | null> => {
    const candidates = [
      path.join(app.getPath('userData'), 'install-profile.json'),
      path.join(app.getPath('appData'), 'save-it', 'install-profile.json'),
      path.join(app.getPath('appData'), 'Save It', 'install-profile.json'),
    ];

    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const parsed = JSON.parse(await fs.promises.readFile(candidate, 'utf-8')) as {
          userName?: unknown;
          edition?: unknown;
        };
        const userName = typeof parsed.userName === 'string' ? parsed.userName.trim() : '';
        const rawEd = typeof parsed.edition === 'string' ? parsed.edition.trim() : '';
        const edition: SaveItEdition =
          rawEd === 'Standard' || rawEd === 'Pro' || rawEd === 'Ultra' ? rawEd : 'Pro';
        if (userName || rawEd) {
          return { userName, edition };
        }
      } catch {
        // try next candidate
      }
    }
    return null;
  });

  ipcMain.handle('config:get-paths', async (): Promise<AppPathsInfo> => {
    return {
      userDataDir: app.getPath('userData'),
      vaultFilePath: getVaultFilePath(),
      firebaseConfigPath: getFirebaseConfigPath(),
      appVersion: app.getVersion(),
    };
  });

  ipcMain.handle(
    'auth:google-signin',
    async (
      _event,
      params: { clientId?: string; clientSecret?: string }
    ): Promise<GoogleOAuthTokens> => {
      return runSystemBrowserGoogleOAuth(params || {});
    }
  );

  ipcMain.handle('auth:google-cancel', async (): Promise<void> => {
    if (activeOAuthCancel) {
      activeOAuthCancel();
      activeOAuthCancel = null;
    }
  });

  ipcMain.handle('shell:open-external', async (_event, targetUrl: string): Promise<void> => {
    if (typeof targetUrl !== 'string') return;
    const parsed = new URL(targetUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      await shell.openExternal(parsed.toString());
    }
  });
}

function createMainWindow(): void {
  const iconPath = getWindowIconPath();

  mainWindow = new BrowserWindow({
    title: 'Save It',
    width: 1320,
    height: 840,
    minWidth: 940,
    minHeight: 600,
    backgroundColor: '#14171C',
    autoHideMenuBar: true,
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(parsed.toString());
      }
    } catch {
      // ignore invalid URL
    }
    return { action: 'deny' };
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    focusMainWindow();
  });

  if (process.platform === 'win32') {
    app.setAppUserModelId(APP_ID);
  }

  app.whenReady().then(() => {
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}

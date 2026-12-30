import type {
  AppPathsInfo,
  BackupExportResult,
  BackupImportMode,
  BackupImportResult,
  FirebaseRuntimeConfig,
  GoogleOAuthTokens,
  InstallProfile,
  SnippetItem,
  VaultData,
} from '../types/shared';

const BROWSER_VAULT_KEY = 'save-it:browser-vault:v2';
const BROWSER_FIREBASE_KEY = 'save-it:browser-firebase-config:v1';

/**
 * Provides seamless access to Electron IPC (`window.saveItAPI`) with a full
 * browser localStorage fallback when running Vite standalone in dev mode.
 */
export const storageBridge = {
  isElectron(): boolean {
    return typeof window !== 'undefined' && Boolean(window.saveItAPI);
  },

  async loadVault(): Promise<VaultData> {
    if (window.saveItAPI) {
      return window.saveItAPI.vault.load();
    }
    const raw = localStorage.getItem(BROWSER_VAULT_KEY);
    if (!raw) {
      const emptyVault: VaultData = {
        version: 2,
        snippets: [],
        deletedSnippets: {},
      };
      localStorage.setItem(BROWSER_VAULT_KEY, JSON.stringify(emptyVault));
      return emptyVault;
    }
    try {
      const parsed = JSON.parse(raw) as VaultData;
      return {
        version: 2,
        snippets: Array.isArray(parsed.snippets) ? parsed.snippets : [],
        deletedSnippets: parsed.deletedSnippets ?? {},
        lastSyncedAt: parsed.lastSyncedAt,
      };
    } catch {
      const fallback: VaultData = {
        version: 2,
        snippets: [],
        deletedSnippets: {},
      };
      localStorage.setItem(BROWSER_VAULT_KEY, JSON.stringify(fallback));
      return fallback;
    }
  },

  async saveVault(vault: VaultData): Promise<VaultData> {
    if (window.saveItAPI) {
      return window.saveItAPI.vault.save(vault);
    }
    localStorage.setItem(BROWSER_VAULT_KEY, JSON.stringify(vault));
    return vault;
  },

  async exportBackup(vault: VaultData): Promise<BackupExportResult> {
    if (window.saveItAPI) {
      return window.saveItAPI.vault.exportBackup(vault);
    }
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'Save It',
        version: vault.version,
        snippets: vault.snippets,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    anchor.href = url;
    anchor.download = `save-it-backup-${dateStamp}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    return { canceled: false, filePath: anchor.download };
  },

  async importBackup(mode: BackupImportMode): Promise<BackupImportResult> {
    if (window.saveItAPI) {
      return window.saveItAPI.vault.importBackup(mode);
    }
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          resolve({ canceled: true });
          return;
        }
        try {
          const text = await file.text();
          const parsed = JSON.parse(text) as { snippets?: SnippetItem[] } | SnippetItem[];
          const importedList = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed.snippets)
              ? parsed.snippets
              : null;
          if (!importedList) {
            resolve({ canceled: false, error: 'Invalid Save It backup JSON format.' });
            return;
          }
          const current = await storageBridge.loadVault();
          let nextSnippets: SnippetItem[];
          if (mode === 'replace') {
            nextSnippets = importedList;
          } else {
            const map = new Map(current.snippets.map((s) => [s.id, s]));
            for (const item of importedList) {
              const prev = map.get(item.id);
              if (!prev || item.updatedAt >= prev.updatedAt) {
                map.set(item.id, item);
              }
            }
            nextSnippets = Array.from(map.values());
          }
          const updated: VaultData = {
            ...current,
            snippets: nextSnippets,
          };
          await storageBridge.saveVault(updated);
          resolve({
            canceled: false,
            vault: updated,
            importedCount: importedList.length,
          });
        } catch (err) {
          resolve({
            canceled: false,
            error: err instanceof Error ? err.message : 'Failed to parse JSON file.',
          });
        }
      };
      input.click();
    });
  },

  async loadFirebaseConfig(): Promise<FirebaseRuntimeConfig | null> {
    if (window.saveItAPI) {
      return window.saveItAPI.config.loadFirebaseConfig();
    }
    const raw = localStorage.getItem(BROWSER_FIREBASE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as FirebaseRuntimeConfig;
    } catch {
      return null;
    }
  },

  async saveFirebaseConfig(config: FirebaseRuntimeConfig): Promise<void> {
    if (window.saveItAPI) {
      await window.saveItAPI.config.saveFirebaseConfig(config);
      return;
    }
    localStorage.setItem(BROWSER_FIREBASE_KEY, JSON.stringify(config));
  },

  async clearFirebaseConfig(): Promise<void> {
    if (window.saveItAPI) {
      await window.saveItAPI.config.clearFirebaseConfig();
      return;
    }
    localStorage.removeItem(BROWSER_FIREBASE_KEY);
  },

  async loadInstallProfile(): Promise<InstallProfile | null> {
    if (window.saveItAPI) {
      return window.saveItAPI.config.loadInstallProfile();
    }
    return null;
  },

  async getAppPaths(): Promise<AppPathsInfo> {
    if (window.saveItAPI) {
      return window.saveItAPI.config.getAppPaths();
    }
    return {
      userDataDir: 'Browser LocalStorage (Dev Preview)',
      vaultFilePath: 'localStorage["save-it:browser-vault:v1"]',
      firebaseConfigPath: 'localStorage["save-it:browser-firebase-config:v1"]',
      appVersion: '1.0.0',
    };
  },

  async startGoogleSignIn(params: {
    clientId?: string;
    clientSecret?: string;
  }): Promise<GoogleOAuthTokens> {
    if (!window.saveItAPI) {
      throw new Error('System browser loopback OAuth requires running inside the Save It desktop app.');
    }
    return window.saveItAPI.auth.startGoogleSignIn(params);
  },

  async cancelGoogleSignIn(): Promise<void> {
    if (window.saveItAPI) {
      await window.saveItAPI.auth.cancelGoogleSignIn();
    }
  },

  async openExternal(url: string): Promise<void> {
    if (window.saveItAPI) {
      await window.saveItAPI.shell.openExternal(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  },
};

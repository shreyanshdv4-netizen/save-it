export type SnippetCategory = 'prompt' | 'command' | 'snippet';

export type SnippetLanguage =
  | 'markdown'
  | 'bash'
  | 'powershell'
  | 'cmd'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'sql'
  | 'json'
  | 'html'
  | 'css'
  | 'csharp'
  | 'java'
  | 'go'
  | 'plaintext';

export interface SnippetItem {
  id: string;
  title: string;
  description: string;
  content: string;
  category: SnippetCategory;
  language: SnippetLanguage;
  tags: string[];
  favorite: boolean;
  usageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface VaultData {
  version: number;
  snippets: SnippetItem[];
  /**
   * Maps deleted snippet IDs to epoch ms deletion timestamps so cloud sync
   * propagates deletions cleanly using last-write-wins without resurrecting items.
   */
  deletedSnippets: Record<string, number>;
  lastSyncedAt?: number;
}

export interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  googleClientId: string;
  googleClientSecret: string;
}

export interface GoogleOAuthTokens {
  idToken: string;
  accessToken?: string;
}

export type BackupImportMode = 'merge' | 'replace';

export interface BackupImportResult {
  canceled: boolean;
  vault?: VaultData;
  importedCount?: number;
  error?: string;
}

export interface BackupExportResult {
  canceled: boolean;
  filePath?: string;
  error?: string;
}

export type SaveItEdition = 'Standard' | 'Pro' | 'Ultra';

export interface InstallProfile {
  userName: string;
  edition: SaveItEdition;
}

export interface AppPathsInfo {
  userDataDir: string;
  vaultFilePath: string;
  firebaseConfigPath: string;
  appVersion: string;
}

export interface SaveItElectronAPI {
  vault: {
    load: () => Promise<VaultData>;
    save: (vault: VaultData) => Promise<VaultData>;
    exportBackup: (vault: VaultData) => Promise<BackupExportResult>;
    importBackup: (mode: BackupImportMode) => Promise<BackupImportResult>;
  };
  config: {
    loadFirebaseConfig: () => Promise<FirebaseRuntimeConfig | null>;
    saveFirebaseConfig: (config: FirebaseRuntimeConfig) => Promise<void>;
    clearFirebaseConfig: () => Promise<void>;
    loadInstallProfile: () => Promise<InstallProfile | null>;
    getAppPaths: () => Promise<AppPathsInfo>;
  };
  auth: {
    startGoogleSignIn: (params: {
      clientId?: string;
      clientSecret?: string;
    }) => Promise<GoogleOAuthTokens>;
    cancelGoogleSignIn: () => Promise<void>;
  };
  shell: {
    openExternal: (url: string) => Promise<void>;
  };
}

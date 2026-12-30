import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppPathsInfo,
  BackupExportResult,
  BackupImportMode,
  BackupImportResult,
  FirebaseRuntimeConfig,
  GoogleOAuthTokens,
  InstallProfile,
  SaveItElectronAPI,
  VaultData,
} from '../src/types/shared';

const saveItAPI: SaveItElectronAPI = {
  vault: {
    load: (): Promise<VaultData> => ipcRenderer.invoke('vault:load'),
    save: (vault: VaultData): Promise<VaultData> => ipcRenderer.invoke('vault:save', vault),
    exportBackup: (vault: VaultData): Promise<BackupExportResult> =>
      ipcRenderer.invoke('vault:export', vault),
    importBackup: (mode: BackupImportMode): Promise<BackupImportResult> =>
      ipcRenderer.invoke('vault:import', mode),
  },
  config: {
    loadFirebaseConfig: (): Promise<FirebaseRuntimeConfig | null> =>
      ipcRenderer.invoke('config:load-firebase'),
    saveFirebaseConfig: (config: FirebaseRuntimeConfig): Promise<void> =>
      ipcRenderer.invoke('config:save-firebase', config),
    clearFirebaseConfig: (): Promise<void> => ipcRenderer.invoke('config:clear-firebase'),
    loadInstallProfile: (): Promise<InstallProfile | null> =>
      ipcRenderer.invoke('config:load-install-profile'),
    getAppPaths: (): Promise<AppPathsInfo> => ipcRenderer.invoke('config:get-paths'),
  },
  auth: {
    startGoogleSignIn: (params: {
      clientId?: string;
      clientSecret?: string;
    }): Promise<GoogleOAuthTokens> => ipcRenderer.invoke('auth:google-signin', params),
    cancelGoogleSignIn: (): Promise<void> => ipcRenderer.invoke('auth:google-cancel'),
  },
  shell: {
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:open-external', url),
  },
};

contextBridge.exposeInMainWorld('saveItAPI', saveItAPI);

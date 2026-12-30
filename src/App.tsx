import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DetailPane } from './components/DetailPane';
import { EditorPane, type SnippetDraft } from './components/EditorPane';
import { ImportBackupModal } from './components/ImportBackupModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar, type AuthUserProfile, type SyncBadgeState } from './components/Sidebar';
import { SnippetListPane } from './components/SnippetListPane';
import { ToastContainer, type ToastMessage } from './components/ToastContainer';
import {
  authenticateWithGoogleTokens,
  deleteSnippetFromCloud,
  initializeOrUpdateFirebase,
  pushSnippetToCloud,
  resolveFirebaseSetup,
  signOutFromFirebase,
  subscribeToAuthChanges,
  syncVaultWithFirestore,
  type ResolvedFirebaseSetup,
} from './services/firebaseSync';
import type {
  AppPathsInfo,
  BackupImportMode,
  FirebaseRuntimeConfig,
  InstallProfile,
  SnippetCategory,
  SnippetItem,
  SnippetLanguage,
  VaultData,
} from './types/shared';
import {
  filterAndSortSnippets,
  type SidebarFilter,
  type SortOption,
} from './utils/search';
import { storageBridge } from './utils/storageBridge';

const THEME_STORAGE_KEY = 'save-it:theme';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const App: React.FC = () => {
  // Theme state (default: Dark mode per spec)
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved ? saved === 'dark' : true;
  });

  // Vault state
  const [vault, setVault] = useState<VaultData>({
    version: 2,
    snippets: [],
    deletedSnippets: {},
  });
  const vaultRef = useRef<VaultData>(vault);
  vaultRef.current = vault;

  const [isLoadingVault, setIsLoadingVault] = useState(true);

  // Navigation, search & selection state
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>({ kind: 'all' });
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [languageFilter, setLanguageFilter] = useState<SnippetLanguage | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Mode: 'view' | 'create' | 'edit'
  const [paneMode, setPaneMode] = useState<'view' | 'create' | 'edit'>('view');
  const [editingItem, setEditingItem] = useState<SnippetItem | null>(null);
  const [pendingCategory, setPendingCategory] = useState<SnippetCategory | null>(null);

  // Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Firebase & Auth state
  const [firebaseSetup, setFirebaseSetup] = useState<ResolvedFirebaseSetup>(() =>
    resolveFirebaseSetup(null)
  );
  const [appPaths, setAppPaths] = useState<AppPathsInfo | null>(null);
  const [installProfile, setInstallProfile] = useState<InstallProfile | null>(null);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncState, setSyncState] = useState<SyncBadgeState>('synced');

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pushToast = useCallback(
    (text: string, variant: ToastMessage['variant'] = 'success') => {
      const id = generateId();
      setToasts((prev) => [...prev.slice(-3), { id, text, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Apply Dark/Light theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
    }
  }, [isDark]);

  // Monitor browser/OS online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncState('synced');
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncState('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Persist vault helper
  const persistVault = useCallback(async (nextVault: VaultData) => {
    setVault(nextVault);
    vaultRef.current = nextVault;
    await storageBridge.saveVault(nextVault);
  }, []);

  // Run full Firestore sync
  const runCloudSync = useCallback(
    async (uid: string, silent = false) => {
      if (!navigator.onLine) {
        setSyncState('offline');
        if (!silent) pushToast('Currently offline — changes saved locally.', 'info');
        return;
      }
      setSyncState('syncing');
      try {
        const merged = await syncVaultWithFirestore(uid, vaultRef.current);
        await persistVault(merged);
        setSyncState('synced');
        if (!silent) {
          pushToast('Library synced with Cloud Firestore!');
        }
      } catch (err) {
        console.error('Firestore sync error:', err);
        setSyncState('error');
        if (!silent) {
          pushToast(
            err instanceof Error ? err.message : 'Cloud sync failed. Local vault is safe.',
            'error'
          );
        }
      }
    },
    [persistVault, pushToast]
  );

  // Initial load of local vault, paths, and Firebase configuration
  useEffect(() => {
    let authUnsub: (() => void) | null = null;
    let cancelled = false;

    async function bootstrap() {
      try {
        const [loadedVault, savedFirebaseCfg, paths, loadedProfile] = await Promise.all([
          storageBridge.loadVault(),
          storageBridge.loadFirebaseConfig(),
          storageBridge.getAppPaths(),
          storageBridge.loadInstallProfile(),
        ]);
        if (cancelled) return;

        setVault(loadedVault);
        vaultRef.current = loadedVault;
        if (loadedVault.snippets.length > 0) {
          const mostRecent = [...loadedVault.snippets].sort((a, b) => b.updatedAt - a.updatedAt)[0];
          setSelectedId(mostRecent.id);
        }
        setAppPaths(paths);
        setInstallProfile(loadedProfile);
        setIsLoadingVault(false);

        const resolved = resolveFirebaseSetup(savedFirebaseCfg);
        setFirebaseSetup(resolved);

        if (resolved.hasFirebaseCore) {
          const services = await initializeOrUpdateFirebase(resolved.config);
          if (services && !cancelled) {
            authUnsub = subscribeToAuthChanges((fbUser) => {
              if (fbUser) {
                setUser({
                  uid: fbUser.uid,
                  displayName: fbUser.displayName,
                  email: fbUser.email,
                  photoURL: fbUser.photoURL,
                });
                void runCloudSync(fbUser.uid, true);
              } else {
                setUser(null);
              }
            });
          }
        }
      } catch (err) {
        console.error('Bootstrap failed:', err);
        setIsLoadingVault(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
      if (authUnsub) authUnsub();
    };
  }, [runCloudSync]);

  // Re-sync automatically when coming back online while signed in
  useEffect(() => {
    if (isOnline && user) {
      void runCloudSync(user.uid, true);
    }
  }, [isOnline, user, runCloudSync]);

  // Filtered and sorted items for the middle list pane
  const visibleItems = useMemo(
    () =>
      filterAndSortSnippets({
        snippets: vault.snippets,
        sidebarFilter,
        selectedTag,
        languageFilter,
        searchQuery,
        sortBy,
      }),
    [vault.snippets, sidebarFilter, selectedTag, languageFilter, searchQuery, sortBy]
  );

  // All unique tags for editor autocomplete
  const allExistingTags = useMemo(() => {
    const set = new Set<string>();
    for (const s of vault.snippets) {
      for (const t of s.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [vault.snippets]);

  const selectedSnippet = useMemo(
    () => vault.snippets.find((s) => s.id === selectedId) ?? visibleItems[0] ?? null,
    [vault.snippets, selectedId, visibleItems]
  );

  // Keep selectedId aligned if current item is filtered out or deleted
  useEffect(() => {
    if (paneMode === 'view' && visibleItems.length > 0) {
      const existsInVisible = visibleItems.some((item) => item.id === selectedId);
      if (!existsInVisible) {
        setSelectedId(visibleItems[0].id);
      }
    }
  }, [visibleItems, selectedId, paneMode]);

  // Copy helper (writes to clipboard + increments usageCount + syncs)
  const copyAndRecordUsage = useCallback(
    async (target: SnippetItem, textToCopy: string, toastText = 'Copied!') => {
      try {
        await navigator.clipboard.writeText(textToCopy);
      } catch {
        // Fallback textarea copy
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }

      pushToast(toastText, 'success');

      const now = Date.now();
      const updatedItem: SnippetItem = {
        ...target,
        usageCount: target.usageCount + 1,
        updatedAt: now,
      };
      const nextSnippets = vaultRef.current.snippets.map((s) =>
        s.id === target.id ? updatedItem : s
      );
      const nextVault: VaultData = {
        ...vaultRef.current,
        snippets: nextSnippets,
      };
      await persistVault(nextVault);

      if (user && navigator.onLine) {
        setSyncState('syncing');
        pushSnippetToCloud(user.uid, updatedItem)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [persistVault, pushToast, user]
  );

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      const existing = vaultRef.current.snippets.find((s) => s.id === id);
      if (!existing) return;

      const updatedItem: SnippetItem = {
        ...existing,
        favorite: !existing.favorite,
        updatedAt: Date.now(),
      };
      const nextVault: VaultData = {
        ...vaultRef.current,
        snippets: vaultRef.current.snippets.map((s) => (s.id === id ? updatedItem : s)),
      };
      await persistVault(nextVault);

      if (user && navigator.onLine) {
        setSyncState('syncing');
        pushSnippetToCloud(user.uid, updatedItem)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [persistVault, user]
  );

  const handleSaveDraft = useCallback(
    async (draft: SnippetDraft) => {
      const now = Date.now();
      let savedItem: SnippetItem;
      let nextSnippets: SnippetItem[];

      if (draft.id) {
        const existing = vaultRef.current.snippets.find((s) => s.id === draft.id);
        savedItem = {
          id: draft.id,
          title: draft.title,
          description: draft.description,
          content: draft.content,
          category: draft.category,
          language: draft.language,
          tags: draft.tags,
          favorite: draft.favorite,
          usageCount: existing?.usageCount ?? 0,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        nextSnippets = vaultRef.current.snippets.map((s) =>
          s.id === draft.id ? savedItem : s
        );
      } else {
        savedItem = {
          id: generateId(),
          title: draft.title,
          description: draft.description,
          content: draft.content,
          category: draft.category,
          language: draft.language,
          tags: draft.tags,
          favorite: draft.favorite,
          usageCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        nextSnippets = [savedItem, ...vaultRef.current.snippets];
      }

      const nextDeleted = { ...vaultRef.current.deletedSnippets };
      delete nextDeleted[savedItem.id];

      await persistVault({
        ...vaultRef.current,
        snippets: nextSnippets,
        deletedSnippets: nextDeleted,
      });

      setSelectedId(savedItem.id);
      setPaneMode('view');
      setEditingItem(null);
      pushToast(draft.id ? 'Changes saved!' : 'Created new entry!');

      if (user && navigator.onLine) {
        setSyncState('syncing');
        pushSnippetToCloud(user.uid, savedItem)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [persistVault, pushToast, user]
  );

  const handleDuplicate = useCallback(
    async (item: SnippetItem) => {
      const now = Date.now();
      const copyItem: SnippetItem = {
        ...item,
        id: generateId(),
        title: `${item.title} (Copy)`,
        usageCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      await persistVault({
        ...vaultRef.current,
        snippets: [copyItem, ...vaultRef.current.snippets],
      });
      setSelectedId(copyItem.id);
      setPaneMode('view');
      pushToast('Duplicated entry!');

      if (user && navigator.onLine) {
        setSyncState('syncing');
        pushSnippetToCloud(user.uid, copyItem)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [persistVault, pushToast, user]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      const now = Date.now();
      const remaining = vaultRef.current.snippets.filter((s) => s.id !== id);
      const nextDeleted = {
        ...vaultRef.current.deletedSnippets,
        [id]: now,
      };
      await persistVault({
        ...vaultRef.current,
        snippets: remaining,
        deletedSnippets: nextDeleted,
      });
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id ?? null);
      }
      setPaneMode('view');
      pushToast('Entry deleted.', 'info');

      if (user && navigator.onLine) {
        setSyncState('syncing');
        deleteSnippetFromCloud(user.uid, id)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [persistVault, pushToast, selectedId, user]
  );

  // Backup Export & Import handlers
  const handleExportBackup = useCallback(async () => {
    const res = await storageBridge.exportBackup(vaultRef.current);
    if (res.canceled) return;
    if (res.error) {
      pushToast(res.error, 'error');
      return;
    }
    pushToast('Exported JSON backup successfully!');
  }, [pushToast]);

  const handleImportBackup = useCallback(
    async (mode: BackupImportMode) => {
      setIsImportModalOpen(false);
      const res = await storageBridge.importBackup(mode);
      if (res.canceled) return;
      if (res.error || !res.vault) {
        pushToast(res.error ?? 'Import failed.', 'error');
        return;
      }
      setVault(res.vault);
      vaultRef.current = res.vault;
      if (res.vault.snippets.length > 0) {
        setSelectedId(res.vault.snippets[0].id);
      }
      pushToast(
        `Imported ${res.importedCount ?? 0} entries (${mode === 'replace' ? 'Replaced' : 'Merged'})!`
      );
      if (user && navigator.onLine) {
        void runCloudSync(user.uid, true);
      }
    },
    [pushToast, runCloudSync, user]
  );

  // Settings save & clear Firebase configuration live
  const handleSaveFirebaseSettings = useCallback(
    async (newCfg: FirebaseRuntimeConfig) => {
      await storageBridge.saveFirebaseConfig(newCfg);
      const resolved = resolveFirebaseSetup(newCfg);
      setFirebaseSetup(resolved);

      if (resolved.hasFirebaseCore) {
        const services = await initializeOrUpdateFirebase(resolved.config);
        if (services) {
          subscribeToAuthChanges((fbUser) => {
            if (fbUser) {
              setUser({
                uid: fbUser.uid,
                displayName: fbUser.displayName,
                email: fbUser.email,
                photoURL: fbUser.photoURL,
              });
              void runCloudSync(fbUser.uid, true);
            } else {
              setUser(null);
            }
          });
        }
        pushToast('Firebase & Google OAuth settings saved!');
      } else {
        setUser(null);
        pushToast('Saved local preferences (Offline mode).', 'info');
      }
    },
    [pushToast, runCloudSync]
  );

  const handleClearFirebaseSettings = useCallback(async () => {
    await signOutFromFirebase().catch(() => undefined);
    await storageBridge.clearFirebaseConfig();
    const resolved = resolveFirebaseSetup(null);
    setFirebaseSetup(resolved);
    setUser(null);
    pushToast('Cleared local Firebase configuration.', 'info');
  }, [pushToast]);

  // Google Sign-In flow (System Browser Loopback OAuth + PKCE -> Firebase signInWithCredential)
  const handleGoogleSignIn = useCallback(async () => {
    if (!firebaseSetup.hasFirebaseCore || !firebaseSetup.hasGoogleOAuth) {
      setIsSettingsOpen(true);
      pushToast(
        'Enter your Firebase config & Google Desktop OAuth Client ID to sign in.',
        'info'
      );
      return;
    }

    setIsSigningIn(true);
    try {
      await initializeOrUpdateFirebase(firebaseSetup.config);
      const tokens = await storageBridge.startGoogleSignIn({
        clientId: firebaseSetup.config.googleClientId,
        clientSecret: firebaseSetup.config.googleClientSecret,
      });
      const fbUser = await authenticateWithGoogleTokens(tokens);
      setUser({
        uid: fbUser.uid,
        displayName: fbUser.displayName,
        email: fbUser.email,
        photoURL: fbUser.photoURL,
      });
      pushToast(`Signed in as ${fbUser.displayName || fbUser.email || 'Google User'}!`);
      await runCloudSync(fbUser.uid, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.toLowerCase().includes('canceled')) {
        pushToast(msg, 'error');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [firebaseSetup, pushToast, runCloudSync]);

  const handleCancelGoogleSignIn = useCallback(async () => {
    await storageBridge.cancelGoogleSignIn();
    setIsSigningIn(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutFromFirebase();
    setUser(null);
    pushToast('Signed out. Local library remains available offline.', 'info');
  }, [pushToast]);

  // Global Keyboard Shortcuts: Ctrl+K, Ctrl+N, Ctrl+Shift+C, Esc
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Ctrl+K -> Focus search bar
      if (mod && !e.shiftKey && key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // Ctrl+N -> Create new entry
      if (mod && !e.shiftKey && key === 'n') {
        e.preventDefault();
        setEditingItem(null);
        setPaneMode('create');
        return;
      }

      // Ctrl+Shift+C -> Copy currently selected entry
      if (mod && e.shiftKey && key === 'c') {
        if (selectedSnippet && paneMode === 'view') {
          e.preventDefault();
          void copyAndRecordUsage(selectedSnippet, selectedSnippet.content, 'Copied!');
        }
        return;
      }

      // Esc -> Close modal, exit edit/create mode, or clear search
      if (e.key === 'Escape') {
        if (isSettingsOpen) {
          e.preventDefault();
          setIsSettingsOpen(false);
          return;
        }
        if (isImportModalOpen) {
          e.preventDefault();
          setIsImportModalOpen(false);
          return;
        }
        if (paneMode !== 'view') {
          e.preventDefault();
          setPaneMode('view');
          setEditingItem(null);
          return;
        }
        if (searchQuery) {
          e.preventDefault();
          setSearchQuery('');
          return;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    copyAndRecordUsage,
    isImportModalOpen,
    isSettingsOpen,
    paneMode,
    searchQuery,
    selectedSnippet,
  ]);

  const handleResetVault = useCallback(async () => {
    const now = Date.now();
    const nextDeleted: Record<string, number> = {
      ...vaultRef.current.deletedSnippets,
    };
    const idsToDelete = vaultRef.current.snippets.map((s) => s.id);
    for (const id of idsToDelete) {
      nextDeleted[id] = now;
    }

    await persistVault({
      version: 2,
      snippets: [],
      deletedSnippets: nextDeleted,
    });
    setSelectedId(null);
    setPaneMode('view');
    pushToast('Cleared local vault.', 'info');

    if (user && navigator.onLine && idsToDelete.length > 0) {
      setSyncState('syncing');
      Promise.all(idsToDelete.map((id) => deleteSnippetFromCloud(user.uid, id)))
        .then(() => setSyncState('synced'))
        .catch(() => setSyncState('error'));
    }
  }, [persistVault, pushToast, user]);

  const defaultNewCategory: SnippetCategory =
    pendingCategory ?? (sidebarFilter.kind === 'category' ? sidebarFilter.category : 'prompt');

  if (isLoadingVault) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-win-lightBg dark:bg-win-darkBg text-xs text-slate-500 dark:text-slate-400">
        Loading Save It vault...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-win-lightBg dark:bg-win-darkBg text-slate-900 dark:text-slate-100">
      {/* Pane 1: Left Sidebar */}
      <Sidebar
        snippets={vault.snippets}
        sidebarFilter={sidebarFilter}
        selectedTag={selectedTag}
        isDark={isDark}
        user={user}
        installProfile={installProfile}
        isSigningIn={isSigningIn}
        syncState={!isOnline ? 'offline' : syncState}
        hasFirebaseReady={firebaseSetup.hasFirebaseCore && firebaseSetup.hasGoogleOAuth}
        onSelectFilter={(filter) => {
          setSidebarFilter(filter);
          setPendingCategory(null);
          setPaneMode('view');
        }}
        onSelectTag={(tag) => {
          setSelectedTag(tag);
          setPaneMode('view');
        }}
        onCreateNew={() => {
          setEditingItem(null);
          setPendingCategory(null);
          setPaneMode('create');
        }}
        onExportBackup={handleExportBackup}
        onOpenImportModal={() => setIsImportModalOpen(true)}
        onToggleTheme={() => setIsDark((d) => !d)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSignInGoogle={handleGoogleSignIn}
        onCancelSignIn={handleCancelGoogleSignIn}
        onSyncNow={() => {
          if (user) void runCloudSync(user.uid, false);
        }}
        onSignOut={handleSignOut}
      />

      {/* Pane 2: Middle Search & Snippet List */}
      <SnippetListPane
        items={visibleItems}
        selectedId={selectedSnippet?.id ?? null}
        searchQuery={searchQuery}
        languageFilter={languageFilter}
        sortBy={sortBy}
        selectedTag={selectedTag}
        searchInputRef={searchInputRef}
        onSearchChange={setSearchQuery}
        onLanguageFilterChange={setLanguageFilter}
        onSortChange={setSortBy}
        onClearTag={() => setSelectedTag(null)}
        onSelectSnippet={(id) => {
          setSelectedId(id);
          setPaneMode('view');
        }}
        onToggleFavorite={handleToggleFavorite}
        onQuickCopy={(item) => {
          void copyAndRecordUsage(item, item.content, `Copied "${item.title}"!`);
        }}
      />

      {/* Pane 3: Right Detail Preview or Editor */}
      {paneMode === 'view' ? (
        <DetailPane
          snippet={selectedSnippet}
          installProfile={installProfile}
          onCopyText={(item, text, label) => {
            void copyAndRecordUsage(item, text, label);
          }}
          onToggleFavorite={handleToggleFavorite}
          onEdit={(item) => {
            setEditingItem(item);
            setPendingCategory(null);
            setPaneMode('edit');
          }}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onCreateNewWithCategory={(cat) => {
            setEditingItem(null);
            setPendingCategory(cat);
            setPaneMode('create');
          }}
          onOpenImportModal={() => setIsImportModalOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onSelectTag={(tag) => setSelectedTag(tag)}
        />
      ) : (
        <EditorPane
          initialItem={paneMode === 'edit' ? editingItem : null}
          existingTags={allExistingTags}
          defaultCategory={defaultNewCategory}
          onSave={(draft) => {
            setPendingCategory(null);
            void handleSaveDraft(draft);
          }}
          onCancel={() => {
            setPendingCategory(null);
            setPaneMode('view');
            setEditingItem(null);
          }}
        />
      )}

      {/* Modals & Notifications */}
      <SettingsModal
        isOpen={isSettingsOpen}
        initialConfig={firebaseSetup.config}
        configSource={firebaseSetup.source}
        appPaths={appPaths}
        isDark={isDark}
        snippetCount={vault.snippets.length}
        onToggleTheme={(dark) => setIsDark(dark)}
        onExportBackup={handleExportBackup}
        onOpenImportModal={() => setIsImportModalOpen(true)}
        onResetVault={handleResetVault}
        onClose={() => setIsSettingsOpen(false)}
        onSaveConfig={handleSaveFirebaseSettings}
        onClearLocalConfig={handleClearFirebaseSettings}
      />

      <ImportBackupModal
        isOpen={isImportModalOpen}
        existingCount={vault.snippets.length}
        onClose={() => setIsImportModalOpen(false)}
        onChooseMode={handleImportBackup}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
export default App;

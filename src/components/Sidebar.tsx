import {
  CheckCircle2,
  CloudOff,
  Code2,
  Download,
  Hash,
  Layers,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  Sun,
  Terminal,
  Upload,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { InstallProfile, SnippetItem } from '../types/shared';
import type { SidebarFilter } from '../utils/search';
import { GoogleMarkIcon, SaveItLogo } from './BrandIcon';

export type SyncBadgeState = 'synced' | 'syncing' | 'offline' | 'error';

export interface AuthUserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface SidebarProps {
  snippets: SnippetItem[];
  sidebarFilter: SidebarFilter;
  selectedTag: string | null;
  isDark: boolean;
  user: AuthUserProfile | null;
  installProfile: InstallProfile | null;
  isSigningIn: boolean;
  syncState: SyncBadgeState;
  hasFirebaseReady: boolean;
  onSelectFilter: (filter: SidebarFilter) => void;
  onSelectTag: (tag: string | null) => void;
  onCreateNew: () => void;
  onExportBackup: () => void;
  onOpenImportModal: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onSignInGoogle: () => void;
  onCancelSignIn: () => void;
  onSyncNow: () => void;
  onSignOut: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  snippets,
  sidebarFilter,
  selectedTag,
  isDark,
  user,
  installProfile,
  isSigningIn,
  syncState,
  hasFirebaseReady,
  onSelectFilter,
  onSelectTag,
  onCreateNew,
  onExportBackup,
  onOpenImportModal,
  onToggleTheme,
  onOpenSettings,
  onSignInGoogle,
  onCancelSignIn,
  onSyncNow,
  onSignOut,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const counts = useMemo(() => {
    let prompts = 0;
    let commands = 0;
    let code = 0;
    let favorites = 0;
    const tagMap = new Map<string, number>();

    for (const item of snippets) {
      if (item.category === 'prompt') prompts++;
      else if (item.category === 'command') commands++;
      else code++;

      if (item.favorite) favorites++;

      for (const tag of item.tags) {
        tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
      }
    }

    const tags = Array.from(tagMap.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    });

    return {
      all: snippets.length,
      prompts,
      commands,
      code,
      favorites,
      tags,
    };
  }, [snippets]);

  const isFilterActive = (target: SidebarFilter): boolean => {
    if (target.kind !== sidebarFilter.kind) return false;
    if (target.kind === 'category' && sidebarFilter.kind === 'category') {
      return target.category === sidebarFilter.category;
    }
    return true;
  };

  const navItems: Array<{
    id: string;
    label: string;
    count: number;
    icon: React.FC<{ className?: string }>;
    filter: SidebarFilter;
  }> = [
    { id: 'nav-all', label: 'All Items', count: counts.all, icon: Layers, filter: { kind: 'all' } },
    {
      id: 'nav-prompts',
      label: 'AI Prompts',
      count: counts.prompts,
      icon: Sparkles,
      filter: { kind: 'category', category: 'prompt' },
    },
    {
      id: 'nav-commands',
      label: 'Terminal Commands',
      count: counts.commands,
      icon: Terminal,
      filter: { kind: 'category', category: 'command' },
    },
    {
      id: 'nav-snippets',
      label: 'Code Snippets',
      count: counts.code,
      icon: Code2,
      filter: { kind: 'category', category: 'snippet' },
    },
    {
      id: 'nav-favorites',
      label: 'Favorites',
      count: counts.favorites,
      icon: Star,
      filter: { kind: 'favorites' },
    },
  ];

  const renderSyncBadge = () => {
    if (syncState === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-500/15 text-sky-700 dark:text-sky-300">
          <RefreshCw className="w-3 h-3 animate-spin" />
          Syncing...
        </span>
      );
    }
    if (syncState === 'offline') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300">
          <CloudOff className="w-3 h-3" />
          Offline
        </span>
      );
    }
    if (syncState === 'error') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/15 text-red-700 dark:text-red-300">
          <CloudOff className="w-3 h-3" />
          Sync Error
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="w-3 h-3" />
        Synced
      </span>
    );
  };

  const initials = (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <aside className="w-64 shrink-0 h-full flex flex-col bg-win-lightPane dark:bg-win-darkPane border-r border-win-lightBorder dark:border-win-darkBorder">
      {/* Top Branding Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <SaveItLogo className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 leading-none">
                Save It
              </h1>
              {installProfile?.edition && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider leading-none ${
                    installProfile.edition === 'Ultra'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                      : installProfile.edition === 'Pro'
                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {installProfile.edition}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
              {installProfile?.userName
                ? `${installProfile.userName}'s Vault`
                : 'Prompt & Code Vault'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            id="sidebar-theme-toggle"
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            id="sidebar-settings-btn"
            type="button"
            onClick={onOpenSettings}
            title="Settings — Firebase & Google Login"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary New Item Button */}
      <div className="px-3 pb-3">
        <button
          id="sidebar-new-item-btn"
          type="button"
          onClick={onCreateNew}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-win-accent hover:bg-win-accentHover text-white text-xs font-semibold shadow-sm transition-colors"
        >
          <span className="flex items-center gap-2">
            <Plus className="w-4 h-4" />
            New Entry
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-white/15 text-white/90">
            Ctrl+N
          </kbd>
        </button>
      </div>

      {/* Categories Section */}
      <div className="px-2.5">
        <div className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Library
        </div>
        <nav className="space-y-0.5" aria-label="Categories">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isFilterActive(item.filter);
            return (
              <button
                key={item.id}
                id={item.id}
                type="button"
                onClick={() => onSelectFilter(item.filter)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`text-[11px] tabular-nums px-1.5 py-0.2 rounded ${
                    active
                      ? 'text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Dynamic Tags Section */}
      <div className="mt-4 px-2.5 flex-1 min-h-0 flex flex-col">
        <div className="px-2 pb-1.5 flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Tags ({counts.tags.length})
          </span>
          {selectedTag && (
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              className="text-[10px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
          {counts.tags.length === 0 ? (
            <p className="px-2 py-2 text-[11px] text-slate-400 dark:text-slate-500">
              Add tags to organize entries.
            </p>
          ) : (
            counts.tags.map(([tag, count]) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(active ? null : tag)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                    active
                      ? 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300 font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Hash className="w-3 h-3 shrink-0 opacity-60" />
                    <span className="truncate">{tag}</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                    {count}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Backup Import / Export Controls */}
      <div className="px-3 py-2.5 border-t border-win-lightBorder dark:border-win-darkBorder grid grid-cols-2 gap-1.5">
        <button
          id="sidebar-import-btn"
          type="button"
          onClick={onOpenImportModal}
          className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Import JSON backup (Merge or Replace)"
        >
          <Upload className="w-3.5 h-3.5" />
          Import
        </button>
        <button
          id="sidebar-export-btn"
          type="button"
          onClick={onExportBackup}
          className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Export library to JSON backup"
        >
          <Download className="w-3.5 h-3.5" />
          Export
        </button>
      </div>

      {/* Bottom Google Account / Cloud Sync Card */}
      <div className="p-3 border-t border-win-lightBorder dark:border-win-darkBorder bg-slate-100/70 dark:bg-slate-900/40">
        {user ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              {user.photoURL && !avatarFailed ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Google Profile'}
                  onError={() => setAvatarFailed(true)}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-win-accent text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'Signed-In User'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email || 'Google Account'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-1.5">
              {renderSyncBadge()}
              <div className="flex items-center gap-1">
                <button
                  id="sidebar-sync-now-btn"
                  type="button"
                  onClick={onSyncNow}
                  disabled={syncState === 'syncing' || syncState === 'offline'}
                  title="Sync Now with Cloud Firestore"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync Now
                </button>
                <button
                  id="sidebar-signout-btn"
                  type="button"
                  onClick={onSignOut}
                  title="Sign Out (local library remains saved offline)"
                  className="p-1 rounded text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Local Vault
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Offline Ready
              </span>
            </div>

            {isSigningIn ? (
              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-xs font-medium text-slate-600 dark:text-slate-300">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-win-accent" />
                  Waiting for browser...
                </div>
                <button
                  type="button"
                  onClick={onCancelSignIn}
                  className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                id="sidebar-google-signin-btn"
                type="button"
                onClick={onSignInGoogle}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white dark:bg-win-darkCard hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300/80 dark:border-win-darkBorder text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm transition-colors"
              >
                <GoogleMarkIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Sign in with Google</span>
              </button>
            )}

            {!hasFirebaseReady && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md bg-sky-500/10 hover:bg-sky-500/15 border border-sky-500/20 text-[11px] font-medium text-sky-700 dark:text-sky-300 transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <Settings className="w-3 h-3" />
                  Open Cloud Setup
                </span>
                <span className="text-[10px] opacity-80">Configure &rarr;</span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

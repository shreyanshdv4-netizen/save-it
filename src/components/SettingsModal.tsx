import {
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Moon,
  Save,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  parsePastedFirebaseSnippet,
  type ConfigSource,
} from '../services/firebaseSync';
import type { AppPathsInfo, FirebaseRuntimeConfig } from '../types/shared';
import { storageBridge } from '../utils/storageBridge';
import { SaveItLogo } from './BrandIcon';

type SetupTab = 'cloud' | 'guide' | 'vault';

const RECOMMENDED_FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/snippets/{snippetId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}`;

interface SettingsModalProps {
  isOpen: boolean;
  initialConfig: FirebaseRuntimeConfig;
  configSource: ConfigSource;
  appPaths: AppPathsInfo | null;
  isDark: boolean;
  snippetCount: number;
  onToggleTheme: (dark: boolean) => void;
  onExportBackup: () => void;
  onOpenImportModal: () => void;
  onResetVault: () => Promise<void>;
  onClose: () => void;
  onSaveConfig: (config: FirebaseRuntimeConfig) => Promise<void>;
  onClearLocalConfig: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialConfig,
  configSource,
  appPaths,
  isDark,
  snippetCount,
  onToggleTheme,
  onExportBackup,
  onOpenImportModal,
  onResetVault,
  onClose,
  onSaveConfig,
  onClearLocalConfig,
}) => {
  const [activeTab, setActiveTab] = useState<SetupTab>('cloud');
  const [form, setForm] = useState<FirebaseRuntimeConfig>(initialConfig);
  const [rawSnippet, setRawSnippet] = useState('');
  const [showSecrets, setShowSecrets] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [confirmResetVault, setConfirmResetVault] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(initialConfig);
      setRawSnippet('');
      setParseFeedback(null);
      setConfirmResetVault(false);
    }
  }, [isOpen, initialConfig]);

  const readiness = useMemo(() => {
    const firebaseReady = Boolean(
      form.apiKey.trim() && form.projectId.trim() && form.appId.trim()
    );
    const oauthReady = Boolean(form.googleClientId.trim());
    const completedRequired = [
      form.apiKey.trim(),
      form.projectId.trim(),
      form.appId.trim(),
      form.googleClientId.trim(),
    ].filter(Boolean).length;

    return {
      firebaseReady,
      oauthReady,
      allReady: firebaseReady && oauthReady,
      completedRequired,
      totalRequired: 4,
    };
  }, [form]);

  if (!isOpen) return null;

  const handleFieldChange = (key: keyof FirebaseRuntimeConfig, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'projectId' && value.trim() && !prev.authDomain.trim()) {
        next.authDomain = `${value.trim()}.firebaseapp.com`;
      }
      return next;
    });
  };

  const handleQuickParse = (textToParse?: string) => {
    const candidate = (textToParse ?? rawSnippet).trim();
    const parsed = parsePastedFirebaseSnippet(candidate);
    if (!parsed) {
      setParseFeedback({
        ok: false,
        text: 'No config keys detected. Paste a Firebase SDK snippet, JSON object, or .env variables.',
      });
      return;
    }
    setForm((prev) => {
      const merged = { ...prev, ...parsed };
      if (merged.projectId && !merged.authDomain) {
        merged.authDomain = `${merged.projectId}.firebaseapp.com`;
      }
      return merged;
    });
    setParseFeedback({
      ok: true,
      text: `Auto-filled ${Object.keys(parsed).length} configuration fields.`,
    });
    setRawSnippet('');
  };

  const copyHelper = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedToken(key);
      setTimeout(() => {
        setCopiedToken((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveConfig(form);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const navTabs: Array<{
    id: SetupTab;
    label: string;
    subtitle: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'cloud',
      label: 'Cloud & Sign-In',
      subtitle: 'Firebase & Google OAuth',
      icon: Cloud,
    },
    {
      id: 'guide',
      label: 'Setup Guide',
      subtitle: '3-step walkthrough & rules',
      icon: BookOpen,
    },
    {
      id: 'vault',
      label: 'Vault & Appearance',
      subtitle: 'Theme, backups & storage',
      icon: HardDrive,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-studio-title"
    >
      <div className="w-full max-w-4xl h-[620px] max-h-[92vh] flex rounded-2xl bg-win-lightPane dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder shadow-2xl overflow-hidden">
        {/* Left Navigation Rail */}
        <div className="w-60 shrink-0 flex flex-col justify-between bg-slate-100/90 dark:bg-[#15181F] border-r border-win-lightBorder dark:border-win-darkBorder p-4">
          <div className="space-y-5">
            {/* Brand Header */}
            <div className="flex items-center gap-2.5 px-1">
              <SaveItLogo className="w-8 h-8 shrink-0" />
              <div>
                <h2
                  id="setup-studio-title"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight"
                >
                  Save It Setup
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Control Center
                </p>
              </div>
            </div>

            {/* Navigation Items */}
            <nav className="space-y-1" aria-label="Setup Sections">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all ${
                      active
                        ? 'bg-white dark:bg-win-darkCard text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200/80 dark:border-win-darkBorder'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        active
                          ? 'text-win-accent dark:text-sky-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-tight">{tab.label}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {tab.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Live Setup Readiness Card in Rail Footer */}
          <div className="p-3 rounded-xl bg-white/80 dark:bg-win-darkCard/80 border border-win-lightBorder dark:border-win-darkBorder space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Cloud Readiness
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {readiness.completedRequired}/{readiness.totalRequired}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  readiness.allReady ? 'bg-emerald-500' : 'bg-win-accent'
                }`}
                style={{
                  width: `${(readiness.completedRequired / readiness.totalRequired) * 100}%`,
                }}
              />
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
              {readiness.allReady
                ? 'Ready for Google Sign-In & Firestore Sync.'
                : 'Offline vault is active. Complete fields to enable cloud sync.'}
            </div>
          </div>
        </div>

        {/* Right Main Setup Panel */}
        <div className="flex-1 min-w-0 flex flex-col bg-white dark:bg-win-darkPane">
          {/* Top Bar */}
          <div className="px-6 py-4 border-b border-win-lightBorder dark:border-win-darkBorder flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {activeTab === 'cloud'
                  ? 'Firebase & Google Desktop Sign-In'
                  : activeTab === 'guide'
                    ? '3-Step Cloud Setup Walkthrough'
                    : 'Local Vault & Appearance'}
              </h3>
              {configSource === 'local-settings' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  <CheckCircle2 className="w-3 h-3" />
                  Saved Locally
                </span>
              ) : configSource === 'build-env' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                  <CheckCircle2 className="w-3 h-3" />
                  Build .env Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Local Offline Mode
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close Setup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tab 1: Cloud & Sign-In Credentials */}
          {activeTab === 'cloud' && (
            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                {/* Smart One-Paste Dropbar */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#161A22] border border-win-lightBorder dark:border-win-darkBorder space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Smart Paste Auto-Fill
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
                        Paste your <code className="font-mono">firebaseConfig</code> object or{' '}
                        <code className="font-mono">.env</code> block
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSecrets((s) => !s)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      {showSecrets ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {showSecrets ? 'Mask secrets' : 'Reveal secrets'}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={rawSnippet}
                      onChange={(e) => setRawSnippet(e.target.value)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text');
                        if (pasted && (pasted.includes('apiKey') || pasted.includes('VITE_'))) {
                          e.preventDefault();
                          handleQuickParse(pasted);
                        }
                      }}
                      placeholder='Paste `const firebaseConfig = { apiKey: "...", projectId: "..." }` to auto-fill instantly...'
                      className="flex-1 px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleQuickParse()}
                      disabled={!rawSnippet.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200/80 dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-800 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      Auto-Fill
                    </button>
                  </div>

                  {parseFeedback && (
                    <p
                      className={`text-[11px] font-medium ${
                        parseFeedback.ok
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {parseFeedback.text}
                    </p>
                  )}
                </div>

                {/* Card 1: Firebase Web SDK */}
                <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-win-darkCard/50 border border-win-lightBorder dark:border-win-darkBorder space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        1. Firebase Web App Config
                      </h4>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        readiness.firebaseReady
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {readiness.firebaseReady ? 'Ready' : 'Required for Sync'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between">
                        <span>API Key *</span>
                        {form.apiKey.trim() && (
                          <Check className="w-3 h-3 text-emerald-500" />
                        )}
                      </span>
                      <input
                        type={showSecrets ? 'text' : 'password'}
                        value={form.apiKey}
                        onChange={(e) => handleFieldChange('apiKey', e.target.value)}
                        placeholder="AIzaSy..."
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between">
                        <span>Project ID *</span>
                        {form.projectId.trim() && (
                          <Check className="w-3 h-3 text-emerald-500" />
                        )}
                      </span>
                      <input
                        type="text"
                        value={form.projectId}
                        onChange={(e) => handleFieldChange('projectId', e.target.value)}
                        placeholder="my-save-it-vault"
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between">
                        <span>App ID *</span>
                        {form.appId.trim() && <Check className="w-3 h-3 text-emerald-500" />}
                      </span>
                      <input
                        type="text"
                        value={form.appId}
                        onChange={(e) => handleFieldChange('appId', e.target.value)}
                        placeholder="1:1234567890:web:abcdef..."
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Auth Domain
                      </span>
                      <input
                        type="text"
                        value={form.authDomain}
                        onChange={(e) => handleFieldChange('authDomain', e.target.value)}
                        placeholder="my-save-it-vault.firebaseapp.com"
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Storage Bucket (optional)
                      </span>
                      <input
                        type="text"
                        value={form.storageBucket}
                        onChange={(e) => handleFieldChange('storageBucket', e.target.value)}
                        placeholder="my-save-it-vault.firebasestorage.app"
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Messaging Sender ID (optional)
                      </span>
                      <input
                        type="text"
                        value={form.messagingSenderId}
                        onChange={(e) =>
                          handleFieldChange('messagingSenderId', e.target.value)
                        }
                        placeholder="1234567890"
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>
                  </div>
                </div>

                {/* Card 2: Google Desktop OAuth PKCE */}
                <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-win-darkCard/50 border border-win-lightBorder dark:border-win-darkBorder space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <div>
                        <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          2. Google Cloud Desktop OAuth 2.0 Client
                        </h4>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        readiness.oauthReady
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {readiness.oauthReady ? 'Ready' : 'Required for Sign-In'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between">
                        <span>Desktop Client ID *</span>
                        {form.googleClientId.trim() && (
                          <Check className="w-3 h-3 text-emerald-500" />
                        )}
                      </span>
                      <input
                        type="text"
                        value={form.googleClientId}
                        onChange={(e) => handleFieldChange('googleClientId', e.target.value)}
                        placeholder="1234567890-abc.apps.googleusercontent.com"
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Desktop Client Secret
                      </span>
                      <input
                        type={showSecrets ? 'text' : 'password'}
                        value={form.googleClientSecret}
                        onChange={(e) =>
                          handleFieldChange('googleClientSecret', e.target.value)
                        }
                        placeholder="GOCSPX-..."
                        className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Sticky Save Action Footer */}
              <div className="px-6 py-3.5 border-t border-win-lightBorder dark:border-win-darkBorder bg-slate-50/80 dark:bg-[#15181F] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearLocalConfig();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Disconnect &amp; Clear Config
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('guide')}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 transition-colors"
                  >
                    Need help setting up?
                  </button>
                  <button
                    id="settings-save-btn"
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-win-accent hover:bg-win-accentHover text-white shadow-sm disabled:opacity-50 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isSaving ? 'Applying...' : 'Save & Apply'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Tab 2: Interactive 3-Step Setup Walkthrough */}
          {activeTab === 'guide' && (
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-win-darkCard/60 border border-win-lightBorder dark:border-win-darkBorder space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Step 1 — Create Firebase Web App &amp; Enable Google Auth
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void storageBridge.openExternal('https://console.firebase.google.com/')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder text-sky-600 dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Firebase Console
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Register a Web App (<code className="font-mono">&lt;/&gt;</code>) in Project
                  Settings, copy its <code className="font-mono">firebaseConfig</code>, then open{' '}
                  <strong>Authentication &rarr; Sign-in method</strong> and enable{' '}
                  <strong>Google</strong>.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-win-darkCard/60 border border-win-lightBorder dark:border-win-darkBorder space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Step 2 — Create a Desktop App OAuth Client ID
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void storageBridge.openExternal(
                        'https://console.cloud.google.com/apis/credentials'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder text-sky-600 dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Google Cloud Credentials
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Select the exact same project in Google Cloud Console, click{' '}
                  <strong>Create Credentials &rarr; OAuth client ID</strong>, choose{' '}
                  <strong>Desktop app</strong>, and paste the Client ID &amp; Secret into the{' '}
                  <strong>Cloud &amp; Sign-In</strong> tab.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-win-darkCard/60 border border-win-lightBorder dark:border-win-darkBorder space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Step 3 — Publish Per-User Cloud Firestore Security Rules
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyHelper(RECOMMENDED_FIRESTORE_RULES, 'rules')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-win-accent hover:bg-win-accentHover text-white transition-colors"
                  >
                    {copiedToken === 'rules' ? (
                      <>
                        <Check className="w-3 h-3" />
                        Copied Rules!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy Rules
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-slate-900 text-slate-200 font-mono text-[11px] leading-5 overflow-x-auto selectable-text">
                  {RECOMMENDED_FIRESTORE_RULES}
                </pre>
              </div>
            </div>
          )}

          {/* Tab 3: Local Vault & Appearance */}
          {activeTab === 'vault' && (
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Theme Picker Cards */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Interface Theme
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTheme(true)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 ${
                      isDark
                        ? 'bg-win-darkCard border-sky-500 ring-1 ring-sky-500/30 text-slate-100'
                        : 'bg-slate-50 border-win-lightBorder text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-900 text-sky-400 flex items-center justify-center shrink-0 border border-slate-700">
                      <Moon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold">Dark Mica</div>
                      <div className="text-[11px] opacity-70">Low-glare developer dark mode</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleTheme(false)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 ${
                      !isDark
                        ? 'bg-white border-sky-500 ring-1 ring-sky-500/30 text-slate-900 shadow-sm'
                        : 'bg-win-darkCard/50 border-win-darkBorder text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 border border-sky-200">
                      <Sun className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold">Light Fluent</div>
                      <div className="text-[11px] opacity-70">Crisp high-contrast daylight UI</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Portable JSON Backup Actions */}
              <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-win-darkCard/60 border border-win-lightBorder dark:border-win-darkBorder space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Portable JSON Backups
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Currently storing <strong>{snippetCount}</strong>{' '}
                      {snippetCount === 1 ? 'entry' : 'entries'} in your local offline vault.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenImportModal();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import JSON
                    </button>
                    <button
                      type="button"
                      onClick={onExportBackup}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-win-accent hover:bg-win-accentHover text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export JSON
                    </button>
                  </div>
                </div>
              </div>

              {/* Local File Paths */}
              {appPaths && (
                <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-win-darkCard/60 border border-win-lightBorder dark:border-win-darkBorder space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Local Disk Locations (v{appPaths.appVersion})
                    </h4>
                  </div>

                  <div className="space-y-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                          Offline Vault Database
                        </div>
                        <div className="font-mono text-slate-700 dark:text-slate-300 truncate">
                          {appPaths.vaultFilePath}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void copyHelper(appPaths.vaultFilePath, 'vaultPath')}
                        className="px-2 py-1 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0"
                      >
                        {copiedToken === 'vaultPath' ? 'Copied' : 'Copy Path'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                          Local Firebase Credentials
                        </div>
                        <div className="font-mono text-slate-700 dark:text-slate-300 truncate">
                          {appPaths.firebaseConfigPath}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void copyHelper(appPaths.firebaseConfigPath, 'firebasePath')
                        }
                        className="px-2 py-1 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0"
                      >
                        {copiedToken === 'firebasePath' ? 'Copied' : 'Copy Path'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Reset Local Vault Danger Zone */}
              <div className="p-4 rounded-xl border border-red-500/25 bg-red-500/5 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Clear Local Vault
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Permanently removes all local entries from this PC so you can start completely
                    blank.
                  </p>
                </div>
                {confirmResetVault ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await onResetVault();
                        setConfirmResetVault(false);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetVault(false)}
                      className="px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetVault(true)}
                    disabled={snippetCount === 0}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-40 shrink-0 transition-colors"
                  >
                    Clear All ({snippetCount})
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

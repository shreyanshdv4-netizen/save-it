import {
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  FolderLock,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  parsePastedFirebaseSnippet,
  type ConfigSource,
} from '../services/firebaseSync';
import type { AppPathsInfo, FirebaseRuntimeConfig } from '../types/shared';

interface SettingsModalProps {
  isOpen: boolean;
  initialConfig: FirebaseRuntimeConfig;
  configSource: ConfigSource;
  appPaths: AppPathsInfo | null;
  onClose: () => void;
  onSaveConfig: (config: FirebaseRuntimeConfig) => Promise<void>;
  onClearLocalConfig: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialConfig,
  configSource,
  appPaths,
  onClose,
  onSaveConfig,
  onClearLocalConfig,
}) => {
  const [form, setForm] = useState<FirebaseRuntimeConfig>(initialConfig);
  const [rawSnippet, setRawSnippet] = useState('');
  const [showSecrets, setShowSecrets] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setForm(initialConfig);
      setRawSnippet('');
      setParseFeedback(null);
    }
  }, [isOpen, initialConfig]);

  if (!isOpen) return null;

  const handleFieldChange = (key: keyof FirebaseRuntimeConfig, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleQuickParse = () => {
    const parsed = parsePastedFirebaseSnippet(rawSnippet);
    if (!parsed) {
      setParseFeedback(
        'Could not detect Firebase fields. Paste the firebaseConfig object from Firebase Console.'
      );
      return;
    }
    setForm((prev) => ({ ...prev, ...parsed }));
    setParseFeedback(`Extracted ${Object.keys(parsed).length} fields from pasted snippet!`);
    setRawSnippet('');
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

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-win-darkPane border border-win-lightBorder dark:border-win-darkBorder shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-win-lightBorder dark:border-win-darkBorder flex items-center justify-between">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Settings — Firebase &amp; Google Login
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Save It runs 100% offline locally. Add your own Firebase &amp; Google Desktop OAuth
              credentials to enable optional multi-device Cloud Sync.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {/* Active Source Status Banner */}
          <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-100/80 dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-xs">
            <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1 min-w-0">
              <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2 flex-wrap">
                <span>Configuration Status:</span>
                {configSource === 'local-settings' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Loaded from local firebase-config.json
                  </span>
                ) : configSource === 'build-env' ? (
                  <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Loaded from build-time .env
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    Local Offline Mode (Firebase not configured yet)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Credentials saved here are stored exclusively on your PC inside{' '}
                <code className="font-mono">userData/firebase-config.json</code> and never committed
                to Git.
              </p>
            </div>
          </div>

          {/* Quick Paste SDK Config Box */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>Quick Auto-Fill from Firebase SDK Snippet (optional)</span>
              <button
                type="button"
                onClick={() => setShowSecrets((s) => !s)}
                className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
              >
                {showSecrets ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {showSecrets ? 'Hide values' : 'Show values'}
              </button>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rawSnippet}
                onChange={(e) => setRawSnippet(e.target.value)}
                placeholder='Paste `const firebaseConfig = { apiKey: "...", projectId: "..." }` here...'
                className="flex-1 px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-win-darkBg border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              <button
                type="button"
                onClick={handleQuickParse}
                disabled={!rawSnippet.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-45 transition-colors"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Parse
              </button>
            </div>
            {parseFeedback && (
              <p className="text-[11px] text-sky-600 dark:text-sky-400">{parseFeedback}</p>
            )}
          </div>

          {/* Firebase Web App Fields */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Firebase Web App Configuration
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  API Key (VITE_FIREBASE_API_KEY)
                </span>
                <input
                  type={showSecrets ? 'text' : 'password'}
                  value={form.apiKey}
                  onChange={(e) => handleFieldChange('apiKey', e.target.value)}
                  placeholder="AIzaSy..."
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Project ID (VITE_FIREBASE_PROJECT_ID)
                </span>
                <input
                  type="text"
                  value={form.projectId}
                  onChange={(e) => handleFieldChange('projectId', e.target.value)}
                  placeholder="my-save-it-project"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Auth Domain (VITE_FIREBASE_AUTH_DOMAIN)
                </span>
                <input
                  type="text"
                  value={form.authDomain}
                  onChange={(e) => handleFieldChange('authDomain', e.target.value)}
                  placeholder="my-save-it-project.firebaseapp.com"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  App ID (VITE_FIREBASE_APP_ID)
                </span>
                <input
                  type="text"
                  value={form.appId}
                  onChange={(e) => handleFieldChange('appId', e.target.value)}
                  placeholder="1:1234567890:web:abcdef..."
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Storage Bucket (optional)
                </span>
                <input
                  type="text"
                  value={form.storageBucket}
                  onChange={(e) => handleFieldChange('storageBucket', e.target.value)}
                  placeholder="my-save-it-project.firebasestorage.app"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Messaging Sender ID (optional)
                </span>
                <input
                  type="text"
                  value={form.messagingSenderId}
                  onChange={(e) => handleFieldChange('messagingSenderId', e.target.value)}
                  placeholder="1234567890"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>
            </div>
          </div>

          {/* Google Desktop OAuth Fields */}
          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Google Cloud OAuth 2.0 Desktop Client (Loopback PKCE)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                In Google Cloud Console (for the same Firebase project) &rarr;{' '}
                <strong>APIs &amp; Services &rarr; Credentials</strong> &rarr; create an{' '}
                <strong>OAuth client ID</strong> of type <strong>Desktop app</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Desktop OAuth Client ID
                </span>
                <input
                  type="text"
                  value={form.googleClientId}
                  onChange={(e) => handleFieldChange('googleClientId', e.target.value)}
                  placeholder="1234567890-abc.apps.googleusercontent.com"
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Desktop OAuth Client Secret
                </span>
                <input
                  type={showSecrets ? 'text' : 'password'}
                  value={form.googleClientSecret}
                  onChange={(e) => handleFieldChange('googleClientSecret', e.target.value)}
                  placeholder="GOCSPX-..."
                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </label>
            </div>
          </div>

          {/* Local Storage Paths Diagnostic */}
          {appPaths && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-win-darkBg border border-win-lightBorder dark:border-win-darkBorder space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <FolderLock className="w-3.5 h-3.5 text-slate-500" />
                Local Storage Paths (v{appPaths.appVersion})
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono break-all space-y-0.5">
                <div>Vault JSON: {appPaths.vaultFilePath}</div>
                <div>Firebase Config: {appPaths.firebaseConfigPath}</div>
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-2 border-t border-win-lightBorder dark:border-win-darkBorder flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={async () => {
                await onClearLocalConfig();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Saved Config
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-win-darkCard text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                id="settings-save-btn"
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-win-accent hover:bg-win-accentHover text-white shadow-sm disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

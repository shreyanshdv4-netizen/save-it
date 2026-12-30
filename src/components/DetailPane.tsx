import {
  Braces,
  Check,
  Cloud,
  Code2,
  Copy,
  Files,
  Pencil,
  RotateCcw,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { InstallProfile, SnippetCategory, SnippetItem } from '../types/shared';
import { CATEGORY_META, getLanguageLabel, highlightCodeLines } from '../utils/languages';
import {
  extractTemplateVariables,
  formatRelativeTime,
  getTextMetrics,
  interpolateTemplate,
} from '../utils/variables';
import { SaveItLogo } from './BrandIcon';

interface DetailPaneProps {
  snippet: SnippetItem | null;
  installProfile: InstallProfile | null;
  onCopyText: (snippet: SnippetItem, textToCopy: string, label?: string) => void;
  onToggleFavorite: (id: string) => void;
  onEdit: (snippet: SnippetItem) => void;
  onDuplicate: (snippet: SnippetItem) => void;
  onDelete: (id: string) => void;
  onCreateNewWithCategory: (category: SnippetCategory) => void;
  onOpenImportModal: () => void;
  onOpenSettings: () => void;
  onSelectTag: (tag: string) => void;
}

export const DetailPane: React.FC<DetailPaneProps> = ({
  snippet,
  installProfile,
  onCopyText,
  onToggleFavorite,
  onEdit,
  onDuplicate,
  onDelete,
  onCreateNewWithCategory,
  onOpenImportModal,
  onOpenSettings,
  onSelectTag,
}) => {
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [previewFilled, setPreviewFilled] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'primary' | 'filled' | 'raw' | null>(null);

  useEffect(() => {
    setVariableValues({});
    setPreviewFilled(true);
    setConfirmDelete(false);
    setCopiedMode(null);
  }, [snippet?.id]);

  const detectedVariables = useMemo(
    () => (snippet ? extractTemplateVariables(snippet.content) : []),
    [snippet]
  );

  const hasAnyFilledValue = useMemo(
    () => detectedVariables.some((v) => (variableValues[v] ?? '').length > 0),
    [detectedVariables, variableValues]
  );

  const filledContent = useMemo(() => {
    if (!snippet) return '';
    if (detectedVariables.length === 0) return snippet.content;
    return interpolateTemplate(snippet.content, variableValues, true);
  }, [snippet, detectedVariables, variableValues]);

  const displayedContent = useMemo(() => {
    if (!snippet) return '';
    return previewFilled && detectedVariables.length > 0 ? filledContent : snippet.content;
  }, [snippet, previewFilled, detectedVariables, filledContent]);

  const highlightedLines = useMemo(() => {
    if (!snippet) return [];
    return highlightCodeLines(displayedContent, snippet.language);
  }, [snippet, displayedContent]);

  const metrics = useMemo(() => getTextMetrics(displayedContent), [displayedContent]);

  if (!snippet) {
    return (
      <main className="flex-1 h-full flex flex-col items-center justify-center bg-win-lightCard dark:bg-win-darkBg px-8 py-10 overflow-y-auto">
        <div className="w-full max-w-xl space-y-6">
          {/* Welcome Hero */}
          <div className="flex items-center gap-3.5">
            <SaveItLogo className="w-11 h-11 shrink-0" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                {installProfile?.userName
                  ? `Welcome, ${installProfile.userName} — your ${installProfile.edition} vault is ready`
                  : 'Your personal vault is clean and ready'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Create your first prompt, terminal command, or reusable snippet — stored 100%
                offline on your PC.
              </p>
            </div>
          </div>

          {/* Quick-Create Action Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onCreateNewWithCategory('prompt')}
              className="group text-left p-4 rounded-xl bg-slate-50/90 dark:bg-win-darkPane hover:bg-white dark:hover:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder hover:border-amber-500/50 transition-all shadow-sm"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                New AI Prompt
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Reusable prompts with dynamic <code className="font-mono">{'{{variable}}'}</code>{' '}
                fill-in inputs.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onCreateNewWithCategory('command')}
              className="group text-left p-4 rounded-xl bg-slate-50/90 dark:bg-win-darkPane hover:bg-white dark:hover:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder hover:border-emerald-500/50 transition-all shadow-sm"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                <Terminal className="w-4 h-4" />
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                New Command
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                PowerShell, CMD, Bash, and Git workflows ready for one-tap copy.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onCreateNewWithCategory('snippet')}
              className="group text-left p-4 rounded-xl bg-slate-50/90 dark:bg-win-darkPane hover:bg-white dark:hover:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder hover:border-sky-500/50 transition-all shadow-sm"
            >
              <div className="w-8 h-8 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-3">
                <Code2 className="w-4 h-4" />
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                New Code Block
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Syntax-highlighted functions, SQL queries, and configs across 15 languages.
              </p>
            </button>
          </div>

          {/* Secondary Setup & Import Bar */}
          <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-win-darkPane/80 border border-win-lightBorder dark:border-win-darkBorder flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenImportModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON Backup
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Cloud className="w-3.5 h-3.5 text-sky-500" />
                Open Setup &amp; Cloud Sync
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <kbd className="px-1.5 py-0.5 font-mono text-[10px] rounded bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder">
                Ctrl+N
              </kbd>
              <span>New</span>
              <kbd className="px-1.5 py-0.5 font-mono text-[10px] rounded bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder">
                Ctrl+K
              </kbd>
              <span>Search</span>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const catMeta = CATEGORY_META[snippet.category];

  const triggerCopy = (
    text: string,
    mode: 'primary' | 'filled' | 'raw',
    toastLabel?: string
  ) => {
    onCopyText(snippet, text, toastLabel);
    setCopiedMode(mode);
    setTimeout(() => {
      setCopiedMode((prev) => (prev === mode ? null : prev));
    }, 1500);
  };

  return (
    <main className="flex-1 min-w-0 h-full flex flex-col bg-win-lightCard dark:bg-win-darkBg">
      {/* Top Detail Header */}
      <header className="px-6 pt-5 pb-4 border-b border-win-lightBorder dark:border-win-darkBorder bg-win-lightPane/50 dark:bg-win-darkPane/50">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${catMeta.badgeClass}`}
              >
                {catMeta.label}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {getLanguageLabel(snippet.language)}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Updated {formatRelativeTime(snippet.updatedAt)}
              </span>
            </div>

            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words">
              {snippet.title}
            </h2>

            {snippet.description && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {snippet.description}
              </p>
            )}
          </div>

          {/* Primary Action Toolbar */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="detail-copy-primary-btn"
              type="button"
              onClick={() =>
                triggerCopy(
                  detectedVariables.length > 0 && hasAnyFilledValue
                    ? filledContent
                    : snippet.content,
                  'primary',
                  detectedVariables.length > 0 && hasAnyFilledValue
                    ? 'Copied with filled variables!'
                    : 'Copied to clipboard!'
                )
              }
              title="Copy to clipboard (Ctrl+Shift+C)"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold shadow-sm transition-colors ${
                copiedMode === 'primary'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-win-accent hover:bg-win-accentHover text-white'
              }`}
            >
              {copiedMode === 'primary' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  {detectedVariables.length > 0 && hasAnyFilledValue ? 'Copy Filled' : 'Copy'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(snippet.id)}
              title={snippet.favorite ? 'Unfavorite' : 'Mark as Favorite'}
              className={`p-2 rounded-lg border transition-colors ${
                snippet.favorite
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-500 dark:text-amber-400'
                  : 'bg-white dark:bg-win-darkCard border-win-lightBorder dark:border-win-darkBorder text-slate-500 dark:text-slate-400 hover:text-amber-500'
              }`}
            >
              <Star className={`w-4 h-4 ${snippet.favorite ? 'fill-current' : ''}`} />
            </button>

            <button
              id="detail-edit-btn"
              type="button"
              onClick={() => onEdit(snippet)}
              title="Edit entry"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>

            <button
              type="button"
              onClick={() => onDuplicate(snippet)}
              title="Duplicate entry"
              className="p-2 rounded-lg bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Files className="w-4 h-4" />
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-1 bg-red-500/10 border border-red-500/30 rounded-lg px-2 py-1">
                <button
                  type="button"
                  onClick={() => onDelete(snippet.id)}
                  className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-1.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Delete entry"
                className="p-2 rounded-lg bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Tags Pills */}
        {snippet.tags.length > 0 && (
          <div className="mt-3 flex items-center gap-1.5 flex-wrap">
            {snippet.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectTag(tag)}
                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200/70 dark:bg-win-darkCard hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-300 text-slate-600 dark:text-slate-300 border border-transparent hover:border-sky-500/25 transition-colors"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Smart {{variable}} Quick Fill-In Bar */}
      {detectedVariables.length > 0 && (
        <section
          aria-label="Template Variables Fill-In"
          className="px-6 py-3.5 border-b border-win-lightBorder dark:border-win-darkBorder bg-sky-50/60 dark:bg-slate-900/55"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
            <div className="flex items-center gap-2">
              <Braces className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Smart Variable Fill-In ({detectedVariables.length})
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Fill placeholders below for instant one-tap copy
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewFilled((p) => !p)}
                className="px-2 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
              >
                {previewFilled ? 'Showing Filled Preview' : 'Showing Raw Template'}
              </button>

              {hasAnyFilledValue && (
                <button
                  type="button"
                  onClick={() => setVariableValues({})}
                  title="Reset variable inputs"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear
                </button>
              )}

              <button
                type="button"
                onClick={() => triggerCopy(filledContent, 'filled', 'Copied filled output!')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  copiedMode === 'filled'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-win-accent hover:bg-win-accentHover text-white'
                }`}
              >
                {copiedMode === 'filled' ? (
                  <>
                    <Check className="w-3 h-3" />
                    Copied Filled!
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy Filled
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => triggerCopy(snippet.content, 'raw', 'Copied raw template!')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  copiedMode === 'raw'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-win-darkCard border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {copiedMode === 'raw' ? 'Copied Raw!' : 'Copy Raw'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {detectedVariables.map((varName) => (
              <label key={varName} className="flex flex-col gap-1">
                <span className="text-[11px] font-mono font-medium text-sky-700 dark:text-sky-300">
                  {`{{${varName}}}`}
                </span>
                <input
                  type="text"
                  value={variableValues[varName] ?? ''}
                  onChange={(e) =>
                    setVariableValues((prev) => ({
                      ...prev,
                      [varName]: e.target.value,
                    }))
                  }
                  placeholder={`Enter ${varName}...`}
                  className="px-2.5 py-1.5 rounded-md text-xs bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35 focus:border-sky-500"
                />
              </label>
            ))}
          </div>
        </section>
      )}

      {/* Syntax Highlighted Code / Prompt Viewer with Line Numbers */}
      <div className="flex-1 overflow-auto bg-slate-50/60 dark:bg-[#12151A]">
        <div className="min-w-full inline-block py-4 px-2 font-mono text-[13px] leading-6">
          <table className="w-full border-collapse">
            <tbody>
              {highlightedLines.map((lineHtml, idx) => (
                <tr
                  key={idx}
                  className="hover:bg-slate-200/40 dark:hover:bg-slate-800/35 transition-colors"
                >
                  <td
                    aria-hidden="true"
                    className="w-12 px-3 text-right select-none text-[11px] text-slate-400 dark:text-slate-600 align-top tabular-nums"
                  >
                    {idx + 1}
                  </td>
                  <td className="pr-6 pl-2 align-top whitespace-pre-wrap break-words hljs-code selectable-text">
                    {lineHtml ? (
                      <span dangerouslySetInnerHTML={{ __html: lineHtml }} />
                    ) : (
                      '\u00A0'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Metadata Footer */}
      <footer className="px-6 py-2 border-t border-win-lightBorder dark:border-win-darkBorder bg-win-lightPane dark:bg-win-darkPane flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span>{metrics.lines} lines</span>
          <span>{metrics.words} words</span>
          <span>{metrics.chars.toLocaleString()} chars</span>
        </div>
        <div className="flex items-center gap-4">
          <span>
            Copied <strong className="font-semibold text-slate-700 dark:text-slate-200">{snippet.usageCount}</strong>{' '}
            {snippet.usageCount === 1 ? 'time' : 'times'}
          </span>
          <span className="hidden sm:inline font-mono text-[10px] text-slate-400 dark:text-slate-500">
            Ctrl+Shift+C to Copy
          </span>
        </div>
      </footer>
    </main>
  );
};

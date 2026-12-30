import { Braces, Save, Star, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { SnippetCategory, SnippetItem, SnippetLanguage } from '../types/shared';
import {
  getDefaultLanguageForCategory,
  LANGUAGE_OPTIONS,
} from '../utils/languages';
import { extractTemplateVariables, getTextMetrics } from '../utils/variables';

export interface SnippetDraft {
  id?: string;
  title: string;
  description: string;
  content: string;
  category: SnippetCategory;
  language: SnippetLanguage;
  tags: string[];
  favorite: boolean;
}

interface EditorPaneProps {
  initialItem: SnippetItem | null;
  existingTags: string[];
  defaultCategory?: SnippetCategory;
  onSave: (draft: SnippetDraft) => void;
  onCancel: () => void;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  initialItem,
  existingTags,
  defaultCategory = 'prompt',
  onSave,
  onCancel,
}) => {
  const [title, setTitle] = useState(initialItem?.title ?? '');
  const [category, setCategory] = useState<SnippetCategory>(
    initialItem?.category ?? defaultCategory
  );
  const [language, setLanguage] = useState<SnippetLanguage>(
    initialItem?.language ?? getDefaultLanguageForCategory(initialItem?.category ?? defaultCategory)
  );
  const [languageManuallyChanged, setLanguageManuallyChanged] = useState(Boolean(initialItem));
  const [description, setDescription] = useState(initialItem?.description ?? '');
  const [content, setContent] = useState(initialItem?.content ?? '');
  const [tags, setTags] = useState<string[]>(initialItem?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [favorite, setFavorite] = useState(initialItem?.favorite ?? false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(initialItem?.title ?? '');
    const cat = initialItem?.category ?? defaultCategory;
    setCategory(cat);
    setLanguage(initialItem?.language ?? getDefaultLanguageForCategory(cat));
    setLanguageManuallyChanged(Boolean(initialItem));
    setDescription(initialItem?.description ?? '');
    setContent(initialItem?.content ?? '');
    setTags(initialItem?.tags ?? []);
    setTagInput('');
    setFavorite(initialItem?.favorite ?? false);
    setValidationError(null);
  }, [initialItem, defaultCategory]);

  const detectedVars = useMemo(() => extractTemplateVariables(content), [content]);
  const metrics = useMemo(() => getTextMetrics(content), [content]);

  const suggestedTags = useMemo(() => {
    const q = tagInput.trim().toLowerCase();
    return existingTags
      .filter((t) => !tags.includes(t) && (!q || t.includes(q)))
      .slice(0, 8);
  }, [existingTags, tags, tagInput]);

  const addTag = (raw: string) => {
    const cleaned = raw.trim().toLowerCase().replace(/^#+/, '').slice(0, 50);
    if (!cleaned) return;
    if (!tags.includes(cleaned) && tags.length < 25) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput('');
  };

  const removeTag = (target: string) => {
    setTags((prev) => prev.filter((t) => t !== target));
  };

  const handleCategoryChange = (nextCat: SnippetCategory) => {
    setCategory(nextCat);
    if (!languageManuallyChanged) {
      setLanguage(getDefaultLanguageForCategory(nextCat));
    }
  };

  const submitDraft = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError('Please enter a title for this entry.');
      return;
    }
    if (!content.trim()) {
      setValidationError('Content cannot be empty.');
      return;
    }

    const finalTags = [...tags];
    if (tagInput.trim()) {
      const pending = tagInput.trim().toLowerCase().replace(/^#+/, '').slice(0, 50);
      if (pending && !finalTags.includes(pending) && finalTags.length < 25) {
        finalTags.push(pending);
      }
    }

    onSave({
      id: initialItem?.id,
      title: trimmedTitle,
      description: description.trim(),
      content,
      category,
      language,
      tags: finalTags,
      favorite,
    });
  };

  // Handle Ctrl+S while inside EditorPane
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        submitDraft();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${content.slice(0, start)}  ${content.slice(end)}`;
      setContent(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  return (
    <main className="flex-1 min-w-0 h-full flex flex-col bg-win-lightCard dark:bg-win-darkBg">
      {/* Editor Header */}
      <header className="px-6 py-4 border-b border-win-lightBorder dark:border-win-darkBorder bg-win-lightPane/60 dark:bg-win-darkPane/60 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {initialItem ? 'Edit Entry' : 'New Entry'}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Use <code className="font-mono">{'{{variable_name}}'}</code> anywhere in content to create
            interactive fill-in fields.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFavorite((f) => !f)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              favorite
                ? 'bg-amber-500/12 border-amber-500/35 text-amber-600 dark:text-amber-400'
                : 'bg-white dark:bg-win-darkCard border-win-lightBorder dark:border-win-darkBorder text-slate-600 dark:text-slate-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${favorite ? 'fill-current' : ''}`} />
            Favorite
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            Cancel (Esc)
          </button>

          <button
            id="editor-save-btn"
            type="button"
            onClick={submitDraft}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-win-accent hover:bg-win-accentHover text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            Save (Ctrl+S)
          </button>
        </div>
      </header>

      {/* Form Body */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 flex flex-col">
        {validationError && (
          <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-700 dark:text-red-300">
            {validationError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="md:col-span-2 flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Title <span className="text-red-500">*</span>
            </span>
            <input
              id="editor-title-input"
              type="text"
              autoFocus
              maxLength={200}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., Senior Code Reviewer Prompt or Find Port Process"
              className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Category</span>
            <select
              id="editor-category-select"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as SnippetCategory)}
              className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
            >
              <option value="prompt">AI Prompt</option>
              <option value="command">Terminal Command</option>
              <option value="snippet">Code Snippet</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Syntax Language
            </span>
            <select
              id="editor-language-select"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value as SnippetLanguage);
                setLanguageManuallyChanged(true);
              }}
              className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Short Description (optional)
          </span>
          <input
            type="text"
            maxLength={1000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief note explaining when or how to use this..."
            className="px-3 py-2 rounded-lg text-xs bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
          />
        </label>

        {/* Tags Editor */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Tags</span>
          <div className="flex items-center flex-wrap gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder focus-within:ring-2 focus-within:ring-sky-500/40 focus-within:border-sky-500">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-sky-500/12 text-sky-700 dark:text-sky-300"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="hover:text-red-500"
                  aria-label={`Remove tag ${tag}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addTag(tagInput);
                } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
                  removeTag(tags[tags.length - 1]);
                }
              }}
              placeholder={tags.length === 0 ? 'Type a tag and press Enter (e.g. git, ai, sql)...' : 'Add tag...'}
              className="flex-1 min-w-[140px] py-0.5 text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>

          {suggestedTags.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] text-slate-400 mr-1">Quick add:</span>
              {suggestedTags.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => addTag(suggestion)}
                  className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
                >
                  +{suggestion}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Monospace Content Area */}
        <div className="flex-1 min-h-[260px] flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Content <span className="text-red-500">*</span>
            </span>
            {detectedVars.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 font-medium">
                <Braces className="w-3.5 h-3.5" />
                Detected variables:{' '}
                {detectedVars.map((v) => `{{${v}}}`).join(', ')}
              </span>
            )}
          </div>
          <textarea
            id="editor-content-textarea"
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (validationError) setValidationError(null);
            }}
            onKeyDown={handleTextareaKeyDown}
            spellCheck={false}
            placeholder="Paste or write your AI prompt, terminal command, or reusable code block here..."
            className="flex-1 w-full p-3.5 rounded-lg font-mono text-[13px] leading-6 bg-slate-50 dark:bg-[#12151A] border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 resize-none"
          />
        </div>
      </div>

      {/* Editor Footer */}
      <footer className="px-6 py-2 border-t border-win-lightBorder dark:border-win-darkBorder bg-win-lightPane dark:bg-win-darkPane flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span>{metrics.lines} lines</span>
          <span>{metrics.words} words</span>
          <span>{metrics.chars.toLocaleString()} chars</span>
        </div>
        <span>Tab inserts 2 spaces • Ctrl+S to Save • Esc to Cancel</span>
      </footer>
    </main>
  );
};

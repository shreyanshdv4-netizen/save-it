import { Check, Copy, Hash, Search, Star, X } from 'lucide-react';
import React, { useState } from 'react';
import type { SnippetItem, SnippetLanguage } from '../types/shared';
import { CATEGORY_META, getLanguageLabel, LANGUAGE_OPTIONS } from '../utils/languages';
import type { SortOption } from '../utils/search';
import { formatRelativeTime } from '../utils/variables';

interface SnippetListPaneProps {
  items: SnippetItem[];
  selectedId: string | null;
  searchQuery: string;
  languageFilter: SnippetLanguage | 'all';
  sortBy: SortOption;
  selectedTag: string | null;
  searchInputRef: React.RefObject<HTMLInputElement>;
  onSearchChange: (q: string) => void;
  onLanguageFilterChange: (lang: SnippetLanguage | 'all') => void;
  onSortChange: (sort: SortOption) => void;
  onClearTag: () => void;
  onSelectSnippet: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onQuickCopy: (item: SnippetItem) => void;
}

export const SnippetListPane: React.FC<SnippetListPaneProps> = ({
  items,
  selectedId,
  searchQuery,
  languageFilter,
  sortBy,
  selectedTag,
  searchInputRef,
  onSearchChange,
  onLanguageFilterChange,
  onSortChange,
  onClearTag,
  onSelectSnippet,
  onToggleFavorite,
  onQuickCopy,
}) => {
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  const handleCardCopy = (e: React.MouseEvent, item: SnippetItem) => {
    e.stopPropagation();
    onQuickCopy(item);
    setCopiedCardId(item.id);
    setTimeout(() => {
      setCopiedCardId((prev) => (prev === item.id ? null : prev));
    }, 1400);
  };

  return (
    <section
      aria-label="Library Entries"
      className="w-80 lg:w-[350px] shrink-0 h-full flex flex-col bg-win-lightBg dark:bg-win-darkBg border-r border-win-lightBorder dark:border-win-darkBorder"
    >
      {/* Search & Filter Controls Header */}
      <div className="p-3 space-y-2 border-b border-win-lightBorder dark:border-win-darkBorder bg-win-lightPane/60 dark:bg-win-darkPane/60">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            id="list-search-input"
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search prompts, commands, tags..."
            className="w-full pl-8 pr-16 py-1.5 rounded-lg text-xs bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              title="Clear search (Esc)"
              className="absolute right-2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="absolute right-2.5 px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 pointer-events-none">
              Ctrl+K
            </kbd>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <select
            id="list-language-filter"
            aria-label="Filter by language"
            value={languageFilter}
            onChange={(e) => onLanguageFilterChange(e.target.value as SnippetLanguage | 'all')}
            className="flex-1 min-w-0 px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="all">All Languages</option>
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            id="list-sort-select"
            aria-label="Sort entries"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            className="flex-1 min-w-0 px-2 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-win-darkCard border border-win-lightBorder dark:border-win-darkBorder text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option value="recent">Recently Updated</option>
            <option value="most-used">Most Used</option>
            <option value="alphabetical">Alphabetical</option>
          </select>
        </div>

        {selectedTag && (
          <div className="flex items-center justify-between px-2 py-1 rounded-md bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-700 dark:text-sky-300">
            <span className="flex items-center gap-1 font-medium truncate">
              <Hash className="w-3 h-3 shrink-0" />
              Filtered by #{selectedTag}
            </span>
            <button
              type="button"
              onClick={onClearTag}
              className="p-0.5 rounded hover:bg-sky-500/20"
              aria-label="Clear tag filter"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Results Count Subbar */}
      <div className="px-3.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-b border-win-lightBorder/70 dark:border-win-darkBorder/70 flex items-center justify-between">
        <span>
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
        {searchQuery && <span className="truncate max-w-[170px]">Query: &ldquo;{searchQuery}&rdquo;</span>}
      </div>

      {/* Scrollable Snippet Cards */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {items.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              No matching entries found
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              Try clearing your search or filters, or press Ctrl+N to create a new entry.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const selected = item.id === selectedId;
            const catMeta = CATEGORY_META[item.category];
            const isCopied = copiedCardId === item.id;

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSnippet(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSnippet(item.id);
                  }
                }}
                className={`group relative rounded-lg p-2.5 cursor-pointer border transition-all ${
                  selected
                    ? 'bg-white dark:bg-win-darkCard border-sky-500/60 dark:border-sky-400/50 shadow-sm ring-1 ring-sky-500/20'
                    : 'bg-white/75 dark:bg-win-darkCard/65 border-win-lightBorder dark:border-win-darkBorder hover:bg-white dark:hover:bg-win-darkCard hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {/* Card Header Row */}
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-1 flex-1">
                    {item.title}
                  </h2>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      title={item.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
                      className={`p-1 rounded transition-colors ${
                        item.favorite
                          ? 'text-amber-500 dark:text-amber-400'
                          : 'text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${item.favorite ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleCardCopy(e, item)}
                      title="One-tap copy content"
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                        isCopied
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-win-accent hover:border-win-accent hover:text-white'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-2.5 h-2.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-2.5 h-2.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Optional Description / Content Preview */}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {item.description || item.content.replace(/\s+/g, ' ').slice(0, 100)}
                </p>

                {/* Category Badge + Language Pill + Timestamp */}
                <div className="mt-2 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${catMeta.badgeClass}`}
                    >
                      {catMeta.label}
                    </span>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300">
                      {getLanguageLabel(item.language)}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                    {formatRelativeTime(item.updatedAt)}
                  </span>
                </div>

                {/* Tags Row */}
                {item.tags.length > 0 && (
                  <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                    {item.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100/90 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400"
                      >
                        #{tag}
                      </span>
                    ))}
                    {item.tags.length > 4 && (
                      <span className="text-[10px] text-slate-400">+{item.tags.length - 4}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

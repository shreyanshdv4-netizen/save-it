import Fuse from 'fuse.js';
import type { SnippetCategory, SnippetItem, SnippetLanguage } from '../types/shared';
import { CATEGORY_META, getLanguageLabel } from './languages';

export type SidebarFilter =
  | { kind: 'all' }
  | { kind: 'favorites' }
  | { kind: 'category'; category: SnippetCategory };

export type SortOption = 'recent' | 'most-used' | 'alphabetical';

interface IndexedSnippet {
  item: SnippetItem;
  categoryLabel: string;
  languageLabel: string;
  tagsJoined: string;
}

export function filterAndSortSnippets(params: {
  snippets: SnippetItem[];
  sidebarFilter: SidebarFilter;
  selectedTag: string | null;
  languageFilter: SnippetLanguage | 'all';
  searchQuery: string;
  sortBy: SortOption;
}): SnippetItem[] {
  const { snippets, sidebarFilter, selectedTag, languageFilter, searchQuery, sortBy } = params;

  // 1. Apply category / favorite / tag / language filters
  const subset = snippets.filter((item) => {
    if (sidebarFilter.kind === 'favorites' && !item.favorite) return false;
    if (sidebarFilter.kind === 'category' && item.category !== sidebarFilter.category) return false;
    if (selectedTag && !item.tags.includes(selectedTag)) return false;
    if (languageFilter !== 'all' && item.language !== languageFilter) return false;
    return true;
  });

  const trimmedQuery = searchQuery.trim();
  if (!trimmedQuery) {
    return sortSnippets(subset, sortBy);
  }

  // 2. Hybrid Exact Substring + Weighted Fuse.js Fuzzy Search
  const lowerQuery = trimmedQuery.toLowerCase();
  const indexed: IndexedSnippet[] = subset.map((item) => ({
    item,
    categoryLabel: CATEGORY_META[item.category].label,
    languageLabel: getLanguageLabel(item.language),
    tagsJoined: item.tags.join(' '),
  }));

  const fuse = new Fuse(indexed, {
    includeScore: true,
    ignoreLocation: true,
    threshold: 0.34,
    keys: [
      { name: 'item.title', weight: 0.36 },
      { name: 'item.tags', weight: 0.22 },
      { name: 'item.description', weight: 0.16 },
      { name: 'item.content', weight: 0.16 },
      { name: 'languageLabel', weight: 0.05 },
      { name: 'categoryLabel', weight: 0.05 },
    ],
  });

  const fuseScores = new Map<string, number>();
  for (const res of fuse.search(trimmedQuery)) {
    fuseScores.set(res.item.item.id, res.score ?? 0.5);
  }

  const matched: Array<{ item: SnippetItem; rank: number }> = [];
  for (const entry of indexed) {
    const { item, categoryLabel, languageLabel, tagsJoined } = entry;
    const titleExact = item.title.toLowerCase().includes(lowerQuery);
    const tagExact = tagsJoined.toLowerCase().includes(lowerQuery);
    const descExact = item.description.toLowerCase().includes(lowerQuery);
    const contentExact = item.content.toLowerCase().includes(lowerQuery);
    const metaExact =
      languageLabel.toLowerCase().includes(lowerQuery) ||
      item.language.toLowerCase().includes(lowerQuery) ||
      categoryLabel.toLowerCase().includes(lowerQuery) ||
      item.category.toLowerCase().includes(lowerQuery);

    const fuseScore = fuseScores.get(item.id);
    const isExact = titleExact || tagExact || descExact || contentExact || metaExact;

    if (!isExact && fuseScore === undefined) {
      continue;
    }

    let rank = fuseScore ?? 0.45;
    if (titleExact) rank -= 0.6;
    if (tagExact) rank -= 0.4;
    if (descExact) rank -= 0.25;
    if (contentExact) rank -= 0.2;
    if (metaExact) rank -= 0.15;

    matched.push({ item, rank });
  }

  matched.sort((a, b) => {
    if (Math.abs(a.rank - b.rank) > 0.04) {
      return a.rank - b.rank;
    }
    return compareBySortOption(a.item, b.item, sortBy);
  });

  return matched.map((m) => m.item);
}

function compareBySortOption(a: SnippetItem, b: SnippetItem, sortBy: SortOption): number {
  switch (sortBy) {
    case 'most-used':
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return b.updatedAt - a.updatedAt;
    case 'alphabetical':
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    case 'recent':
    default:
      return b.updatedAt - a.updatedAt;
  }
}

export function sortSnippets(items: SnippetItem[], sortBy: SortOption): SnippetItem[] {
  return [...items].sort((a, b) => compareBySortOption(a, b, sortBy));
}

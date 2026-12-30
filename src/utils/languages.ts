import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import dos from 'highlight.js/lib/languages/dos';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import plaintext from 'highlight.js/lib/languages/plaintext';
import powershell from 'highlight.js/lib/languages/powershell';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import type { SnippetCategory, SnippetLanguage } from '../types/shared';

// Register all 15 supported languages offline
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('powershell', powershell);
hljs.registerLanguage('dos', dos);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('json', json);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('csharp', csharp);
hljs.registerLanguage('java', java);
hljs.registerLanguage('go', go);
hljs.registerLanguage('plaintext', plaintext);

export interface LanguageOption {
  value: SnippetLanguage;
  label: string;
  hljsKey: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { value: 'markdown', label: 'Markdown', hljsKey: 'markdown' },
  { value: 'bash', label: 'Bash', hljsKey: 'bash' },
  { value: 'powershell', label: 'PowerShell', hljsKey: 'powershell' },
  { value: 'cmd', label: 'CMD', hljsKey: 'dos' },
  { value: 'javascript', label: 'JavaScript', hljsKey: 'javascript' },
  { value: 'typescript', label: 'TypeScript', hljsKey: 'typescript' },
  { value: 'python', label: 'Python', hljsKey: 'python' },
  { value: 'sql', label: 'SQL', hljsKey: 'sql' },
  { value: 'json', label: 'JSON', hljsKey: 'json' },
  { value: 'html', label: 'HTML', hljsKey: 'xml' },
  { value: 'css', label: 'CSS', hljsKey: 'css' },
  { value: 'csharp', label: 'C#', hljsKey: 'csharp' },
  { value: 'java', label: 'Java', hljsKey: 'java' },
  { value: 'go', label: 'Go', hljsKey: 'go' },
  { value: 'plaintext', label: 'Plain Text', hljsKey: 'plaintext' },
];

const LANGUAGE_MAP = new Map<SnippetLanguage, LanguageOption>(
  LANGUAGE_OPTIONS.map((opt) => [opt.value, opt])
);

export function getLanguageLabel(lang: SnippetLanguage): string {
  return LANGUAGE_MAP.get(lang)?.label ?? 'Plain Text';
}

export function getDefaultLanguageForCategory(category: SnippetCategory): SnippetLanguage {
  switch (category) {
    case 'prompt':
      return 'markdown';
    case 'command':
      return 'powershell';
    case 'snippet':
    default:
      return 'typescript';
  }
}

export const CATEGORY_META: Record<
  SnippetCategory,
  { label: string; pluralLabel: string; badgeClass: string }
> = {
  prompt: {
    label: 'AI Prompt',
    pluralLabel: 'AI Prompts',
    badgeClass:
      'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300 border-amber-500/25',
  },
  command: {
    label: 'Command',
    pluralLabel: 'Terminal Commands',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 border-emerald-500/25',
  },
  snippet: {
    label: 'Code',
    pluralLabel: 'Code Snippets',
    badgeClass:
      'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300 border-sky-500/25',
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Highlights code fully offline using highlight.js and splits multi-line spans
 * cleanly so each visual line can render alongside an aligned line number.
 */
export function highlightCodeLines(code: string, language: SnippetLanguage): string[] {
  const normalized = code.replace(/\r\n/g, '\n');
  const hljsKey = LANGUAGE_MAP.get(language)?.hljsKey ?? 'plaintext';

  let html: string;
  try {
    html = hljs.highlight(normalized, {
      language: hljsKey,
      ignoreIllegals: true,
    }).value;
  } catch {
    html = escapeHtml(normalized);
  }

  // Track open <span ...> tags across newline splits so each line is valid self-contained HTML
  const rawLines = html.split('\n');
  const openStack: string[] = [];
  const tagRegex = /<\/?span[^>]*>/g;

  return rawLines.map((line) => {
    const prefix = openStack.join('');
    let match: RegExpExecArray | null;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(line)) !== null) {
      const token = match[0];
      if (token.startsWith('</')) {
        openStack.pop();
      } else {
        openStack.push(token);
      }
    }
    const suffix = '</span>'.repeat(openStack.length);
    return `${prefix}${line}${suffix}`;
  });
}

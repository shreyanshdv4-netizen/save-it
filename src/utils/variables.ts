const VARIABLE_REGEX = /\{\{\s*([a-zA-Z0-9_.-][a-zA-Z0-9_.\s-]{0,48}?)\s*\}\}/g;

/**
 * Extracts unique {{variable}} placeholders in order of first appearance.
 */
export function extractTemplateVariables(content: string): string[] {
  const seen = new Set<string>();
  const vars: string[] = [];
  let match: RegExpExecArray | null;
  VARIABLE_REGEX.lastIndex = 0;

  while ((match = VARIABLE_REGEX.exec(content)) !== null) {
    const name = match[1].trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      vars.push(name);
    }
  }
  return vars;
}

/**
 * Replaces {{variable}} placeholders with user-supplied values.
 * If a placeholder value is empty and `keepEmptyPlaceholders` is true, keeps `{{variable}}` intact.
 */
export function interpolateTemplate(
  content: string,
  values: Record<string, string>,
  keepEmptyPlaceholders = true
): string {
  return content.replace(VARIABLE_REGEX, (fullMatch, rawName: string) => {
    const key = rawName.trim();
    const val = values[key];
    if (typeof val === 'string' && val.length > 0) {
      return val;
    }
    return keepEmptyPlaceholders ? fullMatch : '';
  });
}

export function getTextMetrics(content: string): {
  lines: number;
  words: number;
  chars: number;
} {
  if (!content) {
    return { lines: 1, words: 0, chars: 0 };
  }
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n').length;
  const trimmed = normalized.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return {
    lines,
    words,
    chars: normalized.length,
  };
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestampMs).toLocaleDateString();
}

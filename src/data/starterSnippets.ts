import type { SnippetItem } from '../types/shared';

export function createStarterSnippets(now = Date.now()): SnippetItem[] {
  return [
    {
      id: 'starter-prompt-code-review',
      title: 'Senior Code Reviewer & Refactoring Architect',
      description:
        'Deep architectural review prompt with inline variables for language, focus area, and code under review.',
      category: 'prompt',
      language: 'markdown',
      tags: ['ai', 'code-review', 'architecture', 'refactoring'],
      favorite: true,
      usageCount: 12,
      createdAt: now - 600_000,
      updatedAt: now - 60_000,
      content: `Act as a Staff Software Engineer conducting a production readiness review on the following **{{language}}** code, paying special attention to **{{focus_area}}**.

Please structure your response into:
1. **Critical Bugs & Edge Cases**: Concurrency hazards, null/boundary failures, resource leaks, or security flaws.
2. **Design & Maintainability**: Specific simplifications that improve readability and type safety without over-engineering.
3. **Refactored Implementation**: Drop-in production-ready replacement code with concise comments explaining non-obvious decisions.

\`\`\`{{language}}
{{code_block}}
\`\`\``,
    },
    {
      id: 'starter-prompt-pr-summary',
      title: 'Structured PR Summary & Release Notes Generator',
      description:
        'Turns raw commit bullets or diffs into a crisp pull request summary, test plan, and rollback checklist.',
      category: 'prompt',
      language: 'markdown',
      tags: ['ai', 'git', 'pull-request', 'documentation'],
      favorite: false,
      usageCount: 7,
      createdAt: now - 500_000,
      updatedAt: now - 120_000,
      content: `Write a concise, high-signal Pull Request description for ticket **{{ticket_id}}** aimed at **{{target_audience}}**.

### Context & Raw Changes
{{change_summary}}

### Output Format
- **What & Why**: 2-3 sentences explaining the problem and architectural approach.
- **Key Changes**: Bulleted breakdown grouped by subsystem.
- **Verification & Test Plan**: Concrete steps and edge cases verified.
- **Risk & Rollback**: Migration notes, feature flags, or safe revert plan.`,
    },
    {
      id: 'starter-cmd-powershell-port',
      title: 'Inspect & Terminate Process Holding Local TCP Port',
      description:
        'PowerShell command to identify the process bound to a specific port on Windows and optionally stop it.',
      category: 'command',
      language: 'powershell',
      tags: ['powershell', 'windows', 'networking', 'ports'],
      favorite: true,
      usageCount: 19,
      createdAt: now - 450_000,
      updatedAt: now - 30_000,
      content: `$port = {{port}}
$conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($null -eq $conn) {
  Write-Host "Port $port is free." -ForegroundColor Green
} else {
  $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
  Write-Host "Port $port is used by $($proc.ProcessName) (PID: $($conn.OwningProcess))" -ForegroundColor Yellow
  Stop-Process -Id $conn.OwningProcess -Force -Confirm
}`,
    },
    {
      id: 'starter-cmd-git-prune-merged',
      title: 'Clean Up Local Git Branches Merged Into Main',
      description:
        'Fetches pruned remotes and deletes local branches already merged into your primary branch.',
      category: 'command',
      language: 'bash',
      tags: ['git', 'terminal', 'cleanup', 'workflow'],
      favorite: false,
      usageCount: 9,
      createdAt: now - 400_000,
      updatedAt: now - 180_000,
      content: `git fetch --all --prune && \\
git switch {{base_branch}} && \\
git pull --ff-only && \\
git branch --merged {{base_branch}} | grep -vE '^(\\*|\\+|\\s*(main|master|develop|{{base_branch}})$)' | xargs -r git branch -d`,
    },
    {
      id: 'starter-code-ts-retry',
      title: 'Typed Exponential Backoff Retry with Jitter & AbortSignal',
      description:
        'Zero-dependency TypeScript async retry helper with configurable backoff, full jitter, and cancellation.',
      category: 'snippet',
      language: 'typescript',
      tags: ['typescript', 'async', 'resilience', 'fetch'],
      favorite: true,
      usageCount: 15,
      createdAt: now - 350_000,
      updatedAt: now - 45_000,
      content: `export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 4,
    baseDelayMs = 200,
    maxDelayMs = 5_000,
    signal,
    shouldRetry = () => true,
  } = options;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    signal?.throwIfAborted();
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
        throw error;
      }
      const cap = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitteredDelay = Math.round(Math.random() * cap);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, jitteredDelay);
        signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            reject(signal.reason);
          },
          { once: true }
        );
      });
    }
  }

  throw lastError;
}`,
    },
    {
      id: 'starter-code-sql-keyset-cte',
      title: 'Filtered CTE Query with Window Count & Pagination',
      description:
        'Reusable SQL pattern returning both total matching row count and a paginated slice in a single round-trip.',
      category: 'snippet',
      language: 'sql',
      tags: ['sql', 'postgres', 'pagination', 'query'],
      favorite: false,
      usageCount: 6,
      createdAt: now - 300_000,
      updatedAt: now - 240_000,
      content: `WITH filtered_items AS (
  SELECT
    s.id,
    s.title,
    s.category,
    s.language,
    s.usage_count,
    s.updated_at
  FROM snippets AS s
  WHERE s.owner_id = :owner_id
    AND (:category IS NULL OR s.category = :category)
    AND (
      :search_query IS NULL
      OR s.title ILIKE '%' || :search_query || '%'
      OR s.content ILIKE '%' || :search_query || '%'
    )
)
SELECT
  f.*,
  COUNT(*) OVER () AS total_count
FROM filtered_items AS f
ORDER BY f.updated_at DESC
LIMIT :page_size
OFFSET :page_offset;`,
    },
  ];
}

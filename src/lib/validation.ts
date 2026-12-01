// Validation constants synced verbatim with firebase-blueprint.json

export const VALIDATION_LIMITS = {
  FULL_NAME_MIN: 2,
  FULL_NAME_MAX: 80,
  USERNAME_MIN: 3,
  USERNAME_MAX: 30,
  USERNAME_PATTERN: /^[a-zA-Z0-9_]+$/,
  USERNAME_LOWER_PATTERN: /^[a-z0-9_]+$/,
  BIO_MAX: 280,
  COUNTRY_MAX: 64,
  STATE_MAX: 80,
  DISTRICT_MAX: 80,
  CITY_MAX: 80,
  LANGUAGE_MAX: 40,
  MESSAGE_TEXT_MAX: 2000,
  REPORT_DETAILS_MIN: 5,
  REPORT_DETAILS_MAX: 1000,
  ANNOUNCEMENT_MAX: 500,
  MAX_FILE_SIZE_BYTES: 25 * 1024 * 1024, // 25 MB
  MIN_AGE: 13,
  CALLING_MIN_AGE: 18,
} as const;

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function normalizeUsername(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, VALIDATION_LIMITS.USERNAME_MAX);
}

export function isValidSafeUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  if (url.startsWith('/api/media/') && !url.includes('..') && !url.includes('\\')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// Simple client-side rate limiter to prevent spam bursts
const actionTimestamps: Record<string, number[]> = {};

export function checkRateLimit(bucket: string, maxCount: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (actionTimestamps[bucket] || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxCount) {
    actionTimestamps[bucket] = list;
    return false;
  }
  list.push(now);
  actionTimestamps[bucket] = list;
  return true;
}

export function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function formatTimeAgo(date: Date | undefined | null): string {
  if (!date) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

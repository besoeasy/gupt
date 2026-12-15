/**
 * Compact "how long ago" label for meta lines.
 *
 * Deliberately local-only and dependency-free: callers pass the timestamp and
 * an optional `now` so the same function stays testable without a clock.
 */
export function relativeTime(ts, now = Date.now()) {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0) return "";

  const diffSec = Math.max(0, Math.floor((Number(now) - value) / 1000));
  if (diffSec < 45) return "just now";

  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;

  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

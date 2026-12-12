import { RETENTION_DAYS, STREAM_EXPIRY_SECONDS } from "../config/retention.js";

// A post's lifetime is the author's choice; unset means the retention default.
// The ceiling is that same default: feed fetches only look back one retention
// window, so a longer TTL would expire unread anyway.
export const FEED_EXPIRY_DEFAULT_SECONDS = STREAM_EXPIRY_SECONDS;
export const FEED_EXPIRY_MIN_SECONDS = 60;
export const FEED_EXPIRY_PRESETS = [
  { id: "1h", label: "1 hour", short: "1h", seconds: 60 * 60 },
  { id: "24h", label: "24 hours", short: "24h", seconds: 24 * 60 * 60 },
  { id: "7d", label: "7 days", short: "7d", seconds: 7 * 24 * 60 * 60 },
  { id: "30d", label: "30 days", short: "30d", seconds: 30 * 24 * 60 * 60 },
  {
    id: "default",
    label: `${RETENTION_DAYS} days`,
    short: `${RETENTION_DAYS}d`,
    seconds: FEED_EXPIRY_DEFAULT_SECONDS,
    isDefault: true,
  },
];

export function normalizeFeedExpirySeconds(value) {
  const seconds = Math.floor(Number(value) || 0);
  if (!Number.isFinite(seconds) || seconds <= 0) return FEED_EXPIRY_DEFAULT_SECONDS;
  return Math.min(FEED_EXPIRY_DEFAULT_SECONDS, Math.max(FEED_EXPIRY_MIN_SECONDS, seconds));
}

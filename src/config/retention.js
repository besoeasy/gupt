export const RETENTION_DAYS = 100;

export const STREAM_EXPIRY_SECONDS = RETENTION_DAYS * 24 * 60 * 60;
/**
 * Delete tombstones live twice the retention window (200 days). That is
 * comfortably longer than the 130-day support window in compat.js, so a
 * deleted item cannot resurrect from a lagging relay copy — without
 * keeping deletion markers on relays for a decade.
 */
export const STREAM_DELETE_EXPIRY_SECONDS = 2 * STREAM_EXPIRY_SECONDS;

export function readConfiguredRetentionDays() {
  return RETENTION_DAYS;
}

export function readConfiguredRetentionMs() {
  return RETENTION_DAYS * 24 * 60 * 60 * 1000;
}

export function getRetentionCutoffMs() {
  return Date.now() - readConfiguredRetentionMs();
}

export function getRetentionCutoffSec() {
  return Math.floor(getRetentionCutoffMs() / 1000);
}

export function getExpiryTimestampSec() {
  return Math.floor(Date.now() / 1000) + RETENTION_DAYS * 24 * 60 * 60;
}

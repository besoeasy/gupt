export const FUNDING_BANNER_DISMISS_KEY = "gupt_funding_banner_dismissed";
export const FUNDING_ESCALATE_DAY = 10;
export const FUNDING_LOW_PCT = 50;

/** Local calendar month key, e.g. "2026-12". */
export function currentMonthKey(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Derive Home's adaptive funding UI state from live/cached on-chain stats.
 *
 * - "unknown":    offline, uncached, or failed fetch — stay quiet, never escalate.
 * - "met":        verified >= 100% — collapse to a compact thank-you pill.
 * - "needs-help": verified < 50% on/after the 10th of the month, not dismissed
 *                 for this calendar month — show the slim banner above footer.
 * - "normal":     everything else — show the standard footer card.
 */
export function computeFundingState({ stats, nowMs = Date.now(), dismissedMonth = "" } = {}) {
  const monthKey = currentMonthKey(nowMs);
  const dayOfMonth = new Date(nowMs).getDate();
  const goalSat = Number(stats?.goalSat) || 0;
  const receivedSat = Math.max(0, Number(stats?.receivedSat) || 0);

  if (!stats || stats.verified !== true || goalSat <= 0) {
    return {
      mode: "unknown",
      pct: 0,
      rawPct: 0,
      receivedSat: 0,
      goalSat,
      remainingSat: goalSat,
      monthKey,
      dayOfMonth,
    };
  }

  const rawPct = (receivedSat / goalSat) * 100;
  const pct = Math.min(100, Math.max(0, rawPct));
  const remainingSat = Math.max(0, goalSat - receivedSat);

  let mode = "normal";
  if (rawPct >= 100) {
    mode = "met";
  } else if (
    rawPct < FUNDING_LOW_PCT &&
    dayOfMonth >= FUNDING_ESCALATE_DAY &&
    dismissedMonth !== monthKey
  ) {
    mode = "needs-help";
  }

  return {
    mode,
    pct,
    rawPct,
    receivedSat,
    goalSat,
    remainingSat,
    monthKey,
    dayOfMonth,
  };
}

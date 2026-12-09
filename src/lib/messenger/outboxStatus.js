import { listOutboxEntries } from "@/lib/idb";

// Snapshot of the durable outbox for rows loaded from cache. Without it a
// reload would call every own message "sent" even when the queue never got an
// ack. Refreshed once at boot and kept in step by the send/watch helpers.
export const outboxStatusById = new Map();

export function outboxMessageStatus(id) {
  const row = outboxStatusById.get(String(id || ""));
  if (!row) return "sent";
  if (Number(row.firstAckAt) > 0) return "sent";
  if (Number(row.failedAt) > 0 || Number(row.nextDue) >= Number.MAX_SAFE_INTEGER) {
    return "failed";
  }
  return "pending";
}

export function outboxMessageError(id) {
  return outboxStatusById.get(String(id || ""))?.lastSyncError || undefined;
}

export async function refreshOutboxStatusById() {
  try {
    const rows = await listOutboxEntries();
    outboxStatusById.clear();
    for (const row of rows) outboxStatusById.set(row.id, row);
  } catch {
    outboxStatusById.clear();
  }
}

export function rememberOutboxPending(id) {
  const key = String(id || "");
  if (!key) return;
  const existing = outboxStatusById.get(key) || {};
  outboxStatusById.set(key, {
    ...existing,
    id: key,
    attempts: Number(existing.attempts) || 0,
    nextDue: Number(existing.nextDue) || Date.now(),
    failedAt: 0,
    lastSyncError: existing.lastSyncError || null,
  });
}

export function rememberOutboxFailed(id, reason) {
  const key = String(id || "");
  if (!key) return;
  const existing = outboxStatusById.get(key) || {};
  outboxStatusById.set(key, {
    ...existing,
    id: key,
    failedAt: Date.now(),
    lastSyncError: String(reason || "No relay responded"),
  });
}

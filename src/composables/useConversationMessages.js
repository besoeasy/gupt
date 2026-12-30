import { computed, ref, watch, nextTick } from "vue";
import {
  withDateSeparators,
  collectMemberReadWatermarks,
  groupReadReceiptState,
} from "@/lib/chatListUtils";
import { isSettingEventRow } from "@/lib/chatTimer";
import { CALL_TRUST_THRESHOLD, countSentTrustMessages } from "@/lib/trustMessages";
import { countContactNudgeMessages } from "@/lib/contactLink";
import { groupsApi } from "@/lib/groups";
import { api } from "@/lib/api";
import { requestEngineSync } from "@/lib/engine";
import { messenger } from "@/stores/messenger";

// The conversation message pipeline: fold raw rows (reactions, edits, read
// receipts) into display rows with a per-id object cache so unchanged rows
// keep identity across recomputes, then window them for rendering and load
// older pages on demand. All inputs are refs/computeds from the owning view.
export function useConversationMessages({
  isGroup,
  targetId,
  rawDmMessages,
  rawGroupMessages,
  group,
  selfPubkey,
  peerPubkey,
  identity,
  initPromise,
  displayName,
  onError,
  captureScrollHeight,
  restoreScrollAfterPrepend,
}) {
  const loadingOlder = ref(false);
  const hasMoreOlder = ref(true);

  const _msgObjCache = new Map();
  function _sameReactions(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i].emoji !== b[i].emoji || a[i].count !== b[i].count) return false;
    }
    return true;
  }

  function _sameStringList(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function _cachedMsg(newData) {
    const prev = _msgObjCache.get(newData.id);
    if (
      prev &&
      prev.id === newData.id &&
      prev.type === newData.type &&
      prev.text === newData.text &&
      prev.expiresAt === newData.expiresAt &&
      prev.status === newData.status &&
      prev.readByPeer === newData.readByPeer &&
      prev.readByAll === newData.readByAll &&
      prev.editedAt === newData.editedAt &&
      prev.template === newData.template &&
      prev.ts === newData.ts &&
      prev.mine === newData.mine &&
      prev.sender === newData.sender &&
      prev.replyTo === newData.replyTo &&
      prev.replyExcerpt === newData.replyExcerpt &&
      prev.error === newData.error &&
      _sameReactions(prev.reactions, newData.reactions) &&
      _sameStringList(prev.readBy, newData.readBy) &&
      _sameStringList(prev.readByNames, newData.readByNames) &&
      _sameStringList(prev.unreadByNames, newData.unreadByNames) &&
      _sameStringList(prev.unknownByNames, newData.unknownByNames)
    ) {
      return prev;
    }
    _msgObjCache.set(newData.id, newData);
    return newData;
  }

  const messages = computed(() => {
    const rows = isGroup.value ? rawGroupMessages.value : rawDmMessages.value;
    const active = [];
    const reactMap = new Map();
    const editMap = new Map();
    const readSet = new Set();
    const memberReadTs = isGroup.value ? collectMemberReadWatermarks(rows, selfPubkey.value) : null;
    const groupMembers = group.value?.members || [];
    // Fallback only: every message is stamped with its own deadline when it is
    // sent, but a row cached before that stamp existed can still be repaired from
    // the timer that was in force when it was written.
    const timer = isGroup.value ? null : messenger.chatTimers[targetId.value];
    const timerFrom = Number(timer?.updatedAt || 0);
    const timerTtlMs = Number(timer?.ttlSec || 0) * 1000;

    for (const row of rows) {
      const kindNum = Number(row.kind ?? row.created_at_kind ?? 0);
      if (kindNum >= 20000 && kindNum <= 29999) continue;
      if (
        row.isEphemeral ||
        row.type === "signal" ||
        row.type === "ping" ||
        isSettingEventRow(row) ||
        row.type === "group-invite"
      )
        continue;
      if (Number(row.expiresAt || 0) > 0 && Number(row.expiresAt) <= Date.now()) continue;

      const emoji = row.type === "like" ? "❤️" : row.type === "react" ? row.emoji || "❤️" : null;
      if (emoji !== null) {
        if (row.replyTo) {
          if (!reactMap.has(row.replyTo)) reactMap.set(row.replyTo, new Map());
          const emojiMap = reactMap.get(row.replyTo);
          const senders = emojiMap.get(emoji) || [];
          if (!senders.includes(row.sender)) emojiMap.set(emoji, [...senders, row.sender]);
        }
      } else if (row.type === "read") {
        if (row.replyTo && !row.mine) readSet.add(row.replyTo);
      } else if (row.type === "edit" && row.replaces) {
        const prev = editMap.get(row.replaces);
        if (!prev || Number(row.ts) > Number(prev.editedAt)) {
          editMap.set(row.replaces, {
            text: row.text,
            editedAt: Number(row.ts),
            ...(row.template !== undefined ? { template: row.template } : {}),
          });
        }
      } else {
        active.push(row);
      }
    }

    let hasSeenRead = false;
    const mapped = [];

    for (let i = active.length - 1; i >= 0; i--) {
      const msg = active[i];
      const edit = editMap.get(msg.id);
      const emojiMap = reactMap.get(msg.id);
      const reactions = emojiMap
        ? [...emojiMap.entries()].map(([em, senders]) => ({ emoji: em, count: senders.length }))
        : undefined;

      if (!isGroup.value && msg.mine && readSet.has(msg.id)) {
        hasSeenRead = true;
      }

      const stampedExpiry = Number(msg.expiresAt || 0);
      const derivedExpiry =
        !stampedExpiry && timerTtlMs > 0 && Number(msg.ts || 0) >= timerFrom
          ? Number(msg.ts) + timerTtlMs
          : 0;

      const groupRead =
        isGroup.value && memberReadTs
          ? groupReadReceiptState(
              msg,
              memberReadTs,
              groupMembers,
              selfPubkey.value,
              displayName,
              true,
            )
          : null;

      mapped.push(
        _cachedMsg({
          ...msg,
          ...(derivedExpiry ? { expiresAt: derivedExpiry } : {}),
          ...(edit ? { text: edit.text, editedAt: edit.editedAt } : {}),
          ...(edit && edit.template !== undefined ? { template: edit.template } : {}),
          ...(reactions ? { reactions } : {}),
          ...(!isGroup.value && msg.mine && hasSeenRead ? { readByPeer: true } : {}),
          ...(groupRead || {}),
        }),
      );
    }

    mapped.reverse();
    return mapped;
  });

  const PAGE_SIZE = 25;
  const displayCount = ref(PAGE_SIZE);

  watch(targetId, () => {
    displayCount.value = PAGE_SIZE;
    hasMoreOlder.value = true;
  });

  const hasMoreLocalOlder = computed(() => messages.value.length > displayCount.value);

  const visibleMessages = computed(() => {
    if (messages.value.length <= displayCount.value) {
      return messages.value;
    }
    return messages.value.slice(-displayCount.value);
  });

  const visibleMessagesWithSeparators = computed(() => withDateSeparators(visibleMessages.value));
  const hasMoreToLoad = computed(() => hasMoreLocalOlder.value || hasMoreOlder.value);

  const messagesLoading = computed(() => {
    const id = targetId.value;
    if (!id) return false;
    if (isGroup.value) {
      return messenger.hydratingGroups.has(id) && rawGroupMessages.value.length === 0;
    }
    return messenger.hydratingRooms.has(id) && rawDmMessages.value.length === 0;
  });
  const oldestTs = computed(() =>
    Number(visibleMessages.value[0]?.ts || visibleMessages.value[0]?.created_at || 0),
  );

  const sentCount = computed(() =>
    !isGroup.value ? countSentTrustMessages(messages.value) : CALL_TRUST_THRESHOLD,
  );
  const isTrusted = computed(() => (!isGroup.value ? sentCount.value >= CALL_TRUST_THRESHOLD : true));
  const nudgeSentCount = computed(() =>
    !isGroup.value ? countContactNudgeMessages(messages.value) : 0,
  );

  async function loadOlderMessages() {
    if (loadingOlder.value) return;
    const prevScrollHeight = captureScrollHeight();

    if (hasMoreLocalOlder.value) {
      displayCount.value = Math.min(messages.value.length, displayCount.value + PAGE_SIZE);
      nextTick(() => restoreScrollAfterPrepend(prevScrollHeight));
      return;
    }

    await initPromise;
    if (!oldestTs.value) return;
    loadingOlder.value = true;

    const readOlderFromCache = async () => {
      if (isGroup.value) {
        const result = await groupsApi.loadOlderGroupMessages(
          identity,
          targetId.value,
          oldestTs.value,
        );
        const rows = result.messages || [];
        if (rows.length) await messenger.refreshGroupFromDexie(targetId.value);
        return { rows, hasMore: result.hasMore };
      }
      if (!peerPubkey.value) return { rows: [], hasMore: false };
      const { messages: rows } = (await api.getOlderDirectMessages?.(
        identity.privkeyHex,
        identity.pubkeyHex,
        peerPubkey.value,
        oldestTs.value,
      )) || { messages: [] };
      if (rows.length) {
        for (const row of rows) {
          await messenger.ingestRoomRow(targetId.value, peerPubkey.value, row);
        }
        await messenger.refreshRoomFromDexie(targetId.value);
      }
      return { rows, hasMore: rows.length > 0 };
    };

    try {
      let result = await readOlderFromCache();
      if (!result.rows.length) {
        // Nothing older is cached yet: ask the engine for one deep-backfill cycle,
        // then read Dexie again.
        await requestEngineSync({ timeoutMs: 8000 });
        result = await readOlderFromCache();
      }
      if (!result.rows.length || !result.hasMore) hasMoreOlder.value = false;
    } catch (e) {
      onError(e.message || "Unable to load older messages.");
    } finally {
      loadingOlder.value = false;
      nextTick(() => restoreScrollAfterPrepend(prevScrollHeight));
    }
  }

  return {
    messages,
    visibleMessages,
    visibleMessagesWithSeparators,
    hasMoreOlder,
    hasMoreToLoad,
    loadingOlder,
    messagesLoading,
    oldestTs,
    sentCount,
    isTrusted,
    nudgeSentCount,
    loadOlderMessages,
  };
}

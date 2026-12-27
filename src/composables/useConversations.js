import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useIdentityStore } from "@/stores/identity";
import { useProfileStore } from "@/stores/profiles";
import { useContactsStore } from "@/stores/contacts";
import { groupDisplayNames } from "@/lib/groupIdentity";
import { logStartupOnce } from "@/lib/startupMetrics";
import { messenger } from "@/stores/messenger";
import { startAppSync, reconcileFromCache } from "@/lib/sync";
import { countUnreadMessages, latestPreviewRow, messagePreview, tsOf } from "@/lib/chatListUtils";
import {
  getSettingsPinsCached,
  fetchSettingsPins,
  setChatPinned,
  pinnedTargetIds,
} from "@/lib/settings";
import { loadAndApplyRelaysSetting } from "@/lib/relaySettingsSync";

// Device-local cache of the last synced pins, so the list renders instantly
// offline. The encrypted settings events on the relays are the truth; this
// key is only ever a cache (see AGENTS.md: IndexedDB is disposable).
const PINNED_KEY = "gupt_pinned_chats";

export function useConversations() {
  const route = useRoute();
  const router = useRouter();
  const identity = useIdentityStore();
  const contactsStore = useContactsStore();
  const { displayName, profilePicture, prefetch } = useProfileStore();

  const searchActive = ref(false);
  const pinnedIds = ref(new Set(JSON.parse(localStorage.getItem(PINNED_KEY) || "[]")));

  function markRoomSeen(id) {
    if (!id) return;
    if (route.path.startsWith("/chat/")) {
      const param = String(route.params.conversationId || "");
      if (param.startsWith("group:")) {
        void messenger.markGroupSeen(param.slice(6));
      } else if (param.startsWith("dm:")) {
        void messenger.markConversationSeen(param.slice(3));
      } else {
        void messenger.markConversationSeen(id);
      }
    }
  }

  function persistPinCache() {
    try {
      // Local cache copy only (relay settings remain the truth): bound it
      // so a pathological settings history cannot grow localStorage sans cap.
      localStorage.setItem(PINNED_KEY, JSON.stringify([...pinnedIds.value].slice(0, 200)));
    } catch {}
  }

  async function loadSyncedPins() {
    if (!identity.privkeyHex || !identity.pubkeyHex) return;
    try {
      const cached = await getSettingsPinsCached(identity.privkeyHex, identity.pubkeyHex);
      if (cached?.items?.length) {
        pinnedIds.value = pinnedTargetIds(cached.items);
        persistPinCache();
      }
      const items = await fetchSettingsPins(identity.privkeyHex, identity.pubkeyHex);
      if (items?.length) {
        pinnedIds.value = pinnedTargetIds(items);
        persistPinCache();
      }
    } catch {}
  }

  function togglePin(roomId) {
    const next = new Set(pinnedIds.value);
    const pinned = !next.has(roomId);
    if (pinned) next.add(roomId);
    else next.delete(roomId);
    pinnedIds.value = next;
    persistPinCache();
    // Persist as an encrypted settings event (default expiry, auto-renewed).
    // Optimistic: the UI already moved; failures roll back on next load.
    if (identity.privkeyHex && identity.pubkeyHex) {
      void setChatPinned(identity.privkeyHex, identity.pubkeyHex, roomId, pinned, {
        existingItems: null,
      }).catch(() => {});
    }
  }

  const activeId = computed(() => {
    if (route.path.startsWith("/chat/")) {
      const param = String(route.params.conversationId || "");
      if (param.startsWith("dm:")) return param.slice(3);
      if (param.startsWith("group:")) return param.slice(6);
      return param;
    }
    return "";
  });

  watch(activeId, (id) => markRoomSeen(id), { immediate: true });

  const initPromise = identity.init().then(async () => {
    void startAppSync(identity);
    void contactsStore.ensureLoaded(identity).catch(() => {});
    await loadSyncedPins();
    // Relays follow the account: apply the newest encrypted backup, or
    // save the current list when there is none / it is over 30 days old.
    if (identity.privkeyHex && identity.pubkeyHex) {
      void loadAndApplyRelaysSetting(identity.privkeyHex, identity.pubkeyHex).catch(() => {});
    }
  });

  const { data: rooms, loading: roomsLoading } = (() => {
    const data = computed(() => Object.values(messenger.roomMeta));
    const loading = computed(() => !messenger.hydratedInbox.value);
    return { data, loading };
  })();
  const { data: groupRows, loading: groupsLoading } = (() => {
    const data = computed(() => Object.values(messenger.groupMeta));
    const loading = computed(() => !messenger.hydratedInbox.value);
    return { data, loading };
  })();

  watch(
    () => !roomsLoading.value && !groupsLoading.value,
    (ready) => {
      if (!ready) return;
      logStartupOnce("home-cache-ready", "home:cache-ready", {
        rooms: rooms.value.length,
        groups: groupRows.value.length,
      });
    },
    { immediate: true },
  );

  watch(
    rooms,
    (newRooms) => {
      const peerPubkeys = newRooms.filter((r) => r.peerPubkey).map((r) => r.peerPubkey);
      if (peerPubkeys.length) void prefetch(peerPubkeys);
    },
    { immediate: true },
  );

  const groupNames = computed(() => groupDisplayNames(groupRows.value));
  const groups = computed(() =>
    groupRows.value.map((group) => ({
      ...group,
      displayName: groupNames.value.get(group.groupId) || "Group",
      memberCount: Array.isArray(group?.members) ? group.members.length : 0,
    })),
  );

  async function refreshGroups() {
    try {
      await reconcileFromCache(identity);
    } catch {}
  }

  function peerPubkeyForRoom(room) {
    if (room?.peerPubkey) return room.peerPubkey;
    const rows = messenger.roomMessages[room?.roomId] || [];
    return (
      rows.find((row) => row.peerPubkey)?.peerPubkey ||
      rows.find((row) => !row.mine && row.sender)?.sender ||
      ""
    );
  }

  function roomDisplayName(room) {
    const peer = peerPubkeyForRoom(room);
    if (room?.type === "dm" && peer) return displayName(peer);
    if (peer) return displayName(peer);
    return room?.name || "Unnamed room";
  }

  function clipPreview(text, max = 45) {
    const clean = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    return clean.length > max ? `${clean.slice(0, max)}…` : clean;
  }

  function latestPreviewForRoom(room) {
    return latestPreviewRow(messenger.roomMessages[room?.roomId]);
  }

  function roomSecondaryLabel(room) {
    // The card renders the "You:" prefix from `lastMessageMine`.
    const stored = clipPreview(room?.lastMessageText);
    if (stored) return stored;
    // Old cache rows have no stored preview; read it from the messages instead
    // of showing the room hash.
    return clipPreview(messagePreview(latestPreviewForRoom(room)));
  }

  function lastMessageTsForRoom(room) {
    const fromMeta = Number(room?.lastMessageTs || 0);
    if (fromMeta) return fromMeta;
    const rows = messenger.roomMessages[room?.roomId] || [];
    if (!rows.length) return 0;
    return rows.reduce((latest, row) => Math.max(latest, tsOf(row)), 0);
  }

  function roomAgeLabel(room) {
    const ts = lastMessageTsForRoom(room);
    if (!ts) return "";
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return "yesterday";
    if (days < 30) return `${days}d`;
    const months = Math.floor(days / 30);
    return `${months}mo`;
  }

  function profileTitle(pName) {
    return `View ${pName}\u2019s profile`;
  }

  function roomUnreadCount(room) {
    const persisted = Number(room.unreadCount || 0);
    if (persisted > 0) return persisted;
    const seen = Number(room.lastSeenTs || 0);
    const fallback = room.lastMessageTs > seen && !room.lastMessageMine ? 1 : 0;
    return countUnreadMessages(messenger.roomMessages[room.roomId], seen, fallback);
  }

  function groupUnreadCount(group) {
    const persisted = Number(group.unreadCount || 0);
    if (persisted > 0) return persisted;
    const seen = Number(group.lastSeenTs || 0);
    const fallback = group.lastMessageTs > seen ? 1 : 0;
    return countUnreadMessages(messenger.groupMessages[group.groupId], seen, fallback);
  }

  const inboxLoading = computed(() => !messenger.hydratedInbox.value);

  const conversations = computed(() => {
    const dms = rooms.value.map((room) => {
      const peerPubkey = peerPubkeyForRoom(room) || room.peerPubkey || "";
      return {
        id: room.roomId,
        roomId: room.roomId,
        peerPubkey,
        displayName: roomDisplayName(room),
        secondaryLabel: roomSecondaryLabel(room),
        ageLabel: roomAgeLabel(room),
        avatarSrc: "",
        fallbackInitial: room.name?.charAt(0) || "#",
        profileTitle: peerPubkeyForRoom(room) ? profileTitle(roomDisplayName(room)) : "",
        pinned: pinnedIds.value.has(room.roomId),
        unreadCount: roomUnreadCount(room),
        lastMessageMine: room.lastMessageMine ?? Boolean(latestPreviewForRoom(room)?.mine),
        lastMessageTs: lastMessageTsForRoom(room),
        isContact: Boolean(peerPubkey && contactsStore.contactFor(peerPubkey)),
        isGroup: false,
      };
    });

    const grps = groups.value.map((group) => ({
      id: group.groupId,
      roomId: group.groupId,
      isGroup: true,
      avatarKey: group.groupId || group.name,
      displayName: group.displayName,
      secondaryLabel: groupSecondaryLabel(group),
      fallbackInitial:
        group.displayName
          ?.replace(/^Group\s+/, "")
          .slice(0, 1)
          .toUpperCase() || "#",
      peerPubkey: null,
      pinned: pinnedIds.value.has(group.groupId),
      unreadCount: groupUnreadCount(group),
      lastMessageTs: Number(group.lastMessageTs || 0),
      ageLabel: roomAgeLabel({ lastMessageTs: Number(group.lastMessageTs || 0) }),
    }));

    return [...dms, ...grps].sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return b.lastMessageTs - a.lastMessageTs;
    });
  });

  const unreadTotal = computed(() =>
    conversations.value.reduce((sum, c) => sum + (c.unreadCount > 0 ? 1 : 0), 0),
  );

  function groupSecondaryLabel(group) {
    const members = `${group.memberCount} member${group.memberCount !== 1 ? "s" : ""}`;
    const preview = clipPreview(group?.lastMessageText);
    return preview ? `${members} · ${preview}` : members;
  }

  function openRoom(conv) {
    if (conv.isGroup) {
      router.push(`/chat/group:${conv.roomId}`);
    } else {
      router.push(`/chat/dm:${conv.roomId}`);
    }
  }

  function openProfile(pubkey) {
    router.push(`/profile/${pubkey}`);
  }

  return {
    initPromise,
    activeId,
    searchActive,
    pinnedIds,
    conversations,
    unreadTotal,
    inboxLoading,
    refreshGroups,
    togglePin,
    markRoomSeen,
    openRoom,
    openProfile,
  };
}

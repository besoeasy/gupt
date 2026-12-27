<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useRouter, RouterLink } from "vue-router";
import { RefreshCw, Plus } from "@/icons";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import FeedPostCard from "@/components/FeedPostCard.vue";
import FeedToolbar from "@/components/feed/FeedToolbar.vue";
import { groupPostsByDay } from "@/lib/feedDays";
import { normalizeFeedAuthors } from "@/lib/feedAuthors";
import FeedPaginationSentinel from "@/components/FeedPaginationSentinel.vue";
import { useIdentityStore } from "@/stores/identity";
import { useContactsStore } from "@/stores/contacts";
import {
  getFeedCached,
  fetchGlobalFeed,
  fetchContactsFeed,
  deleteFeedPost,
  fetchFeedInteractionSummaries,
  publishFeedReaction,
  deleteFeedReaction,
  summarizeFeedReactions,
} from "@/lib/feed";

const router = useRouter();
const identity = useIdentityStore();
const contactsStore = useContactsStore();

const PAGE_SIZE = 30;
const tab = ref("all");
const isLoading = ref(true);
const isRefreshing = ref(false);
const isLoadingMore = ref(false);
const hasMoreAll = ref(true);
const hasMoreContacts = ref(false);
const contactsLoading = ref(false);
const contactsLoaded = ref(false);
const error = ref("");
const posts = ref([]);
const contactsPosts = ref([]);
const searchQuery = ref("");
const filter = ref("all");
const syncedAt = ref(0);
const pendingDelete = ref(null);

let contactsFetchSeq = 0;
let contactsFetchedKey = "";

const EXPIRING_SOON_MS = 7 * 24 * 60 * 60 * 1000;
const summaries = ref({});

const myPubkey = computed(() => identity.pubkeyHex || "");

const contactAuthors = computed(() =>
  normalizeFeedAuthors(
    (contactsStore.items || []).map((item) => item?.pubkey),
    identity.pubkeyHex,
  ),
);
const contactAuthorsKey = computed(() => contactAuthors.value.join(","));

const visiblePosts = computed(() => {
  let list = tab.value === "contacts" ? contactsPosts.value || [] : posts.value || [];
  if (tab.value === "mine") list = (posts.value || []).filter((p) => p && p.pubkey === myPubkey.value);
  const q = searchQuery.value.trim().toLowerCase();
  if (q) {
    list = (list || []).filter(
      (p) =>
        p &&
        ((p.text || "").toLowerCase().includes(q) || (p.pubkey || "").toLowerCase().includes(q)),
    );
  }
  if (filter.value === "media") {
    list = (list || []).filter((p) => p && p.media?.length);
  } else if (filter.value === "expiring") {
    const now = Date.now();
    list = (list || []).filter((p) => {
      const exp = Number(p?.expiresAt || 0);
      return exp > 0 && exp - now <= EXPIRING_SOON_MS;
    });
  }
  return list || [];
});

const allCount = computed(() => posts.value?.length || 0);
const contactsCount = computed(() => contactsPosts.value?.length || 0);
const mineCount = computed(
  () => (posts.value || []).filter((p) => p && p.pubkey === myPubkey.value).length,
);
const hasActiveFilters = computed(
  () => filter.value !== "all" || Boolean(searchQuery.value.trim()),
);
const hasMore = computed(() =>
  tab.value === "contacts" ? hasMoreContacts.value : hasMoreAll.value,
);
const loadingList = computed(
  () =>
    isLoading.value ||
    (tab.value === "contacts" && contactsLoading.value && !contactsPosts.value.length),
);
const emptyState = computed(() => {
  if (tab.value === "contacts") {
    if (!contactAuthors.value.length) {
      return {
        eyebrow: "Contacts",
        title: "No contacts yet",
        lede: "Add people to your contacts to see their posts here.",
        action: "contacts",
      };
    }
    return {
      eyebrow: "Contacts",
      title: "No posts from your contacts yet",
      lede: "Posts from people in your contacts will appear here.",
      action: "contacts",
    };
  }
  if (tab.value === "mine") {
    return {
      eyebrow: "Your posts",
      title: "No posts yet",
      lede: "Publish the first post to your relays.",
      action: "create",
    };
  }
  return {
    eyebrow: "Nothing here yet",
    title: "No posts yet",
    lede: "Publish the first post to your relays.",
    action: "create",
  };
});

const syncedLabel = computed(() => {
  if (!syncedAt.value) return "";
  const diff = Date.now() - syncedAt.value;
  if (diff < 60_000) return "just now";
  const minutes = Math.floor(diff / 60_000);
  return minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
});

const groupedPosts = computed(() => groupPostsByDay(visiblePosts.value));

function clearSearch() {
  searchQuery.value = "";
}

function isMine(post) {
  return Boolean(myPubkey.value && post.pubkey === myPubkey.value);
}

function summaryFor(post) {
  return summaries.value[post?.id]?.summary || { counts: {}, total: 0, myReaction: "", mine: null };
}

function commentCountFor(post) {
  return summaries.value[post?.id]?.commentCount || 0;
}

async function refreshInteractions() {
  const mine = myPubkey.value || identity.pubkeyHex || "";
  const combined = [...posts.value.slice(0, 30), ...contactsPosts.value.slice(0, 30)];
  const seen = new Map();
  for (const p of combined) {
    if (p?.id && !seen.has(p.id)) seen.set(p.id, p);
  }
  if (!seen.size) return;
  try {
    const result = await fetchFeedInteractionSummaries([...seen.values()], {
      myPubkeyHex: mine,
    });
    summaries.value = { ...summaries.value, ...result };
  } catch {}
}

async function handleReact({ post, emoji }) {
  if (!identity.privkeyHex || !identity.pubkeyHex) {
    error.value = "Unlock your identity to react.";
    return;
  }
  const self = identity.pubkeyHex;
  const entry = summaries.value[post.id] || { commentCount: 0, reactions: [] };
  const mine = entry.summary?.mine || entry.reactions.find((r) => r.pubkey === self) || null;
  if (mine && mine.emoji === emoji) {
    const prev = [...entry.reactions];
    summaries.value = {
      ...summaries.value,
      [post.id]: {
        ...entry,
        reactions: prev.filter((r) => r.id !== mine.id),
        summary: summarizeFeedReactions(
          prev.filter((r) => r.id !== mine.id),
          self,
        ),
      },
    };
    try {
      await deleteFeedReaction(identity.privkeyHex, identity.pubkeyHex, mine);
    } catch (err) {
      error.value = err?.message || "Failed to remove reaction.";
      void refreshInteractions();
    }
    return;
  }
  try {
    if (mine && mine.emoji !== emoji) {
      await deleteFeedReaction(identity.privkeyHex, identity.pubkeyHex, mine).catch(() => {});
    }
    const optimistic = {
      ...(await publishFeedReaction(identity.privkeyHex, identity.pubkeyHex, post, emoji)),
      feedType: "reaction",
      parentId: post.id,
      pubkey: self,
    };
    const next = [...entry.reactions.filter((r) => r.pubkey !== self), optimistic];
    summaries.value = {
      ...summaries.value,
      [post.id]: { ...entry, reactions: next, summary: summarizeFeedReactions(next, self) },
    };
    void refreshInteractions();
  } catch (err) {
    error.value = err?.message || "Failed to react.";
  }
}

function openPost(post) {
  router.push(`/feed/${post.eventId}`);
}

function askDelete(post) {
  pendingDelete.value = post;
}

async function confirmDelete() {
  const post = pendingDelete.value;
  if (!post) return;
  pendingDelete.value = null;
  try {
    await deleteFeedPost(identity.privkeyHex, identity.pubkeyHex, post);
    posts.value = posts.value.filter((p) => p.id !== post.id && p.eventId !== post.eventId);
    contactsPosts.value = contactsPosts.value.filter(
      (p) => p.id !== post.id && p.eventId !== post.eventId,
    );
  } catch (err) {
    error.value = err?.message || "Failed to delete post.";
  }
}

onMounted(loadFeed);

async function loadFeed() {
  const cached = await getFeedCached().catch(() => null);
  if (cached?.items?.length) {
    posts.value = Array.isArray(cached.items) ? cached.items : [];
    if (cached.commentsByParent || cached.reactionsByParent) {
      const next = {};
      for (const p of posts.value) {
        if (!p?.id) continue;
        const reactions = cached.reactionsByParent?.[p.id] || [];
        next[p.id] = {
          commentCount: (cached.commentsByParent?.[p.id] || []).length,
          reactions,
          summary: summarizeFeedReactions(reactions, myPubkey.value),
        };
      }
      summaries.value = next;
    }
    isLoading.value = false;
    if (!cached.fresh) {
      await refreshFeed();
      return;
    }
    void refreshInteractions();
    return;
  }
  await refreshFeed();
}

async function refreshFeed() {
  isRefreshing.value = true;
  error.value = "";
  hasMoreAll.value = true;
  try {
    const fetched = await fetchGlobalFeed();
    posts.value = Array.isArray(fetched) ? fetched : [];
    syncedAt.value = Date.now();
    void refreshInteractions();
  } catch (err) {
    error.value = err?.message || "Failed to load feed.";
  } finally {
    isLoading.value = false;
  }

  try {
    await contactsStore.ensureLoaded(identity);
    await refreshContactsFeed({ force: true });
  } finally {
    isRefreshing.value = false;
  }
}

async function refreshContactsFeed({ force = false } = {}) {
  const key = contactAuthorsKey.value;
  if (!force && contactsLoaded.value && key === contactsFetchedKey && !contactsLoading.value) {
    return;
  }
  const seq = ++contactsFetchSeq;
  contactsLoading.value = true;
  try {
    const list = await fetchContactsFeed(contactAuthors.value);
    if (seq !== contactsFetchSeq) return;
    contactsPosts.value = Array.isArray(list) ? list : [];
    contactsFetchedKey = key;
    contactsLoaded.value = true;
    hasMoreContacts.value = contactsPosts.value.length >= PAGE_SIZE;
    void refreshInteractions();
  } catch (err) {
    if (seq === contactsFetchSeq) {
      error.value = err?.message || "Failed to load contacts feed.";
    }
  } finally {
    if (seq === contactsFetchSeq) contactsLoading.value = false;
  }
}

async function loadOlderPosts() {
  if (isLoadingMore.value || isRefreshing.value || isLoading.value) return;
  const isContacts = tab.value === "contacts";
  if (isContacts && contactsLoading.value) return;

  const list = isContacts ? contactsPosts.value : posts.value;
  const more = isContacts ? hasMoreContacts.value : hasMoreAll.value;
  if (!more || !list?.length) return;

  const oldest = list[list.length - 1];
  const oldestSec = Math.floor((Number(oldest.createdAt) || Date.now()) / 1000);
  const until = oldestSec > 0 ? oldestSec - 1 : null;
  const setHasMore = (value) => {
    if (isContacts) hasMoreContacts.value = value;
    else hasMoreAll.value = value;
  };
  if (!until) {
    setHasMore(false);
    return;
  }

  isLoadingMore.value = true;
  try {
    const older = isContacts
      ? await fetchContactsFeed(contactAuthors.value, { limit: PAGE_SIZE, until })
      : await fetchGlobalFeed({ limit: PAGE_SIZE, until });

    if (!older || !older.length) {
      setHasMore(false);
      return;
    }

    const target = isContacts ? contactsPosts : posts;
    const existingIds = new Set(target.value.map((p) => p.id || p.eventId));
    const fresh = older.filter((p) => p && !existingIds.has(p.id) && !existingIds.has(p.eventId));
    if (!fresh.length) {
      setHasMore(false);
    } else {
      target.value = [...target.value, ...fresh];
      setHasMore(older.length >= PAGE_SIZE);
    }

    void refreshInteractions();
  } catch (err) {
    console.warn("Failed to load older feed posts:", err);
  } finally {
    isLoadingMore.value = false;
  }
}

async function switchTab(next) {
  if (next === tab.value) return;
  tab.value = next;
  if (next !== "contacts") return;
  await contactsStore.ensureLoaded(identity);
  if (tab.value !== "contacts") return;
  void refreshContactsFeed();
}

watch(contactAuthorsKey, (key) => {
  if (!contactsLoaded.value && tab.value !== "contacts") return;
  if (key === contactsFetchedKey) return;
  void refreshContactsFeed();
});
</script>

<template>
  <div class="feed-view">
    <main class="feed-view__main">
      <header class="feed-head">
        <h1 class="feed-head__title">
          <span class="feed-head__name">Feed</span>
          <span v-if="visiblePosts?.length" class="feed-head__meta">
            · {{ visiblePosts.length }} post{{ visiblePosts.length === 1 ? "" : "s" }}
          </span>
          <span v-if="syncedLabel" class="feed-head__meta">· synced {{ syncedLabel }}</span>
        </h1>
        <div class="feed-head__actions">
          <button
            type="button"
            :disabled="isRefreshing"
            class="feed-action"
            @click="refreshFeed"
          >
            <RefreshCw class="feed-action__icon" :class="{ 'feed-action__icon--spin': isRefreshing }" />
            <span>Sync</span>
          </button>
          <RouterLink
            to="/feed/new"
            class="feed-action feed-action--ink"
          >
            <Plus class="feed-action__icon" :stroke-width="2.2" />
            <span>New post</span>
          </RouterLink>
        </div>
      </header>

      <AppAlertBanner v-if="error" :message="error" />

      <FeedToolbar
        v-model:search-query="searchQuery"
        v-model:filter="filter"
        :tab="tab"
        :all-count="allCount"
        :contacts-count="contactsCount"
        :mine-count="mineCount"
        @switch-tab="switchTab"
      />

      <div v-if="loadingList" class="feed-view__status" role="status">
        <span class="feed-loading__label">Loading posts…</span>
        <div
          v-for="n in 3"
          :key="n"
          class="feed-skeleton"
          aria-hidden="true"
        >
          <div class="feed-skeleton__head">
            <div class="skeleton-shimmer feed-skeleton__avatar" />
            <div class="feed-skeleton__headlines">
              <div class="skeleton-shimmer feed-skeleton__line--name" />
              <div class="skeleton-shimmer feed-skeleton__line--sub" />
            </div>
          </div>
          <div class="skeleton-shimmer feed-skeleton__line" />
          <div class="skeleton-shimmer feed-skeleton__line--short" />
        </div>
      </div>

      <div
        v-else-if="!visiblePosts?.length"
        class="feed-empty"
      >
        <template v-if="hasActiveFilters">
          <p class="feed-empty__eyebrow">No matches</p>
          <h2 class="feed-empty__title">Nothing here</h2>
          <p class="feed-empty__lede">
            {{
              searchQuery.trim()
                ? `No posts match “${searchQuery.trim()}”.`
                : "No posts match these filters."
            }}
            Try a different search or clear the filters.
          </p>
          <div class="feed-empty__actions">
            <button
              v-if="searchQuery"
              type="button"
              class="feed-action"
              @click="clearSearch"
            >
              Clear search
            </button>
            <button
              v-if="filter !== 'all'"
              type="button"
              class="feed-action feed-action--ink"
              @click="filter = 'all'"
            >
              Clear filters
            </button>
          </div>
        </template>
        <template v-else>
          <p class="feed-empty__eyebrow">{{ emptyState.eyebrow }}</p>
          <h2 class="feed-empty__title">{{ emptyState.title }}</h2>
          <p class="feed-empty__lede">{{ emptyState.lede }}</p>
          <RouterLink
            v-if="emptyState.action === 'create'"
            to="/feed/new"
            class="feed-action feed-action--ink feed-empty__action"
          >
            <Plus class="feed-action__icon" :stroke-width="2.2" />
            <span>Create post</span>
          </RouterLink>
          <RouterLink
            v-else
            to="/contacts"
            class="feed-action feed-action--ink feed-empty__action"
          >
            <span>Manage contacts</span>
          </RouterLink>
        </template>
      </div>

      <div v-else class="feed-view__list">
        <template
          v-for="group in groupedPosts"
          :key="group.key"
        >
          <div class="feed-day">
            <span>{{ group.label }}</span>
          </div>
          <FeedPostCard
            v-for="post in group.posts"
            :key="post.eventId"
            :post="post"
            :mine="isMine(post)"
            :comment-count="commentCountFor(post)"
            :reaction-counts="summaryFor(post).counts"
            :my-reaction="summaryFor(post).myReaction"
            @open="openPost"
            @delete="askDelete"
            @react="handleReact"
          />
        </template>

        <FeedPaginationSentinel
          v-if="visiblePosts?.length"
          :has-more="hasMore"
          :is-loading="isLoadingMore"
          @load-more="loadOlderPosts"
        />
      </div>
    </main>

    <AppConfirmDialog
      :open="Boolean(pendingDelete)"
      title="Delete Post?"
      message="This post will be deleted for everyone. This cannot be undone."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />
  </div>
</template>

<style scoped>
.feed-view {
  padding-bottom: 4rem;
  background: var(--app-bg);
  color: var(--app-text);
}

.feed-view__main {
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-gutter) 3rem;
}

.feed-view__main > :not(:last-child) {
  margin-bottom: 0.75rem;
}

.feed-view__status > :not(:last-child) {
  margin-bottom: 0.75rem;
}

.feed-skeleton {
  padding: 1rem 0.125rem 1.125rem;
  border-bottom: 1px solid var(--app-border);
}

.feed-skeleton__head {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 0.75rem;
}

.feed-skeleton__avatar {
  flex-shrink: 0;
  width: 30px;
  height: 30px;
  border-radius: 50%;
}

.feed-skeleton__headlines {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
  min-width: 0;
}

.feed-skeleton__line--name {
  width: 10rem;
  height: 0.75rem;
}

.feed-skeleton__line--sub {
  width: 7rem;
  height: 0.625rem;
}

.feed-skeleton__line {
  width: 100%;
  height: 0.75rem;
  margin-left: 39px;
}

.feed-skeleton__line--short {
  width: 72%;
  height: 0.75rem;
  margin-top: 0.5rem;
  margin-left: 39px;
}

.feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-4);
  padding-bottom: var(--app-space-3);
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}
.feed-head__title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.35em;
  margin: 0;
  min-width: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 600;
  letter-spacing: var(--app-tracking-label);
  line-height: 1.4;
  text-transform: uppercase;
  color: var(--app-text);
}
.feed-head__name {
  color: var(--app-text);
}
.feed-head__meta {
  font-weight: 500;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.feed-head__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--app-space-2);
}
.feed-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 32px;
  padding-inline: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  text-decoration: none;
  cursor: pointer;
  transition: border-color var(--app-dur-fast) var(--app-ease-standard), background-color var(--app-dur-fast) var(--app-ease-standard), color var(--app-dur-fast) var(--app-ease-standard), transform var(--app-dur-fast) var(--app-ease-standard);
}
.feed-action:active {
  transform: translateY(1px);
}
.feed-action:disabled {
  opacity: 0.5;
  cursor: default;
}
.feed-action--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.feed-action__icon {
  width: 13px;
  height: 13px;
}
.feed-action__icon--spin {
  animation: spin 1s linear infinite;
}
.feed-day {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  margin: var(--app-space-5) 0 var(--app-space-1);
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.feed-day:first-child {
  margin-top: var(--app-space-3);
}
.feed-day::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--app-border);
}
.feed-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-8) var(--app-space-5);
  border: 0;
  border-radius: 0;
  background: transparent;
  text-align: center;
  animation: ledger-rise 420ms var(--app-ease-emphasized) both;
}
.feed-empty__eyebrow {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.feed-empty__title {
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.feed-empty__lede {
  max-width: 36ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted);
}
.feed-empty__action {
  margin-top: var(--app-space-3);
}
.feed-empty__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--app-space-2);
  margin-top: var(--app-space-3);
}
.feed-loading__label {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
@media (min-width: 40rem) {
  .feed-head__actions {
    flex-shrink: 0;
  }
}
@media (max-width: 30rem) {
  .feed-skeleton__line,
  .feed-skeleton__line--short {
    margin-left: 0;
  }
}
@media (hover: hover) {
  .feed-action:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .feed-action--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}
@media (pointer: coarse) {
  .feed-action {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feed-head, .feed-empty {
    animation: none;
  }
  .feed-action {
    transition: none;
  }
}
</style>

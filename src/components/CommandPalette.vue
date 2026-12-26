<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  Bookmark,
  CircleCheckBig,
  FileText,
  House,
  MessageCircle,
  Moon,
  Plus,
  Search,
  Sun,
  X,
} from "@/icons";
import { HOME_NAV_GROUPS } from "@/config/navigation";
import { useCommandPalette } from "@/composables/useCommandPalette";
import { useConversations } from "@/composables/useConversations";
import { getBookmarksCached } from "@/lib/bookmarks";
import { getNotesCached } from "@/lib/notes";
import { getTasksCached } from "@/lib/tasks";
import { formatTaskDue } from "@/lib/taskFields";
import { useIdentityStore } from "@/stores/identity";
import { useThemeStore } from "@/stores/theme";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();
const theme = useThemeStore();
const palette = useCommandPalette();
const { conversations } = useConversations();

const query = ref("");
const activeIndex = ref(0);
const inputRef = ref(null);
const panelRef = ref(null);
const listRef = ref(null);

const noteItems = ref([]);
const taskItems = ref([]);
const bookmarkItems = ref([]);
let loadToken = 0;

async function refreshVaultData() {
  const privkey = identity.privkeyHex;
  const pubkey = identity.pubkeyHex;
  if (!privkey || !pubkey) {
    noteItems.value = [];
    taskItems.value = [];
    bookmarkItems.value = [];
    return;
  }
  const token = ++loadToken;
  const [notes, tasks, bookmarks] = await Promise.all([
    getNotesCached(privkey, pubkey).catch(() => null),
    getTasksCached(privkey, pubkey).catch(() => null),
    getBookmarksCached(privkey, pubkey).catch(() => null),
  ]);
  if (token !== loadToken) return;
  noteItems.value = notes?.items || [];
  taskItems.value = tasks?.items || [];
  bookmarkItems.value = bookmarks?.items || [];
}

const actionItems = computed(() => {
  const items = [
    {
      key: "action:new-chat",
      name: "New chat",
      meta: "Start DM or group",
      keywords: "message dm group compose start",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-primary)",
      run: () => router.push("/chat/new"),
    },
    {
      key: "action:new-note",
      name: "New note",
      meta: "Create encrypted note",
      keywords: "write memo create",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-warning)",
      run: () => router.push("/notes/new"),
    },
    {
      key: "action:new-task",
      name: "New task",
      meta: "Add to-do",
      keywords: "todo reminder create add",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-success)",
      run: () => router.push("/tasks/new"),
    },
    {
      key: "action:new-bookmark",
      name: "New bookmark",
      meta: "Save link",
      keywords: "url link save create",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-accent-heart)",
      run: () => router.push("/bookmarks/new"),
    },
    {
      key: "action:new-password",
      name: "New password",
      meta: "Add login entry",
      keywords: "vault login secret totp create",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-warning-strong)",
      run: () => router.push("/passwords/new"),
    },
    {
      key: "action:new-contact",
      name: "New contact",
      meta: "Add person",
      keywords: "address person key create",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-accent-share)",
      run: () => router.push("/contacts/new"),
    },
    {
      key: "action:new-post",
      name: "New post",
      meta: "Publish to Feed",
      keywords: "feed share status create",
      group: "Quick actions",
      icon: Plus,
      accent: "var(--app-info)",
      run: () => router.push("/feed/new"),
    },
    {
      key: "action:theme",
      name: theme.isDark ? "Switch to light mode" : "Switch to dark mode",
      meta: "Appearance",
      keywords: "theme dark light mode toggle appearance",
      group: "Quick actions",
      icon: theme.isDark ? Sun : Moon,
      accent: "var(--app-text)",
      run: () => theme.toggle(),
    },
  ];
  if (route.path !== "/home") {
    items.unshift({
      key: "action:home",
      name: "Go home",
      meta: "Command desk",
      keywords: "home index dashboard start",
      group: "Quick actions",
      icon: House,
      accent: "var(--app-primary)",
      run: () => router.push("/home"),
    });
  }
  return items;
});

const pageItems = HOME_NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    key: `page:${item.to}`,
    name: item.name,
    meta: group.label,
    keywords: group.label.toLowerCase(),
    group: "Pages",
    icon: item.icon,
    accent: item.accent,
    run: () => router.push(item.to),
  })),
);

const chatItems = computed(() =>
  conversations.value
    .filter((c) => c.displayName)
    .map((c) => {
      const target = c.isGroup ? `/chat/group:${c.roomId}` : `/chat/dm:${c.roomId}`;
      return {
        key: `chat:${c.roomId}`,
        name: c.displayName,
        meta: c.unreadCount > 0 ? `${c.unreadCount} unread` : c.isGroup ? "Group" : "DM",
        keywords: c.isGroup ? "group chat" : "dm chat message",
        badgeTone: c.unreadCount > 0 ? "primary" : "",
        group: "Chats",
        icon: MessageCircle,
        accent: "var(--app-primary)",
        run: () => router.push(target),
      };
    }),
);

const openTaskItems = computed(() =>
  taskItems.value
    .filter((t) => t?.id && !t.done)
    .map((t) => {
      const due = formatTaskDue(t);
      const badgeTone = due.tone === "overdue" || due.tone === "today" ? "warn" : "";
      return {
        key: `task:${t.id}`,
        name: t.title || "Task",
        meta: due.text || "Open",
        keywords: `${t.notes || ""} ${(t.tags || []).join(" ")} task todo`.toLowerCase(),
        badgeTone,
        group: "Tasks",
        icon: CircleCheckBig,
        accent: "var(--app-success)",
        run: () => router.push(`/tasks/${t.id}`),
      };
    }),
);

const noteResultItems = computed(() =>
  noteItems.value
    .filter((n) => n?.id)
    .map((n) => ({
      key: `note:${n.id}`,
      name: n.title || "Note",
      meta: n.tags?.length ? `#${n.tags[0]}` : "",
      keywords: `${(n.tags || []).join(" ")} note`.toLowerCase(),
      group: "Notes",
      icon: FileText,
      accent: "var(--app-warning)",
      run: () => router.push(`/notes/${n.id}`),
    })),
);

const bookmarkResultItems = computed(() =>
  bookmarkItems.value
    .filter((b) => b?.id)
    .map((b) => {
      let host = "";
      try {
        host = new URL(b.url).hostname.replace(/^www\./, "");
      } catch {
        host = b.url || "";
      }
      return {
        key: `bookmark:${b.id}`,
        name: b.title || host || "Bookmark",
        meta: host,
        keywords: `${b.url || ""} ${(b.tags || []).join(" ")} bookmark link`.toLowerCase(),
        group: "Bookmarks",
        icon: Bookmark,
        accent: "var(--app-accent-heart)",
        run: () => router.push(`/bookmarks/${b.id}`),
      };
    }),
);

const allItems = computed(() => [
  ...actionItems.value,
  ...pageItems,
  ...chatItems.value,
  ...openTaskItems.value,
  ...noteResultItems.value,
  ...bookmarkResultItems.value,
]);

const filteredItems = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) {
    // Keep the initial view crisp: actions, pages, and top few items per vault section.
    return [
      ...actionItems.value,
      ...pageItems,
      ...chatItems.value.slice(0, 6),
      ...openTaskItems.value.slice(0, 4),
      ...noteResultItems.value.slice(0, 4),
    ];
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  return allItems.value.filter((item) => {
    const haystack = `${item.name} ${item.group} ${item.meta || ""} ${item.keywords || ""}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
});

const groupedResults = computed(() => {
  const groups = [];
  const byName = new Map();
  let flatIndex = 0;
  for (const item of filteredItems.value) {
    let bucket = byName.get(item.group);
    if (!bucket) {
      bucket = { label: item.group, items: [] };
      byName.set(item.group, bucket);
      groups.push(bucket);
    }
    bucket.items.push({ ...item, flatIndex });
    flatIndex += 1;
  }
  return groups;
});

function scrollActiveIntoView() {
  nextTick(() => {
    const el = listRef.value?.querySelector(`[data-palette-index="${activeIndex.value}"]`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  });
}

function moveSelection(delta) {
  const total = filteredItems.value.length;
  if (!total) return;
  activeIndex.value = (activeIndex.value + delta + total) % total;
  scrollActiveIntoView();
}

function runItem(item) {
  if (!item) return;
  palette.close({ restoreFocus: false });
  void item.run();
}

function onInput() {
  activeIndex.value = 0;
  scrollActiveIntoView();
}

function onPanelKeydown(event) {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    moveSelection(1);
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    moveSelection(-1);
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    runItem(filteredItems.value[activeIndex.value]);
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    palette.close();
    return;
  }
  if (event.key === "Tab" && panelRef.value) {
    const focusables = panelRef.value.querySelectorAll(
      'input, button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

watch(
  () => palette.isOpen.value,
  async (open) => {
    if (!open) return;
    query.value = "";
    activeIndex.value = 0;
    void refreshVaultData();
    await nextTick();
    inputRef.value?.focus();
  },
);

watch(
  () => route.fullPath,
  () => {
    if (palette.isOpen.value) palette.close({ restoreFocus: false });
  },
);

onBeforeUnmount(() => {
  loadToken += 1;
});
</script>

<template>
  <Teleport to="body">
    <Transition name="cmd-palette">
      <div
        v-if="palette.isOpen.value"
        class="cmd-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        @click.self="palette.close()"
        @keydown="onPanelKeydown"
      >
        <div ref="panelRef" class="cmd-panel">
          <div class="cmd-search">
            <Search class="cmd-search__icon" :stroke-width="2" aria-hidden="true" />
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              class="cmd-search__input"
              placeholder="Jump to a page, action, chat, note or task…"
              aria-label="Search commands and destinations"
              autocomplete="off"
              spellcheck="false"
              @input="onInput"
            />
            <button
              type="button"
              class="cmd-search__close"
              aria-label="Close command palette"
              @click="palette.close()"
            >
              <X class="cmd-search__close-icon" :stroke-width="2" aria-hidden="true" />
            </button>
          </div>

          <div ref="listRef" class="cmd-body" role="listbox" aria-label="Command results">
            <template v-if="groupedResults.length">
              <div
                v-for="group in groupedResults"
                :key="group.label"
                class="cmd-group"
              >
                <div class="cmd-group__label">{{ group.label }}</div>
                <button
                  v-for="item in group.items"
                  :key="item.key"
                  type="button"
                  role="option"
                  :aria-selected="item.flatIndex === activeIndex"
                  :data-palette-index="item.flatIndex"
                  class="cmd-item"
                  :class="{ 'cmd-item--active': item.flatIndex === activeIndex }"
                  :style="{ '--accent': item.accent }"
                  @mouseenter="activeIndex = item.flatIndex"
                  @click="runItem(item)"
                >
                  <component
                    :is="item.icon"
                    class="cmd-item__icon"
                    :stroke-width="1.8"
                    aria-hidden="true"
                  />
                  <span class="cmd-item__name">{{ item.name }}</span>
                  <span
                    v-if="item.meta"
                    class="cmd-item__meta"
                    :class="item.badgeTone && `cmd-item__meta--${item.badgeTone}`"
                  >
                    {{ item.meta }}
                  </span>
                </button>
              </div>
            </template>
            <p v-else class="cmd-empty">No match for “{{ query }}”.</p>
          </div>

          <footer class="cmd-footer">
            <span class="cmd-hint"><kbd>↑↓</kbd> navigate</span>
            <span class="cmd-hint"><kbd>↵</kbd> open</span>
            <span class="cmd-hint"><kbd>Esc</kbd> close</span>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cmd-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding:
    max(10vh, calc(env(safe-area-inset-top, 0px) + var(--app-space-4)))
    max(var(--app-gutter), env(safe-area-inset-right, 0px))
    max(var(--app-gutter), env(safe-area-inset-bottom, 0px))
    max(var(--app-gutter), env(safe-area-inset-left, 0px));
  background: rgba(9, 13, 17, 0.62);
  backdrop-filter: blur(8px);
}

.cmd-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  max-height: min(72vh, 560px);
  overflow: hidden;
  border: 1px solid var(--app-border-strong);
  border-radius: var(--app-radius-lg);
  background: var(--app-surface);
  color: var(--app-text);
  box-shadow: var(--app-shadow);
}

.cmd-search {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}

.cmd-search__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--app-muted-2);
}

.cmd-search__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--app-text);
  font-family: var(--font-sans);
  font-size: 14.5px;
}

.cmd-search__input::placeholder {
  color: var(--app-placeholder);
}

.cmd-search__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: var(--app-radius-sm);
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.cmd-search__close:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 1px;
}

.cmd-search__close-icon {
  width: 15px;
  height: 15px;
}

@media (hover: hover) {
  .cmd-search__close:hover {
    background: var(--app-surface-raised);
    color: var(--app-text);
  }
}

.cmd-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}

.cmd-group + .cmd-group {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--app-border);
}

.cmd-group__label {
  padding: 4px 10px 6px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.cmd-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-text);
  font-family: var(--font-sans);
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--app-dur-fast) var(--app-ease-standard);
}

.cmd-item:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: -2px;
}

.cmd-item--active {
  background: var(--app-surface-raised);
}

.cmd-item--active .cmd-item__icon {
  color: var(--accent, var(--app-primary));
}

.cmd-item__icon {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--app-muted);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}

.cmd-item__name {
  flex: 1;
  min-width: 0;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cmd-item__meta {
  flex-shrink: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  white-space: nowrap;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cmd-item__meta--primary {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--app-primary-soft);
  color: var(--app-primary);
}

.cmd-item__meta--warn {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--app-warning-soft);
  color: var(--app-warning);
}

.cmd-empty {
  margin: 0;
  padding: var(--app-space-5) var(--app-space-4);
  text-align: center;
  font-size: var(--app-text-body);
  color: var(--app-muted);
}

.cmd-footer {
  display: flex;
  align-items: center;
  gap: var(--app-space-4);
  padding: 8px var(--app-space-4);
  border-top: 1px solid var(--app-border);
  background: var(--app-bg-soft);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
}

.cmd-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.cmd-hint kbd {
  padding: 2px 5px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: var(--app-bg);
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  line-height: 1;
  color: var(--app-muted);
}

@media (hover: none) {
  .cmd-footer {
    display: none;
  }
}

/* Transitions */
.cmd-palette-enter-active,
.cmd-palette-leave-active {
  transition: opacity 160ms var(--app-ease-standard);
}

.cmd-palette-enter-active .cmd-panel,
.cmd-palette-leave-active .cmd-panel {
  transition:
    transform 200ms var(--app-ease-emphasized),
    opacity 180ms var(--app-ease-standard);
}

.cmd-palette-enter-from,
.cmd-palette-leave-to {
  opacity: 0;
}

.cmd-palette-enter-from .cmd-panel,
.cmd-palette-leave-to .cmd-panel {
  opacity: 0;
  transform: translateY(-10px) scale(0.985);
}

@media (prefers-reduced-motion: reduce) {
  .cmd-palette-enter-active,
  .cmd-palette-leave-active,
  .cmd-palette-enter-active .cmd-panel,
  .cmd-palette-leave-active .cmd-panel,
  .cmd-item,
  .cmd-item__icon,
  .cmd-search__close {
    transition: none;
  }
}
</style>

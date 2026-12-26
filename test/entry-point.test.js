import test from "node:test";
import assert from "node:assert/strict";
import { installLocalStorage } from "./helpers/env.js";

globalThis.localStorage = installLocalStorage();

const { resumeTarget, rememberPendingRoute, takePendingRoute } =
  await import("../src/lib/entryPoint.js");
const { useVaultSort, VAULT_SORT_OPTIONS } = await import("../src/composables/useVaultSort.js");
const { addPendingBookmark, listPendingBookmarks, removePendingBookmark } =
  await import("../src/lib/bookmarkQueue.js");
const { ref } = await import("vue");

function reset() {
  globalThis.localStorage.clear();
}

test("plain login lands on /home", () => {
  reset();
  assert.equal(resumeTarget({}), "/home");
  assert.equal(resumeTarget(null), "/home");
  assert.equal(resumeTarget({ next: "" }), "/home");
});

test("bare landing paths normalise to /home", () => {
  reset();
  assert.equal(resumeTarget({ next: "/chat" }), "/home");
  assert.equal(resumeTarget({ next: "/chat?tab=groups" }), "/home");
  assert.equal(resumeTarget({ next: "/" }), "/home");
  assert.equal(resumeTarget({ next: "/home" }), "/home");
});

test("specific deep links still resume after login", () => {
  reset();
  for (const target of [
    "/chat/dm:room-1",
    "/chat/group:g1",
    "/chat/new",
    "/profile/abc123",
    "/notes/42",
    "/tasks/new",
  ]) {
    assert.equal(resumeTarget({ next: target }), target);
  }
});

test("external or welcome next values fall back to /home", () => {
  reset();
  assert.equal(resumeTarget({ next: "//evil.example/chat" }), "/home");
  assert.equal(resumeTarget({ next: "https://evil.example/chat" }), "/home");
  assert.equal(resumeTarget({ next: "/welcome" }), "/home");
});

test("pending route resumes once and explicit next wins", () => {
  reset();
  assert.equal(rememberPendingRoute("/profile/abc123"), true);
  assert.equal(resumeTarget({}), "/profile/abc123");
  assert.equal(resumeTarget({}), "/home");

  assert.equal(rememberPendingRoute("/notes/42"), true);
  assert.equal(resumeTarget({ next: "/chat" }), "/home");
  assert.equal(takePendingRoute(), "");
});

test("expired or invalid pending routes are ignored", () => {
  reset();
  globalThis.localStorage.setItem(
    "gupt.pendingRoute",
    JSON.stringify({ path: "/chat/dm:room-1", ts: Date.now() - 4 * 24 * 60 * 60 * 1000 }),
  );
  assert.equal(resumeTarget({}), "/home");
  assert.equal(rememberPendingRoute("//evil.example"), false);
  assert.equal(rememberPendingRoute("/welcome"), false);
});

test("vault sort orders by newest, oldest and title without mutating source", () => {
  reset();
  const items = ref([
    { id: "a", title: "Beta", updatedAt: 10 },
    { id: "b", title: "alpha", updatedAt: 30 },
    { id: "c", title: "Gamma", updatedAt: 20 },
  ]);
  const { sortKey, sortedItems, selectSort, options } = useVaultSort(items);
  assert.deepEqual(
    options.map((o) => o.id),
    VAULT_SORT_OPTIONS.map((o) => o.id),
  );
  assert.equal(sortKey.value, "newest");
  assert.deepEqual(
    sortedItems.value.map((i) => i.id),
    ["b", "c", "a"],
  );
  selectSort("oldest");
  assert.deepEqual(
    sortedItems.value.map((i) => i.id),
    ["a", "c", "b"],
  );
  selectSort("title");
  assert.deepEqual(
    sortedItems.value.map((i) => i.id),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    items.value.map((i) => i.id),
    ["a", "b", "c"],
    "source order untouched",
  );
});

test("random sort is stable per seed and reshuffles on re-pick", () => {
  reset();
  const items = ref(
    Array.from({ length: 20 }, (_, i) => ({
      id: `${i}`.padStart(4, "0"),
      title: `item-${i}`,
      updatedAt: i,
    })),
  );
  const { sortedItems, selectSort } = useVaultSort(items);
  selectSort("random");
  const first = sortedItems.value.map((i) => i.id);
  assert.deepEqual(
    sortedItems.value.map((i) => i.id),
    first,
    "stable across reads",
  );
  selectSort("random");
  assert.notDeepEqual(
    sortedItems.value.map((i) => i.id),
    first,
    "re-picking reshuffles",
  );
});

test("gupt-mark queue dedupes, caps and removes by URL", () => {
  reset();
  addPendingBookmark({ url: " https://a.example ", title: " A ", tags: [" read ", ""] });
  addPendingBookmark({ url: "https://a.example", title: "A2" });
  assert.equal(listPendingBookmarks().length, 1);
  assert.equal(listPendingBookmarks()[0].title, "A2", "re-adding replaces the old row");
  addPendingBookmark({ url: "https://b.example", tags: [" read ", ""] });
  assert.deepEqual(
    listPendingBookmarks().map((row) => row.url),
    ["https://a.example", "https://b.example"],
  );
  assert.deepEqual(listPendingBookmarks()[1].tags, ["read"]);
  for (let i = 0; i < 60; i++) addPendingBookmark({ url: `https://site-${i}.example` });
  assert.equal(listPendingBookmarks().length, 50);
  assert.equal(listPendingBookmarks().at(-1).url, "https://site-59.example");
  removePendingBookmark("https://site-59.example");
  assert.equal(listPendingBookmarks().length, 49);
});

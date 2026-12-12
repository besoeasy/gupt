import test from "node:test";
import assert from "node:assert/strict";
import { mergeRawEventsByOrigin } from "../src/lib/idb.js";
import {
  fetchGlobalFeed,
  fetchTrustedFeed,
  getFeedCached,
  FEED_KIND,
  FEED_TAG,
} from "../src/lib/feed.js";
import {
  FEED_EXPIRY_DEFAULT_SECONDS,
  FEED_EXPIRY_MIN_SECONDS,
  FEED_EXPIRY_PRESETS,
  normalizeFeedExpirySeconds,
} from "../src/lib/feedExpiry.js";
import { STREAM_EXPIRY_SECONDS } from "../src/config/retention.js";
import { dayLabel, groupPostsByDay } from "../src/lib/feedDays.js";

test("mergeRawEventsByOrigin returns array and handles empty input", async () => {
  const res = await mergeRawEventsByOrigin("feed", []);
  assert.ok(Array.isArray(res));
});

test("fetchGlobalFeed runs without throwing and returns array", async () => {
  const posts = await fetchGlobalFeed({ limit: 10, timeout: 500 });
  assert.ok(Array.isArray(posts));
});

test("fetchGlobalFeed supports until cursor parameter", async () => {
  const until = Math.floor(Date.now() / 1000) - 3600;
  const posts = await fetchGlobalFeed({ limit: 10, until, timeout: 500 });
  assert.ok(Array.isArray(posts));
});

test("fetchTrustedFeed runs without throwing on valid or missing authors", async () => {
  const posts = await fetchTrustedFeed(
    "ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c",
    {
      limit: 10,
      timeout: 500,
    },
  );
  assert.ok(Array.isArray(posts));
});

test("fetchTrustedFeed supports until cursor parameter", async () => {
  const until = Math.floor(Date.now() / 1000) - 3600;
  const posts = await fetchTrustedFeed(
    "ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c",
    {
      limit: 10,
      until,
      timeout: 500,
    },
  );
  assert.ok(Array.isArray(posts));
});

test("feed expiry defaults to the retention window when not set", () => {
  assert.equal(FEED_EXPIRY_DEFAULT_SECONDS, STREAM_EXPIRY_SECONDS);
  assert.equal(FEED_EXPIRY_DEFAULT_SECONDS, 100 * 24 * 60 * 60);
  for (const unset of [undefined, null, "", 0, NaN, "abc"]) {
    assert.equal(normalizeFeedExpirySeconds(unset), FEED_EXPIRY_DEFAULT_SECONDS);
  }
});

test("feed expiry presets end at the default and stay inside the window", () => {
  assert.deepEqual(
    FEED_EXPIRY_PRESETS.map((preset) => preset.seconds),
    [3600, 86400, 604800, 2592000, 8640000],
  );
  const last = FEED_EXPIRY_PRESETS.at(-1);
  assert.equal(last.seconds, FEED_EXPIRY_DEFAULT_SECONDS);
  assert.equal(last.isDefault, true);
  assert.equal(normalizeFeedExpirySeconds(3600), 3600);
  assert.equal(normalizeFeedExpirySeconds(7 * 24 * 60 * 60), 7 * 24 * 60 * 60);
  assert.equal(normalizeFeedExpirySeconds(1), FEED_EXPIRY_MIN_SECONDS);
  assert.equal(
    normalizeFeedExpirySeconds(FEED_EXPIRY_DEFAULT_SECONDS * 2),
    FEED_EXPIRY_DEFAULT_SECONDS,
  );
});

test("groupPostsByDay buckets posts under local day labels in order", () => {
  const now = new Date();
  const at = (daysAgo, hour = 12) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour).getTime();
  const posts = [
    { id: "a", createdAt: at(0) },
    { id: "b", createdAt: at(0, 9) },
    { id: "c", createdAt: at(1) },
    { id: "d", createdAt: at(9) },
  ];
  const groups = groupPostsByDay(posts, now.getTime());
  assert.deepEqual(
    groups.map((g) => g.posts.map((p) => p.id)),
    [["a", "b"], ["c"], ["d"]],
  );
  assert.ok(groups[0].label.startsWith("Today — "));
  assert.ok(groups[1].label.startsWith("Yesterday — "));
  assert.ok(dayLabel(at(9), now.getTime()).endsWith(String(now.getFullYear())));
  assert.deepEqual(groupPostsByDay([]), []);
});

test("getFeedCached returns structured cache object with items array", async () => {
  const cached = await getFeedCached();
  assert.ok(cached);
  assert.ok(Array.isArray(cached.items));
  assert.equal(typeof cached.commentsByParent, "object");
  assert.equal(typeof cached.reactionsByParent, "object");
  assert.equal(cached.fresh, false);
});

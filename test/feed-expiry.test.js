import test from "node:test";
import assert from "node:assert/strict";
import { STREAM_EXPIRY_SECONDS } from "../src/config/retention.js";
import {
  FEED_EXPIRY_DEFAULT_SECONDS,
  FEED_EXPIRY_MIN_SECONDS,
  FEED_EXPIRY_PRESETS,
  normalizeFeedExpirySeconds,
} from "../src/lib/feedExpiry.js";
import { dayLabel, groupPostsByDay } from "../src/lib/feedDays.js";

test("feed expiry defaults to the retention window when unset", () => {
  assert.equal(FEED_EXPIRY_DEFAULT_SECONDS, STREAM_EXPIRY_SECONDS);
  for (const unset of [undefined, null, "", 0, NaN, "abc"]) {
    assert.equal(normalizeFeedExpirySeconds(unset), FEED_EXPIRY_DEFAULT_SECONDS);
  }
});

test("feed expiry presets stay inside the allowed window", () => {
  assert.deepEqual(
    FEED_EXPIRY_PRESETS.map((preset) => preset.seconds),
    [3600, 86400, 604800, 2592000, 8640000],
  );
  const last = FEED_EXPIRY_PRESETS.at(-1);
  assert.equal(last.seconds, FEED_EXPIRY_DEFAULT_SECONDS);
  assert.equal(last.isDefault, true);
  assert.equal(normalizeFeedExpirySeconds(3600), 3600);
  assert.equal(normalizeFeedExpirySeconds(1), FEED_EXPIRY_MIN_SECONDS);
  assert.equal(
    normalizeFeedExpirySeconds(FEED_EXPIRY_DEFAULT_SECONDS * 2),
    FEED_EXPIRY_DEFAULT_SECONDS,
  );
});

test("posts group under local day labels in order", () => {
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
  // Nine days back may fall in the previous year, so assert against its own year.
  const nineDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 9, 12);
  assert.ok(
    dayLabel(nineDaysAgo.getTime(), now.getTime()).endsWith(String(nineDaysAgo.getFullYear())),
  );
  assert.deepEqual(groupPostsByDay([]), []);
});

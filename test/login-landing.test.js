import test from "node:test";
import assert from "node:assert/strict";

function createMockStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, val) {
      map.set(key, String(val));
    },
    removeItem(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

globalThis.localStorage = createMockStorage();

const { resumeTarget, rememberPendingRoute, takePendingRoute } =
  await import("../src/lib/entryPoint.js");

function reset() {
  globalThis.localStorage.clear();
}

test("plain login lands on /home", () => {
  reset();
  assert.equal(resumeTarget({}), "/home");
  assert.equal(resumeTarget(null), "/home");
  assert.equal(resumeTarget({ next: "" }), "/home");
});

test("bare /chat bounce lands on /home, not chat", () => {
  // A restored #/chat hash (the old landing page) or a vault lock while on
  // the chat inbox sends the user to /welcome?next=/chat. Login must not
  // simply resume it: /home is the signed-in landing page now.
  reset();
  assert.equal(resumeTarget({ next: "/chat" }), "/home");
  assert.equal(resumeTarget({ next: "/chat/" }), "/home");
  assert.equal(resumeTarget({ next: "/chat?tab=groups" }), "/home");
});

test("root and /home bounces land on /home", () => {
  reset();
  assert.equal(resumeTarget({ next: "/" }), "/home");
  assert.equal(resumeTarget({ next: "/home" }), "/home");
});

test("specific deep links still resume after login", () => {
  reset();
  assert.equal(resumeTarget({ next: "/chat/dm:room-1" }), "/chat/dm:room-1");
  assert.equal(resumeTarget({ next: "/chat/group:g1" }), "/chat/group:g1");
  assert.equal(resumeTarget({ next: "/chat/new" }), "/chat/new");
  assert.equal(resumeTarget({ next: "/profile/abc123" }), "/profile/abc123");
  assert.equal(resumeTarget({ next: "/notes/42" }), "/notes/42");
  assert.equal(resumeTarget({ next: "/inin" }), "/inin");
});

test("external or welcome next values fall back to /home", () => {
  reset();
  assert.equal(resumeTarget({ next: "//evil.example/chat" }), "/home");
  assert.equal(resumeTarget({ next: "https://evil.example/chat" }), "/home");
  assert.equal(resumeTarget({ next: "/welcome" }), "/home");
  assert.equal(resumeTarget({ next: "/welcome?next=/chat" }), "/home");
});

test("pending bare /chat lands on /home and is consumed", () => {
  reset();
  assert.equal(rememberPendingRoute("/chat"), true);
  assert.equal(resumeTarget({}), "/home");
  // Single use: nothing stale survives to redirect a later login.
  assert.equal(takePendingRoute(), "");
});

test("pending specific deep link resumes once", () => {
  reset();
  assert.equal(rememberPendingRoute("/profile/abc123"), true);
  assert.equal(resumeTarget({}), "/profile/abc123");
  assert.equal(resumeTarget({}), "/home");
});

test("explicit next wins over a pending route and clears it", () => {
  reset();
  assert.equal(rememberPendingRoute("/profile/abc123"), true);
  assert.equal(resumeTarget({ next: "/chat" }), "/home");
  assert.equal(takePendingRoute(), "");
});

test("expired pending route is ignored", () => {
  reset();
  globalThis.localStorage.setItem(
    "gupt.pendingRoute",
    JSON.stringify({ path: "/chat/dm:room-1", ts: Date.now() - 4 * 24 * 60 * 60 * 1000 }),
  );
  assert.equal(resumeTarget({}), "/home");
});

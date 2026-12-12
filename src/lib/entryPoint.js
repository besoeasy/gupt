/**
 * Where a forced sign-in should send the user back to.
 *
 * Shared links — invites, profiles, deep links — can land on a device with no
 * account. The router gate heads them to /welcome, but the `?next=` query
 * does not survive the welcome chooser's method links. The destination lives
 * here instead, one hop outside the query chain: written when access needs an
 * account, consumed exactly once after the first successful sign-in. A TTL
 * keeps a long-abandoned path from generating a surprising redirect much later.
 */
/**
 * Stable storage key (never rename: it is the contract with the fresh-login
 * wipe in cacheWipe.js, which preserves it across `localStorage.clear()` so
 * the route written before login is still there to consume after it).
 */
export const PENDING_ROUTE_KEY = "gupt.pendingRoute";
const TTL_MS = 3 * 24 * 60 * 60 * 1000;

function validTarget(path) {
  return (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/welcome")
  );
}

export function rememberPendingRoute(fullPath) {
  const path = String(fullPath || "");
  if (!validTarget(path)) return false;
  try {
    localStorage.setItem(PENDING_ROUTE_KEY, JSON.stringify({ path, ts: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

/** Returns the remembered path and clears it — single use. */
export function takePendingRoute() {
  try {
    const raw = localStorage.getItem(PENDING_ROUTE_KEY);
    if (!raw) return "";
    localStorage.removeItem(PENDING_ROUTE_KEY);
    const entry = JSON.parse(raw);
    if (!Number.isFinite(entry?.ts) || Date.now() - entry.ts > TTL_MS) return "";
    return validTarget(entry.path) ? entry.path : "";
  } catch {
    return "";
  }
}

export const HOME_PATH = "/home";

/**
 * Landing pages are not destinations worth resuming. Bare `/chat` is the old
 * default landing: a restored `#/chat` hash or a vault lock while sitting in
 * the inbox both bounce through login with `?next=/chat`, and resuming that
 * put every such login back in chat instead of on /home. A specific
 * conversation (`/chat/dm:…`, `/chat/group:…`) is a real deep link and still
 * resumes; only the bare inbox, `/` and `/home` itself normalise to /home.
 */
const LANDING_PATHS = new Set(["/", HOME_PATH, "/chat"]);

function pathnameOf(path) {
  const raw = String(path || "");
  const cut = raw.search(/[?#]/);
  const pathname = cut === -1 ? raw : raw.slice(0, cut);
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

function isLandingPath(path) {
  return LANDING_PATHS.has(pathnameOf(path));
}

/**
 * Where to land once an account exists. Honours the `?next=` bounce the guard
 * added, but only for internal paths — anything else falls back to the entry
 * point remembered when login was forced, then to /home. Landing paths
 * (`/`, `/home`, bare `/chat`) always resolve to /home. A remembered route is
 * consumed exactly once either way, so a stale one can never redirect a
 * later login.
 */
export function resumeTarget(query) {
  const next = String(query?.next || "");
  if (validTarget(next)) {
    takePendingRoute();
    return isLandingPath(next) ? HOME_PATH : next;
  }
  const pending = takePendingRoute();
  if (pending && !isLandingPath(pending)) return pending;
  return HOME_PATH;
}

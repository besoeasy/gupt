import { createRouter, createWebHashHistory } from "vue-router";
import { getActivePinia } from "pinia";
import { resolveRouteTransition } from "@/composables/useRouteTransition";
import { confirmNavigation } from "@/composables/useDirtyGuard";
import { rememberPendingRoute, takePendingRoute } from "@/lib/entryPoint";
import { hasStoredAccount, useIdentityStore } from "@/stores/identity";

const WELCOME_PATHS = ["/welcome", "/welcome/secret", "/welcome/file"];

function isWelcomePath(path) {
  return WELCOME_PATHS.includes(path);
}

/** No account in this browser? Send them to /welcome instead of the app. */
function homeForAccount() {
  return hasStoredAccount() ? "/home" : "/welcome";
}

/**
 * Where to land once an account exists. Honours the `?next=` bounce the guard
 * added, but only for internal paths — anything else falls back to the entry
 * point remembered when login was forced, then to /home via /.
 */
export function resumeTarget(query) {
  const next = String(query?.next || "");
  if (next.startsWith("/") && !next.startsWith("//") && !isWelcomePath(next)) return next;
  return takePendingRoute() || "/";
}

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: "/", redirect: homeForAccount },
    {
      // Signed-in landing page. No `meta.public`, so the guard below bounces
      // signed-out visitors to /welcome (with ?next=/home) instead of showing it.
      path: "/home",
      component: () => import("@/views/HomeView.vue"),
      meta: { title: "Home", skeleton: "list" },
    },
    {
      path: "/chat",
      component: () => import("@/views/ChatView.vue"),
      meta: { title: "Chat", skeleton: "inbox" },
    },
    {
      path: "/inin",
      component: () => import("@/views/InviteView.vue"),
      meta: { title: "Invites", skeleton: "detail" },
    },
    {
      path: "/chat/new",
      component: () => import("@/views/ChatNewView.vue"),
      meta: { title: "Start chat", tier: 2, skeleton: "detail" },
    },
    {
      path: "/chat/:conversationId",
      component: () => import("@/views/ChatView.vue"),
      meta: { title: "Chat", tier: 2, skeleton: "conversation" },
    },
    {
      path: "/room/:roomId",
      redirect: (to) => `/chat/dm:${to.params.roomId}`,
    },
    {
      path: "/groups/:groupId",
      redirect: (to) => `/chat/group:${to.params.groupId}`,
    },
    {
      path: "/me",
      component: () => import("@/views/MeView.vue"),
      meta: { title: "Me", skeleton: "detail" },
    },
    {
      path: "/welcome",
      component: () => import("@/views/WelcomeView.vue"),
      meta: { title: "Welcome", skeleton: "detail", public: true, welcomeOnly: true },
    },
    {
      // The login flow lives on /welcome now; these two stay as entry points
      // for old links and preselect the method.
      path: "/welcome/secret",
      redirect: (to) => ({ path: "/welcome", query: { ...to.query, method: "secret" } }),
    },
    {
      path: "/welcome/file",
      redirect: (to) => ({ path: "/welcome", query: { ...to.query, method: "file" } }),
    },
    {
      path: "/call/:peerPubkey",
      component: () => import("@/views/CallView.vue"),
      meta: { title: "Call", tier: 2, skeleton: "full" },
    },
    {
      path: "/settings",
      component: () => import("@/views/SettingsView.vue"),
      meta: { title: "Settings", skeleton: "list" },
    },
    {
      path: "/rabta-sync",
      component: () => import("@/views/RabtaSyncView.vue"),
      meta: { title: "Rabta Server Sync", skeleton: "list" },
    },
    {
      path: "/notifications",
      redirect: "/integrations/ntfy",
    },
    {
      path: "/integrations",
      component: () => import("@/views/IntegrationsView.vue"),
      meta: { title: "Integrations", skeleton: "list" },
    },
    {
      path: "/integrations/gupt-mark",
      component: () => import("@/views/GuptMarkIntegrationView.vue"),
      meta: { title: "gupt-mark", skeleton: "detail" },
    },
    {
      path: "/integrations/ntfy",
      component: () => import("@/views/NtfyIntegrationView.vue"),
      meta: { title: "Ntfy", skeleton: "detail" },
    },
    {
      path: "/integrations/dm-notifier",
      component: () => import("@/views/DmNotifierIntegrationView.vue"),
      meta: { title: "DM notifier", skeleton: "detail" },
    },
    {
      path: "/integrations/bots",
      component: () => import("@/views/BotsIntegrationView.vue"),
      meta: { title: "Build your own bot", skeleton: "detail" },
    },
    {
      path: "/integrations/backup-node",
      component: () => import("@/views/BackupNodeIntegrationView.vue"),
      meta: { title: "Local backup node", skeleton: "detail" },
    },
    {
      // Stats used to be its own page; relay health and cache now live in the
      // Relays and Data tabs of Settings.
      path: "/stats",
      redirect: { path: "/settings", query: { tab: "relays" } },
    },
    {
      path: "/profile/:pubkey",
      component: () => import("@/views/ProfileView.vue"),
      // Public metadata is readable by anyone; only the "Message" action on it
      // needs an account, and that button is disabled without one.
      meta: { title: "Profile", tier: 2, skeleton: "detail", public: true },
    },
    {
      path: "/donate",
      component: () => import("@/views/DonationTimerView.vue"),
      meta: { title: "Support gupt", skeleton: "detail", public: true },
    },
    {
      path: "/bookmarks",
      component: () => import("@/views/BookmarksView.vue"),
      meta: { title: "Bookmarks", skeleton: "list" },
    },
    {
      path: "/bookmarks/new",
      component: () => import("@/views/BookmarkDetailView.vue"),
      meta: { title: "New Bookmark", skeleton: "detail" },
    },
    {
      path: "/bookmarks/:id",
      component: () => import("@/views/BookmarkDetailView.vue"),
      meta: { title: "Bookmark Details", skeleton: "detail" },
    },
    {
      path: "/passwords",
      component: () => import("@/views/PasswordsView.vue"),
      meta: { title: "Passwords", skeleton: "list" },
    },
    {
      path: "/passwords/new",
      component: () => import("@/views/PasswordDetailView.vue"),
      meta: { title: "New Password", skeleton: "detail" },
    },
    {
      path: "/passwords/:id",
      component: () => import("@/views/PasswordDetailView.vue"),
      meta: { title: "Password Details", skeleton: "detail" },
    },
    {
      path: "/notes",
      component: () => import("@/views/NotesView.vue"),
      meta: { title: "Notes", skeleton: "list" },
    },
    {
      path: "/notes/new",
      component: () => import("@/views/NoteDetailView.vue"),
      meta: { title: "New Note", skeleton: "detail" },
    },
    {
      path: "/notes/:id",
      component: () => import("@/views/NoteDetailView.vue"),
      meta: { title: "Note Details", skeleton: "detail" },
    },
    {
      path: "/contacts",
      component: () => import("@/views/ContactsView.vue"),
      meta: { title: "Contacts", skeleton: "list" },
    },
    {
      path: "/contacts/new",
      component: () => import("@/views/ContactDetailView.vue"),
      meta: { title: "New Contact", skeleton: "detail" },
    },
    {
      path: "/contacts/:id",
      component: () => import("@/views/ContactDetailView.vue"),
      meta: { title: "Contact Details", skeleton: "detail" },
    },
    {
      path: "/tasks",
      component: () => import("@/views/TasksView.vue"),
      meta: { title: "Tasks", skeleton: "list" },
    },
    {
      path: "/tasks/new",
      component: () => import("@/views/TaskDetailView.vue"),
      meta: { title: "New Task", skeleton: "detail" },
    },
    {
      path: "/tasks/:id",
      component: () => import("@/views/TaskDetailView.vue"),
      meta: { title: "Task Details", skeleton: "detail" },
    },
    {
      path: "/routine",
      component: () => import("@/views/RoutineView.vue"),
      meta: { title: "Routine", skeleton: "list" },
    },
    {
      path: "/feed",
      component: () => import("@/views/FeedView.vue"),
      meta: { title: "Feed", skeleton: "list" },
    },
    {
      path: "/feed/new",
      component: () => import("@/views/FeedDetailView.vue"),
      meta: { title: "New Post", skeleton: "detail" },
    },
    {
      path: "/feed/:id",
      component: () => import("@/views/FeedDetailView.vue"),
      meta: { title: "Post", skeleton: "detail" },
    },
    {
      path: "/bots",
      component: () => import("@/views/BotsView.vue"),
      meta: { title: "Bots", skeleton: "list" },
    },
    {
      path: "/hotlink/bookmark",
      component: () => import("@/views/HotlinkBookmarkView.vue"),
      // Public on purpose: gupt-mark lands here in a fresh tab that has no
      // session. The view queues the link for the next signed-in visit.
      meta: { title: "Add bookmark", skeleton: "detail", public: true },
    },
    {
      // Unknown, deprecated or mistyped paths land on the app's home instead
      // of a blank page. "/" resolves through homeForAccount on navigation.
      path: "/:pathMatch(.*)*",
      redirect: "/",
    },
  ],
});

router.beforeEach(async (to, from) => {
  // A draft in progress gets one chance to stop the navigation.
  if (!(await confirmNavigation(to))) return false;

  resolveRouteTransition(to, from);

  // The key is memory-only and the vault lives in IndexedDB, so the unlock is
  // async. Wait for it before deciding between /welcome and a real page, or
  // every reload flashes the onboarding screen. `init()` is memoised, so this
  // costs nothing after the first navigation.
  const pinia = getActivePinia();
  if (pinia) {
    try {
      await useIdentityStore(pinia).init();
    } catch {
      // A broken vault means no account; /welcome is the safe destination.
    }
  }

  const account = hasStoredAccount();

  // One account per browser. Anything that signs with your key needs it, so
  // gate on `meta.public` rather than a denylist: a new route defaults to
  // gated, which is the safe failure mode for an identity app. Public routes
  // are the ones that work with no account — public profiles, /welcome and donations.
  if (!account && !to.meta.public) {
    // The destination may not survive the query chain (the welcome chooser's
    // method links drop ?next=), so it is remembered here for the post-login
    // retract.
    rememberPendingRoute(to.fullPath);
    return { path: "/welcome", query: to.fullPath === "/" ? {} : { next: to.fullPath } };
  }

  // /welcome is onboarding. Once an account exists there is nothing to
  // onboard, so it gets out of the way.
  if (account && to.meta.welcomeOnly) return "/home";
});

export default router;

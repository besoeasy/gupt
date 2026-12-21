import {
  Bookmark,
  Bot,
  CircleCheckBig,
  FileText,
  KeyRound,
  MessageCircle,
  Newspaper,
  Plug,
  RefreshCw,
  Settings,
  UserRound,
  Users,
} from "@/icons";

/**
 * Single source of truth for Gupt's top-level destinations.
 * Shared by Home's balanced 4/4/4 Command Desk grid and the global
 * Cmd/Ctrl+K command palette.
 */
export const HOME_NAV_GROUPS = [
  {
    label: "Talk & feed",
    items: [
      { name: "Chat", to: "/chat", icon: MessageCircle, accent: "var(--app-primary)" },
      { name: "Contacts", to: "/contacts", icon: Users, accent: "var(--app-accent-share)" },
      { name: "Feed", to: "/feed", icon: Newspaper, accent: "var(--app-info)" },
      { name: "Bots", to: "/bots", icon: Bot, accent: "var(--app-success)" },
    ],
  },
  {
    label: "Your space",
    items: [
      { name: "Notes", to: "/notes", icon: FileText, accent: "var(--app-warning)" },
      {
        name: "Passwords",
        to: "/passwords",
        icon: KeyRound,
        accent: "var(--app-warning-strong)",
      },
      {
        name: "Bookmarks",
        to: "/bookmarks",
        icon: Bookmark,
        accent: "var(--app-accent-heart)",
      },
      {
        name: "Tasks",
        to: "/tasks",
        icon: CircleCheckBig,
        accent: "var(--app-success)",
      },
    ],
  },
  {
    label: "Profile & system",
    items: [
      { name: "Me", to: "/me", icon: UserRound, accent: "var(--app-text)" },
      { name: "Integrations", to: "/integrations", icon: Plug, accent: "var(--app-primary)" },
      { name: "Settings", to: "/settings", icon: Settings, accent: "var(--app-text)" },
      { name: "Rabta Sync", to: "/rabta-sync", icon: RefreshCw, accent: "var(--app-success)" },
    ],
  },
];

export const HOME_INTEGRATIONS = [
  {
    name: "gupt-mark",
    tagline: "Browser bookmarklet",
    description: "Save the page you're on straight from your bookmarks bar.",
    to: "/integrations/gupt-mark",
  },
  {
    name: "DM notifier",
    tagline: "For AI agents",
    description: "A prompt that builds an encrypted DM notifier for your agent.",
    to: "/integrations/dm-notifier",
  },
  {
    name: "Bot template",
    tagline: "Build your own bot",
    description: "Working bots — media, prices, music — to copy and extend.",
    to: "/integrations/bots",
  },
  {
    name: "Backup node",
    tagline: "Local backup server",
    description: "Run your own off-device backup, made for your key.",
    to: "/integrations/backup-node",
  },
];

/**
 * Deterministic daily index so the spotlight rotates smoothly once a day
 * instead of flickering on every visit to Home.
 */
export function dailySpotlightIndex(nowMs = Date.now(), count = HOME_INTEGRATIONS.length) {
  if (!count) return 0;
  const d = new Date(nowMs);
  const start = new Date(d.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((d - start) / 86400000);
  return ((dayOfYear % count) + count) % count;
}

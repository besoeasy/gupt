<script setup>
import { computed } from "vue";

import ChatConversationCard from "@/components/chatv2/ChatConversationCard.vue";
import ChatMessageBubble from "@/components/chatv2/ChatMessageBubble.vue";
import CallEventLine from "@/components/chat/CallEventLine.vue";
import CallControls from "@/components/call/CallControls.vue";
import FeedPostCard from "@/components/FeedPostCard.vue";
import RoboAvatar from "@/components/RoboAvatar.vue";
import PasswordDetailRead from "@/components/passwords/PasswordDetailRead.vue";
import NoteDetailRead from "@/components/notes/NoteDetailRead.vue";
import RelayCard from "@/components/settings/RelayCard.vue";
import MePublicKeyCard from "@/components/me/MePublicKeyCard.vue";
import PinStrengthMeter from "@/components/PinStrengthMeter.vue";
import { useProfileStore } from "@/stores/profiles";

// Dummy keys: deterministic 64-hex expansions of labels, so the generated
// avatars look like real keys. No real account, message or credential is
// ever rendered here.
function fakeKey(label) {
  let seed = 2166136261;
  for (const ch of label) {
    seed ^= ch.charCodeAt(0);
    seed = Math.imul(seed, 16777619);
  }
  let state = seed >>> 0 || 1;
  let out = "";
  while (out.length < 64) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    out += (state >>> 0).toString(16).padStart(8, "0");
  }
  return out.slice(0, 64);
}
const pk = fakeKey;
const MARA = fakeKey("mara-voss-dummy");
const JONAS = fakeKey("jonas-keller-dummy");
const GROUP = fakeKey("weekend-crew-dummy");
const BOT = fakeKey("deploy-bot-dummy");
const ME = fakeKey("me-dummy");

const now = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

// Seed the profile store so FeedPostCard shows names instead of
// deriving them from the key — and never touches the network.
const profiles = useProfileStore();
profiles.profiles[MARA] = { name: "Mara Voss", about: "", picture: "", status: "" };
profiles.profiles[JONAS] = { name: "Jonas Keller", about: "", picture: "", status: "" };
profiles.profiles[ME] = { name: "You", about: "", picture: "", status: "" };

const scene = computed(() => new URLSearchParams(window.location.search).get("scene") || "chat");

const conversations = [
  {
    id: pk("aa01"),
    peerPubkey: MARA,
    displayName: "Mara Voss",
    secondaryLabel: "the relay finally answered — look at that score",
    ageLabel: "2m",
    unreadCount: 3,
    pinned: true,
    isTrusted: true,
    lastMessageMine: false,
  },
  {
    id: GROUP,
    isGroup: true,
    avatarKey: GROUP,
    displayName: "Weekend crew",
    secondaryLabel: "Jonas: train at 9, platform 4",
    ageLabel: "1h",
    unreadCount: 0,
    lastMessageMine: false,
  },
  {
    id: pk("bb72"),
    peerPubkey: JONAS,
    displayName: "Jonas Keller",
    secondaryLabel: "Sent the files, check your vault",
    ageLabel: "09:41",
    unreadCount: 0,
    lastMessageMine: true,
  },
  {
    id: BOT,
    peerPubkey: BOT,
    displayName: "Deploy Bot",
    secondaryLabel: "backup node: 42 events durable on 3 relays",
    ageLabel: "Tue",
    unreadCount: 0,
    lastMessageMine: false,
  },
  {
    id: fakeKey("book-club-group-dummy"),
    isGroup: true,
    avatarKey: fakeKey("book-club-group-dummy"),
    displayName: "Book club",
    secondaryLabel: "Mara: chapter 9 broke me",
    ageLabel: "Wed",
    unreadCount: 0,
    lastMessageMine: false,
  },
  {
    id: fakeKey("backup-bot-dummy"),
    peerPubkey: fakeKey("backup-bot-dummy"),
    displayName: "Backup Bot",
    secondaryLabel: "nightly stream renewal ok · 100-day streams",
    ageLabel: "Mon",
    unreadCount: 0,
    lastMessageMine: false,
  },
];

const messages = [
  {
    mine: false,
    senderName: "Mara Voss",
    senderAvatar: MARA,
    message: {
      id: pk("d001"),
      type: "text",
      sender: MARA,
      text: "No phone number, no email — and it just works? I sent this from a browser tab I opened thirty seconds ago.",
      ts: now - 26 * MIN,
      status: "sent",
    },
  },
  {
    mine: true,
    message: {
      id: pk("d002"),
      type: "text",
      sender: ME,
      text: "Exactly. My identity is a keypair my device derived. The relay only ever sees ciphertext.",
      replyTo: pk("d001"),
      replyExcerpt: "No phone number, no email — and it just works?",
      ts: now - 21 * MIN,
      status: "sent",
      readByPeer: true,
    },
  },
  {
    mine: false,
    senderName: "Mara Voss",
    senderAvatar: MARA,
    isConsecutive: true,
    message: {
      id: pk("d003"),
      type: "text",
      sender: MARA,
      text: "And the call yesterday without any app installed still feels illegal. In a good way.",
      ts: now - 19 * MIN,
      status: "sent",
      reactions: [
        { emoji: "❤️", count: 2 },
        { emoji: "🔥", count: 1 },
      ],
    },
  },
  {
    mine: true,
    message: {
      id: pk("d004"),
      type: "text",
      sender: ME,
      text: "And I sent you a voice note earlier — on the relays it is ciphertext too, keys only inside the message.",
      ts: now - 6 * MIN,
      status: "sent",
      readByPeer: true,
    },
  },
];

const callLine = {
  text: "Video call · 12m 04s",
  outcome: "ended",
  media: { video: true },
  mine: false,
};

const feedPosts = [
  {
    mine: false,
    post: {
      id: pk("f001"),
      pubkey: MARA,
      text: "Self-hosted a relay on a spare mini-PC this morning. One command, ciphertext only, and my history now survives every public node going down at once. This is how messaging should have worked all along.",
      createdAt: now - 3 * HOUR,
      updatedAt: now - 3 * HOUR,
      expiresAt: now + 26 * HOUR,
      media: [],
    },
    commentCount: 4,
    reactionCounts: { "❤️": 12, "🔥": 5 },
    myReaction: "❤️",
  },
  {
    mine: true,
    post: {
      id: pk("f002"),
      pubkey: ME,
      text: "Day 30 of no phone number attached to anything. Passwords, notes, bookmarks — all in the same encrypted vault, synced by the relays I choose. Nothing to migrate, nobody to notify.",
      createdAt: now - 1 * DAY - 2 * HOUR,
      updatedAt: now - 1 * DAY - 1 * HOUR,
      media: [],
    },
    commentCount: 2,
    reactionCounts: { "👍": 3 },
    myReaction: "",
  },
];

const vaultForm = {
  username: "mara@example.com",
  email: "mara@example.com",
  password: "dummy-password-never-used",
  uris: ["https://mail.example.com/inbox"],
  notes: "Recovery codes live in the paper notebook, drawer two.",
  tags: ["mail", "daily"],
};

const noteForm = { tags: ["ideas", "relay"] };
const noteBody = `Relay wish-list
- a public node that publishes its retention policy
- one-tap export of my streams before they expire
- battery mode that still answers reads on a solar node`;

const relays = [
  {
    url: "https://relay-one.example.com",
    label: "relay-one.example.com",
    tier: "good",
    score: 8.7,
    latencyMs: 84,
    publishRate: 100,
    queryRate: 98,
    connectRate: 100,
    stats: { publishOk: 214, publishTotal: 214, avgPublishMs: 91, queryOk: 402, queryTotal: 410, avgQueryMs: 76, connectOk: 38, connectTotal: 38, avgConnectMs: 64 },
  },
  {
    url: "https://solar-node.example.org",
    label: "solar-node.example.org",
    tier: "degraded",
    score: 5.4,
    latencyMs: 312,
    publishRate: 62,
    queryRate: 91,
    connectRate: 80,
    batteryMode: "read_only",
    stats: { publishOk: 58, publishTotal: 94, avgPublishMs: 340, queryOk: 180, queryTotal: 198, avgQueryMs: 288, connectOk: 21, connectTotal: 26, avgConnectMs: 301 },
  },
  {
    url: "https://old-attic.example.net",
    label: "old-attic.example.net",
    tier: "offline",
    score: 1.9,
    latencyMs: 0,
    publishRate: 0,
    queryRate: 4,
    connectRate: 0,
    lastError: "connect timeout after 4000 ms",
    stats: { publishOk: 3, publishTotal: 41, avgPublishMs: 3900, queryOk: 9, queryTotal: 52, avgQueryMs: 2100, connectOk: 2, connectTotal: 44, avgConnectMs: 3950 },
  },
];
</script>

<template>
  <main class="shot-page">
    <!-- CHAT -->
    <section v-if="scene === 'chat'" class="shot chat-shot" data-shot>
      <header class="shot__head">
        <p class="shot__eyebrow">GUPT · dummy data</p>
        <h1>Encrypted chat — no number, no email, no account</h1>
        <p class="shot__sub">
          1:1s and groups, replies, reactions, read ticks and peer-to-peer calls. Relays only ever carry ciphertext.
        </p>
      </header>

      <div class="chat-shot__layout">
        <aside class="chat-shot__list">
          <ChatConversationCard
            v-for="(conv, i) in conversations"
            :key="conv.id"
            :conv="conv"
            :active="i === 0"
          />
        </aside>

        <div class="chat-shot__thread">
          <div class="chat-shot__peer">
            <RoboAvatar :pubkey="MARA" size="md" rounded="xl" />
            <div>
              <p class="chat-shot__peer-name">Mara Voss</p>
              <p class="chat-shot__peer-state"><span class="shot-dot" /> active now · keypair identity</p>
            </div>
          </div>

          <ChatMessageBubble
            v-for="row in messages"
            :key="row.message.id"
            :message="row.message"
            :mine="row.mine"
            :sender-name="row.senderName || ''"
            :sender-avatar="row.senderAvatar || ''"
            :show-sender-name="Boolean(row.senderName)"
            :is-consecutive="Boolean(row.isConsecutive)"
          />
          <CallEventLine :message="callLine" />

          <div class="chat-shot__compose">
            <span class="chat-shot__compose-box">Message Mara…</span>
            <span class="chat-shot__compose-hint">Enter ↵ to send · dummy composer</span>
          </div>
        </div>
      </div>
    </section>

    <!-- FEED -->
    <section v-else-if="scene === 'feed'" class="shot feed-shot" data-shot>
      <header class="shot__head">
        <p class="shot__eyebrow">GUPT · dummy data</p>
        <h1>Feed from keys you chose, not accounts you rent</h1>
        <p class="shot__sub">Global, Trusted and Mine tabs. Expiring posts, comments and one reaction per person.</p>
      </header>
      <FeedPostCard
        v-for="row in feedPosts"
        :key="row.post.id"
        :post="row.post"
        :mine="row.mine"
        :comment-count="row.commentCount"
        :reaction-counts="row.reactionCounts"
        :my-reaction="row.myReaction"
      />
    </section>

    <!-- VAULT -->
    <section v-else-if="scene === 'vault'" class="shot vault-shot" data-shot>
      <header class="shot__head">
        <p class="shot__eyebrow">GUPT · dummy data</p>
        <h1>Passwords, notes &amp; 2FA — encrypted on this device</h1>
        <p class="shot__sub">Live TOTP, masked secrets and one-tap copy. Everything syncs as encrypted streams over relays you pick.</p>
      </header>
      <div class="vault-shot__layout">
        <PasswordDetailRead
          :form="vaultForm"
          :show-password="false"
          :totp-code="'482913'"
          :totp-remain="17"
        />
        <NoteDetailRead :form="noteForm" :body-text="noteBody" />
      </div>
    </section>

    <!-- RELAYS -->
    <section v-else-if="scene === 'relays'" class="shot relays-shot" data-shot>
      <header class="shot__head">
        <p class="shot__eyebrow">GUPT · dummy data</p>
        <h1>Relay health, scored from real sends</h1>
        <p class="shot__sub">Send score, latency and success rates over 90 days. Self-hosted relays earn their place like everyone else.</p>
      </header>
      <div class="relays-shot__grid">
        <RelayCard v-for="(relay, i) in relays" :key="relay.url" :relay="relay" :index="i" />
      </div>
    </section>

    <!-- CALL -->
    <section v-else-if="scene === 'call'" class="shot call-shot" data-shot>
      <header class="shot__head">
        <p class="shot__eyebrow">GUPT · dummy data</p>
        <h1>Voice &amp; video straight between devices</h1>
        <p class="shot__sub">WebRTC media never touches a server — relays carry only the ringing.</p>
      </header>
      <div class="call-shot__stage">
        <RoboAvatar :pubkey="MARA" size="hero" rounded="3xl" />
        <p class="call-shot__name">Mara Voss</p>
        <p class="call-shot__state">12:04 · RTT 38 ms · loss 0%</p>
        <CallControls :show-call-controls="true" :is-active="true" :can-screen-share="true" :is-video-call="true" />
        <p class="call-shot__mini-label">Incoming call</p>
        <CallControls :is-incoming="true" />
      </div>
    </section>

    <!-- IDENTITY -->
    <section v-else class="shot identity-shot" data-shot>
      <header class="shot__head">
        <p class="shot__eyebrow">GUPT · dummy data</p>
        <h1>Your identity is a keypair, not a signup form</h1>
        <p class="shot__sub">Secret phrase + PIN, derived on-device with Argon2id. Avatars are drawn from the public key itself.</p>
      </header>
      <div class="identity-shot__layout">
        <div class="identity-shot__avatars">
          <RoboAvatar :pubkey="MARA" size="hero" rounded="3xl" />
          <RoboAvatar :pubkey="JONAS" size="xl" rounded="2xl" />
          <RoboAvatar :pubkey="BOT" size="lg" rounded="xl" />
          <RoboAvatar :group-id="GROUP" size="md" rounded="xl" />
          <RoboAvatar :pubkey="ME" size="sm" rounded="md" />
        </div>
        <div class="identity-shot__rows">
          <MePublicKeyCard :pubkey-hex="ME" :is-ready="true" />
          <PinStrengthMeter :bits="48" suffix=" · example PIN" />
          <PinStrengthMeter :bits="96" suffix=" · example passphrase" />
          <p class="identity-shot__note">
            No recovery flow, no reset email — forget both factors and the vault is gone. That is the point.
          </p>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.shot-page {
  min-height: 100dvh;
  padding: var(--app-space-6) var(--app-space-5);
  background: var(--app-bg);
  color: var(--app-text);
}

.shot {
  max-width: 72rem;
  margin-inline: auto;
  padding: var(--app-space-6);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-lg);
  background: var(--app-bg-soft);
}

.shot__head {
  margin-bottom: var(--app-space-6);
}

.shot__eyebrow {
  font-family: var(--font-sans);
  font-size: var(--app-text-meta);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-primary);
}

.shot__head h1 {
  margin-top: var(--app-space-2);
  font-size: var(--app-text-display);
  font-weight: 600;
  letter-spacing: var(--app-tracking-display);
}

.shot__sub {
  max-width: 42rem;
  margin-top: var(--app-space-2);
  font-size: var(--app-text-body);
  line-height: var(--app-leading-body);
  color: var(--app-muted);
}

/* chat */

.chat-shot__layout {
  display: grid;
  grid-template-columns: 21rem minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.chat-shot__list {
  border-right: 1px solid var(--app-border);
}

.chat-shot__thread {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-1);
  padding: var(--app-space-4);
}

.chat-shot__peer {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-3);
}

/* Stage bubbles at reading width, as the routed chat column does. */
.chat-shot__thread :deep(.chat-message-bubble) {
  max-width: 34rem;
}

.chat-shot__thread :deep(.chat-message-bubble--mine) {
  align-self: flex-end;
}


.chat-shot__peer-name {
  font-size: var(--app-text-body);
  font-weight: 600;
}

.chat-shot__peer-state {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-mono);
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.shot-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--app-success);
}

.chat-shot__compose {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  margin-top: var(--app-space-3);
  padding: var(--app-space-3);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-bg-soft);
}

.chat-shot__compose-box {
  font-size: var(--app-text-body);
  color: var(--app-placeholder);
}

.chat-shot__compose-hint {
  font-family: var(--font-mono);
  font-size: var(--app-text-meta);
  color: var(--app-muted-2);
}

/* vault */

.vault-shot__layout {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: var(--app-space-5);
  align-items: start;
}

/* relays */

.relays-shot__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--app-space-4);
}

/* call */

.call-shot__stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--app-space-3);
  padding: var(--app-space-6);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}

.call-shot__name {
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
}

.call-shot__state {
  font-family: var(--font-mono);
  font-size: var(--app-text-meta);
  color: var(--app-muted);
}

.call-shot__stage :deep(.call__footer) {
  width: 100%;
  margin-top: var(--app-space-4);
}

.call-shot__mini-label {
  margin-top: var(--app-space-5);
  font-family: var(--font-sans);
  font-size: var(--app-text-meta);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

/* identity */

.identity-shot__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
  gap: var(--app-space-6);
  align-items: center;
}

.identity-shot__avatars {
  display: flex;
  align-items: flex-end;
  gap: var(--app-space-4);
}

.identity-shot__rows {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}

.identity-shot__note {
  font-size: var(--app-text-body);
  line-height: var(--app-leading-body);
  color: var(--app-text-soft);
}

/* ?static=1 or reduced motion: freeze showcase entrances for a clean capture. */
html[data-shot-static] *,
html[data-shot-static] *::before,
html[data-shot-static] *::after {
  animation-duration: 1ms !important;
  animation-delay: 0ms !important;
  transition-duration: 1ms !important;
}
</style>

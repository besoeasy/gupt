<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Gamepad2, Share2, ShieldCheck } from "@/icons";
import InvitePermanentPanel from "@/components/invite/InvitePermanentPanel.vue";
import InviteTempPanel from "@/components/invite/InviteTempPanel.vue";
import { api } from "@/lib/api";
import { copyToClipboard } from "@/lib/clipboard";
import { waitForRelayAck } from "@/lib/engine";
import { startAppSync } from "@/lib/sync";
import { publishTempInvite, TEMP_INVITE_DURATIONS } from "@/lib/tempInvite";
import { useIdentityStore } from "@/stores/identity";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();

const activeTab = ref(route.query.type === "permanent" ? "permanent" : "temp");

watch(
  () => route.query.type,
  (type) => {
    if (type === "permanent" || type === "temp") {
      activeTab.value = type;
    }
  },
);

function switchTab(tabId) {
  activeTab.value = tabId;
  void router.replace({ query: { ...route.query, type: tabId } });
}

const copied = ref("");
let copiedTimer = null;

// Gamertag randomizer
const GAMERTAG_PREFIXES = [
  "Shadow", "Cyber", "Neon", "Ghost", "Pixel", "Vortex", "Hyper", "Retro",
  "Alpha", "Zero", "Cosmic", "Iron", "Phantom", "Blaze", "Turbo", "Quantum",
  "Apex", "Frost", "Static", "Titan"
];

const GAMERTAG_SUFFIXES = [
  "Ranger", "Runner", "Sniper", "Striker", "Rider", "Ninja", "Knight", "Player",
  "Pilot", "Falcon", "Viper", "Slayer", "Hunter", "Gamer", "Ace", "Spectre",
  "Samurai", "Operative", "Drifter", "Warden"
];

function getRandomGamertag() {
  const prefix = GAMERTAG_PREFIXES[Math.floor(Math.random() * GAMERTAG_PREFIXES.length)];
  const suffix = GAMERTAG_SUFFIXES[Math.floor(Math.random() * GAMERTAG_SUFFIXES.length)];
  const num = Math.floor(10 + Math.random() * 90);
  return `${prefix}${suffix}_${num}`;
}

const gamertag = ref(getRandomGamertag());

function generateRandomGamertag() {
  gamertag.value = getRandomGamertag();
}

// Temporary invite state
const tempDuration = ref("24h");
const creating = ref(false);
const createError = ref("");
const tempInvite = ref(null);
const tempStatus = ref("");

// Permanent invite state
const localProfile = ref(null);

const tick = ref(Date.now());
let tickTimer = null;
let mounted = true;

function timeLeft(expiresAt) {
  const diff = Number(expiresAt || 0) - tick.value;
  if (diff <= 0) return "expired";
  const minutes = Math.ceil(diff / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

const tempExpiry = computed(() => (tempInvite.value ? timeLeft(tempInvite.value.expiresAt) : ""));


const gameInviteMessage = computed(() => {
  if (!tempInvite.value?.code) return "";
  const duration =
    TEMP_INVITE_DURATIONS.find((item) => item.id === tempDuration.value)?.label || "24 hours";
  const tag = tempInvite.value?.payload?.gamertag || gamertag.value.trim();
  const host = tag ? ` from ${tag}` : "";
  return `🎮 Join my match lobby${host}!\nRoom ticket: ${tempInvite.value.code}\n(Valid for ${duration}. Paste in lobby/chat screen)`;
});

async function createTempInvite() {
  if (creating.value) return;
  creating.value = true;
  createError.value = "";
  tempStatus.value = "";
  try {
    await identity.init();
    if (!identity.isReady) throw new Error("No identity is loaded on this device.");
    const duration =
      TEMP_INVITE_DURATIONS.find((item) => item.id === tempDuration.value) ||
      TEMP_INVITE_DURATIONS[2];
    await startAppSync(identity);
    const profile = await api.getLocalProfile(identity.pubkeyHex).catch(() => null);
    localProfile.value = profile;
    const invite = await publishTempInvite({
      privkeyHex: identity.privkeyHex,
      pubkeyHex: identity.pubkeyHex,
      name: gamertag.value.trim() || profile?.name || identity.profileName || "Player",
      seconds: duration.seconds,
    });
    tempInvite.value = invite;
    tempStatus.value = "publishing";
    waitForRelayAck(invite.eventId, 15000)
      .then(() => {
        if (mounted && tempInvite.value?.eventId === invite.eventId) tempStatus.value = "live";
      })
      .catch(() => {
        if (mounted && tempInvite.value?.eventId === invite.eventId) tempStatus.value = "queued";
      });
  } catch (e) {
    createError.value = e.message || "Could not create the lobby.";
  } finally {
    creating.value = false;
  }
}

async function copyValue(value, key) {
  if (!value) return;
  await copyToClipboard(value);
  copied.value = key;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => (copied.value = ""), 2000);
}

onMounted(async () => {
  tickTimer = setInterval(() => (tick.value = Date.now()), 30000);
  await identity.init();
  if (identity.pubkeyHex) {
    localProfile.value = await api.getLocalProfile(identity.pubkeyHex).catch(() => null);
  }
});

onUnmounted(() => {
  mounted = false;
  clearInterval(tickTimer);
  clearTimeout(copiedTimer);
});
</script>

<template>
  <div class="invite-view">
    <main class="invite-view__main">
      <!-- Page Header -->
      <header class="invite-view__header">
        <div
          class="invite-view__header-icon"
        >
          <Share2 class="invite-view__share2" :stroke-width="2" />
        </div>
        <div class="invite-view__header-text">
          <p class="invite-view__eyebrow">Share</p>
          <h1 class="invite-view__title">Invite &amp; Connect</h1>
          <p class="invite-view__header-lede">
            Choose between an expiring camouflaged lobby or your permanent identity.
          </p>
        </div>
      </header>

      <!-- Segmented Tab Switcher (clearly splitting permanent vs temp) -->
      <div
        class="invite-view__tablist"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'temp'"
          class="invite-view__tab"
          :class="
            activeTab === 'temp'
              ? 'invite-view__tab--selected'
              : 'invite-view__tab--muted'
          "
          @click="switchTab('temp')"
        >
          <Gamepad2
            class="invite-view__tab-icon"
            :class="activeTab === 'temp' ? 'invite-view__tab-icon--success' : 'invite-view__tab-icon--muted'"
            :stroke-width="2"
          />
          <div class="invite-view__tab-text">
            <span>Temporary Lobby</span>
            <span
              class="invite-view__tab-title"
            >
              &middot; Expiring
            </span>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'permanent'"
          class="invite-view__tab-permanent"
          :class="
            activeTab === 'permanent'
              ? 'invite-view__tab--selected-2'
              : 'invite-view__tab--muted-2'
          "
          @click="switchTab('permanent')"
        >
          <ShieldCheck
            class="invite-view__permanent-tab-icon"
            :class="activeTab === 'permanent' ? 'invite-view__permanent-tab-icon--success' : 'invite-view__permanent-tab-icon--muted'"
            :stroke-width="2"
          />
          <div class="invite-view__tab-text-permanent">
            <span>Permanent ID</span>
            <span
              class="invite-view__tab-title-permanent"
            >
              &middot; Lifetime
            </span>
          </div>
        </button>
      </div>

      <!-- TAB 1: TEMPORARY (MATCH LOBBY) -->
      <InviteTempPanel
        v-if="activeTab === 'temp'"
        :temp-invite="tempInvite"
        :temp-status="tempStatus"
        :temp-expiry="tempExpiry"
        :temp-duration="tempDuration"
        :durations="TEMP_INVITE_DURATIONS"
        :gamertag="gamertag"
        :creating="creating"
        :create-error="createError"
        :game-invite-message="gameInviteMessage"
        :copied="copied"
        @select-duration="tempDuration = $event"
        @update:gamertag="gamertag = $event"
        @regenerate-gamertag="generateRandomGamertag"
        @create="createTempInvite"
        @copy="copyValue"
      />

      <!-- TAB 2: PERMANENT (PUBLIC ID) -->
      <InvitePermanentPanel
        v-else-if="activeTab === 'permanent'"
        :local-profile="localProfile"
        :copied="copied"
        @copy="copyValue"
      />

      <!-- Footer -->
      <div class="invite-view__privacy">
        <p class="invite-view__privacy-text">
          Encrypted Invites &middot; Peer Discovery
        </p>
      </div>
    </main>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .invite-view__tab--muted:hover {
    background-color: var(--app-surface-tint-soft);
    color: var(--app-text);
  }
  .invite-view__tab--muted-2:hover {
    background-color: var(--app-surface-tint-soft);
    color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .invite-view__tab-title {
    display: inline;
  }
  .invite-view__tab-title-permanent {
    display: inline;
  }
  .invite-view__tab-text {
    flex-direction: row;
    align-items: center;
    gap: 0.375rem;
  }
  .invite-view__tab-text-permanent {
    flex-direction: row;
    align-items: center;
    gap: 0.375rem;
  }
  .invite-view__main {
    padding-inline: 1.5rem;
  }
}
@media (min-width: 64rem) {
  .invite-view__main {
    padding-inline: 2rem;
  }
}
.invite-view__main {
  margin-inline: auto;
  width: 100%;
  max-width: 72rem;
  padding-inline: 1rem;
  padding-block: 1.5rem;
}
.invite-view__header-lede {
  text-overflow: ellipsis;
  overflow: hidden;
  margin-top: 4px;
  font-size: var(--app-text-meta);
  line-height: 1.55;
  color: var(--app-muted);
  white-space: normal;
}
.invite-view__tablist {
  grid-template-columns: repeat(2,minmax(0,1fr));
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset-strong);
  display: flex;
  gap: var(--app-space-6);
  margin-bottom: var(--app-space-6);
  padding: 0;
  border: 0;
  border-bottom: 1px solid var(--app-border);
  border-radius: 0;
  background: transparent;
}
.invite-view__header {
  display: flex;
  align-items: center;
  gap: var(--app-space-3);
  padding-bottom: var(--app-space-6);
  border-bottom: 1px solid var(--app-border);
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}
.invite-view__header-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-border-quiet);
  background-color: var(--app-surface-inset);
  width: 44px;
  height: 44px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-success-soft);
  color: var(--app-success);
}
.invite-view__tab-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
}
.invite-view__tab-text-permanent {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
}
.invite-view__tab-title {
  display: none;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.05em;
  color: var(--app-success);
  text-transform: uppercase;
}
.invite-view__tab-title-permanent {
  display: none;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.05em;
  color: var(--app-muted);
  text-transform: uppercase;
}
.invite-view__tab {
  display: inline-flex;
  min-height: 44px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: var(--app-radius-lg);
  padding-inline: 0.75rem;
  padding-block: 0.5rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 600;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .2s;
}
.invite-view__tab-permanent {
  display: inline-flex;
  min-height: 44px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: var(--app-radius-lg);
  padding-inline: 0.75rem;
  padding-block: 0.5rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 600;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .2s;
}
.invite-view__tab-icon {
  height: 0.875rem;
  width: 0.875rem;
  flex-shrink: 0;
}
.invite-view__permanent-tab-icon {
  height: 0.875rem;
  width: 0.875rem;
  flex-shrink: 0;
}
.invite-view__share2 {
  width: 16px;
  height: 16px;
}
.invite-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  overflow-y: auto;
  background-color: var(--app-bg);
  padding-bottom: 4rem;
  color: var(--app-text);
}
.invite-view__header-text {
  min-width: 0;
}
:where(.invite-view__main>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1.25rem;
}
.invite-view__title {
  text-overflow: ellipsis;
  overflow: hidden;
  font-size: var(--app-text-display);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: var(--app-tracking-display);
  color: var(--app-text);
  white-space: normal;
}
.invite-view__tab--selected {
  border-style: solid;
  border-width: 1px;
  background-color: var(--app-surface-raised);
  color: var(--app-text);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  border-color: color-mix(in oklab,var(--app-border-strong) 80%,transparent);
}
.invite-view__tab--muted {
  border-style: solid;
  border-width: 1px;
  border-color: transparent;
  color: var(--app-text-soft);
}
.invite-view__tab--selected-2 {
  border-style: solid;
  border-width: 1px;
  background-color: var(--app-surface-raised);
  color: var(--app-text);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  border-color: color-mix(in oklab,var(--app-border-strong) 80%,transparent);
}
.invite-view__tab--muted-2 {
  border-style: solid;
  border-width: 1px;
  border-color: transparent;
  color: var(--app-text-soft);
}
.invite-view__privacy {
  padding-top: 2rem;
  padding-bottom: 1rem;
  padding-block: var(--app-space-6);
  border-top: 1px solid var(--app-border);
  text-align: center;
}
.invite-view__privacy-text {
  font-family: var(--font-mono);
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  margin: 0;
  font-size: 9px;
  letter-spacing: var(--app-tracking-label);
  color: var(--app-muted-2);
}
.invite-view__tab-icon--success {
  color: var(--app-success);
}
.invite-view__permanent-tab-icon--success {
  color: var(--app-success);
}
.invite-view__tab-icon--muted {
  color: var(--app-muted);
}
.invite-view__permanent-tab-icon--muted {
  color: var(--app-muted);
}
.invite-view__tab:active {
  scale: .98;
}
.invite-view__tab-permanent:active {
  scale: .98;
}
[data-theme="light"] .invite-view__tab--muted {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__tab--muted-2 {
  color: var(--app-muted);
}
[data-theme="light"] .invite-view__privacy-text {
  color: var(--app-text-soft);
}
.invite-view__eyebrow {
  margin: 0 0 4px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.invite-view__tab {
  position: relative;
  justify-content: flex-start;
  gap: 8px;
  min-height: 44px;
  padding: 12px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.invite-view__tab-permanent {
  position: relative;
  justify-content: flex-start;
  gap: 8px;
  min-height: 44px;
  padding: 12px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: var(--app-muted-2);
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.invite-view__tab::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform var(--app-dur-base) var(--app-ease-emphasized);
}
.invite-view__tab-permanent::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform var(--app-dur-base) var(--app-ease-emphasized);
}
.invite-view__tab--selected {
  border: 0;
  background: transparent;
  box-shadow: none;
  color: var(--app-text);
}
.invite-view__tab--selected-2 {
  border: 0;
  background: transparent;
  box-shadow: none;
  color: var(--app-text);
}
.invite-view__tab--selected::after {
  transform: scaleX(1);
  animation: ledger-draw var(--app-dur-slow) var(--app-ease-emphasized) both;
}
.invite-view__tab--selected-2::after {
  transform: scaleX(1);
  animation: ledger-draw var(--app-dur-slow) var(--app-ease-emphasized) both;
}
.invite-view__tab-icon {
  width: 14px;
  height: 14px;
}
.invite-view__permanent-tab-icon {
  width: 14px;
  height: 14px;
}
.invite-view__tab-text {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}
.invite-view__tab-text-permanent {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
}
.invite-view__tab-title {
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--app-muted-2);
}
.invite-view__tab-title-permanent {
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--app-muted-2);
}
@media (min-width: 40rem) {
  .invite-view__header {
    gap: var(--app-space-4);
  }
}
@media (max-width: 30rem) {
  .invite-view__title {
    font-size: 26px;
  }
  .invite-view__tablist {
    gap: var(--app-space-5);
  }
}
@media (hover: hover) {
  .invite-view__tab:hover {
    color: var(--app-text);
  }
  .invite-view__tab-permanent:hover {
    color: var(--app-text);
  }
}
@media (prefers-reduced-motion: reduce) {
  .invite-view__header {
    animation: none;
  }
  .invite-view__tab--selected::after {
    animation: none;
  }
  .invite-view__tab--selected-2::after {
    animation: none;
  }
  .invite-view__tab {
    transition: none;
  }
  .invite-view__tab-permanent {
    transition: none;
  }
  .invite-view__tab::after {
    transition: none;
  }
  .invite-view__tab-permanent::after {
    transition: none;
  }
}
</style>

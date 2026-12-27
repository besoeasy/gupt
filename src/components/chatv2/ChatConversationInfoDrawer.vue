<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import {
  X,
  ShieldCheck,
  Radio,
  Server,
  Activity,
  Copy,
  Check,
  ExternalLink,
  UserRound,
  UserPlus,
  Users,
  Database,
  RefreshCw,
  Timer,
} from "@/icons";
import RoboAvatar from "@/components/RoboAvatar.vue";
import { shortId } from "@/lib/crypto";
import { copyToClipboard } from "@/lib/clipboard";
import { formatTimeAgo } from "@/lib/lastSeen";
import {
  CHAT_TIMER_DEFAULT_SEC,
  chatTimerLabel,
} from "@/lib/chatTimer";
import ChatTimerPresetGrid from "@/components/chatv2/ChatTimerPresetGrid.vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  isGroup: { type: Boolean, default: false },
  title: { type: String, default: "" },
  peerPubkey: { type: String, default: "" },
  peerAvatar: { type: String, default: "" },
  groupAvatar: { type: String, default: "" },
  group: { type: Object, default: () => ({}) },
  displayName: { type: Function, required: true },
  lastSeenLabel: { type: String, default: "" },
  lastActivitySec: { type: Number, default: null },
  peerBio: { type: String, default: "" },
  peerWebsite: { type: String, default: "" },
  relayEventCount: { type: Number, default: null },
  relayLatencyMs: { type: Number, default: null },
  relayNodeId: { type: String, default: "" },
  syncParity: { type: String, default: "synced" },
  syncParityLabel: { type: String, default: "" },
  loadingEnrichment: { type: Boolean, default: false },
  memberSeenAt: { type: Map, default: () => new Map() },
  selfPubkey: { type: String, default: "" },
  timerSec: { type: Number, default: CHAT_TIMER_DEFAULT_SEC },
  isContact: { type: Boolean, default: false },
  contactState: { type: String, default: "" },
  contactSaving: { type: Boolean, default: false },
  contactSaved: { type: Boolean, default: false },
  requestSaving: { type: Boolean, default: false },
});

const emit = defineEmits([
  "close",
  "refresh",
  "update:timer",
  "add-contact",
  "send-contact-request",
  "view-profile",
]);

const copiedKey = ref(false);

async function handleCopyKey(key) {
  if (!key) return;
  await copyToClipboard(key);
  copiedKey.value = true;
  setTimeout(() => {
    copiedKey.value = false;
  }, 2000);
}

function memberActivity(pk) {
  if (pk === props.selfPubkey) return "You";
  const ts = props.memberSeenAt.get(pk);
  if (!ts) return "Offline";
  return `Seen ${formatTimeAgo(Math.floor(ts / 1000))}`;
}

const drawerRef = ref(null);
const closeRef = ref(null);
let restoreTo = null;

function onKeydown(event) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  emit("close");
}

// The drawer is a side panel, not a modal: show() keeps the page interactive
// (unlike showModal), while the native dialog supplies the semantics. Escape
// and focus restore stay here because a non-modal dialog gets neither.
watch(
  () => props.open,
  async (open) => {
    if (open) {
      restoreTo = document.activeElement;
      await nextTick();
      const drawer = drawerRef.value;
      if (drawer && !drawer.open) drawer.show();
      closeRef.value?.focus();
      document.addEventListener("keydown", onKeydown, true);
    } else {
      document.removeEventListener("keydown", onKeydown, true);
      drawerRef.value?.close?.();
      if (restoreTo && document.contains(restoreTo)) restoreTo.focus?.();
      restoreTo = null;
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => document.removeEventListener("keydown", onKeydown, true));
</script>

<template>
  <dialog
    ref="drawerRef"
    class="drawer"
    :aria-label="isGroup ? 'Group details' : 'Contact details'"
    tabindex="-1"
  >
      <header class="drawer__head">
        <div class="drawer__headline">
          <Activity class="drawer__head-icon" :stroke-width="1.8" aria-hidden="true" />
          <h3 class="drawer__head-title">
            {{ isGroup ? "Group details" : "Contact details" }}
          </h3>
        </div>
        <div class="drawer__tools">
          <button
            type="button"
            class="drawer__tool"
            title="Refresh live relay data"
            aria-label="Refresh live relay data"
            :disabled="loadingEnrichment"
            @click="emit('refresh')"
          >
            <RefreshCw
              class="drawer__tool-icon"
              :class="{ 'drawer__tool-icon--spin': loadingEnrichment }"
              :stroke-width="1.9"
              aria-hidden="true"
            />
          </button>
          <button
            ref="closeRef"
            type="button"
            class="drawer__tool"
            title="Close details"
            aria-label="Close details"
            @click="emit('close')"
          >
            <X class="drawer__tool-icon" :stroke-width="1.9" aria-hidden="true" />
          </button>
        </div>
      </header>

      <section class="drawer__identity">
        <RoboAvatar :src="isGroup ? groupAvatar : peerAvatar" size="lg" :alt="title" />

        <h4 class="drawer__name">{{ title || "Conversation" }}</h4>
        <p v-if="!isGroup && peerPubkey" class="drawer__key">{{ shortId(peerPubkey) }}</p>

        <p v-if="peerBio" class="drawer__bio">{{ peerBio }}</p>

        <a
          v-if="peerWebsite"
          :href="peerWebsite.startsWith('http') ? peerWebsite : 'https://' + peerWebsite"
          target="_blank"
          rel="noopener noreferrer"
          class="drawer__site"
        >
          <span class="drawer__site-url">{{ peerWebsite }}</span>
          <ExternalLink class="drawer__site-icon" :stroke-width="1.9" aria-hidden="true" />
        </a>

        <button
          v-if="!isGroup && peerPubkey"
          type="button"
          class="drawer__copy"
          @click="handleCopyKey(peerPubkey)"
        >
          <Check
            v-if="copiedKey"
            class="drawer__copy-icon drawer__copy-icon--done"
            :stroke-width="2.2"
            aria-hidden="true"
          />
          <Copy v-else class="drawer__copy-icon" :stroke-width="1.9" aria-hidden="true" />
          <span>{{ copiedKey ? "Public key copied" : "Copy public key" }}</span>
        </button>

        <div v-if="!isGroup && peerPubkey" class="drawer__actions">
          <button
            type="button"
            class="drawer__action"
            title="Open full profile"
            aria-label="Open full profile"
            @click="emit('view-profile')"
          >
            <UserRound class="drawer__action-icon" :stroke-width="1.9" aria-hidden="true" />
            <span>View profile</span>
          </button>

          <button
            v-if="!isContact || contactSaved"
            type="button"
            class="drawer__action"
            :class="{ 'drawer__action--done': contactSaved }"
            :disabled="contactSaving || contactSaved"
            :title="contactSaved ? 'Added to contacts' : 'Add to contacts'"
            :aria-label="contactSaved ? 'Added to contacts' : 'Add to contacts'"
            :aria-busy="contactSaving"
            @click="emit('add-contact')"
          >
            <Check
              v-if="contactSaved"
              class="drawer__action-icon"
              :stroke-width="2"
              aria-hidden="true"
            />
            <UserPlus
              v-else
              class="drawer__action-icon"
              :class="{ 'drawer__action-icon--pulse': contactSaving }"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>{{ contactSaved ? "Added" : "Add contact" }}</span>
          </button>

          <button
            v-if="isContact && contactState === 'unconfirmed'"
            type="button"
            class="drawer__action"
            :disabled="requestSaving"
            :aria-busy="requestSaving"
            title="Send a contact request"
            @click="emit('send-contact-request')"
          >
            <UserPlus
              class="drawer__action-icon"
              :class="{ 'drawer__action-icon--pulse': requestSaving }"
              :stroke-width="1.9"
              aria-hidden="true"
            />
            <span>{{ requestSaving ? "Sending…" : "Send contact request" }}</span>
          </button>

          <p
            v-else-if="isContact && contactState === 'pending'"
            class="drawer__contact-status"
          >
            Contact request sent — waiting for them to add you.
          </p>
          <p
            v-else-if="isContact && contactState === 'connected'"
            class="drawer__contact-status drawer__contact-status--ok"
          >
            <Check class="drawer__contact-icon" :stroke-width="2" aria-hidden="true" />
            You're now contacts — calls can ring both ways.
          </p>
        </div>
      </section>

      <section v-if="!isGroup" class="drawer__section">
        <h4 class="drawer__label">Message timer</h4>

        <p class="drawer__note">
          <Timer class="drawer__note-icon" :stroke-width="1.8" aria-hidden="true" />
          <span>
            New messages disappear after
            <span class="drawer__note-value">{{ chatTimerLabel(timerSec, { long: true }) }}</span
            >. Both sides share the latest change.
          </span>
        </p>

        <ChatTimerPresetGrid
          :model-value="timerSec"
          :columns="3"
          @select="emit('update:timer', $event)"
        />

        <p class="drawer__fineprint">
          Applies to messages sent from now on. Relays delete them at expiry and this device
          removes its copy too.
        </p>
      </section>

      <section class="drawer__section">
        <h4 class="drawer__label">Live Relay Telemetry</h4>

        <div class="drawer__facts">
          <div class="drawer__fact">
            <span class="drawer__fact-label">
              <Radio class="drawer__fact-icon" :stroke-width="1.8" aria-hidden="true" />
              Activity
            </span>
            <span class="drawer__fact-value">{{ lastSeenLabel || "Checking…" }}</span>
          </div>

          <div class="drawer__fact">
            <span class="drawer__fact-label">
              <Database class="drawer__fact-icon" :stroke-width="1.8" aria-hidden="true" />
              Relay Events
            </span>
            <span class="drawer__fact-value">
              {{ relayEventCount !== null ? `${relayEventCount} events` : "Querying…" }}
            </span>
          </div>

          <div class="drawer__fact">
            <span class="drawer__fact-label">
              <ShieldCheck class="drawer__fact-icon" :stroke-width="1.8" aria-hidden="true" />
              Sync State
            </span>
            <span
              class="drawer__fact-value"
              :class="syncParity === 'synced' ? 'drawer__fact-value--ok' : 'drawer__fact-value--warn'"
            >
              {{ syncParityLabel }}
            </span>
          </div>

          <div v-if="relayLatencyMs" class="drawer__fact">
            <span class="drawer__fact-label">
              <Server class="drawer__fact-icon" :stroke-width="1.8" aria-hidden="true" />
              Relay latency
            </span>
            <span class="drawer__fact-value drawer__fact-value--num">{{ relayLatencyMs }} ms</span>
          </div>
        </div>
      </section>

      <section v-if="isGroup" class="drawer__section">
        <h4 class="drawer__label">Members ({{ group?.members?.length || 0 }})</h4>

        <div class="drawer__members">
          <div v-for="pubkey in group?.members || []" :key="pubkey" class="drawer__member">
            <RoboAvatar :pubkey="pubkey" size="sm" rounded="md" />
            <div class="drawer__member-body">
              <p class="drawer__member-name">{{ displayName(pubkey) }}</p>
              <p class="drawer__member-meta">{{ memberActivity(pubkey) }}</p>
            </div>
            <span v-if="pubkey === selfPubkey" class="drawer__member-you">You</span>
          </div>
        </div>
      </section>
  </dialog>
</template>

<style scoped>
/* Ledger pass: the details panel is a ruled column, not a card stack. */

/* A non-modal native dialog: it stays a column in the page layout, so reset
   every UA dialog box and only show it while open. */
.drawer {
  position: static;
  inset: auto;
  flex-direction: column;
  width: 100%;
  max-width: none;
  max-height: 100%;
  height: auto;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  border: 0;
  border-left: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text);
  opacity: 0;
  transform: translateX(24px);
  transition:
    opacity 200ms var(--app-ease-standard),
    transform 280ms var(--app-ease-emphasized),
    display 200ms allow-discrete;
}

.drawer[open] {
  display: flex;
  opacity: 1;
  transform: none;
}

@starting-style {
  .drawer[open] {
    opacity: 0;
    transform: translateX(24px);
  }
}

.drawer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
  padding: 12px var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}

.drawer__headline {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.drawer__head-icon {
  width: 12px;
  height: 12px;
  color: var(--app-muted-2);
}

.drawer__head-title {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}

.drawer__tools {
  display: flex;
  align-items: center;
  gap: 2px;
}

.drawer__tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: var(--app-radius-sm);
  background: transparent;
  color: var(--app-muted-2);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.drawer__tool:disabled {
  opacity: 0.5;
  cursor: default;
}

.drawer__tool-icon {
  width: 13px;
  height: 13px;
}

.drawer__tool-icon--spin {
  animation: spin 1s linear infinite;
}

.drawer__identity {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}

.drawer__name {
  margin: 4px 0 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  line-height: 1.3;
  color: var(--app-text);
  overflow-wrap: anywhere;
}

.drawer__key {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
}

.drawer__bio {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--app-muted);
  overflow-wrap: anywhere;
}

.drawer__site {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  min-height: 24px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-primary);
  text-decoration: none;
}

.drawer__site-url {
  overflow-wrap: anywhere;
}

.drawer__site-icon {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
}

.drawer__copy {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  margin-top: 4px;
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.drawer__copy-icon {
  width: 11px;
  height: 11px;
}

.drawer__copy-icon--done {
  color: var(--app-success);
}

.drawer__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.drawer__action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding-inline: 10px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    background-color var(--app-dur-fast) var(--app-ease-standard),
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.drawer__action:disabled {
  opacity: 0.45;
  cursor: default;
}

.drawer__action--done {
  border-color: color-mix(in oklab, var(--app-success) 30%, transparent);
  color: var(--app-success);
}

.drawer__action-icon {
  width: 11px;
  height: 11px;
}

.drawer__action-icon--pulse {
  animation: ledger-dot-pulse 1.2s var(--app-ease-standard) infinite;
}

.drawer__contact-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--app-muted-2);
}

.drawer__contact-status--ok {
  color: var(--app-muted);
}

.drawer__contact-icon {
  flex-shrink: 0;
  width: 11px;
  height: 11px;
  color: var(--app-success);
}

.drawer__section {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: var(--app-space-4);
  border-bottom: 1px solid var(--app-border);
}

.drawer__section:last-child {
  border-bottom: 0;
}

.drawer__label {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.drawer__note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0;
  font-size: var(--app-text-label);
  line-height: 1.6;
  color: var(--app-muted);
}

.drawer__note-icon {
  flex-shrink: 0;
  width: 11px;
  height: 11px;
  margin-top: 3px;
  color: var(--app-muted-2);
}

.drawer__note-value {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-text);
}

.drawer__fineprint {
  margin: 0;
  font-size: var(--app-text-label);
  line-height: 1.6;
  color: var(--app-muted-2);
}

.drawer__facts {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  overflow: hidden;
}

.drawer__fact {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 10px;
  padding: 8px 10px;
}

.drawer__fact + .drawer__fact {
  border-top: 1px solid var(--app-border);
}

.drawer__fact-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.drawer__fact-icon {
  width: 10px;
  height: 10px;
}

.drawer__fact-value {
  font-size: var(--app-text-label);
  color: var(--app-text-soft);
  text-align: right;
}

.drawer__fact-value--num {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.drawer__fact-value--ok {
  color: var(--app-success);
}

.drawer__fact-value--warn {
  color: var(--app-warning);
}

.drawer__members {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  overflow: hidden;
}

.drawer__member {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
}

.drawer__member + .drawer__member {
  border-top: 1px solid var(--app-border);
}

.drawer__member-body {
  flex: 1;
  min-width: 0;
}

.drawer__member-name {
  margin: 0;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer__member-meta {
  margin: 1px 0 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer__member-you {
  flex-shrink: 0;
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

@media (min-width: 40rem) {
  .drawer {
    width: 320px;
    flex-shrink: 0;
  }
}

@media (hover: hover) {
  .drawer__tool:hover {
    background: var(--app-surface-soft);
    color: var(--app-text);
  }

  .drawer__copy:hover,
  .drawer__action:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }

  .drawer__site:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}

@media (pointer: coarse) {
  .drawer__tool,
  .drawer__copy,
  .drawer__action,
  .drawer__site {
    min-height: var(--app-touch-h);
  }

  .drawer__tool {
    min-width: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .drawer-enter-active,
  .drawer-leave-active {
    transition: none;
  }

  .drawer__tool,
  .drawer__copy {
    transition: none;
  }
}
</style>

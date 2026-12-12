<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import {
  Check,
  Copy,
  FileText,
  KeyRound,
  MessageCircle,
  SendHorizontal,
  ShieldCheck,
  Terminal,
} from "@/icons";

import PageHeader from "@/components/PageHeader.vue";
import { copyToClipboard } from "@/lib/clipboard";
import { readConfiguredRelays } from "@/config/servers";
import { useIdentityStore } from "@/stores/identity";

const GUPT_SOURCE_URL = "https://github.com/besoeasy/gupt";
const identity = useIdentityStore();
const relays = computed(() => readConfiguredRelays().map((r) => r.replace(/\/+$/, "")));

const agentInstruction = computed(() => {
  const relay = relays.value.length ? relays.value.join(",") : "https://rabta.gupt.app";
  const key = identity.pubkeyHex
    ? `ed25519:${identity.pubkeyHex}`
    : "ed25519:<YOUR_GUPT_PUBKEY>";

  return [
    `Read ${GUPT_SOURCE_URL} — the source contains the Rabta wire format, event envelope and message encryption.`,
    `Then design and build a small notifier I can call from any script: notify "deploy finished".`,
    `It should send that text to me as an encrypted gupt DM.`,
    `GUPT_RELAY="${relay}"`,
    `GUPT_PUBKEY="${key}"`,
  ].join("\n");
});

const promptCopied = ref(false);
let copiedTimer = null;

function copyAgentInstruction() {
  promptCopied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => (promptCopied.value = false), 2000);
  void copyToClipboard(agentInstruction.value).catch(() => {
    promptCopied.value = false;
  });
}

onUnmounted(() => clearTimeout(copiedTimer));
onMounted(() => {
  // Fills the prefilled pubkey in the agent prompt.
  void identity.init();
});

const steps = [
  {
    icon: Copy,
    title: "Copy the prompt",
    body: "One paste, with your relays and public key already filled in — there is no secret in the prompt.",
  },
  {
    icon: FileText,
    title: "Your agent reads the source",
    body: "It designs the notifier from the Rabta wire format, event envelope and message encryption in the gupt repo.",
  },
  {
    icon: Terminal,
    title: "It builds a small script",
    body: `A notifier you can call from any script: notify "deploy finished". Point it at whatever you run.`,
  },
  {
    icon: SendHorizontal,
    title: "You get an encrypted DM",
    body: "When your script fires, the text lands in your gupt DMs — task finished, build failed, server down, anything.",
  },
];
</script>

<template>
  <main class="dm-notifier">
    <div class="dm-notifier__main">
      <PageHeader eyebrow="For AI agents" title="Get notifications in your DMs">
        <p class="dm-notifier__lede">
          Hand your agent this prompt. It reads the gupt source, then builds a notifier that
          sends you an encrypted DM — task finished, build failed, server down, anything. Your
          public key is already filled in.
        </p>
      </PageHeader>

      <section class="dm-notifier-section">
        <h2 class="dm-notifier-section__label">The prompt</h2>

        <div class="dm-notifier-card">
          <div class="dm-notifier-card__head">
            <span class="dm-notifier-card__mark" aria-hidden="true">
              <MessageCircle class="dm-notifier-card__mark-icon" :stroke-width="1.8" />
            </span>
            <div class="dm-notifier-card__body">
              <div class="dm-notifier-card__titleline">
                <h3 class="dm-notifier-card__title">DM notifier</h3>
                <span class="dm-notifier-card__badge">AI agents</span>
              </div>
              <p class="dm-notifier-card__tagline">Your key, prefilled</p>
            </div>
            <button
              type="button"
              class="dm-notifier-card__copy"
              @click="copyAgentInstruction"
            >
              <Check
                v-if="promptCopied"
                class="dm-notifier-card__copy-icon"
                :stroke-width="2.4"
                aria-hidden="true"
              />
              <Copy
                v-else
                class="dm-notifier-card__copy-icon"
                :stroke-width="1.8"
                aria-hidden="true"
              />
              <span>{{ promptCopied ? "Copied" : "Copy prompt" }}</span>
            </button>
          </div>

          <pre class="dm-notifier-code"><code>{{ agentInstruction }}</code></pre>
        </div>
      </section>

      <section class="dm-notifier-section">
        <h2 class="dm-notifier-section__label">How it works</h2>
        <ol class="dm-notifier-steps">
          <li v-for="(step, index) in steps" :key="step.title" class="dm-notifier-step">
            <span class="dm-notifier-step__index" aria-hidden="true">
              {{ String(index + 1).padStart(2, "0") }}
            </span>
            <div class="dm-notifier-step__body">
              <h3 class="dm-notifier-step__title">
                <component
                  :is="step.icon"
                  class="dm-notifier-step__icon"
                  :stroke-width="1.8"
                  aria-hidden="true"
                />
                {{ step.title }}
              </h3>
              <p class="dm-notifier-step__text">{{ step.body }}</p>
            </div>
          </li>
        </ol>
      </section>

      <section class="dm-notifier-section">
        <h2 class="dm-notifier-section__label">Good to know</h2>
        <div class="dm-notifier-notes">
          <div class="dm-notifier-note">
            <KeyRound class="dm-notifier-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="dm-notifier-note__text">
              <span class="dm-notifier-note__lead">Prefilled, public only.</span> The prompt
              carries your ed25519 public key and relay list — no secret phrase and no private
              key ever leaves this page.
            </p>
          </div>
          <div class="dm-notifier-note">
            <ShieldCheck class="dm-notifier-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="dm-notifier-note__text">
              <span class="dm-notifier-note__lead">Encrypted end to end.</span> The notifier
              sends a normal encrypted gupt DM — relays only ever hold the ciphertext, like
              every other message.
            </p>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Ledger pass: one prompt card and a short procedure, like gupt-mark. */

.dm-notifier {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.dm-notifier__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

.dm-notifier__lede {
  max-width: 58ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.dm-notifier-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.dm-notifier-section__label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.dm-notifier-card {
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 480ms var(--app-ease-emphasized) both;
}

.dm-notifier-card__head {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
  border-bottom: 1px solid var(--app-border);
}

.dm-notifier-card__mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--app-radius-sm);
  background: color-mix(in oklab, var(--app-warning) 12%, var(--app-surface));
  color: var(--app-warning);
}

.dm-notifier-card__mark-icon {
  width: 14px;
  height: 14px;
}

.dm-notifier-card__body {
  flex: 1;
  min-width: 0;
}

.dm-notifier-card__titleline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.dm-notifier-card__title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--app-text);
}

.dm-notifier-card__badge {
  padding: 1px 5px;
  border: 1px solid var(--app-border);
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.dm-notifier-card__tagline {
  margin: 2px 0 0;
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
}

.dm-notifier-card__copy {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding-inline: 9px;
  border: 1px solid var(--app-border);
  border-radius: 4px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
  cursor: pointer;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    color var(--app-dur-fast) var(--app-ease-standard);
}

.dm-notifier-card__copy:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}

.dm-notifier-card__copy-icon {
  width: 11px;
  height: 11px;
}

.dm-notifier-code {
  margin: 0;
  padding: 14px;
  background: var(--app-surface-soft);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.65;
  color: var(--app-text-soft);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.dm-notifier-code code {
  font: inherit;
}

.dm-notifier-steps {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-rise 480ms var(--app-ease-emphasized) 60ms both;
}

.dm-notifier-step {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
}

.dm-notifier-step + .dm-notifier-step {
  border-top: 1px solid var(--app-border);
}

.dm-notifier-step__index {
  padding-top: 1px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.05em;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

.dm-notifier-step__body {
  min-width: 0;
}

.dm-notifier-step__title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--app-text);
}

.dm-notifier-step__icon {
  width: 13px;
  height: 13px;
  color: var(--app-muted-2);
}

.dm-notifier-step__text {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.dm-notifier-notes {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
}

.dm-notifier-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
}

.dm-notifier-note + .dm-notifier-note {
  border-top: 1px solid var(--app-border);
}

.dm-notifier-note__icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-top: 2px;
  color: var(--app-success);
}

.dm-notifier-note__text {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.dm-notifier-note__lead {
  color: var(--app-text);
  font-weight: 500;
}

@media (min-width: 40rem) {
  .dm-notifier__main {
    padding-inline: var(--app-space-6);
  }

  .dm-notifier-card__head,
  .dm-notifier-step,
  .dm-notifier-note,
  .dm-notifier-code {
    padding: 16px;
  }
}

@media (max-width: 30rem) {
  .dm-notifier-card__copy span {
    display: none;
  }

  .dm-notifier-card__copy {
    width: 28px;
    padding-inline: 0;
  }
}

@media (hover: hover) {
  .dm-notifier-card__copy:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
}

@media (pointer: coarse) {
  .dm-notifier-card__copy {
    min-height: var(--app-touch-h);
  }
}

@media (prefers-reduced-motion: reduce) {
  .dm-notifier,
  .dm-notifier-card,
  .dm-notifier-steps {
    animation: none;
  }

  .dm-notifier-card__copy {
    transition: none;
  }
}
</style>

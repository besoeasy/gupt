<script setup>
import { Container, HardDrive, KeyRound, Server, ShieldCheck } from "@/icons";

import PageHeader from "@/components/PageHeader.vue";
import BackupNodeCard from "@/components/BackupNodeCard.vue";

const steps = [
  {
    icon: Container,
    title: "Run the command",
    body: "Pick Docker or Podman, copy the command, and run it on a machine you control. It can only be reached from this computer, at 127.0.0.1:3232.",
  },
  {
    icon: KeyRound,
    title: "Your backup is protected first",
    body: "Your records are kept first when space is tight — but they are still deleted after 100 days, like records on every server.",
  },
  {
    icon: Server,
    title: "Add it in Settings → Relays",
    body: "To write to it directly, change the mapping to -p 3232:3232 and add http://<host>:3232 in Settings → Relays.",
  },
];
</script>

<template>
  <main class="backup-node">
    <div class="backup-node__main">
      <PageHeader eyebrow="Self-hosted backup" title="Local backup node">
        <p class="backup-node__lede">
          This browser already keeps a full copy of your account. Run a Rabta node for an
          off-device backup — the command below is generated for your key.
        </p>
      </PageHeader>

      <section class="backup-node-section">
        <h2 class="backup-node-section__label">Run it</h2>
        <BackupNodeCard />
      </section>

      <section class="backup-node-section">
        <h2 class="backup-node-section__label">How it works</h2>
        <ol class="backup-node-steps">
          <li v-for="(step, index) in steps" :key="step.title" class="backup-node-step">
            <span class="backup-node-step__index" aria-hidden="true">
              {{ String(index + 1).padStart(2, "0") }}
            </span>
            <div class="backup-node-step__body">
              <h3 class="backup-node-step__title">
                <component
                  :is="step.icon"
                  class="backup-node-step__icon"
                  :stroke-width="1.8"
                  aria-hidden="true"
                />
                {{ step.title }}
              </h3>
              <p class="backup-node-step__text">{{ step.body }}</p>
            </div>
          </li>
        </ol>
      </section>

      <section class="backup-node-section">
        <h2 class="backup-node-section__label">Good to know</h2>
        <div class="backup-node-notes">
          <div class="backup-node-note">
            <HardDrive class="backup-node-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="backup-node-note__text">
              <span class="backup-node-note__lead">Storage stays yours.</span> Data lives in the
              gupt-backup volume on your machine. Rabta evicts under disk pressure at 20GB by
              default; pin a different cap to override it.
            </p>
          </div>
          <div class="backup-node-note">
            <ShieldCheck class="backup-node-note__icon" :stroke-width="1.8" aria-hidden="true" />
            <p class="backup-node-note__text">
              <span class="backup-node-note__lead">Optional.</span> A local node is an
              off-device backup, not a requirement — gupt works without one.
            </p>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Ledger pass: the command card plus a short procedure, like gupt-mark. */

.backup-node {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}

.backup-node__main {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-6);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}

.backup-node__lede {
  max-width: 58ch;
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.65;
  color: var(--app-muted);
}

.backup-node-section {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
}

.backup-node-section__label {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}

.backup-node-steps {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--app-border);
  border-bottom: 1px solid var(--app-border);
  border-radius: 0;
  background: transparent;
  animation: ledger-rise 480ms var(--app-ease-emphasized) 60ms both;
}

.backup-node-step {
  display: flex;
  align-items: flex-start;
  gap: var(--app-space-3);
  padding: 14px;
}

.backup-node-step + .backup-node-step {
  border-top: 1px solid var(--app-border);
}

.backup-node-step__index {
  padding-top: 1px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.05em;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}

.backup-node-step__body {
  min-width: 0;
}

.backup-node-step__title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--app-text);
}

.backup-node-step__icon {
  width: 13px;
  height: 13px;
  color: var(--app-muted-2);
}

.backup-node-step__text {
  margin: 4px 0 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.backup-node-notes {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--app-border);
  border-bottom: 1px solid var(--app-border);
  border-radius: 0;
  background: transparent;
}

.backup-node-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
}

.backup-node-note + .backup-node-note {
  border-top: 1px solid var(--app-border);
}

.backup-node-note__icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  margin-top: 2px;
  color: var(--app-success);
}

.backup-node-note__text {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--app-muted);
}

.backup-node-note__lead {
  color: var(--app-text);
  font-weight: 500;
}

@media (min-width: 40rem) {
  .backup-node__main {
    padding-inline: var(--app-space-6);
  }

  .backup-node-step,
  .backup-node-note {
    padding: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .backup-node,
  .backup-node-steps {
    animation: none;
  }
}
</style>

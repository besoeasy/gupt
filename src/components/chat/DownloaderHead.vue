<script setup>
defineProps({
  fileName: { type: String, default: "" },
  statusTitle: { type: String, default: "" },
  statusSubtitle: { type: String, default: "" },
  isMissingParts: { type: Boolean, default: false },
  isReady: { type: Boolean, default: false },
  isFailed: { type: Boolean, default: false },
  isBusy: { type: Boolean, default: false },
});

const emit = defineEmits(["save", "retry", "download"]);
</script>

<template>
  <div class="downloader__head">
    <div class="downloader__head-body">
      <h4
        v-if="fileName"
        class="downloader__name"
        :title="fileName"
      >
        {{ fileName }}
      </h4>
      <div class="downloader__status">
        <span
          class="downloader__state"
          :class="[
            isMissingParts ? 'downloader__state--warn' : '',
            isReady ? 'downloader__state--ok' : '',
            isFailed ? 'downloader__state--bad' : '',
            isBusy ? 'downloader__state--info' : '',
            !isMissingParts && !isReady && !isFailed && !isBusy ? 'downloader__state--quiet' : '',
          ]"
        >
          {{ statusTitle }}
        </span>
        <span class="downloader__dot">·</span>
        <span class="downloader__sub">
          {{ statusSubtitle }}
        </span>
      </div>
    </div>

    <!-- Action Button (Min 44px touch target) -->
    <div class="downloader__actions">
      <button
        v-if="isReady"
        type="button"
        @click.stop="emit('save')"
        class="downloader__btn downloader__btn--ink"
        aria-label="Save file to device"
      >
        <svg class="downloader__btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Save</span>
      </button>

      <button
        v-else-if="isMissingParts || isFailed"
        type="button"
        @click.stop="emit('retry')"
        class="downloader__btn"
        aria-label="Retry probe or download"
      >
        <svg class="downloader__btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="23 4 23 10 17 10" />
          <polyline points="1 20 1 14 7 14" />
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </svg>
        <span>Retry</span>
      </button>

      <button
        v-else-if="!isBusy"
        type="button"
        @click.stop="emit('download')"
        class="downloader__btn downloader__btn--ink"
        aria-label="Download and decrypt file"
      >
        <svg class="downloader__btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Download</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.downloader__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.downloader__head-body {
  min-width: 0;
}
.downloader__name {
  margin: 0;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--app-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.downloader__status {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
  margin-top: 3px;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.downloader__state {
  font-weight: 500;
}
.downloader__state--quiet {
  color: var(--app-muted-2);
}
.downloader__state--info {
  color: var(--app-primary);
}
.downloader__state--ok {
  color: var(--app-success);
}
.downloader__state--warn {
  color: var(--app-warning);
}
.downloader__state--bad {
  color: var(--app-danger);
}
.downloader__dot {
  color: var(--app-border-strong);
}
.downloader__sub {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.downloader__actions {
  display: flex;
  flex-shrink: 0;
  gap: 5px;
}
.downloader__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 28px;
  padding-inline: 9px;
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
    color var(--app-dur-fast) var(--app-ease-standard),
    transform var(--app-dur-fast) var(--app-ease-standard);
}
.downloader__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.downloader__btn:active {
  transform: translateY(1px);
}
.downloader__btn-icon {
  width: 11px;
  height: 11px;
}
.downloader__btn:focus-visible {
  outline: 2px solid transparent;
  box-shadow: var(--app-focus-ring);
}
@media (hover: hover) {
  .downloader__btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .downloader__btn--ink:hover {
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}
@media (pointer: coarse) {
  .downloader__btn {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .downloader__btn {
    transition: none;
  }
}
</style>

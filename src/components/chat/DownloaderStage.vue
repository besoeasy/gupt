<script setup>
// Circular SVG Progress Math (Radius 42, Circumference = 2 * PI * 42 ~= 263.89)
const CIRCUMFERENCE = 263.89;

defineProps({
  isBusy: { type: Boolean, default: false },
  isReady: { type: Boolean, default: false },
  isMissingParts: { type: Boolean, default: false },
  isProbing: { type: Boolean, default: false },
  isDownloading: { type: Boolean, default: false },
  isDecrypting: { type: Boolean, default: false },
  percent: { type: Number, default: 0 },
  strokeDashoffset: { type: Number, default: 263.89 },
});
</script>

<template>
  <div class="downloader__stage">
    <div class="downloader__ring">
      <!-- Circular Progress Ring SVG -->
      <svg
        class="downloader__ring-svg"
        viewBox="0 0 100 100"
      >
        <defs>
          <linearGradient id="guptDownloadGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--app-primary)" />
            <stop offset="100%" stop-color="var(--app-success)" />
          </linearGradient>
          <linearGradient id="guptMissingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="var(--app-warning)" />
            <stop offset="100%" stop-color="var(--app-danger)" />
          </linearGradient>
        </defs>

        <!-- Background Track -->
        <circle
          cx="50"
          cy="50"
          r="42"
          class="downloader__track"
          stroke-width="5"
          fill="none"
        />

        <!-- Live Progress Stroke -->
        <circle
          v-if="isBusy || isReady"
          cx="50"
          cy="50"
          r="42"
          stroke="url(#guptDownloadGrad)"
          stroke-width="5"
          fill="none"
          stroke-linecap="round"
          class="downloader__arc"
          :stroke-dasharray="CIRCUMFERENCE"
          :stroke-dashoffset="strokeDashoffset"
        />

        <!-- Warning Ring for Missing Chunks -->
        <circle
          v-else-if="isMissingParts"
          cx="50"
          cy="50"
          r="42"
          stroke="url(#guptMissingGrad)"
          stroke-width="5"
          stroke-dasharray="6 6"
          fill="none"
          class="downloader__arc-missing"
        />
      </svg>

      <!-- Center Icon Graphic -->
      <div class="downloader__core">
        <!-- State: Missing Parts / Incomplete Upload -->
        <template v-if="isMissingParts">
          <svg class="downloader__core-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span class="downloader__code">404</span>
        </template>

        <!-- State: Probing -->
        <template v-else-if="isProbing">
          <div class="downloader__spinner">
            <span class="downloader__spinner-track" />
            <svg class="downloader__spinner-arc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-dashoffset="12" />
            </svg>
          </div>
          <span class="downloader__label">PROBING</span>
        </template>

        <!-- State: Downloading -->
        <template v-else-if="isDownloading">
          <svg class="downloader__core-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3v12" />
            <polyline points="8 11 12 15 16 11" />
            <path d="M5 20h14" />
          </svg>
          <span class="downloader__percent">
            {{ percent }}%
          </span>
        </template>

        <!-- State: Decrypting -->
        <template v-else-if="isDecrypting">
          <svg class="downloader__core-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 9.9-1" />
          </svg>
          <span class="downloader__label">DECRYPT</span>
        </template>

        <!-- State: Ready -->
        <template v-else-if="isReady">
          <svg class="downloader__core-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <span class="downloader__label">READY</span>
        </template>

        <!-- State: Idle / Fallback -->
        <template v-else>
          <svg class="downloader__core-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ---- Ring stage ---- */
.downloader__stage {
  display: flex;
  justify-content: center;
  padding-block: 4px;
}
.downloader__ring {
  position: relative;
  display: grid;
  place-items: center;
  width: 96px;
  height: 96px;
}
.downloader__ring-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}
.downloader__track {
  stroke: var(--app-surface-inset-strong);
}
.downloader__arc {
  stroke: var(--app-primary);
  transition: stroke-dashoffset 320ms var(--app-ease-standard);
}
.downloader__arc-missing {
  stroke: var(--app-warning);
}
.downloader__core {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  color: var(--app-text);
}
.downloader__core-icon {
  width: 20px;
  height: 20px;
  color: var(--app-muted);
}
.downloader__percent {
  font-family: var(--font-mono);
  font-size: 17px;
  font-weight: 500;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--app-text);
}
.downloader__code {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  color: var(--app-warning);
}
.downloader__label {
  font-family: var(--font-mono);
  font-size: 7.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.downloader__spinner {
  position: relative;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
}
.downloader__spinner-track {
  position: absolute;
  inset: 0;
  width: 22px;
  height: 22px;
}
.downloader__spinner-arc {
  position: absolute;
  inset: 0;
  width: 22px;
  height: 22px;
}
.downloader__spinner-track {
  border: 1px solid var(--app-border-strong);
  border-radius: 50%;
}
.downloader__spinner-arc {
  color: var(--app-primary);
  animation: spin 1s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .downloader__spinner-arc {
    animation: none;
  }
  .downloader__arc {
    transition: none;
  }
}
</style>

<script setup>
import { X } from "@/icons";

defineProps({
  status: { type: Object, default: null },
});

const emit = defineEmits(["cancel-upload"]);
</script>

<template>
  <div
    class="chat-compose-bar__upload"
  >
    <div class="chat-compose-bar__upload-row">
      <div class="chat-compose-bar__upload-label">
        <span
          class="chat-compose-bar__upload-dot"
          :class="
            status.phase === 'done'
              ? 'chat-compose-bar__upload-dot--done'
              : 'chat-compose-bar__upload-dot--busy'
          "
        />
        <span class="chat-compose-bar__upload-status">
          <span v-if="status.phase === 'encrypting'">
            Encrypting attachment<span v-if="status.batchTotal > 1">
              {{ status.batchIndex }} of {{ status.batchTotal }}</span
            >…
          </span>
          <span v-else-if="status.phase === 'uploading'">
            <span v-if="status.retryCount" class="chat-compose-bar__upload-retry">
              Stalled · Retrying ({{ status.retryCount }}/{{ status.maxRetries }}) to
              {{ status.server }}…
            </span>
            <span v-else>
              Uploading<span v-if="status.batchTotal > 1">
                {{ status.batchIndex }} of {{ status.batchTotal }}</span
              >
              to {{ status.server || "relays" }}
            </span>
          </span>
          <span v-else>Upload complete</span>
        </span>
      </div>
      <div class="chat-compose-bar__upload-meta">
        <span
          v-if="status.phase === 'uploading'"
          class="chat-compose-bar__upload-percent"
        >
          {{
            status.percent != null
              ? `${status.percent}%`
              : status.totalCount
                ? `${status.doneCount}/${status.totalCount}`
                : ""
          }}
        </span>
        <button
          v-if="status.phase !== 'done'"
          type="button"
          class="chat-compose-bar__button-cancel-upload"
          title="Cancel upload"
          @click="emit('cancel-upload')"
        >
          <X class="chat-compose-bar__x-2" />
        </button>
      </div>
    </div>

    <!-- Flat Progress Bar -->
    <div class="chat-compose-bar__upload-track">
      <div
        class="chat-compose-bar__upload-progress"
        :class="status.phase === 'done' ? 'chat-compose-bar__upload-progress--done' : 'chat-compose-bar__upload-progress--busy'"
        :style="{
          width:
            status.phase === 'done'
              ? '100%'
              : status.phase === 'encrypting'
                ? '30%'
                : status.percent != null
                  ? `${status.percent}%`
                  : `${(status.doneCount / (status.totalCount || 1)) * 100}%`,
        }"
      />
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__button-cancel-upload:hover {
    color: var(--app-text);
  }
}
.chat-compose-bar__upload {
  margin-bottom: 0.625rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  padding: 0.75rem;
  background-color: color-mix(in oklab,var(--app-bg-soft) 80%,transparent);
}
.chat-compose-bar__upload-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.75rem;
  line-height: 1.5;
}
.chat-compose-bar__upload-label {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.5rem;
}
.chat-compose-bar__upload-meta {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
}
.chat-compose-bar__upload-track {
  height: 0.25rem;
  width: 100%;
  overflow: hidden;
  border-radius: 9999px;
  background-color: var(--app-surface-raised);
}
.chat-compose-bar__upload-dot {
  height: 0.5rem;
  width: 0.5rem;
  flex-shrink: 0;
  border-radius: 9999px;
}
.chat-compose-bar__x-2 {
  height: 0.875rem;
  width: 0.875rem;
}
.chat-compose-bar__upload-progress {
  height: 100%;
  border-radius: 9999px;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: .3s;
}
.chat-compose-bar__upload-dot--busy {
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
  background-color: var(--app-text);
}
.chat-compose-bar__upload-dot--done {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
  background-color: var(--app-success);
}
.chat-compose-bar__button-cancel-upload {
  cursor: pointer;
  border-radius: .25rem;
  padding: 0.125rem;
  color: var(--app-muted);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__upload-status {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  font-weight: 500;
  color: var(--app-text);
}
.chat-compose-bar__upload-progress--done {
  background-color: var(--app-success);
}
.chat-compose-bar__upload-progress--busy {
  background-color: var(--app-text);
}
.chat-compose-bar__upload-percent {
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--app-text-soft);
}
.chat-compose-bar__upload-retry {
  color: var(--app-warning);
}
[data-theme="light"] .chat-compose-bar__upload-percent {
  color: var(--app-muted);
}
.chat-compose-bar__button-cancel-upload:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--app-primary) 70%, transparent);
  outline-offset: 2px;
}
</style>

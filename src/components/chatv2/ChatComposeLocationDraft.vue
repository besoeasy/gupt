<script setup>
import { computed } from "vue";
import { MapPin, SendHorizontal } from "@/icons";
import { formatCoords, formatAccuracy, LOCATION_PRECISION } from "@/lib/location";

const props = defineProps({
  locationDraft: { type: Object, default: null },
});

const emit = defineEmits(["cancel-location", "send-location", "set-location-precision"]);

const locationLabel = computed(() => props.locationDraft?.label || "");
const locationCoordsText = computed(() => {
  const draft = props.locationDraft;
  if (!draft?.lat || !draft?.lon) return "";
  const shown =
    draft.precision === LOCATION_PRECISION.APPROXIMATE
      ? draft.snapped
      : { lat: draft.lat, lon: draft.lon };
  const base = formatCoords(shown.lat, shown.lon);
  const accuracy =
    draft.precision === LOCATION_PRECISION.APPROXIMATE
      ? "~1km grid"
      : formatAccuracy(draft.accuracy);
  return accuracy ? `${base} · ${accuracy}` : base;
});
</script>

<template>
  <div
    class="chat-compose-bar__location"
  >
    <div class="chat-compose-bar__location-row">
      <div class="chat-compose-bar__location-main">
        <MapPin
          class="chat-compose-bar__map-pin"
          :stroke-width="1.8"
          :class="locationDraft.status === 'ready' ? 'chat-compose-bar__map-pin--success' : 'chat-compose-bar__map-pin--muted'"
        />
        <div class="chat-compose-bar__location-text">
          <p class="chat-compose-bar__location-title">
            <span v-if="locationDraft.status === 'locating'">Finding your position…</span>
            <span v-else-if="locationDraft.status === 'error'">Location unavailable</span>
            <span v-else>Share this location</span>
          </p>
          <p
            v-if="locationDraft.status === 'error'"
            class="chat-compose-bar__location-error"
            :title="locationDraft.error"
          >
            {{ locationDraft.error }}
          </p>
          <p
            v-else-if="locationDraft.status === 'ready'"
            class="chat-compose-bar__location-value"
          >
            {{ locationLabel || locationCoordsText }}
          </p>
        </div>
      </div>
      <div class="chat-compose-bar__location-actions">
        <button
          type="button"
          @click="emit('cancel-location')"
          class="chat-compose-bar__location-cancel"
        >
          Cancel
        </button>
        <button
          v-if="locationDraft.status === 'ready'"
          type="button"
          @click="emit('send-location')"
          class="chat-compose-bar__location-send"
        >
          Send
          <SendHorizontal class="chat-compose-bar__send-horizontal" :stroke-width="2.2" />
        </button>
      </div>
    </div>

    <!-- Precision choice. Defaulted to approximate: a precise fix is a real
         disclosure, so asking for it has to be a deliberate act. -->
    <div
      v-if="locationDraft.status === 'ready'"
      class="chat-compose-bar__location-precision"
    >
      <button
        v-for="option in [
          { value: LOCATION_PRECISION.EXACT, title: 'Exact position' },
          { value: LOCATION_PRECISION.APPROXIMATE, title: 'Approximate (~1km)' },
        ]"
        :key="option.value"
        type="button"
        @click="emit('set-location-precision', option.value)"
        class="chat-compose-bar__precision-option"
        :class="
          locationDraft.precision === option.value
            ? 'chat-compose-bar__precision-option--selected'
            : 'chat-compose-bar__precision-option--muted'
        "
      >
        {{ option.title }}
      </button>
    </div>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .chat-compose-bar__location-cancel:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .chat-compose-bar__location-send:hover {
    background-color: var(--app-text);
  }
  .chat-compose-bar__precision-option--muted:hover {
    background-color: var(--app-surface-raised-tint-soft);
    color: var(--app-text);
  }
}
.chat-compose-bar__location {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  padding: 0.75rem;
  background-color: color-mix(in oklab,var(--app-bg-soft) 80%,transparent);
}
.chat-compose-bar__location-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.chat-compose-bar__location-main {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 0.625rem;
}
.chat-compose-bar__location-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
}
.chat-compose-bar__location-precision {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  padding: 0.25rem;
  background-color: color-mix(in oklab,var(--app-surface) 50%,transparent);
}
.chat-compose-bar__location-send {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-radius: var(--app-radius-lg);
  background-color: var(--app-text);
  padding-inline: 0.875rem;
  padding-block: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-bg);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--app-text) 8%, transparent);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__send-horizontal {
  height: 0.75rem;
  width: 0.75rem;
}
.chat-compose-bar__map-pin {
  height: 1rem;
  width: 1rem;
  flex-shrink: 0;
}
.chat-compose-bar__location-text {
  min-width: 0;
  flex: 1;
}
.chat-compose-bar__precision-option {
  flex: 1;
  cursor: pointer;
  border-radius: var(--app-radius-md);
  padding-inline: 0.5rem;
  padding-block: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__location-cancel {
  cursor: pointer;
  border-radius: var(--app-radius-lg);
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface);
  padding-inline: 0.75rem;
  padding-block: 0.375rem;
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.chat-compose-bar__location-error {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-muted);
}
.chat-compose-bar__location-value {
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  color: var(--app-text-soft);
}
.chat-compose-bar__precision-option--selected {
  background-color: var(--app-surface-raised);
  color: var(--app-text);
}
.chat-compose-bar__location-title {
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text);
}
.chat-compose-bar__map-pin--success {
  color: var(--app-success);
}
.chat-compose-bar__precision-option--muted {
  color: var(--app-text-soft);
}
.chat-compose-bar__map-pin--muted {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__location-value {
  color: var(--app-muted);
}
[data-theme="light"] .chat-compose-bar__precision-option--muted {
  color: var(--app-muted);
}
</style>

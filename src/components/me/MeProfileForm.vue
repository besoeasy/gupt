<script setup>
const editingName = defineModel("editingName", { type: String, default: "" });
const editingAbout = defineModel("editingAbout", { type: String, default: "" });
const editingStatus = defineModel("editingStatus", { type: String, default: "" });

defineProps({
  canSaveProfile: { type: Boolean, default: false },
  profileBusy: { type: Boolean, default: false },
});

const emit = defineEmits(["save"]);
</script>

<template>
  <div
    class="me-view__profile-card"
  >
    <div class="me-view__profile-head">
      <p class="me-view__card-eyebrow">Relay record</p>
      <h2 class="me-view__subtitle-public-profile">Public profile</h2>
      <p class="me-view__profile-lede">
        Published to relays and visible to anyone you chat with.
      </p>
    </div>

    <div class="me-view__field-name">
      <label class="me-view__label-display-name">
        Display name <span class="me-view__required">*</span>
      </label>
      <input
        v-model="editingName"
        type="text"
        placeholder="e.g. Alice"
        maxlength="100"
        autocomplete="off"
        class="me-view__field-text"
        @keydown.enter="canSaveProfile && emit('save')"
      />
    </div>

    <div class="me-view__field-bio">
      <label class="me-view__label-bio">Bio</label>
      <textarea
        v-model="editingAbout"
        rows="3"
        maxlength="500"
        placeholder="Tell people a bit about yourself…"
        autocomplete="off"
        class="me-view__field-tell-people"
      />
      <p class="me-view__bio-count">
        {{ editingAbout.length }}/500
      </p>
    </div>

    <div class="me-view__divider" />

    <div class="me-view__field-status">
      <label class="me-view__label-status">Status</label>
      <input
        v-model="editingStatus"
        type="text"
        placeholder="e.g. Building something cool…"
        maxlength="150"
        autocomplete="off"
        class="me-view__field-text-2"
        @keydown.enter="canSaveProfile && emit('save')"
      />
      <p class="me-view__status-count">
        {{ editingStatus.length }}/150
      </p>
    </div>

    <button
      type="button"
      :disabled="!canSaveProfile"
      @click="emit('save')"
      class="me-view__publish"
    >
      <span>{{ profileBusy ? "Publishing…" : "Publish profile" }}</span>
    </button>
  </div>
</template>

<style scoped>
@media (hover: hover) {
  .me-view__publish:hover {
    background-color: var(--app-text);
  }
}
@media (min-width: 40rem) {
  .me-view__profile-card {
    padding: 1.25rem;
  }
}
.me-view__field-text {
  display: block;
  width: 100%;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding-inline: 0.875rem;
  padding-block: 0.625rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--app-text);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.me-view__field-tell-people {
  display: block;
  width: 100%;
  resize: none;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding-inline: 0.875rem;
  padding-block: 0.625rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--app-text);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  min-height: 84px;
}
.me-view__field-text-2 {
  display: block;
  width: 100%;
  border-radius: 18px;
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-tint);
  padding-inline: 0.875rem;
  padding-block: 0.625rem;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: var(--app-text);
  transition-property: color,background-color,border-color,outline-color,text-decoration-color,fill,stroke;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
}
.me-view__publish {
  display: inline-flex;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  padding-inline: 0.75rem;
  line-height: 1.5;
  transition-property: all;
  transition-timing-function: var(--app-ease-standard);
  transition-duration: var(--app-dur-fast);
  width: 100%;
  height: 40px;
  border: 1px solid var(--app-text);
  border-radius: var(--app-radius-sm);
  background: var(--app-text);
  box-shadow: none;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-bg);
}
.me-view__divider {
  height: 1px;
  background-color: var(--app-surface-raised-tint);
}
:where(.me-view__profile-head>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.25rem;
}
:where(.me-view__field-name>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.375rem;
}
:where(.me-view__field-bio>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.375rem;
}
:where(.me-view__field-status>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 0.375rem;
}
:where(.me-view__profile-card>:not(:last-child)) {
  margin-block-start: 0;
  margin-block-end: 1rem;
}
.me-view__profile-card {
  border-style: solid;
  border-width: 1px;
  border-color: var(--app-surface-raised);
  background-color: var(--app-surface-inset-strong);
  gap: var(--app-space-4);
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  box-shadow: none;
}
.me-view__bio-count {
  text-align: right;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}
.me-view__status-count {
  text-align: right;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--app-muted);
  font-variant-numeric: tabular-nums;
}
.me-view__subtitle-public-profile {
  line-height: 1.5;
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.me-view__profile-lede {
  margin-top: 3px;
  font-size: var(--app-text-meta);
  line-height: 1.55;
  color: var(--app-muted);
}
.me-view__label-display-name {
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
}
.me-view__label-bio {
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
}
.me-view__label-status {
  font-size: 0.75rem;
  line-height: 1.5;
  font-weight: 500;
  color: var(--app-text-soft);
}
.me-view__required {
  color: var(--app-danger);
}
.me-view__field-text::placeholder {
  color: var(--app-muted-2);
}
.me-view__field-tell-people::placeholder {
  color: var(--app-muted-2);
}
.me-view__field-text-2::placeholder {
  color: var(--app-muted-2);
}
.me-view__field-text:focus-visible {
  border-color: var(--app-muted-2);
  box-shadow: 0 0 0 1px currentcolor;
}
.me-view__field-tell-people:focus-visible {
  border-color: var(--app-muted-2);
  box-shadow: 0 0 0 1px currentcolor;
}
.me-view__field-text-2:focus-visible {
  border-color: var(--app-muted-2);
  box-shadow: 0 0 0 1px currentcolor;
}
.me-view__publish:active {
  scale: 95% 95%;
}
.me-view__publish:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.me-view__card-eyebrow {
  margin: 0 0 4px;
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
}
.me-view__label-display-name {
  display: block;
  margin-bottom: 6px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.me-view__label-bio {
  display: block;
  margin-bottom: 6px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.me-view__label-status {
  display: block;
  margin-bottom: 6px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted);
}
.me-view__field-text {
  width: 100%;
  min-height: 40px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
  box-shadow: none;
  font-size: var(--app-text-body);
  line-height: 1.5;
  color: var(--app-text);
}
.me-view__field-tell-people {
  width: 100%;
  min-height: 40px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
  box-shadow: none;
  font-size: var(--app-text-body);
  line-height: 1.5;
  color: var(--app-text);
}
.me-view__field-text-2 {
  width: 100%;
  min-height: 40px;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface-soft);
  box-shadow: none;
  font-size: var(--app-text-body);
  line-height: 1.5;
  color: var(--app-text);
}
.me-view__field-text::placeholder {
  color: var(--app-muted-2);
}
.me-view__field-tell-people::placeholder {
  color: var(--app-muted-2);
}
.me-view__field-text-2::placeholder {
  color: var(--app-muted-2);
}
.me-view__field-text:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.me-view__field-tell-people:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.me-view__field-text-2:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.me-view__bio-count {
  margin: 5px 0 0;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
  text-align: right;
}
.me-view__status-count {
  margin: 5px 0 0;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.02em;
  color: var(--app-muted-2);
  text-align: right;
}
@media (hover: hover) {
  .me-view__publish:hover {
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
}
@media (pointer: coarse) {
  .me-view__publish {
    min-height: var(--app-touch-h);
  }
}
</style>

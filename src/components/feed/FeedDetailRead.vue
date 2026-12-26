<script setup>
import { Pencil, Trash2 } from "@/icons";
import FeedPostCard from "@/components/FeedPostCard.vue";

defineProps({
  post: { type: Object, required: true },
  mine: { type: Boolean, default: false },
  commentCount: { type: Number, default: 0 },
  reactionCounts: { type: Object, default: () => ({}) },
  myReaction: { type: String, default: "" },
});

const emit = defineEmits(["react", "edit", "request-delete"]);

function formatDate(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<template>
  <FeedPostCard
    :post="post"
    :mine="mine"
    :comment-count="commentCount"
    :reaction-counts="reactionCounts"
    :my-reaction="myReaction"
    @react="emit('react', $event)"
  />

  <div v-if="mine" class="feed-detail__owner-actions">
    <button type="button" class="feed-detail__btn" @click="emit('edit')">
      <Pencil class="feed-detail__btn-icon" :stroke-width="2" aria-hidden="true" />
      <span>Edit</span>
    </button>
    <button type="button" class="feed-detail__btn feed-detail__btn--danger" @click="emit('request-delete')">
      <Trash2 class="feed-detail__btn-icon" :stroke-width="1.9" aria-hidden="true" />
      <span>Delete</span>
    </button>
  </div>

  <p v-if="post.expiresAt" class="feed-detail__expires">
    Expires {{ formatDate(post.expiresAt) }}
  </p>
</template>

<style scoped>
.feed-detail__owner-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.feed-detail__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding-inline: 11px;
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
.feed-detail__btn-icon {
  width: 12px;
  height: 12px;
}
.feed-detail__btn:active {
  transform: translateY(1px);
}
.feed-detail__btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.feed-detail__btn--danger {
  border-color: color-mix(in oklab, var(--app-danger) 28%, var(--app-border));
  color: var(--app-danger);
}
.feed-detail__expires {
  margin: 0;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--app-muted-2);
}
@media (hover: hover) {
  .feed-detail__btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .feed-detail__btn--danger:hover {
    border-color: var(--app-danger);
    background: var(--app-danger-soft);
    color: var(--app-danger);
  }
}
@media (pointer: coarse) {
  .feed-detail__btn {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feed-detail__btn {
    transition: none;
  }
}
</style>

<script setup>
import { LoaderCircle } from "@/icons";
import AppSkeleton from "@/components/AppSkeleton.vue";
import FeedCommentItem from "@/components/FeedCommentItem.vue";
import { FEED_COMMENT_MAX_CHARS } from "@/lib/feed";

const commentText = defineModel("commentText", { type: String, default: "" });

defineProps({
  comments: { type: Array, default: () => [] },
  threadLoading: { type: Boolean, default: false },
  commentPosting: { type: Boolean, default: false },
  busyCommentId: { type: String, default: "" },
  isCommentMine: { type: Function, required: true },
});

const emit = defineEmits(["refresh", "submit-comment", "save-comment", "delete-comment"]);
</script>

<template>
  <section class="feed-detail__comments">
    <div class="feed-detail__comments-head">
      <h2 class="feed-detail__comments-title">
        Comments
        <span v-if="comments.length" class="feed-detail__comments-count">{{ comments.length }}</span>
      </h2>
      <button
        v-if="comments.length"
        type="button"
        :disabled="threadLoading"
        class="feed-detail__refresh"
        @click="emit('refresh')"
      >
        Refresh
      </button>
    </div>

    <form class="feed-detail__composer" @submit.prevent="emit('submit-comment')">
      <textarea
        v-model="commentText"
        rows="2"
        :maxlength="FEED_COMMENT_MAX_CHARS"
        placeholder="Write a comment…"
        class="feed-detail__textarea feed-detail__textarea--comment"
      />
      <div class="feed-detail__composer-foot">
        <span class="feed-detail__count">
          {{ commentText.trim().length }}/{{ FEED_COMMENT_MAX_CHARS }}
        </span>
        <button
          type="submit"
          :disabled="commentPosting || !commentText.trim()"
          class="feed-detail__btn feed-detail__btn--ink"
        >
          <LoaderCircle v-if="commentPosting" class="feed-detail__btn-icon feed-detail__btn-icon--spin" aria-hidden="true" />
          <span>Comment</span>
        </button>
      </div>
    </form>

    <div v-if="threadLoading && !comments.length" class="feed-detail__thread-loading" role="status">
      <span class="feed-detail__sr">Loading thread…</span>
      <AppSkeleton v-for="n in 2" :key="n" class="feed-detail__skeleton-line" />
    </div>
    <p v-else-if="!comments.length" class="feed-detail__empty">
      No comments yet. Start the discussion.
    </p>
    <TransitionGroup
      v-else
      tag="div"
      name="app-list"
      class="feed-detail__thread app-list-host"
    >
      <FeedCommentItem
        v-for="comment in comments"
        :key="comment.eventId"
        :comment="comment"
        :mine="isCommentMine(comment)"
        :busy="busyCommentId === comment.id"
        @save="emit('save-comment', $event)"
        @delete="emit('delete-comment', $event)"
      />
    </TransitionGroup>
  </section>
</template>

<style scoped>
.feed-detail__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.feed-detail__skeleton-line {
  display: block;
  height: 10px;
  border-radius: 3px;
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
.feed-detail__btn-icon--spin {
  animation: spin 1s linear infinite;
}
.feed-detail__btn:active {
  transform: translateY(1px);
}
.feed-detail__btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.feed-detail__btn--ink {
  border-color: var(--app-text);
  background: var(--app-text);
  color: var(--app-bg);
}
.feed-detail__comments {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-3);
  padding-top: var(--app-space-5);
  border-top: 1px solid var(--app-border);
}
.feed-detail__comments-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--app-space-2);
}
.feed-detail__comments-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  font-size: var(--app-text-heading);
  font-weight: 600;
  letter-spacing: var(--app-tracking-heading);
  color: var(--app-text);
}
.feed-detail__comments-count {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  font-weight: 500;
  letter-spacing: 0.03em;
  color: var(--app-muted-2);
}
.feed-detail__refresh {
  min-height: 26px;
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--font-sans);
  font-size: var(--app-text-label);
  letter-spacing: var(--app-tracking-label);
  text-transform: uppercase;
  color: var(--app-muted-2);
  cursor: pointer;
  transition: color var(--app-dur-fast) var(--app-ease-standard);
}
.feed-detail__composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.feed-detail__textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-soft);
  font-family: var(--font-sans);
  font-size: var(--app-text-body);
  line-height: 1.6;
  color: var(--app-text);
  resize: vertical;
  transition:
    border-color var(--app-dur-fast) var(--app-ease-standard),
    box-shadow var(--app-dur-fast) var(--app-ease-standard);
}
.feed-detail__textarea--comment {
  min-height: 68px;
}
.feed-detail__textarea::placeholder {
  color: var(--app-muted-2);
}
.feed-detail__textarea:focus-visible {
  outline: 2px solid transparent;
  border-color: var(--app-border-strong);
  box-shadow: var(--app-focus-ring);
}
.feed-detail__composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--app-space-3);
}
.feed-detail__count {
  font-family: var(--font-mono);
  font-size: var(--app-text-label);
  letter-spacing: 0.03em;
  color: var(--app-muted-2);
  font-variant-numeric: tabular-nums;
}
.feed-detail__thread-loading {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: var(--app-space-4);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-sm);
}
.feed-detail__empty {
  margin: 0;
  padding: var(--app-space-4) 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  font-size: 11.5px;
  text-align: center;
  color: var(--app-muted-2);
}
.feed-detail__thread {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
  overflow: hidden;
  animation: ledger-fade 320ms var(--app-ease-standard) both;
}
@media (hover: hover) {
  .feed-detail__btn:hover {
    border-color: var(--app-border-strong);
    color: var(--app-text);
  }
  .feed-detail__btn--ink:hover {
    border-color: var(--app-text);
    background: color-mix(in oklab, var(--app-text) 86%, transparent);
    color: var(--app-bg);
  }
  .feed-detail__refresh:hover {
    color: var(--app-text);
  }
}
@media (pointer: coarse) {
  .feed-detail__btn {
    min-height: var(--app-touch-h);
  }
  .feed-detail__refresh {
    min-height: var(--app-touch-h);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feed-detail__thread {
    animation: none;
  }
  .feed-detail__btn {
    transition: none;
  }
  .feed-detail__textarea {
    transition: none;
  }
  .feed-detail__refresh {
    transition: none;
  }
}
</style>

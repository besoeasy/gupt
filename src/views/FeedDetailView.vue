<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeader from "@/components/PageHeader.vue";
import AppAlertBanner from "@/components/AppAlertBanner.vue";
import AppConfirmDialog from "@/components/AppConfirmDialog.vue";
import AppSkeleton from "@/components/AppSkeleton.vue";
import FeedDetailComments from "@/components/feed/FeedDetailComments.vue";
import FeedDetailEditor from "@/components/feed/FeedDetailEditor.vue";
import FeedDetailRead from "@/components/feed/FeedDetailRead.vue";
import { useIdentityStore } from "@/stores/identity";
import { useDirtyGuard } from "@/composables/useDirtyGuard";
import { useFeedThread } from "@/composables/useFeedThread";
import {
  publishFeedPost,
  saveFeedPost,
  deleteFeedPost,
  fetchFeedPostById,
  fetchFeedThread,
  validateFeedFiles,
  FEED_MAX_FILES,
} from "@/lib/feed";
import { FEED_EXPIRY_DEFAULT_SECONDS } from "@/lib/feedExpiry";

const route = useRoute();
const router = useRouter();
const identity = useIdentityStore();

const postKey = computed(() => String(route.params.id || ""));
const isNew = computed(() => route.path === "/feed/new");

const isLoading = ref(!isNew.value);
const isSaving = ref(false);
const isDeleting = ref(false);
const error = ref("");
const showDeleteConfirm = ref(false);
const uploadStatus = ref("");

const post = ref(null);
const isEditing = ref(isNew.value);
const text = ref("");
const keepMedia = ref([]);
const newFiles = ref([]);
const expirySec = ref(FEED_EXPIRY_DEFAULT_SECONDS);
const fileInput = ref(null);


const dirtySnapshot = computed(() => ({
  text: text.value,
  expirySec: expirySec.value,
  keepMedia: keepMedia.value.map((m) => m?.hash || m?.id || m?.url || ""),
  // Files are not serializable: the identity of a picked file is enough.
  newFiles: newFiles.value.map((f) => `${f.name}:${f.size}:${f.lastModified}`),
}));
const { markClean } = useDirtyGuard(dirtySnapshot, { enabled: () => isEditing.value });

const isMine = computed(() => {
  if (isNew.value || !post.value) return true;
  return post.value.pubkey === identity.pubkeyHex;
});




function onFileSelect(e) {
  const selected = Array.from(e.target.files || []);
  const combined = [...(newFiles.value || []), ...selected];
  const total = combined.length + (keepMedia.value?.length || 0);
  if (total > FEED_MAX_FILES) {
    error.value = `Attach up to ${FEED_MAX_FILES} files per post.`;
    e.target.value = "";
    return;
  }
  const validation = validateFeedFiles(combined);
  if (!validation.ok) {
    error.value = validation.error;
    e.target.value = "";
    return;
  }
  error.value = "";
  newFiles.value = combined;
  e.target.value = "";
}

function removeNewFile(index) {
  newFiles.value.splice(index, 1);
}

function removeKeptMedia(index) {
  keepMedia.value.splice(index, 1);
}

async function loadPost() {
  if (isNew.value) {
    isEditing.value = true;
    return;
  }
  isLoading.value = true;
  error.value = "";
  try {
    const found = await fetchFeedPostById(postKey.value);
    if (!found) {
      error.value = "Post not found or expired.";
      return;
    }
    post.value = found;
    text.value = found.text || "";
    keepMedia.value = [...(found.media || [])];
    markClean();
    void loadThread();
  } catch (err) {
    error.value = err?.message || "Failed to load post.";
  } finally {
    isLoading.value = false;
  }
}

const {
  comments,
  threadLoading,
  commentText,
  commentPosting,
  busyCommentId,
  pendingCommentDelete,
  reactionSummary,
  loadThread,
  handleReact,
  postComment,
  handleSaveComment,
  askDeleteComment,
  confirmDeleteComment,
  isCommentMine,
} = useFeedThread({
  post,
  identity,
  onError: (msg) => {
    error.value = msg;
  },
});

async function handleSave() {
  if (isSaving.value) return;
  if (!text.value.trim() && !keepMedia.value?.length && !newFiles.value?.length) {
    error.value = "Write something or attach media first.";
    return;
  }
  isSaving.value = true;
  error.value = "";
  uploadStatus.value = "Preparing…";
  try {
    if (isNew.value) {
      await publishFeedPost(identity.privkeyHex, identity.pubkeyHex, {
        text: text.value,
        files: newFiles.value,
        expirySeconds: expirySec.value,
        onProgress(p) {
          if (p?.phase === "uploading" && typeof p.percent === "number") {
            uploadStatus.value = `Uploading… ${p.percent}%`;
          } else if (p?.message) {
            uploadStatus.value = p.message;
          }
        },
      });
    } else {
      await saveFeedPost(
        identity.privkeyHex,
        identity.pubkeyHex,
        {
          text: text.value,
          files: newFiles.value,
          keepMedia: keepMedia.value,
          expirySeconds: expirySec.value,
        },
        { id: post.value.id },
      );
    }
    markClean();
    router.push("/feed");
  } catch (err) {
    error.value = err?.message || "Failed to publish post.";
  } finally {
    isSaving.value = false;
    uploadStatus.value = "";
  }
}

async function confirmDelete() {
  if (!post.value) return;
  isDeleting.value = true;
  try {
    await deleteFeedPost(identity.privkeyHex, identity.pubkeyHex, post.value);
    showDeleteConfirm.value = false;
    markClean();
    router.push("/feed");
  } catch (err) {
    error.value = err?.message || "Failed to delete post.";
  } finally {
    isDeleting.value = false;
  }
}

function cancelEdit() {
  if (isNew.value) router.push("/feed");
  else isEditing.value = false;
}

onMounted(loadPost);
</script>

<template>
  <main class="feed-detail">
    <div class="feed-detail__inner">
      <PageHeader
        :eyebrow="isNew ? 'New post' : 'Public post'"
        :title="isNew ? 'Create post' : 'Post'"
      >
        <p class="feed-detail__lede">
          {{
            isNew
              ? "Public for anyone to read. Expires after the lifetime you pick (100 days by default); media stays encrypted with keys in the event."
              : "Anyone can read this post until it expires."
          }}
        </p>
      </PageHeader>

      <AppAlertBanner v-if="error" :message="error" />

      <div v-if="isLoading" class="feed-detail__loading" role="status">
        <span class="feed-detail__sr">Loading post…</span>
        <AppSkeleton class="feed-detail__skeleton-line" />
        <AppSkeleton class="feed-detail__skeleton-line feed-detail__skeleton-line--short" />
        <AppSkeleton class="feed-detail__skeleton-block" />
      </div>

      <template v-else>
        <div v-if="!isEditing && post" class="feed-detail__read">
          <FeedDetailRead
            :post="post"
            :mine="isMine"
            :comment-count="comments.length"
            :reaction-counts="reactionSummary.counts"
            :my-reaction="reactionSummary.myReaction"
            @react="handleReact"
            @edit="isEditing = true"
            @request-delete="showDeleteConfirm = true"
          />

          <FeedDetailComments
            v-model:comment-text="commentText"
            :comments="comments"
            :thread-loading="threadLoading"
            :comment-posting="commentPosting"
            :busy-comment-id="busyCommentId"
            :is-comment-mine="isCommentMine"
            @refresh="loadThread"
            @submit-comment="postComment"
            @save-comment="handleSaveComment"
            @delete-comment="askDeleteComment"
          />
        </div>

        <FeedDetailEditor
          v-else-if="isEditing && (isNew || isMine)"
          v-model:text="text"
          v-model:keep-media="keepMedia"
          v-model:new-files="newFiles"
          v-model:expiry-sec="expirySec"
          :is-new="isNew"
          :is-saving="isSaving"
          :upload-status="uploadStatus"
          @submit="handleSave"
          @cancel="cancelEdit"
          @file-selected="onFileSelect"
          @remove-kept="removeKeptMedia"
          @remove-new="removeNewFile"
        />
      </template>
    </div>

    <AppConfirmDialog
      :open="showDeleteConfirm"
      title="Delete Post?"
      message="This publishes a deletion tombstone. Relays drop the original once they see it."
      confirm-label="Delete"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
    <AppConfirmDialog
      :open="Boolean(pendingCommentDelete)"
      title="Delete Comment?"
      message="This publishes a deletion tombstone. Relays drop the original once they see it."
      confirm-label="Delete"
      @confirm="confirmDeleteComment"
      @cancel="pendingCommentDelete = null"
    />
  </main>
</template>

<style scoped>
/* Ledger pass: the post page is a sheet, its thread a ruled ledger. */
.feed-detail {
  min-height: 100dvh;
  padding-bottom: var(--app-space-8);
  background: var(--app-bg);
  color: var(--app-text);
  animation: ledger-fade 260ms var(--app-ease-standard) both;
}
.feed-detail__inner {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-5);
  width: 100%;
  max-width: var(--app-content-max);
  margin-inline: auto;
  padding: var(--app-space-6) var(--app-space-4);
}
.feed-detail__lede {
  margin: 0;
  font-size: var(--app-text-meta);
  line-height: 1.6;
  color: var(--app-muted);
}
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
.feed-detail__loading {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: var(--app-space-5);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  background: var(--app-surface);
}
.feed-detail__skeleton-line {
  display: block;
  height: 10px;
  border-radius: 3px;
}
.feed-detail__skeleton-line--short {
  width: 56%;
}
.feed-detail__skeleton-block {
  display: block;
  height: 60px;
  border-radius: var(--app-radius-sm);
}
.feed-detail__read {
  display: flex;
  flex-direction: column;
  gap: var(--app-space-4);
}
@media (min-width: 40rem) {
  .feed-detail__inner {
    padding-inline: var(--app-space-6);
  }
}
@media (prefers-reduced-motion: reduce) {
  .feed-detail {
    animation: none;
  }
}
</style>

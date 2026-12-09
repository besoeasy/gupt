import { ref, computed } from "vue";
import {
  fetchFeedThread,
  publishFeedComment,
  saveFeedComment,
  deleteFeedComment,
  publishFeedReaction,
  deleteFeedReaction,
  summarizeFeedReactions,
} from "@/lib/feed";
import { useProfileStore } from "@/stores/profiles";

// Thread state for a feed post detail page: comments and reactions load,
// optimistic comment/reaction writes with rollback, and per-comment edit
// and delete flows. `post` is the owning view's post ref.
export function useFeedThread({ post, identity, onError }) {
  const profiles = useProfileStore();

  const comments = ref([]);
  const reactions = ref([]);
  const threadLoading = ref(false);
  const commentText = ref("");
  const commentPosting = ref(false);
  const busyCommentId = ref("");
  const pendingCommentDelete = ref(null);

  const reactionSummary = computed(() =>
    summarizeFeedReactions(reactions.value, identity.pubkeyHex),
  );

  async function loadThread() {
    if (!post.value) return;
    threadLoading.value = true;
    try {
      const thread = await fetchFeedThread(post.value);
      comments.value = thread.comments || [];
      reactions.value = thread.reactions || [];
      const authors = [...new Set(comments.value.map((c) => c.pubkey).filter(Boolean))];
      if (post.value.pubkey) authors.push(post.value.pubkey);
      if (authors.length) void profiles.prefetch(authors);
    } catch {
      comments.value = [];
      reactions.value = [];
    } finally {
      threadLoading.value = false;
    }
  }

  async function handleReact({ emoji } = {}) {
    const target = post.value;
    if (!target || !emoji) return;
    if (!identity.privkeyHex || !identity.pubkeyHex) {
      onError("Unlock your identity to react.");
      return;
    }
    const self = identity.pubkeyHex;
    const mine =
      reactionSummary.value.mine || reactions.value.find((r) => r.pubkey === self) || null;
    if (mine && mine.emoji === emoji) {
      const prev = [...reactions.value];
      reactions.value = prev.filter((r) => r.id !== mine.id);
      try {
        await deleteFeedReaction(identity.privkeyHex, identity.pubkeyHex, mine);
      } catch (err) {
        onError(err?.message || "Failed to remove reaction.");
        reactions.value = prev;
      }
      return;
    }
    try {
      if (mine && mine.emoji !== emoji) {
        await deleteFeedReaction(identity.privkeyHex, identity.pubkeyHex, mine).catch(() => {});
        reactions.value = reactions.value.filter((r) => r.id !== mine.id);
      }
      const optimistic = {
        ...(await publishFeedReaction(identity.privkeyHex, identity.pubkeyHex, target, emoji)),
        feedType: "reaction",
        parentId: target.id,
        pubkey: self,
      };
      reactions.value = [...reactions.value.filter((r) => r.pubkey !== self), optimistic];
      void loadThread();
    } catch (err) {
      onError(err?.message || "Failed to react.");
    }
  }

  async function postComment() {
    const clean = commentText.value.trim();
    if (!clean || commentPosting.value || !post.value) return;
    if (!identity.privkeyHex || !identity.pubkeyHex) {
      onError("Unlock your identity to comment.");
      return;
    }
    commentPosting.value = true;
    onError("");
    try {
      const optimistic = {
        ...(await publishFeedComment(identity.privkeyHex, identity.pubkeyHex, post.value, clean)),
        feedType: "comment",
        parentId: post.value.id,
        pubkey: identity.pubkeyHex,
      };
      comments.value = [...comments.value, optimistic].sort(
        (a, b) => (a.createdAt || 0) - (b.createdAt || 0),
      );
      commentText.value = "";
      void loadThread();
    } catch (err) {
      onError(err?.message || "Failed to publish comment.");
    } finally {
      commentPosting.value = false;
    }
  }

  async function handleSaveComment({ comment, text: next }) {
    if (!comment || busyCommentId.value) return;
    busyCommentId.value = comment.id;
    try {
      const updated = {
        ...(await saveFeedComment(identity.privkeyHex, identity.pubkeyHex, comment, next)),
        feedType: "comment",
        parentId: comment.parentId,
        pubkey: comment.pubkey,
      };
      comments.value = comments.value.map((c) => (c.id === comment.id ? { ...c, ...updated } : c));
      void loadThread();
    } catch (err) {
      onError(err?.message || "Failed to save comment.");
    } finally {
      busyCommentId.value = "";
    }
  }

  function askDeleteComment(comment) {
    pendingCommentDelete.value = comment;
  }

  async function confirmDeleteComment() {
    const comment = pendingCommentDelete.value;
    if (!comment) return;
    pendingCommentDelete.value = null;
    busyCommentId.value = comment.id;
    try {
      await deleteFeedComment(identity.privkeyHex, identity.pubkeyHex, comment);
      comments.value = comments.value.filter((c) => c.id !== comment.id);
    } catch (err) {
      onError(err?.message || "Failed to delete comment.");
    } finally {
      busyCommentId.value = "";
    }
  }

  function isCommentMine(comment) {
    return Boolean(identity.pubkeyHex && comment.pubkey === identity.pubkeyHex);
  }

  return {
    comments,
    reactions,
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
  };
}

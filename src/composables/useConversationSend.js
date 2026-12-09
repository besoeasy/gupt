import { ref, nextTick } from "vue";
import { buildReplyMeta } from "@/lib/chatUtils";
import { getUnhealthyConfiguredRelays } from "@/lib/relay";
import { triggerHaptic, HAPTIC } from "@/lib/haptics";
import { messenger } from "@/stores/messenger";

// Sending from the conversation view: reply/edit targeting, reactions, and
// the optimistic text send (including the edit rewrite path). Owns the
// `sending` busy flag; compose state refs stay with the owning view.
export function useConversationSend({
  identity,
  initPromise,
  isGroup,
  targetId,
  peerPubkey,
  inputText,
  templateMode,
  replyingTo,
  editingMessage,
  composeRef,
  uploadLoading,
  isRecording,
  onError,
}) {
  const sending = ref(false);

  function handleReply(msg) {
    replyingTo.value = msg;
  }

  function handleEdit(msg) {
    editingMessage.value = msg;
    replyingTo.value = null;
    inputText.value = msg.text || "";
    templateMode.value =
      msg.template === true ? "formatted" : msg.template === false ? "plain" : "auto";
    nextTick(() => composeRef.value?.focus?.());
  }

  function cancelReply() {
    replyingTo.value = null;
  }

  async function handleReact({ message, emoji }) {
    await initPromise;
    if (sending.value || uploadLoading.value || isRecording.value) return;
    try {
      if (isGroup.value) {
        await messenger.sendGroupMessage(identity, targetId.value, {
          type: "react",
          emoji,
          replyTo: message.id,
        });
      } else {
        if (!peerPubkey.value) return;
        await messenger.sendDirectMessage(identity, peerPubkey.value, {
          type: "react",
          emoji,
          replyTo: message.id,
          ts: Date.now(),
        });
      }
    } catch (e) {
      onError(e.message || "Unable to send reaction.");
    }
  }

  /**
   * A failed send usually means the relays refused the event. Relay health never
   * removes a relay from the send path, so tell the user when observed traffic
   * already grades a configured relay poor; otherwise the error looks random.
   */
  async function withRelayHint(message) {
    try {
      const poor = await getUnhealthyConfiguredRelays();
      if (!poor.length) return message;
      return `${message} ${poor.length} configured ${poor.length === 1 ? "relay is" : "relays are"} failing — check Settings › Relays.`;
    } catch {
      return message;
    }
  }

  async function sendMessage() {
    await initPromise;
    const text = inputText.value.trim();
    if (!text || sending.value || uploadLoading.value || isRecording.value) return;

    const templateValue =
      templateMode.value === "formatted"
        ? true
        : templateMode.value === "plain"
          ? false
          : undefined;

    if (!isGroup.value && editingMessage.value) {
      const payload = {
        type: "edit",
        replaces: editingMessage.value.id,
        text,
        template: templateValue === undefined ? null : templateValue,
        ts: Date.now(),
      };
      inputText.value = "";
      const prevEditing = editingMessage.value;
      const prevMode = templateMode.value;
      editingMessage.value = null;
      try {
        await messenger.sendDirectMessage(identity, peerPubkey.value, payload);
        templateMode.value = "auto";
      } catch (e) {
        editingMessage.value = prevEditing;
        inputText.value = text;
        templateMode.value = prevMode;
        onError(await withRelayHint(e.message || "Unable to edit message."));
      }
      return;
    }

    onError("");
    sending.value = true;
    triggerHaptic(HAPTIC.send);
    const replyMeta = buildReplyMeta(replyingTo.value);
    inputText.value = "";
    replyingTo.value = null;

    try {
      // The composer unlocks the moment the optimistic row renders — the
      // IndexedDB write and relay push continue in the background, so a busy
      // store or a slow relay never holds the input. Rapid sends run
      // concurrently; rows carry distinct ids and order by timestamp.
      const unlock = () => {
        sending.value = false;
      };
      if (isGroup.value) {
        await messenger.sendGroupMessage(
          identity,
          targetId.value,
          {
            type: "text",
            text,
            ...(templateValue !== undefined ? { template: templateValue } : {}),
            ...replyMeta,
          },
          { onOptimistic: unlock },
        );
      } else {
        await messenger.sendDirectMessage(
          identity,
          peerPubkey.value,
          {
            type: "text",
            text,
            ...(templateValue !== undefined ? { template: templateValue } : {}),
            ts: Date.now(),
            ...replyMeta,
          },
          { onOptimistic: unlock },
        );
      }
      templateMode.value = "auto";
    } catch (e) {
      onError(await withRelayHint(e.message || "Unable to send message."));
      // The user may already be typing the next message; only restore when the
      // input is still empty.
      if (!inputText.value) inputText.value = text;
    } finally {
      sending.value = false;
    }
  }

  return {
    sending,
    handleReply,
    handleEdit,
    cancelReply,
    handleReact,
    sendMessage,
  };
}

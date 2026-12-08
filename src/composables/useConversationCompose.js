import { ref, onBeforeUnmount, getCurrentInstance } from "vue";
import { gcm } from "@noble/ciphers/aes.js";

import { useChatMedia } from "@/composables/useChatMedia";
import { useChatRecorder } from "@/composables/useChatRecorder";
import { api } from "@/lib/api";
import { sealParts } from "@/lib/rabta";
import { bytesToBase64 } from "@/lib/chatUtils";
import { triggerHaptic, HAPTIC } from "@/lib/haptics";
import { decidePartCount } from "@/lib/upload";
import {
  LOCATION_PRECISION,
  applyPrecision,
  buildLocationPayload,
  requestCurrentPosition,
} from "@/lib/location";

// No hard cap on chat attachment count; files are sent sequentially.

function asFileList(input) {
  if (!input) return [];
  if (input instanceof File) return [input];
  return Array.from(input).filter((item) => item instanceof File);
}

export function useConversationCompose({
  initPromise,
  onError,
  getReplyMeta = () => ({}),
  clearReply = () => {},
  deliverEncryptedPayload,
}) {
  const uploadLoading = ref(false);
  const uploadStatus = ref(null);
  let uploadStatusTimer = null;
  let uploadAbortController = null;

  // A batch of more than 20 files asks first. The dialog lives in the view, so
  // the composable exposes the pending count and the resolver the dialog calls.
  const batchConfirmCount = ref(0);
  let batchConfirmResolve = null;

  function askBatchConfirm(count) {
    batchConfirmCount.value = count;
    const { promise, resolve } = Promise.withResolvers();
    batchConfirmResolve = resolve;
    return promise;
  }

  function resolveBatchConfirm(ok) {
    batchConfirmCount.value = 0;
    const resolve = batchConfirmResolve;
    batchConfirmResolve = null;
    resolve?.(ok);
  }

  const {
    mediaBlobUrls,
    mediaProgress,
    decryptFailed,
    previewUnsupported,
    rememberBlobUrl,
    preloadMedia,
    setMediaVisible,
    downloadMedia: downloadMediaCore,
    retryMedia: retryMediaCore,
    handleMediaDecodeError,
    cleanup: cleanupMedia,
  } = useChatMedia();

  function setUploadStatus(status) {
    if (uploadStatusTimer) {
      clearTimeout(uploadStatusTimer);
      uploadStatusTimer = null;
    }
    uploadStatus.value = status;
  }

  function completeUploadStatus(server = "", batch = {}) {
    setUploadStatus({ phase: "done", percent: 100, server, ...batch });
    uploadStatusTimer = setTimeout(() => {
      uploadStatus.value = null;
      uploadStatusTimer = null;
    }, 1400);
  }

  function cancelUpload() {
    if (uploadAbortController) {
      try {
        uploadAbortController.abort();
      } catch {}
      uploadAbortController = null;
    }
    if (uploadStatusTimer) {
      clearTimeout(uploadStatusTimer);
      uploadStatusTimer = null;
    }
    uploadStatus.value = null;
    uploadLoading.value = false;
  }

  async function postEncryptedMedia(
    rawBuf,
    { mimeType, fileName, msgType, extra = {}, batchIndex = 0, batchTotal = 0 },
  ) {
    await initPromise;
    setUploadStatus({ phase: "encrypting", percent: 10, server: "", batchIndex, batchTotal });
    const mediaKey = crypto.getRandomValues(new Uint8Array(32));
    const mediaNonce = crypto.getRandomValues(new Uint8Array(12));
    const raw = new Uint8Array(rawBuf);
    const encryptedParts = sealParts(raw, mediaKey, decidePartCount(raw.byteLength));

    uploadAbortController = new AbortController();
    try {
      const uploadSlots = {};
      const uploaded = await api.uploadFile(encryptedParts, {
        signal: uploadAbortController.signal,
        onProgress(update) {
          if (update?.background) return;
          if (update.uploadId) {
            uploadSlots[update.uploadId] = update;
          }
          const doneCount = Object.values(uploadSlots).filter((s) => s.status === "done").length;
          const totalCount = update.totalUploads || 1;

          const activePercents = Object.values(uploadSlots)
            .map((s) => s.percent)
            .filter((p) => typeof p === "number");
          const maxPercent = activePercents.length ? Math.max(...activePercents) : 0;

          setUploadStatus({
            phase: "uploading",
            server: update.server || "",
            uploadId: update.uploadId || "",
            status: update.status || "",
            percent: update.status === "done" ? 100 : maxPercent,
            retryCount: update.retryCount || 0,
            maxRetries: update.maxRetries || 0,
            doneCount,
            totalCount,
            batchIndex,
            batchTotal,
          });
        },
      });
      const parts = Array.isArray(uploaded?.parts) ? uploaded.parts : [];
      if (!parts.length) {
        throw new Error("Upload failed: no successful upload locations.");
      }

      const payload = {
        type: msgType,
        text: extra?.caption || extra?.text || fileName,
        media: {
          key: bytesToBase64(mediaKey),
          nonce: bytesToBase64(mediaNonce),
          mime: mimeType || "application/octet-stream",
          name: fileName,
          size: rawBuf.byteLength,
          parts,
        },
        durationMs: Number(extra.durationMs || 0),
        ...getReplyMeta(),
        ...extra,
      };

      clearReply();
      await deliverEncryptedPayload(payload, {
        rawBuf,
        mimeType: mimeType || "application/octet-stream",
      });
      if (batchTotal < 2 || batchIndex === batchTotal) {
        completeUploadStatus(uploaded.server || "", { batchIndex, batchTotal });
      }
    } finally {
      uploadAbortController = null;
    }
  }

  const { isRecording, recordingSeconds, audioLevels, toggleVoiceRecording, cancelVoiceRecording } =
    useChatRecorder({
      onVoiceReady: async (rawBuf, mimeType, durationMs) => {
        uploadLoading.value = true;
        triggerHaptic(HAPTIC.send);
        try {
          await postEncryptedMedia(rawBuf, {
            mimeType,
            fileName: `voice-note-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`,
            msgType: "voice",
            extra: { durationMs },
          });
        } catch (e) {
          if (e?.name !== "AbortError") {
            onError(e.message || "Unable to send voice note.");
          }
        } finally {
          uploadLoading.value = false;
        }
      },
    });

  async function handleToggleRecording() {
    try {
      await toggleVoiceRecording();
    } catch (e) {
      onError(e.message || "Microphone access failed.");
    }
  }

  // Location sharing. The geolocation fix is captured into `locationDraft` and
  // the sender picks a precision before anything is sent, so the choice is made
  // with the coordinates in front of them rather than after the fact.
  const locationDraft = ref(null);

  async function handleRequestLocation() {
    if (locationDraft.value?.status === "locating") return;
    // Default to approximate. A precise fix is a genuine disclosure about where
    // the sender is, so sending one should take a deliberate second choice.
    locationDraft.value = { status: "locating", precision: LOCATION_PRECISION.APPROXIMATE };
    try {
      const fix = await requestCurrentPosition();
      const snapped = applyPrecision(
        fix.lat,
        fix.lon,
        fix.accuracy,
        LOCATION_PRECISION.APPROXIMATE,
      );
      locationDraft.value = {
        status: "ready",
        precision: LOCATION_PRECISION.APPROXIMATE,
        lat: fix.lat,
        lon: fix.lon,
        accuracy: fix.accuracy,
        snapped,
      };
    } catch (e) {
      locationDraft.value = {
        status: "error",
        precision: LOCATION_PRECISION.APPROXIMATE,
        error: e?.message || "Unable to read your location.",
      };
    }
  }

  function setLocationPrecision(precision) {
    const draft = locationDraft.value;
    if (!draft || draft.status !== "ready") return;
    locationDraft.value = { ...draft, precision };
  }

  function cancelLocation() {
    locationDraft.value = null;
  }

  async function handleSendLocation(label = "") {
    const draft = locationDraft.value;
    if (!draft || draft.status !== "ready") return;

    let payload;
    try {
      payload = buildLocationPayload({
        lat: draft.lat,
        lon: draft.lon,
        accuracy: draft.accuracy,
        precision: draft.precision,
        label,
      });
    } catch (e) {
      locationDraft.value = { ...draft, status: "error", error: e?.message || "Invalid position." };
      return;
    }

    locationDraft.value = null;
    clearReply();
    try {
      await deliverEncryptedPayload(payload, {});
    } catch (e) {
      onError(e?.message || "Unable to share your location.");
    }
  }

  async function downloadMedia(msg) {
    await initPromise;
    try {
      await downloadMediaCore(msg);
    } catch (e) {
      onError(e.message || "Unable to decrypt attachment.");
    }
  }

  async function retryMedia(msg) {
    await initPromise;
    try {
      await retryMediaCore(msg);
    } catch (e) {
      onError(e.message || "Unable to retry decryption.");
    }
  }

  function messageMemoDeps(item) {
    if (!item?.id || item.__dateSeparator || item.type === "call-event") return [];
    return [mediaBlobUrls[item.id], mediaProgress[item.id], decryptFailed[item.id]];
  }

  async function handleFileSelected(input) {
    await initPromise;
    const files = asFileList(input);
    if (!files.length) return;

    if (files.length > 20) {
      const ok = await askBatchConfirm(files.length);
      if (!ok) return;
    }

    uploadLoading.value = true;
    const failed = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const rawBuf = await file.arrayBuffer();
          await postEncryptedMedia(rawBuf, {
            mimeType: file.type || "application/octet-stream",
            fileName: file.name,
            msgType: "media",
            batchIndex: i + 1,
            batchTotal: files.length,
          });
        } catch (err) {
          if (err?.name === "AbortError") {
            return;
          }
          failed.push(file.name || "attachment");
        }
      }
      if (failed.length === files.length) {
        onError(
          files.length === 1
            ? "Unable to upload attachment."
            : `Unable to upload ${failed.length} attachments.`,
        );
      } else if (failed.length) {
        onError(
          `Sent ${files.length - failed.length} of ${files.length}. Failed: ${failed.join(", ")}`,
        );
      }
    } finally {
      uploadLoading.value = false;
    }
  }

  function cleanupCompose() {
    if (uploadStatusTimer) clearTimeout(uploadStatusTimer);
    resolveBatchConfirm(false);
    cancelUpload();
    cancelVoiceRecording();
    cleanupMedia();
  }

  if (getCurrentInstance()) {
    onBeforeUnmount(cleanupCompose);
  }

  return {
    uploadLoading,
    uploadStatus,
    batchConfirmCount,
    resolveBatchConfirm,
    cancelUpload,
    isRecording,
    recordingSeconds,
    audioLevels,
    cancelVoiceRecording,
    handleToggleRecording,
    handleFileSelected,
    locationDraft,
    handleRequestLocation,
    setLocationPrecision,
    cancelLocation,
    handleSendLocation,
    postEncryptedMedia,
    downloadMedia,
    retryMedia,
    handleMediaDecodeError,
    mediaBlobUrls,
    mediaProgress,
    decryptFailed,
    previewUnsupported,
    rememberBlobUrl,
    preloadMedia,
    messageMemoDeps,
    cleanupCompose,
    setMediaVisible,
  };
}

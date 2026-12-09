import { ref } from "vue";

// File picking for the compose bar: the hidden image/file inputs, paste
// handling, and still-image re-encoding. Animated images keep their bytes
// (re-encoding would freeze them); other images are normalised to JPEG so
// the sender ships one predictable format.
const ANIMATED_TYPES = new Set(["image/gif", "image/webp", "image/avif"]);

export async function prepareImageFile(file) {
  if (ANIMATED_TYPES.has(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

export function useComposeBarFiles({ closeAttachMenu, onFilesSelected }) {
  const fileInputRef = ref(null);
  const imageInputRef = ref(null);

  function filesFromInput(e) {
    return Array.from(e.target?.files || []);
  }

  function emitFiles(files) {
    if (!files.length) return;
    onFilesSelected(files);
  }

  function triggerFileInput() {
    closeAttachMenu();
    fileInputRef.value?.click();
  }

  function triggerImageInput() {
    closeAttachMenu();
    imageInputRef.value?.click();
  }

  function onFileChange(e) {
    const files = filesFromInput(e);
    e.target.value = "";
    emitFiles(files);
  }

  async function onImageChange(e) {
    const picked = filesFromInput(e);
    e.target.value = "";
    if (!picked.length) return;
    const prepared = [];
    for (const file of picked) {
      prepared.push(await prepareImageFile(file));
    }
    emitFiles(prepared);
  }

  function onPaste(e) {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
    if (!files.length) return;
    emitFiles(files);
    e.preventDefault();
  }

  return {
    fileInputRef,
    imageInputRef,
    triggerFileInput,
    triggerImageInput,
    onFileChange,
    onImageChange,
    onPaste,
  };
}

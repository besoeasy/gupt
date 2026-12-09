import { ref, computed, nextTick } from "vue";

// "@name" mentions in the compose textarea: detection from the caret
// position, the filtered suggestion list, and keyboard navigation.
// `text` is the compose bar's model ref and `mentionableUsers` a getter for
// the current list (room members change under the composable).
export function useComposeBarMentions({ text, textareaRef, mentionableUsers }) {
  const showMentions = ref(false);
  const mentionQuery = ref("");
  const selectedMentionIdx = ref(0);

  const filteredMentions = computed(() => {
    const users = mentionableUsers();
    if (!mentionQuery.value) return users.slice(0, 5);
    const q = mentionQuery.value.toLowerCase();
    return users.filter((u) => u.name.toLowerCase().includes(q)).slice(0, 5);
  });

  function checkMentions() {
    if (!mentionableUsers().length) {
      showMentions.value = false;
      return;
    }
    const el = textareaRef.value;
    if (!el) return;
    const val = text.value;
    const pos = el.selectionStart || val.length;
    const left = val.slice(0, pos);
    const lastAt = left.lastIndexOf("@");
    if (lastAt !== -1 && (lastAt === 0 || /\s/.test(left[lastAt - 1]))) {
      const query = left.slice(lastAt + 1);
      if (!/\s/.test(query)) {
        mentionQuery.value = query;
        showMentions.value = true;
        selectedMentionIdx.value = 0;
        return;
      }
    }
    showMentions.value = false;
  }

  function insertMention(user) {
    const el = textareaRef.value;
    const val = text.value;
    const pos = el?.selectionStart || val.length;
    const left = val.slice(0, pos);
    const lastAt = left.lastIndexOf("@");
    const mentionText = `@${user.name.replace(/\s+/g, "")} `;
    text.value = val.slice(0, lastAt) + mentionText + val.slice(pos);
    showMentions.value = false;
    nextTick(() => {
      if (el) {
        const nextPos = lastAt + mentionText.length;
        el.setSelectionRange(nextPos, nextPos);
        el.focus();
      }
    });
  }

  // Arrow keys move the selection, Enter/Tab accepts, Escape dismisses.
  // Returns true when the keystroke was consumed by mention navigation.
  function handleMentionKeydown(e) {
    if (!showMentions.value) return false;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      selectedMentionIdx.value = (selectedMentionIdx.value + 1) % filteredMentions.value.length;
      return true;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      selectedMentionIdx.value =
        (selectedMentionIdx.value - 1 + filteredMentions.value.length) %
        filteredMentions.value.length;
      return true;
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      if (filteredMentions.value[selectedMentionIdx.value]) {
        insertMention(filteredMentions.value[selectedMentionIdx.value]);
      }
      return true;
    }
    if (e.key === "Escape") {
      showMentions.value = false;
      return true;
    }
    return false;
  }

  return {
    showMentions,
    selectedMentionIdx,
    filteredMentions,
    checkMentions,
    insertMention,
    handleMentionKeydown,
  };
}

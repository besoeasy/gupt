import { computed, nextTick } from "vue";
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  List,
  Quote,
  Link as LinkIcon,
  MousePointerClick,
} from "@/icons";
import { applyFormatAction } from "@/lib/formatInsert";
import { resolveMessageFormat } from "@/lib/messageFormat";

export const FORMAT_ACTIONS = [
  { id: "bold", label: "Bold", hint: "**bold**", icon: Bold },
  { id: "italic", label: "Italic", hint: "*italic*", icon: Italic },
  { id: "strike", label: "Strikethrough", hint: "~~strike~~", icon: Strikethrough },
  { id: "code", label: "Inline code", hint: "`code`", icon: Code },
  { id: "list", label: "List", hint: "- item", icon: List },
  { id: "quote", label: "Quote", hint: "> quote", icon: Quote },
  { id: "link", label: "Link", hint: "[label](https://…)", icon: LinkIcon },
  { id: "button", label: "Button", hint: '{{button "Label" https://…}}', icon: MousePointerClick },
];

export const FORMAT_HINT =
  '**bold** · *italic* · `code` · - list · > quote · {{button "Label" https://…}}';

export const MODE_OPTIONS = [
  { id: "auto", label: "Auto" },
  { id: "formatted", label: "Formatted" },
  { id: "plain", label: "Plain" },
];

// Formatting toolbar actions and the live preview model for the compose bar.
// Applying a format rewrites the text around the textarea selection, then
// restores focus and selection on the next tick.
export function useComposeBarFormat({
  text,
  textareaRef,
  templateMode,
  showPreview,
  closeFormatMenu,
  adjustTextareaHeight,
}) {
  function applyFormat(action) {
    const el = textareaRef.value;
    const start = el?.selectionStart ?? text.value.length;
    const end = el?.selectionEnd ?? start;
    const result = applyFormatAction(text.value, start, end, action);
    text.value = result.text;
    closeFormatMenu();
    nextTick(() => {
      const node = textareaRef.value;
      if (!node) return;
      node.focus();
      node.setSelectionRange(result.selectionStart, result.selectionEnd);
      adjustTextareaHeight();
    });
  }

  const previewInfo = computed(() => {
    if (!showPreview.value || !text.value.trim()) return null;
    return resolveMessageFormat({
      text: text.value,
      template:
        templateMode.value === "formatted" ? true : templateMode.value === "plain" ? false : null,
    });
  });

  return {
    formatActions: FORMAT_ACTIONS,
    formatHint: FORMAT_HINT,
    modeOptions: MODE_OPTIONS,
    applyFormat,
    previewInfo,
  };
}

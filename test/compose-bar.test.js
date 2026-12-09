import test from "node:test";
import assert from "node:assert/strict";
import { ref, nextTick } from "vue";

const { useComposeBarMentions } = await import("../src/composables/useComposeBarMentions.js");
const { useComposeBarFiles, prepareImageFile } =
  await import("../src/composables/useComposeBarFiles.js");

function fakeTextarea(selectionStart) {
  return {
    selectionStart,
    selection: null,
    focused: false,
    setSelectionRange(start, end) {
      this.selection = [start, end];
    },
    focus() {
      this.focused = true;
    },
  };
}

const USERS = [
  { name: "Alice A", pubkey: "alice" },
  { name: "Bob B", pubkey: "bob" },
];

test("mentions open on a reachable @query and filter by name", () => {
  const text = ref("hi @al");
  const textarea = fakeTextarea(text.value.length);
  const mentions = useComposeBarMentions({
    text,
    textareaRef: ref(textarea),
    mentionableUsers: () => USERS,
  });

  mentions.checkMentions();
  assert.equal(mentions.showMentions.value, true);
  assert.deepEqual(
    mentions.filteredMentions.value.map((u) => u.pubkey),
    ["alice"],
  );
});

test("mentions stay closed mid-word and without a query space boundary", () => {
  const text = ref("mail a@b");
  const mentions = useComposeBarMentions({
    text,
    textareaRef: ref(fakeTextarea(text.value.length)),
    mentionableUsers: () => USERS,
  });

  mentions.checkMentions();
  assert.equal(mentions.showMentions.value, false);
});

test("mention keyboard navigation wraps and Enter inserts the selection", async () => {
  const text = ref("@");
  const textarea = fakeTextarea(1);
  const mentions = useComposeBarMentions({
    text,
    textareaRef: ref(textarea),
    mentionableUsers: () => USERS,
  });
  mentions.checkMentions();
  assert.equal(mentions.filteredMentions.value.length, 2);

  let prevented = false;
  const key = (k) => ({
    key: k,
    preventDefault() {
      prevented = true;
    },
  });

  assert.equal(mentions.handleMentionKeydown(key("ArrowDown")), true);
  assert.equal(prevented, true);
  assert.equal(mentions.selectedMentionIdx.value, 1);
  assert.equal(mentions.handleMentionKeydown(key("ArrowUp")), true);
  assert.equal(mentions.selectedMentionIdx.value, 0);
  assert.equal(mentions.handleMentionKeydown(key("Enter")), true);
  assert.equal(text.value, "@AliceA ");
  assert.equal(mentions.showMentions.value, false);

  await nextTick();
  assert.deepEqual(textarea.selection, [8, 8]);
  assert.equal(textarea.focused, true);
});

test("mention Escape is consumed and closes the list", () => {
  const text = ref("@bo");
  const mentions = useComposeBarMentions({
    text,
    textareaRef: ref(fakeTextarea(3)),
    mentionableUsers: () => USERS,
  });
  mentions.checkMentions();
  assert.equal(mentions.showMentions.value, true);
  assert.equal(mentions.handleMentionKeydown({ key: "Escape", preventDefault() {} }), true);
  assert.equal(mentions.showMentions.value, false);
  // Once closed, keys fall through to the compose bar's other handlers.
  assert.equal(mentions.handleMentionKeydown({ key: "Enter", preventDefault() {} }), false);
});

test("pasting files forwards them and swallows the paste", () => {
  const picked = [];
  const files = useComposeBarFiles({
    closeAttachMenu() {},
    onFilesSelected: (f) => picked.push(f),
  });
  const file = { name: "clip.png", type: "image/png" };
  let prevented = false;
  files.onPaste({
    clipboardData: {
      items: [
        { kind: "string", getAsFile: () => null },
        { kind: "file", getAsFile: () => file },
      ],
    },
    preventDefault() {
      prevented = true;
    },
  });
  assert.deepEqual(picked, [[file]]);
  assert.equal(prevented, true);
});

test("pasting plain text is left alone", () => {
  const picked = [];
  const files = useComposeBarFiles({
    closeAttachMenu() {},
    onFilesSelected: (f) => picked.push(f),
  });
  let prevented = false;
  files.onPaste({
    clipboardData: { items: [{ kind: "string", getAsFile: () => null }] },
    preventDefault() {
      prevented = true;
    },
  });
  assert.deepEqual(picked, []);
  assert.equal(prevented, false);
});

test("animated images are never re-encoded", async () => {
  const gif = { name: "dance.gif", type: "image/gif" };
  assert.equal(await prepareImageFile(gif), gif);
  const webp = { name: "still.webp", type: "image/webp" };
  assert.equal(await prepareImageFile(webp), webp);
});

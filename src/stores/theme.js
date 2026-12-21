import { ref, watch } from "vue";
import { defineStore } from "pinia";

const isDark = ref(
  typeof localStorage !== "undefined" ? localStorage.getItem("gupt-theme") !== "light" : true,
);

let themeTransitionTimer = 0;

function syncThemeColor(dark) {
  const color = dark ? "#0c0f12" : "#ffffff";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length === 0) {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", color);
    document.head.appendChild(meta);
    return;
  }
  metas.forEach((meta) => {
    meta.setAttribute("content", color);
    meta.removeAttribute("media");
  });
}

/** Keep the document's declared scheme in sync with the rendered palette. */
function syncSchemeMeta(dark) {
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute("content", dark ? "dark" : "light");
}

function apply(dark, { animate = false } = {}) {
  const root = document.documentElement;

  if (animate) {
    // Let the palette fade instead of snapping. The class is removed once
    // the shortest surface transition has finished.
    root.classList.add("theme-switching");
    // Force a style flush so the transition starts from the old palette.
    void root.offsetHeight;
    window.clearTimeout(themeTransitionTimer);
    themeTransitionTimer = window.setTimeout(() => root.classList.remove("theme-switching"), 260);
  }

  root.dataset.theme = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
  syncSchemeMeta(dark);
  syncThemeColor(dark);
  localStorage.setItem("gupt-theme", dark ? "dark" : "light");
}

apply(isDark.value);

watch(isDark, (dark) => apply(dark, { animate: true }));

export const useThemeStore = defineStore("theme", () => {
  function toggle() {
    isDark.value = !isDark.value;
  }

  /** Apply a synced value (settings stream); localStorage stays the boot cache. */
  function setDark(dark) {
    isDark.value = Boolean(dark);
  }

  return { isDark, toggle, setDark };
});

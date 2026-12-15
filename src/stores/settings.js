import { nextTick, ref, watch } from "vue";
import { defineStore } from "pinia";
import { WRITER_VERSION } from "@/lib/writerVersion";
import { recordPrefsSetting } from "@/lib/settings";
import { useIdentityStore } from "@/stores/identity";
import { useThemeStore } from "@/stores/theme";

const STORAGE_KEY = "gupt:settings:v1";
// Payload version, independent of the `:v1` in the key. The key version marks
// an incompatible namespace; this one lets a payload gain fields in place.
const SETTINGS_VERSION = 1;

const DEFAULTS = {
  soundEnabled: true,
};

function loadPersisted() {
  if (typeof localStorage === "undefined") return { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    if (typeof parsed?.soundEnabled !== "boolean") return { ...DEFAULTS };
    const state = { soundEnabled: parsed.soundEnabled };
    // Read-repair: an older payload is rewritten in the current shape as soon
    // as it is loaded, not on the next settings change (see AGENTS.md).
    if (Number(parsed.v) !== SETTINGS_VERSION || parsed.w !== WRITER_VERSION) {
      persist(state);
    }
    return state;
  } catch {
    return { ...DEFAULTS };
  }
}

function persist(state) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: SETTINGS_VERSION, w: WRITER_VERSION, ...state }),
    );
  } catch {}
}

export const useSettingsStore = defineStore("settings", () => {
  const initial = loadPersisted();
  const soundEnabled = ref(initial.soundEnabled);
  const theme = useThemeStore();
  const identity = useIdentityStore();

  let applyingRemote = false;

  /**
   * Apply the synced prefs head (theme + sound) without echoing a save.
   * The watcher below still skips via `recordPrefsSetting`'s dedupe; the
   * flag covers the render flush in between.
   */
  async function applyRemotePrefs(prefs) {
    if (!prefs) return;
    applyingRemote = true;
    try {
      if (typeof prefs.soundEnabled === "boolean") soundEnabled.value = prefs.soundEnabled;
      if (prefs.theme === "dark" || prefs.theme === "light") theme.setDark(prefs.theme === "dark");
      await nextTick();
    } finally {
      applyingRemote = false;
    }
  }

  watch(
    [soundEnabled, () => theme.isDark],
    () => {
      persist({
        soundEnabled: soundEnabled.value,
      });
      if (applyingRemote) return;
      const privkeyHex = identity.privkeyHex;
      const pubkeyHex = identity.pubkeyHex;
      if (!privkeyHex || !pubkeyHex) return;
      void recordPrefsSetting(privkeyHex, pubkeyHex, {
        theme: theme.isDark ? "dark" : "light",
        soundEnabled: soundEnabled.value,
      }).catch(() => {});
    },
    { flush: "post" },
  );

  return { soundEnabled, applyRemotePrefs };
});

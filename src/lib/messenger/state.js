import { reactive, ref, shallowReactive } from "vue";

export const roomMessages = shallowReactive({});
export const roomMeta = shallowReactive({});
export const groupMessages = shallowReactive({});
export const groupMeta = shallowReactive({});
/** roomId -> { ttlSec, updatedAt, eventId } — shared message timer per DM. */
export const chatTimers = shallowReactive({});

export const hydratedInbox = ref(false);
export const activePubkey = ref("");
export const hydratedRooms = new Set();
export const hydratedGroups = new Set();
export const hydratingRooms = reactive(new Set());
export const hydratingGroups = reactive(new Set());
export const roomHydrationPromises = new Map();

export let activeConversationId = "";

export function getActiveConversationId() {
  return activeConversationId;
}

export function setActiveConversationId(value) {
  activeConversationId = String(value || "");
}

let _currentIdentity = null;

export function getCurrentIdentity() {
  return _currentIdentity;
}

export function setCurrentIdentity(identity) {
  _currentIdentity = identity;
}

export let lastBackfillAt = 0;
export let backfillPromise = null;
export let groupsRebuiltFor = "";

export function getLastBackfillAt() {
  return lastBackfillAt;
}

export function setLastBackfillAt(value) {
  lastBackfillAt = value;
}

export function getBackfillPromise() {
  return backfillPromise;
}

export function setBackfillPromise(value) {
  backfillPromise = value;
}

export function getGroupsRebuiltFor() {
  return groupsRebuiltFor;
}

export function setGroupsRebuiltFor(value) {
  groupsRebuiltFor = value;
}

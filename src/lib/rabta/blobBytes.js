// Content-addressed blob verification for Rabta repair.
//
// Rabta names a blob by the SHA-256 of its bytes. A repaired copy must be
// checked against that hash before upload, otherwise a truncated or corrupted
// download is stored by the relay under a different hash and the repair is
// reported as successful while the real copy stays missing.

const HEX64_RE = /^[0-9a-f]{64}$/;

function toHex(bytes) {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

/** SHA-256 of a byte array as 64 lowercase hex characters. */
export async function sha256Hex(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", view);
  return toHex(new Uint8Array(digest));
}

/** True only when the bytes hash to the given Rabta blob address. */
export async function bytesMatchHash(bytes, hash) {
  const expected = String(hash || "")
    .trim()
    .toLowerCase();
  if (!HEX64_RE.test(expected)) return false;
  return (await sha256Hex(bytes)) === expected;
}

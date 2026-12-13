/**
 * Pubkey colour matrix: a 3x3 grid where each cell's colour is derived
 * from two characters of the public key.
 *
 * Cell n (0-8) takes pubkey chars [2n, 2n+1] — the first 18 hex chars
 * split into 9 pairs. Each pair is a byte (0-255) mapped onto the hue
 * wheel (`byte * 360 / 256`), with fixed saturation and lightness so
 * every cell reads on both light and dark surfaces. The derivation is
 * pure and part of identity: the same key always draws the same matrix,
 * as long as gupt exists. If the mapping changes intentionally, update
 * test/pubkey-matrix.test.js pins in the same change.
 *
 * Short or missing keys pad with "0", so a degenerate key still draws
 * a deterministic (if dull) matrix instead of breaking the header.
 */
export function pubkeyMatrixCells(pubkey) {
  const source = String(pubkey ?? "").toLowerCase();
  return Array.from({ length: 9 }, (_, i) => {
    const pair = source.slice(i * 2, i * 2 + 2).padEnd(2, "0");
    const byte = Number.parseInt(pair, 16) || 0;
    const hue = Math.round((byte * 360) / 256);
    return { pair, byte, hue, color: `hsl(${hue} 70% 55%)` };
  });
}

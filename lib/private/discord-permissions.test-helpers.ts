// Discord permission bits for the member role tests (D180), copied from Discord's permissions table
// (discord-api-docs, developers/topics/permissions.mdx at commit 639452bd, 2026-11-30), not from the code
// under test, so a wrong bit there fails a test.

/** Every bit an ordinary member role may carry. */
export const ORDINARY_BITS = [
  0, 6, 9, 10, 11, 12, 14, 15, 16, 18, 20, 21, 25, 26, 31, 32, 35, 36, 37, 38, 39, 42, 43, 44, 45,
  46, 48, 49, 50,
];
/** Every other bit the table defines, then bits it does not define (a permission Discord may add later). */
export const REFUSED_BITS = [
  1, 2, 3, 4, 5, 7, 8, 13, 17, 19, 22, 23, 24, 27, 28, 29, 30, 33, 34, 40, 41, 51, 52, 47, 53, 63,
];

/** The bit set as Discord's text. */
export const permissionsOf = (bits: number[]) =>
  String(bits.reduce((all, bit) => all | (1n << BigInt(bit)), 0n));

import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@claudeline/protocol';

/** The alphabet has 31 characters, so 5 bits index it, and the one value left over (31) is rejected. */
const INDEX_MASK = 0x1f;

/**
 * Draws a room code for a new room (online design section 5): five characters of the alphabet,
 * each from the low five bits of one random byte, with the index 31 rejected and the byte
 * redrawn, so no character is likelier than another. A code `taken` by a live room is drawn
 * again. `randomBytes` is injected (the router passes `node:crypto`'s).
 */
export function drawRoomCode(randomBytes: (n: number) => Uint8Array, taken: (code: string) => boolean): string {
  for (;;) {
    let code = '';
    while (code.length < ROOM_CODE_LENGTH) {
      const index = (randomBytes(1)[0] ?? 0) & INDEX_MASK;
      const char = ROOM_CODE_ALPHABET[index];
      if (char !== undefined) code += char;
    }
    if (!taken(code)) return code;
  }
}

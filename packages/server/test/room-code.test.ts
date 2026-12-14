import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@claudeline/protocol';
import { describe, expect, it } from 'vitest';
import { drawRoomCode } from '../src/room-code';

/** A byte source that hands out these bytes in order, then throws. */
function bytesOf(...values: number[]): (n: number) => Uint8Array {
  let at = 0;
  return (n) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const v = values[at++];
      if (v === undefined) throw new Error('the test ran out of bytes');
      out[i] = v;
    }
    return out;
  };
}

describe('drawRoomCode', () => {
  it('takes the low five bits of each byte as an index into the 31-character alphabet', () => {
    expect(ROOM_CODE_ALPHABET).toHaveLength(31);
    const indexes = [0, 1, 2, 3, 30];
    expect(drawRoomCode(bytesOf(...indexes), () => false)).toBe(indexes.map((i) => ROOM_CODE_ALPHABET[i]).join(''));
    // 32 + 5 is index 5 as well: the high bits do not matter.
    expect(drawRoomCode(bytesOf(32 + 5, 5, 5, 5, 5), () => false)).toBe(ROOM_CODE_ALPHABET[5]?.repeat(5));
  });

  it('rejects the index 31 instead of folding it, so no character is likelier than another', () => {
    // 31 and 63 are index 31, which has no character: each is skipped and the next byte is used.
    expect(drawRoomCode(bytesOf(31, 0, 63, 0, 0, 0, 0), () => false)).toBe(ROOM_CODE_ALPHABET[0]?.repeat(5));
  });

  it('draws every character equally often over all 256 byte values', () => {
    const counts = new Map<string, number>();
    for (let b = 0; b < 256; b++) {
      // One byte of five is the one under test; the four others are index 0.
      const code = drawRoomCode(bytesOf(b, 0, 0, 0, 0, 0, 0), () => false);
      if (b % 32 === 31) continue;
      counts.set(code[0] ?? '', (counts.get(code[0] ?? '') ?? 0) + 1);
    }
    expect(counts.size).toBe(31);
    expect(new Set(counts.values())).toEqual(new Set([8]));
  });

  it('draws again when the code belongs to a live room', () => {
    const taken = new Set(['AAAAA']);
    const code = drawRoomCode(bytesOf(0, 0, 0, 0, 0, 1, 1, 1, 1, 1), (c) => taken.has(c));
    expect(code).toBe('BBBBB');
  });

  it('returns a code of the room code length', () => {
    expect(drawRoomCode(bytesOf(...Array<number>(ROOM_CODE_LENGTH).fill(7)), () => false)).toHaveLength(ROOM_CODE_LENGTH);
  });
});

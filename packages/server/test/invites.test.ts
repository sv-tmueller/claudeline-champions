import { describe, expect, it } from 'vitest';
import { createInvite, inviteOfCode, inviteOfSession, readInvites, variableFor } from '../src/invites';

describe('an invitation', () => {
  it('is a random code, and a value that does not give it away', () => {
    const one = createInvite();
    const other = createInvite();
    expect(one.code).toMatch(/^([A-HJKMNP-Z2-9]{5}-){3}[A-HJKMNP-Z2-9]{5}$/);
    expect(one.code).not.toBe(other.code);
    expect(one.value).not.toContain(one.code);
    expect(one.value).not.toContain(one.code.replaceAll('-', ''));
  });

  it('is found by its code, however that is typed, and by its session', () => {
    const anna = createInvite();
    const { invites, broken } = readInvites({ INVITE_ANNA: anna.value, INVITE_BEN: createInvite().value, PORT: '1' });
    expect(broken).toEqual([]);
    expect(invites).toHaveLength(2);
    for (const typed of [anna.code, anna.code.toLowerCase(), ` ${anna.code.replaceAll('-', ' ')}\n`]) {
      expect(inviteOfCode(invites, typed)?.variable, typed).toBe('INVITE_ANNA');
    }
    const { session } = inviteOfCode(invites, anna.code)!;
    expect(inviteOfSession(invites, session)?.variable).toBe('INVITE_ANNA');
    for (const wrong of ['', 'x', anna.code.slice(1), createInvite().code, anna.value]) {
      expect(inviteOfCode(invites, wrong), wrong).toBeUndefined();
    }
    for (const wrong of ['', anna.code, anna.value, anna.value.split('.')[1]!, 'ä'.repeat(43)]) {
      expect(inviteOfSession(invites, wrong), wrong).toBeUndefined();
    }
  });

  it('with a broken value lets nobody in and is named, never quoted', () => {
    const { code, value } = createInvite();
    const env = { INVITE_A: '', INVITE_B: code, INVITE_C: value.slice(1), INVITE_D: '.', INVITE_E: undefined };
    expect(readInvites(env)).toEqual({ invites: [], broken: Object.keys(env) });
  });

  it('has a variable a shell and Railway take', () => {
    expect([variableFor('anna'), variableFor('Ben_2')]).toEqual(['INVITE_ANNA', 'INVITE_BEN_2']);
    expect(['', 'an na', 'jörg', 'a=b', 'a'.repeat(33)].map(variableFor)).toEqual([null, null, null, null, null]);
  });
});

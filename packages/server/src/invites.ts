import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { drawCode } from './room-code';

// The invitations of a hosted game (docs/hosting.md): one environment variable a person, `INVITE_ANNA`.
// It holds a random salt and a hash, so neither the variable nor the browser's cookie gives the code away.

export const INVITE_PREFIX = 'INVITE_';
/** 31 characters to the power of 20 are 99 bits: nobody finds a code by trying. */
const CODE_LENGTH = 20;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const VALUE = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

export interface Invite {
  /** The name of its variable. */
  variable: string;
  salt: Buffer;
  hash: Buffer;
  /** What the browser keeps in place of the code. It is made from the salt, which never leaves the server. */
  session: string;
}

const digest = (salt: Buffer, text: string): Buffer => createHmac('sha256', salt).update(text).digest();

/** A code as it was drawn, from one as people type or paste it. */
const tidy = (typed: string): string => typed.toUpperCase().replace(/[\s-]/g, '');

const same = (a: Buffer, b: Buffer): boolean => a.length === b.length && timingSafeEqual(a, b);

/** The variable for a person's name, or null for one that cannot be part of a variable's name. */
export function variableFor(name: string): string | null {
  const upper = name.toUpperCase();
  return /^[A-Z0-9_]{1,32}$/.test(upper) ? `${INVITE_PREFIX}${upper}` : null;
}

/** A new code, to send to the person, and the value of the variable, to give to the server. */
export function createInvite(): { code: string; value: string } {
  const drawn = drawCode(randomBytes, CODE_LENGTH);
  const salt = randomBytes(SALT_BYTES);
  const value = `${salt.toString('base64url')}.${digest(salt, `code ${drawn}`).toString('base64url')}`;
  return { code: drawn.match(/.{5}/g)!.join('-'), value };
}

/**
 * The invitations of an environment. `broken` names the variables with a value `createInvite` did not make: they let
 * nobody in. They are no error, since a host keeps the version before running when the new one does not start, and
 * with it a code that was just revoked.
 */
export function readInvites(env: Readonly<Record<string, string | undefined>>): { invites: Invite[]; broken: string[] } {
  const invites: Invite[] = [];
  const broken: string[] = [];
  for (const [variable, value] of Object.entries(env)) {
    if (!variable.startsWith(INVITE_PREFIX)) continue;
    const parts = VALUE.exec((value ?? '').trim());
    const salt = Buffer.from(parts?.[1] ?? '', 'base64url');
    const hash = Buffer.from(parts?.[2] ?? '', 'base64url');
    if (salt.length !== SALT_BYTES || hash.length !== HASH_BYTES) broken.push(variable);
    else invites.push({ variable, salt, hash, session: digest(salt, `session ${parts![2]}`).toString('base64url') });
  }
  return { invites, broken };
}

/** The invitation of a typed code. */
export function inviteOfCode(invites: readonly Invite[], typed: string): Invite | undefined {
  const code = `code ${tidy(typed)}`;
  return invites.filter((invite) => same(digest(invite.salt, code), invite.hash))[0];
}

/** The invitation of a browser's cookie. */
export function inviteOfSession(invites: readonly Invite[], session: string): Invite | undefined {
  const sent = Buffer.from(session);
  return invites.filter((invite) => same(sent, Buffer.from(invite.session)))[0];
}

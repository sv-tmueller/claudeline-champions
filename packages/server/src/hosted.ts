import { createGate } from './gate';
import { startHost } from './host';
import type { HostOptions } from './host';
import { readInvites } from './invites';
import { portFrom } from './port-env';
import type { Router } from './router';
import type { Rate } from './token-bucket';

// The game on the internet, for invited friends (docs/hosting.md): one room behind a gate, all of it set by the
// environment. What it prints names no player, no address and no code.

export type Environment = Readonly<Record<string, string | undefined>>;

/** One room is one more process, and the free plan of the host has 0.5 GB of memory for all of them. */
const HOSTED_ROOMS = 1;
/**
 * A page sends 60 inputs a second. After a stall of the network they arrive at once, at most those of the 6 s after
 * which a silent socket is cut off.
 */
export const HOSTED_MESSAGES: Rate = { perSecond: 120, burst: 600 };

const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

/** The address players open: `PUBLIC_ORIGIN`, or the domain Railway gave the service. */
export function publicOrigin(env: Environment): string {
  const domain = env['RAILWAY_PUBLIC_DOMAIN'];
  const text = env['PUBLIC_ORIGIN'] || (domain ? `https://${domain}` : '');
  if (URL.canParse(text)) {
    const { protocol, hostname, origin } = new URL(text);
    // Without HTTPS only on this computer, to try the image.
    if (protocol === 'https:' || (protocol === 'http:' && LOCAL.includes(hostname))) return origin;
  }
  throw new Error('Set PUBLIC_ORIGIN to the address of the page, such as https://example.up.railway.app.');
}

/** Starts the hosted game and says how. `options` is what a test turns. */
export async function startHosted(
  env: Environment,
  options: Pick<HostOptions, 'root'> & Partial<HostOptions>,
  say: (line: string) => void = console.log,
): Promise<Router> {
  const origin = publicOrigin(env);
  const { invites, broken } = readInvites(env);
  const router = await startHost({
    port: portFrom(env['PORT']),
    maxRooms: HOSTED_ROOMS,
    messageRate: HOSTED_MESSAGES,
    gate: createGate({ origin, invites }),
    ...options,
  });
  say(`Claudeline Champions is running at ${origin} on port ${router.port}. Valid invitations: ${invites.length}.`);
  for (const variable of broken) say(`${variable} lets nobody in: its value is not one of npm run invite.`);
  return router;
}

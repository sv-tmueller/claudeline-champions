import { PROTOCOL_VERSION as v } from '@claudeline/protocol';
import { WebSocket } from 'ws';

// `npm run measure:hosted -- <address of the page> [seconds]`: six players in one 3v3 on a hosted game, as docs/hosting.md
// describes. It says what a match costs in network traffic and how long the server takes to answer. The provider's
// metrics show the memory and the processor over the same time. The code comes from INVITE_CODE, never from the
// command line, where the shell would keep it.

const PLAYERS = 6;
/** A page sends one input a tick. */
const INPUTS_PER_SECOND = 60;

const origin = new URL(process.argv[2] ?? 'http://localhost:8787').origin;
const seconds = Number(process.argv[3] ?? 45);
const code = process.env['INVITE_CODE'] ?? '';
if (code === '') throw new Error('Set INVITE_CODE to an invitation code of the server.');

const entered = await fetch(`${origin}/`, {
  method: 'POST',
  headers: { origin },
  body: new URLSearchParams({ code }),
  redirect: 'manual',
});
const cookie = entered.headers.get('set-cookie')?.split(';')[0];
if (entered.status !== 303 || cookie === undefined) throw new Error(`The server did not take the code: ${entered.status}.`);

interface Message {
  t: string;
  [key: string]: unknown;
}

let received = 0;
let sent = 0;
let frames = 0;
const answers: number[] = [];

class Player {
  readonly ws = new WebSocket(origin.replace(/^http/, 'ws'), { headers: { origin, cookie: cookie! } });
  private readonly waiting = new Map<string, (message: Message) => void>();
  private pinged = 0;

  constructor() {
    this.ws.on('message', (data: Buffer) => {
      received += data.length;
      frames += 1;
      const message = JSON.parse(data.toString()) as Message;
      if (message.t === 'error') throw new Error(`The server refused: ${String(message['code'])}.`);
      if (message.t === 'pong') answers.push(performance.now() - this.pinged);
      this.waiting.get(message.t)?.(message);
      this.waiting.delete(message.t);
    });
  }

  opened(): Promise<void> {
    return new Promise((resolve, reject) => this.ws.once('open', resolve).once('error', reject));
  }

  next(type: string): Promise<Message> {
    return new Promise((resolve) => this.waiting.set(type, resolve));
  }

  send(message: Message): void {
    const text = JSON.stringify(message);
    sent += text.length;
    this.ws.send(text);
  }

  ping(id: number): void {
    this.pinged = performance.now();
    this.send({ t: 'ping', id });
  }
}

const players = Array.from({ length: PLAYERS }, () => new Player());
await Promise.all(players.map((player) => player.opened()));
const [host, ...guests] = players as [Player, ...Player[]];

host.send({ t: 'createRoom', v, name: 'Player 1' });
const welcome = await host.next('welcome');
const arenas = welcome['arenas'] as { id: string; maxTeamSize: number }[];
const roster = welcome['roster'] as string[];
const arenaId = arenas.find((arena) => arena.maxTeamSize === 3)!.id;
host.send({ t: 'settings', settings: { teamSize: 3, arenaId, difficulty: 'normal' } });
await host.next('room');
for (const [i, guest] of guests.entries()) {
  guest.send({ t: 'joinRoom', v, roomCode: welcome['roomCode'], name: `Player ${i + 2}` });
  await guest.next('welcome');
}
const starts = players.map((player) => player.next('matchStart'));
players.forEach((player, i) => {
  player.send({ t: 'select', team: i % 2 === 0 ? 'A' : 'B', championId: roster[i % roster.length] });
  player.send({ t: 'ready', ready: true });
});
await Promise.all(starts);

received = sent = frames = answers.length = 0;
const startMs = performance.now();
console.log(`${new Date().toISOString()}  a 3v3 with ${PLAYERS} players starts, for ${seconds} s`);
let tick = 0;
await new Promise<void>((resolve) => {
  const timer = setInterval(() => {
    const due = Math.floor(((performance.now() - startMs) / 1000) * INPUTS_PER_SECOND);
    for (; tick < due; tick++) {
      players.forEach((player, i) => {
        // They walk about, aim around and use their abilities, a different one each half second.
        const turn = Math.floor(tick / 30) + i;
        const input = {
          moveX: (turn % 3) - 1,
          moveY: (Math.floor(turn / 3) % 3) - 1,
          aimX: ((tick * 7) % 2000) - 1000,
          aimY: ((tick * 11) % 2000) - 1000,
          buttons: tick % 30 === 0 ? 1 << turn % 8 : 0,
        };
        player.send({ t: 'input', tick, input });
        if (tick % 60 === i * 10) player.ping(tick);
      });
    }
    if (performance.now() - startMs < seconds * 1000) return;
    clearInterval(timer);
    resolve();
  }, 5);
});

const took = (performance.now() - startMs) / 1000;
answers.sort((a, b) => a - b);
const at = (part: number): string => (answers[Math.floor(part * (answers.length - 1))] ?? NaN).toFixed(0);
const open = players.filter((player) => player.ws.readyState === WebSocket.OPEN).length;
const gigabytes = (received / took) * 3600 / 1e9;
console.log(`${new Date().toISOString()}  after ${took.toFixed(0)} s, ${open} of ${PLAYERS} still connected`);
console.log(`server to players: ${(received / took / 1000).toFixed(0)} kB/s, ${gigabytes.toFixed(2)} GB an hour, ${(frames / took / PLAYERS).toFixed(1)} messages/s each`);
console.log(`players to server: ${(sent / took / 1000).toFixed(0)} kB/s`);
console.log(`ping: median ${at(0.5)} ms, 95th percentile ${at(0.95)} ms, longest ${at(1)} ms, of ${answers.length}`);
for (const player of players) {
  player.send({ t: 'leave' });
  player.ws.close();
}

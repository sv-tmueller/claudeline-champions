import { runRoomChild } from '../src/room-child';
import { seededBytes } from './loopback';

// The room child of the socket test, started by the router in place of the production one
// (`RouterOptions.child`). It is the same `runRoomChild`, with three things the test turns: a
// clock that runs `scale` times faster than the wall clock (a match of minutes plays in seconds),
// a shorter match, and seeded entropy, so a match is the same one the in-process Room plays.
// argv: the room code, then one JSON object `{ scale?, roundsToWin?, entropy? }`.

interface Config {
  scale?: number;
  roundsToWin?: number;
  entropy?: number;
}

const roomCode = process.argv[2] ?? '';
const config = JSON.parse(process.argv[3] ?? '{}') as Config;
const scale = config.scale ?? 1;

runRoomChild({
  roomCode,
  now: () => performance.now() * scale,
  ...(config.roundsToWin === undefined ? {} : { roundsToWin: config.roundsToWin }),
  ...(config.entropy === undefined ? {} : { randomBytes: seededBytes(config.entropy) }),
});

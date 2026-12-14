import { runRoomChild } from './room-child';

// The entry of a room child process, forked by the router with the room code as its one argument.
const roomCode = process.argv[2];
if (roomCode === undefined) throw new Error('usage: room-child-main <room code> (the router starts this)');
runRoomChild({ roomCode });

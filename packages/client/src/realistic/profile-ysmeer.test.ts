// Ysmeer on the shared player, against her real export.
import { checkChampion } from './champion-checks';
import { YSMEER } from './profile-ysmeer';

// The one exception Thomas approved (R4): `handR`, on the third tick of Eclipse cast from standing, the last of its
// fade-in, turns 89.8 degrees against the shared limit of 88.3. The clip flings the hand out 73.3 and 67.1 degrees on
// its ticks 2 and 3, and the fade still has most of the way from the guard to close on top of that.
checkChampion(YSMEER, { jumps: { Eclipse: 90 } });

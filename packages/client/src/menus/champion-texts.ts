// What the menus say about each champion, and the colour of its own.

export interface ChampionText {
  title: string;
  role: string;
  plays: string;
  colour: string;
}

export const CHAMPION_TEXTS: Readonly<Record<string, ChampionText>> = {
  hargrim: {
    title: 'The quarry foreman',
    role: 'Frontline bruiser',
    plays: 'Stays within a few metres of the enemy, swinging his maul, and uses a hook and a charge to drag fights into that reach.',
    colour: '#B53435',
  },
  quillon: {
    title: 'The surveyor',
    role: 'Backline damage dealer',
    plays: 'Holds a long distance and wins with well-aimed shots, skipping away when someone gets close.',
    colour: '#159982',
  },
  lumeth: {
    title: 'Keeper of the dawn',
    role: 'Healer and support',
    plays: 'Stays a short way behind an ally and keeps the team alive with heals and protection.',
    colour: '#B1D942',
  },
  skerrow: {
    title: 'The cut shadow',
    role: 'Dive assassin',
    plays: 'Jumps in from mid range, finishes a target up close with her blades and slips away again.',
    colour: '#665099',
  },
  ondrel: {
    title: 'The canal warden',
    role: 'Zone controller',
    plays: 'Shapes the ground between the fighters with lasting patches and reeds, so enemies move where she lets them.',
    colour: '#46864B',
  },
  brimwick: {
    title: 'The signal maker',
    role: 'Burst caster',
    plays: 'Waits at mid range and deals her damage in big bursts: a firecracker, a starshell and a grand finale.',
    colour: '#ED6429',
  },
  durnhal: {
    title: 'The brass gate',
    role: 'Frontline tank and healer-breaker',
    plays: 'Walks at the front behind his gate shield, protects allies and cuts into enemy healing with his hammer.',
    colour: '#A79B43',
  },
  wrenna: {
    title: 'The highland courier',
    role: 'Sustained ranged damage',
    plays: 'Keeps the longest distance she can and builds up Focus with steady arrows to strengthen her heavy shot.',
    colour: '#B44B7A',
  },
  ysmeer: {
    title: 'The night astronomer',
    role: 'Area control by prediction',
    plays: 'Marks where the enemy is going to be and drops stars there a moment later.',
    colour: '#233C86',
  },
};

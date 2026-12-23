// The pose script: a fixed list of steps that drives an animator through every clip, direction and event.
// Test data only. It drives any player with these members, so the same list runs on the sampler it was recorded from
// and on the player that replaced it.

export interface ScriptPlayer<P> {
  velocity(x: number, y: number): void;
  play(name: string, ex: boolean): void;
  land(): void;
  stop(): void;
  reset(): void;
  update(dt: number): P;
}

export type Call = ['play', string, boolean?] | ['land'] | ['stop'] | ['reset'];

export interface Step {
  dt: number;
  velocity?: readonly [number, number];
  call?: Call;
  /** The fixture records the pose after this step under this name. */
  mark?: string;
}

const TICK = 1 / 60,
  FAST = 1 / 144,
  SLOW = 3 / 60;
const FULL = 5.5,
  SLOWED = 2.75;

function build(): Step[] {
  const steps: Step[] = [];
  const step = (dt: number, more: Omit<Step, 'dt'> = {}) => steps.push({ dt, ...more });
  const run = (count: number, dt = TICK) => {
    for (let i = 0; i < count; i++) step(dt);
  };
  const call = (c: Call) => step(0, { call: c });
  const go = (x: number, y: number) => step(TICK, { velocity: [x, y] });
  const mark = (name: string) => {
    const last = steps[steps.length - 1]!;
    if (last.mark !== undefined) throw new Error(`two marks on one step: ${last.mark}, ${name}`);
    last.mark = name;
  };
  const rest = () => {
    call(['reset']);
    step(0, { velocity: [0, 0] });
  };

  // Guard, with every dt.
  run(30);
  mark('guard');
  run(20, FAST);
  run(10, SLOW);
  step(0);
  mark('guard-mixed-dt');

  // Eight travel directions at both speeds, then a full reversal.
  for (const speed of [FULL, SLOWED]) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      go(speed * Math.cos(a), speed * Math.sin(a));
      run(3);
      if (speed === FULL && k === 3) mark(`turning-${k}`);
      run(16);
      if (speed === FULL ? k !== 2 && k !== 6 : k === 3 || k === 7) mark(`move-${speed}-${k}`);
    }
    go(speed, 0);
    run(20);
    go(-speed, 0);
    run(2);
    mark(`reversal-${speed}`);
    run(20, FAST);
    run(8, SLOW);
  }
  go(0, 0);
  run(4);
  mark('to-guard');
  run(10);

  // Every action, standing and moving.
  const actions: [string, boolean, number, number][] = [
    ['BasicAttack', false, 40, 9],
    ['HeavyAttack', false, 80, 24],
    ['Rally', false, 46, 12],
    ['Hook', false, 58, 18],
    ['Shield', false, 34, 1],
    ['Hit', false, 22, 3],
    ['Ultimate', false, 90, 30],
    ['Dash', true, 40, 8],
  ];
  for (const moving of [false, true]) {
    for (const [name, ex, ticks, at] of actions) {
      rest();
      if (moving) {
        go(SLOWED * 0.6, SLOWED * 0.8);
        run(20);
      }
      call(['play', name, ex]);
      run(at);
      if (!moving || name === 'HeavyAttack' || name === 'Hook') {
        mark(`${name}-${moving ? 'moving' : 'standing'}`);
      }
      run(ticks - at);
    }
  }

  // A stop in mid-windup.
  for (const moving of [false, true]) {
    rest();
    if (moving) {
      go(FULL, 0);
      run(20);
    }
    call(['play', 'HeavyAttack']);
    run(12);
    call(['stop']);
    run(3);
    mark(`stop-${moving ? 'moving' : 'standing'}`);
    run(12);
  }

  // Plain Dash: landed early, on time, never.
  for (const [label, at] of [
    ['early', 5],
    ['on-time', 14],
    ['never', -1],
  ] as const) {
    rest();
    call(['play', 'Dash', false]);
    if (at >= 0) {
      run(at);
      call(['land']);
      run(3);
      mark(`plain-dash-${label}`);
      run(20);
    } else {
      run(60);
      mark('plain-dash-held');
      call(['stop']);
      run(10);
    }
  }

  // EX Dash: landed before, in and after `swing`.
  for (const [label, at] of [
    ['before', 5],
    ['in', 13],
    ['after', 20],
  ] as const) {
    rest();
    call(['play', 'Dash', true]);
    run(at);
    call(['land']);
    run(3);
    mark(`ex-dash-${label}`);
    run(4, FAST);
    run(3, SLOW);
    run(30);
  }

  // Ultimate landed early and on time.
  for (const [label, at] of [
    ['early', 20],
    ['on-time', 47],
  ] as const) {
    rest();
    call(['play', 'Ultimate']);
    run(at);
    call(['land']);
    run(3);
    mark(`ultimate-${label}`);
    run(45);
  }

  // Hit during an action is ignored. Death takes over and holds for 2 seconds.
  rest();
  call(['play', 'BasicAttack']);
  run(6);
  call(['play', 'Hit']);
  run(3);
  mark('hit-during-action');
  call(['play', 'HeavyAttack']);
  run(10);
  call(['play', 'Death']);
  run(2);
  mark('death-fade');
  run(20);
  call(['land']);
  run(20);
  mark('death-falling');
  run(78);
  run(10, SLOW);
  mark('death-held');

  // A reset in mid-fade.
  rest();
  go(FULL, 0);
  run(20);
  call(['play', 'BasicAttack']);
  run(1);
  rest();
  step(TICK);
  mark('after-reset');
  go(-FULL, 0);
  run(2);
  mark('after-reset-moving');

  // What the steps above do not reach, all while moving: a plain Dash and its landing, another landing, a full-body
  // stop, and Death, also over a Dash. New steps go after these, so that the marks above keep their poses.
  const running = () => {
    rest();
    go(SLOWED, SLOWED);
    run(20);
  };
  running();
  call(['play', 'Dash', false]);
  run(9);
  mark('moving-plain-dash');
  call(['land']);
  run(3);
  mark('moving-plain-dash-landed');
  running();
  call(['play', 'Ultimate']);
  run(20);
  call(['land']);
  run(3);
  mark('moving-ultimate-landed');
  running();
  call(['play', 'Hook']);
  run(20);
  call(['stop']);
  run(3);
  mark('moving-full-body-stop');
  running();
  call(['play', 'Death']);
  run(10);
  mark('moving-death');
  running();
  call(['play', 'Dash', true]);
  run(6);
  call(['play', 'Death']);
  run(2);
  mark('moving-death-over-dash');
  return steps;
}

export const POSE_SCRIPT: readonly Step[] = build();

export function runScript<P>(player: ScriptPlayer<P>, each: (pose: P, step: Step, index: number) => void): void {
  for (let i = 0; i < POSE_SCRIPT.length; i++) {
    const step = POSE_SCRIPT[i]!;
    if (step.velocity) player.velocity(step.velocity[0], step.velocity[1]);
    const c = step.call;
    if (c?.[0] === 'play') player.play(c[1], c[2] ?? false);
    else if (c?.[0] === 'land') player.land();
    else if (c?.[0] === 'stop') player.stop();
    else if (c?.[0] === 'reset') player.reset();
    each(player.update(step.dt), step, i);
  }
}

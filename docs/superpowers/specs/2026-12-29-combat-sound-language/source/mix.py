"""Writes the samples and the crowded 3v3 of the combat sound language (#516), and the tables of cue-sheet.md.

    python3 mix.py <folder> <recordings>      writes ten WAV files and tables.md to the first folder

`<recordings>` holds the files of recordings.tsv, see recordings.py.

`fight.json` is a scripted 3v3 played on the real sim (packages/sim, commit 52dcffe): its events with their ticks,
places and what team A could see (the client's `delivered` and the sim's `lineOfSight`). This script only decides how
each event sounds, by the rules of the specification. It stands in for the game's mixer and is not game code.
"""
import json
import sys
import wave
from pathlib import Path

import numpy as np

import foley as s
from synth import SR, TICK, db, secs

HERE = Path(__file__).parent
OUT = Path(sys.argv[1])

# --- The rules, as numbers. The specification explains each one.
IMPACT = {'basic': -26, 'regular': -20, 'ex': -18, 'ultimate': -14}  # loudest 400 ms, LUFS, own action at volume 1
RELATION = {'own': 0, 'threat': 0, 'enemy': -4, 'ally': -8, 'public': 0}
REVERB = {'basic': -19, 'regular': -12, 'ex': -11, 'ultimate': -11}
ROOMS = {'basic': (.9, .55), 'regular': (1.4, .8), 'ex': (1.4, .8), 'ultimate': (2.6, .9)}  # seconds, share of the late part
NEAR, PER_METRE, RANGE = 3.0, 0.7, 26.0
PAN_WIDTH, PAN_MAX = 13.0, 0.7
OWN_FLOOR = -6  # what is yours or threatens you never loses more than this by distance
VOICES, BUSY, CROWDED = 24, 12, 20
DUCK, DUCK_HOLD, DUCK_BACK = -6, 0.25, 0.25
CEILING = -1.0

_rooms = {}


def room(level):
    if ROOMS[level] not in _rooms:
        _rooms[ROOMS[level]] = s.court(np.random.default_rng(3), *ROOMS[level])
    return _rooms[ROOMS[level]]


def pan_of(dx):
    return float(np.clip(dx / PAN_WIDTH, -1, 1) * PAN_MAX)


def far(d):
    return -PER_METRE * max(0.0, d - NEAR)


def stereo(x, pan, level, wet=True):
    """Places a sound and adds the answer of the court. `pan` is a number or one value a sample. A stereo sound gets
    narrower the further it is to one side. The court hears each side with a little of the other."""
    x = np.stack([x, x]) * .7071 if np.ndim(x) == 1 else x
    a = (np.asarray(pan) + 1) * np.pi / 4
    mid, side = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2 * (1 - np.abs(pan))
    x = np.stack([(mid + side) * np.cos(a), (mid - side) * np.sin(a)]) * np.sqrt(2)
    if not wet:
        return x
    ir = room(level)
    x = np.pad(x, ((0, 0), (0, secs(ROOMS[level][0]))))
    return x + np.stack([s.conv(x[c] * .7 + x[1 - c] * .3, ir[c]) for c in (0, 1)]) * db(REVERB[level]) * 2


def at_level(x, lufs):
    return x * db(lufs - s.loudness(x)[0])


def write(name, st, note=''):
    st = np.asarray(st)
    if not name.startswith('10'):
        st, low = limit(st)
        note += f'limiter {low:.1f} dB' if low < -.05 else ''
    peak = s.true_peak(st)
    assert peak <= -0.9, (name, peak)
    path = OUT / name
    rnd = np.random.default_rng(1)
    pcm = np.clip(np.round(st.T * 32767 + rnd.random(st.T.shape) - rnd.random(st.T.shape)), -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    m, i = s.loudness(st)
    print(f'{name:36s} {st.shape[1] / SR:6.2f} s  loudest {m:6.1f} LUFS  whole {i:6.1f} LUFS  true peak {peak:5.1f} dB  {path.stat().st_size / 1024:6.0f} KB {note}')
    return m, i, peak


class Track:
    """A bed to put sounds on, by tick."""

    def __init__(self, seconds):
        self.y = np.zeros((2, secs(seconds)))

    def add(self, x, tick, lufs, level, pan=0.0, wet=True, set_level=True):
        x = at_level(x, lufs) if set_level else x
        st = stereo(x, pan, level, wet)
        i = int(tick * TICK)
        m = min(st.shape[1], self.y.shape[1] - i)
        self.y[:, i:i + m] += st[:, :m]


def four_times(x):
    m = len(x)
    return np.fft.irfft(np.concatenate([np.fft.rfft(x), np.zeros(m * 2 - m // 2)]), m * 4) * 4


def limit(st, ceiling=CEILING):
    """The last guard: gain goes down 3 ms before a peak and comes back in 120 ms."""
    c = db(ceiling - .1)
    # The peak between two samples counts too, so it looks at four values a sample.
    between = np.max([np.max(np.abs(four_times(ch)).reshape(-1, 4), axis=1) for ch in st], axis=0)
    need = np.minimum(1, c / (np.maximum(between, np.roll(between, 1)) + 1e-9))
    w = secs(.003)
    padded = np.concatenate([need, np.ones(w)])
    held = np.min(np.lib.stride_tricks.sliding_window_view(padded, w), axis=1)[: len(need)]
    g = np.empty_like(held)
    back = 1 - np.exp(-1 / (SR * .12))
    now = 1.0
    for i, h in enumerate(held.tolist()):
        now = h if h < now else now + (h - now) * back
        g[i] = now
    k = np.hanning(w // 2 + 2)[1:-1]
    g = np.minimum(np.convolve(np.pad(g, (len(k), 0), mode='edge'), k / k.sum(), 'valid')[-len(g):], held)
    return st * g, float(20 * np.log10(g.min()))


def samples():
    rng = np.random.default_rng
    lead = 12
    # 1. Six swings as fast as the kit allows, one every 36 ticks. The first one misses. Four hits, then the first again.
    t = Track(4.8)
    hits = [s.maul_hit(rng(20 + i)) for i in range(4)]
    airs = [s.maul_swing(rng(40 + i)) for i in range(4)]
    for i in range(6):
        start = lead + i * 36
        t.add(airs[i % 4], start, IMPACT['basic'] - 5, 'basic', 0)
        if i > 0:
            t.add(hits[(i - 1) % 4], start + 9, IMPACT['basic'] + rng(60 + i).uniform(-1, 1), 'basic', .05)
    write('01-hargrim-maul-swing.wav', t.y)
    # 2 and 3. The same slam, and its EX.
    for name, ex in (('02-hargrim-ground-slam.wav', False), ('03-hargrim-ground-slam-ex.wav', True)):
        lv = 'ex' if ex else 'regular'
        t = Track(3.8 if ex else 3.4)
        t.add(s.slam_windup(rng(5)), lead, IMPACT['regular'] - 8, 'basic')
        t.add(s.slam(rng(8), ex, 0), lead + 24, IMPACT[lv], lv)
        write(name, t.y)
    # 4. Lance over 12 m to the right: 29 ticks at 25 m/s.
    t = Track(3.4)
    t.add(s.lance_windup(rng(9)), lead, IMPACT['regular'] - 7, 'basic')
    t.add(s.lance_release(rng(10)), lead + 36, IMPACT['regular'] - 3, 'regular')
    way = np.linspace(0, 12, 29 * TICK)
    t.add(at_level(s.lance_travel(rng(11), 29 * TICK), -34) * db(-PER_METRE * np.maximum(0, way - NEAR)), lead + 36, 0, 'basic', np.clip(way / PAN_WIDTH, 0, 1) * PAN_MAX, set_level=False)
    t.add(s.lance_hit(rng(12)), lead + 65, IMPACT['regular'] + OWN_FLOOR, 'regular', pan_of(12))
    write('04-quillon-lance.wav', t.y)
    # 5. The same cast, stunned 20 ticks into its 36.
    t = Track(1.8)
    t.add(broken_windup(s.lance_windup(rng(9)), 20), lead, IMPACT['regular'] - 7, 'basic')
    t.add(s.lance_broken(rng(13)), lead + 20, IMPACT['regular'] - 8, 'basic')
    write('05-quillon-lance-interrupted.wav', t.y)
    # 6. Soothing Surge from 8 m on the left: 30 ticks at 16 m/s, then the first two of six pulses.
    t = Track(4.4)
    p0 = pan_of(-8)
    t.add(s.surge_windup(rng(14)), lead, IMPACT['regular'] - 8, 'basic', p0)
    t.add(s.surge_release(rng(15)), lead + 18, IMPACT['regular'] - 5, 'regular', p0)
    t.add(s.surge_travel(rng(16), 30 * TICK), lead + 18, -34, 'basic', np.linspace(p0, 0, 30 * TICK))
    t.add(s.surge_heal(rng(17)), lead + 48, IMPACT['regular'] - 2, 'regular')
    for k in (1, 2):
        t.add(s.heal_pulse(rng(18)), lead + 48 + 30 * k, -34, 'basic')
    write('06-lumeth-soothing-surge.wav', t.y)
    # 7. Vanish Step, 5 m from left to right. Both beats belong to one tick; the second is 90 ms late on purpose.
    t = Track(2.2)
    t.add(s.vanish_leave(rng(19)), lead, IMPACT['regular'] - 5, 'regular', pan_of(-4))
    t.add(s.vanish_arrive(rng(20)), lead + .09 * 60, IMPACT['regular'] - 4, 'regular', pan_of(4))
    write('07-skerrow-vanish-step.wav', t.y)
    # 8. Firecracker.
    t = Track(3.2)
    t.add(s.cracker_windup(rng(21)), lead, IMPACT['regular'] - 9, 'basic')
    t.add(s.cracker(rng(22)), lead + 24, IMPACT['regular'], 'regular')
    write('08-brimwick-firecracker.wav', t.y)
    # 9. Supernova: 24 ticks of windup, 90 of fuse, the landing and its echo.
    t = Track(7.6)
    t.add(s.nova_windup(rng(23)), lead, IMPACT['ultimate'] - 5, 'basic')
    t.add(s.nova_fuse(rng(24)), lead + 24, IMPACT['ultimate'] - 6, 'regular')
    t.add(s.nova(rng(25)), lead + 114, IMPACT['ultimate'], 'ultimate')
    write('09-ysmeer-supernova.wav', t.y)


def busy_for(x):
    """Ticks until a sound has fallen 35 dB under its peak. What is left does not count as a voice."""
    e = np.abs(x).max(0) if np.ndim(x) == 2 else np.abs(x)
    return (np.nonzero(e > e.max() * db(-35))[0][-1] + 1) / TICK


def broken_windup(x, ticks):
    """A windup that ends early: gone within one tick."""
    y = x[..., : ticks * TICK].copy()
    m = TICK
    y[..., -m:] *= np.linspace(1, 0, m) ** 2
    return y


# --- The crowded 3v3.
LEAD_TICKS = 24
LV = lambda slot, ex: 'basic' if slot == 'M1' else 'ultimate' if slot == 'F' else 'ex' if ex else 'regular'
ABILITY = {('hargrim', 'M1'): 'Maul Swing', ('hargrim', 'M2'): 'Ground Slam', ('hargrim', 'R'): 'Iron Hide', ('quillon', 'M1'): 'Rod Bolt', ('quillon', 'E'): 'Lance', ('lumeth', 'M1'): 'Mend Bolt', ('lumeth', 'M2'): 'Soothing Surge', ('skerrow', 'M1'): 'Twin Cut', ('skerrow', 'R'): 'Vanish Step', ('skerrow', 'SPACE'): 'Lunge', ('brimwick', 'M1'): 'Spark', ('brimwick', 'M2'): 'Firecracker', ('brimwick', 'Q'): 'Flash Powder', ('ysmeer', 'M1'): 'Starbolt', ('ysmeer', 'F'): 'Supernova'}
WINDUP = {('hargrim', 'M2'): s.slam_windup, ('quillon', 'E'): s.lance_windup, ('lumeth', 'M2'): s.surge_windup, ('brimwick', 'M2'): s.cracker_windup, ('ysmeer', 'F'): s.nova_windup}
RELEASE = {('quillon', 'M1'): s.rod_bolt, ('quillon', 'E'): s.lance_release, ('lumeth', 'M1'): s.mend_bolt, ('lumeth', 'M2'): s.surge_release, ('brimwick', 'M1'): s.spark, ('brimwick', 'Q'): s.spark, ('ysmeer', 'M1'): s.starbolt}
SWING = {('hargrim', 'M1'): s.maul_swing, ('skerrow', 'M1'): s.twin_cut}
HIT = {('hargrim', 'M1'): s.maul_hit, ('hargrim', 'M2'): s.slam, ('quillon', 'M1'): s.rod_hit, ('quillon', 'E'): s.lance_hit, ('skerrow', 'M1'): s.cut_hit, ('brimwick', 'M1'): s.spark_hit, ('brimwick', 'M2'): s.cracker, ('brimwick', 'Q'): s.flash_powder, ('ysmeer', 'M1'): s.star_hit, ('ysmeer', 'F'): s.nova}
PUBLIC = {'roundStarted': ('sine', 660, .08, 'Round start'), 'orbSpawn': ('triangle', 880, .2, 'Orb warning'), 'death': ('sawtooth', 110, .12, 'Death')}


def fight():
    data = json.loads((HERE / 'fight.json').read_text())
    log, poses = data['log'], data['poses']
    end = LEAD_TICKS + len(poses) + 60
    n = end * TICK
    cues, last_variant, recent = [], {}, {}

    def variant(key, count=4):
        """Never the same one twice in a row."""
        v = (last_variant.get(key, -1) + 1) % count
        last_variant[key] = v
        return np.random.default_rng([abs(hash_of(key)), v])

    def hash_of(key):
        return sum(ord(c) * 31 ** (i % 5) for i, c in enumerate(str(key)))

    def cue(c, x, base, level, what, rel=None, pan=None, d=None, prio=None, note='', wet=True, moving=None):
        rel = rel or c['rel']
        dx = c.get('x', 0) - poses[max(0, c['t'] - 1)]['h'][0] if 'x' in c else 0
        d = c.get('d', 0) if d is None else d
        drop = 0 if rel == 'public' else far(d)
        if rel in ('own', 'threat'):
            drop = max(drop, OWN_FLOOR)
        gain = base + RELATION[rel] + drop
        cues.append(dict(t=c['t'], x=x, lufs=gain, level=level, pan=pan_of(dx) if pan is None else pan, rel=rel, what=what, note=note, wet=wet, moving=moving, prio=prio if prio is not None else {'threat': 1, 'own': 2, 'public': 0, 'enemy': 4, 'ally': 5}[rel], who=c.get('champion'), event=c['phase'], d=d))

    broken = {c['castId']: c for c in log if c['phase'] == 'interrupt'}
    by_tick = {}
    for c in log:
        by_tick.setdefault(c['t'], []).append(c)
    for c in log:
        key = (c.get('champion'), c.get('slot'))
        ph, name, lv = c['phase'], ABILITY.get(key, ''), LV(c.get('slot'), c.get('ex')) if c.get('slot') else 'basic'
        ex = ' EX' if c.get('ex') else ''
        mine = c['rel'] == 'own'
        now = by_tick[c['t']]
        on_me = any(k['phase'] in ('hurt', 'absorb') and k['rel'] == 'own' and k['from'] == c.get('who') for k in now)
        if ph in PUBLIC:
            kind, hz, tau, title = PUBLIC[ph]
            cue(c, s.today(kind, hz, tau), -21, 'basic', title, wet=False, note="today's sound, same for everyone, never panned")
        elif ph == 'windup':
            stop = broken.get(c['castId'])
            ticks = stop['t'] - c['t'] if stop else c['ticks']
            close = c['rel'] == 'enemy' and c['d'] <= 13
            if key in SWING and (mine or c['rel'] == 'enemy'):
                cue(c, SWING[key](variant(key + ('air',))), IMPACT['basic'] - 5, 'basic', f'{name}, swing', rel='threat' if c['rel'] == 'enemy' and c['d'] <= 4 else None, note='loudest when it lands')
            elif key in WINDUP:
                x = WINDUP[key](variant(key + ('up',)))
                if stop:
                    x = broken_windup(x, ticks)
                base = IMPACT['ultimate'] - 5 if lv == 'ultimate' else IMPACT['regular'] - (1 if close else 8)
                cue(c, x, base, 'basic', f'{name}, windup', rel='threat' if close else None, note=f'cut off after {ticks} of {c["ticks"]} ticks' if stop else ('an EX windup sounds like the regular one' if ex else ''))
        elif ph == 'interrupt':
            if c['reason'] == 'stun' and key == ('quillon', 'E'):
                cue(c, s.lance_broken(variant(key + ('broken',))), IMPACT['regular'] - 6, 'basic', f'{name}, interrupted', note='no release, no flight, no hit follows', prio=3)
        elif ph == 'release':
            if key in RELEASE:
                base = IMPACT['basic'] - 2 if lv == 'basic' or key == ('brimwick', 'Q') else IMPACT['regular'] - 4
                cue(c, RELEASE[key](variant(key + ('go',))), base, 'basic' if lv == 'basic' else 'regular', f'{name}, release')
            elif key == ('hargrim', 'R'):
                cue(c, s.iron_raise(variant(key)), IMPACT['regular'] - 3, 'regular', f'{name}, shield up')
        elif ph == 'move' and key == ('skerrow', 'R'):
            me = poses[c['t'] - 1]['h']
            cue(c, s.vanish_leave(variant(key)), IMPACT['regular'] - 3, 'regular', f'{name}, leaves', pan=pan_of(c['from']['x'] - me[0]), d=float(np.hypot(c['from']['x'] - me[0], c['from']['y'] - me[1])), note='both ends were seen')
            cue(c, s.later(s.vanish_arrive(variant(key)), .09), IMPACT['regular'] - 2, 'regular', f'{name}, arrives', note='second beat, 90 ms later')
        elif ph == 'fuse':
            danger = c['d'] <= c['radius'] + 1.5
            cue(c, s.nova_fuse(variant(key)), IMPACT['ultimate'] - 6, 'regular', f'{name}, fuse', rel='threat' if danger else None, note='you stand inside: a threat')
        elif ph == 'impact' and key in HIT:
            x = HIT[key](variant(key + ('hit', ex)), True) if key == ('hargrim', 'M2') and ex else HIT[key](variant(key + ('hit',)))
            rel = 'threat' if c['rel'] == 'enemy' and on_me else None
            cue(c, x, IMPACT[lv], lv, f'{name}{ex}, hit', rel=rel, prio=1 if lv == 'ultimate' and rel else None)
        elif ph == 'hurt':
            if any(k['phase'] == 'impact' and k['rel'] == 'enemy' for k in now):
                cue(c, s.hurt(variant('hurt')), IMPACT['basic'] + 1, 'basic', 'Your body takes it', prio=1, wet=False)
        elif ph == 'confirm' and not any(k['phase'] == 'impact' and k['rel'] == 'own' and k['slot'] == 'M1' for k in now):
            cue(c, s.landed(variant('landed')), IMPACT['basic'] + 5, 'basic', 'You hit somebody', rel='own', prio=2, wet=False, note='only for a target you see; 8 ticks late, so that the slam does not cover it')
        elif ph == 'absorb':
            cue(c, s.iron_absorb(variant('absorb')), IMPACT['basic'] + 1, 'basic', 'Your shield takes it', prio=1)
        elif ph == 'heal' and mine:
            src = next((k for k in now if k['phase'] == 'impact' and k.get('champion') == 'lumeth'), None)
            if src and src['slot'] == 'M2':
                cue(c, s.surge_heal(variant('surge')), IMPACT['regular'] - 2, 'regular', 'Soothing Surge, heals you')
            elif src:
                cue(c, s.mend_heal(variant('mend')), IMPACT['basic'] + 1, 'basic', 'Mend Bolt, heals you')
            else:
                cue(c, s.heal_pulse(variant('pulse')), -36, 'basic', 'Healing over time, pulse', prio=6, wet=False)
        elif ph == 'status' and mine and c['status'] == 'stun':
            cue(c, s.later(s.stunned(variant('stun')), 4 / 60), IMPACT['regular'] + 1, 'basic', 'You are stunned', note='starts 4 ticks late, after the edge of the blow', prio=1, wet=False)

    # Shots that fly: heard only while the team sees them, from where they are.
    flights = {}
    for i, pose in enumerate(poses):
        for pid, px, py, _seen, who, _slot in pose['p']:
            flights.setdefault(pid, dict(t=i + 1, who=who, way=[]))['way'].append((px - pose['h'][0], py - pose['h'][1]))
    for f in flights.values():
        m = len(f['way']) * TICK
        at = np.arange(m) / TICK
        dx = np.interp(at, range(len(f['way'])), [w[0] for w in f['way']])
        dy = np.interp(at, range(len(f['way'])), [w[1] for w in f['way']])
        x = (s.lance_travel if f['who'] == 'quillon' else s.surge_travel)(np.random.default_rng(f['t']), m)
        x = s.fade(at_level(x, -34 + RELATION['ally'] + 3) * db(-PER_METRE * np.maximum(0, np.hypot(dx, dy) - NEAR)), .008)
        cues.append(dict(t=f['t'], x=x, lufs=None, level='basic', pan=np.clip(dx / PAN_WIDTH, -1, 1) * PAN_MAX, rel='ally', what='Lance, in flight' if f['who'] == 'quillon' else 'Soothing Surge, in flight', note=f'{len(f["way"])} ticks, moves with the shot', wet=False, prio=5, who=f['who'], event='projectile', d=float(np.hypot(dx[0], dy[0])), moving=True))
    cues.sort(key=lambda q: (q['t'], q['prio']))

    # Repetition: the same sound again within 3 ticks plays once, and a run of them gets quieter.
    for q in cues:
        key = (q['what'], q['who'])
        times = [t for t in recent.get(key, []) if q['t'] - t < 150]
        if times and q['t'] - times[-1] < 3:
            q['skip'] = 'same sound within 3 ticks'
        elif q['lufs'] is not None and q['prio'] >= 2 and q['level'] == 'basic' and len(times) >= 2 and 'windup' not in q['what']:
            q['lufs'] -= min(3, 1.0 * (len(times) - 1))
            q['note'] = (q['note'] + '; ' if q['note'] else '') + 'repeated, so quieter'
        recent[key] = times + [q['t']]
    cues = [q for q in cues if 'skip' not in q]

    # Voices: a basic sound takes 1, a regular one 2 (hit and tail), an EX or an ultimate 3. When it gets full, the
    # sounds of others lose their tails first, then their basic sounds go, and at the limit the least important stops.
    most, live, kept, loads = 0, [], [], []
    for q in cues:
        live = [v for v in live if v['until'] > q['t']]
        load = sum(v['voices'] for v in live)
        q['voices'] = {'basic': 1, 'regular': 2, 'ex': 3, 'ultimate': 3}[q['level']]
        q['until'] = q['t'] + busy_for(q['x'])
        if q['prio'] >= 3 and load >= CROWDED and q['level'] == 'basic':
            continue
        if q['prio'] >= 3 and load >= BUSY and q['voices'] > 1:
            q.update(voices=1, wet=False, note=(q['note'] + '; ' if q['note'] else '') + f'busy ({load} voices), so without its tail')
        live.append(q)
        kept.append(q)
        loads.append((q['t'], load, q['what']))
        while sum(v['voices'] for v in live) > VOICES:
            victim = max(live, key=lambda v: (v['prio'], -v['t']))
            victim['stopped'] = q['t']
            live.remove(victim)
        most = max(most, sum(v['voices'] for v in live))
    cues = kept

    # Ducking: a threat of ultimate or regular level and your own stun push the rest down.
    duck = np.ones(n)
    for q in cues:
        if q['prio'] == 1 and (q['level'] in ('regular', 'ex', 'ultimate') or q['what'] == 'You are stunned') and 'fuse' not in q['what']:
            hold = .6 if q['level'] == 'ultimate' else DUCK_HOLD
            i = (LEAD_TICKS + q['t']) * TICK
            a, b, c2 = i + secs(.03), i + secs(.03 + hold), i + secs(.03 + hold + DUCK_BACK)
            g = np.ones(n)
            g[i:a] = np.linspace(1, db(DUCK), len(g[i:a]))
            g[a:b] = db(DUCK)
            g[b:c2] = np.linspace(db(DUCK), 1, len(g[b:c2]))
            duck = np.minimum(duck, g)
            q['ducks'] = True
    beds = {k: np.zeros((2, n)) for k in ('front', 'back')}
    stems = []
    for q in cues:
        x = q['x'] if q['lufs'] is None else at_level(q['x'], q['lufs'])
        if 'stopped' in q:
            x = s.fade(x[..., : max(1000, int((q['stopped'] - q['t']) * TICK))], .02)
        if q['rel'] == 'ally':
            x = s.lp(x, 6000)
        st = stereo(x, q['pan'], q['level'], q['wet'])
        i = (LEAD_TICKS + q['t']) * TICK
        m = min(st.shape[1], n - i)
        bed = 'front' if q['prio'] <= 2 else 'back'
        seg = st[:, :m] * (duck[i:i + m] if bed == 'back' else 1)
        beds[bed][:, i:i + m] += seg
        stems.append((q, i, seg))
    mix = beds['front'] + beds['back']
    lift = 2.0
    out, reduced = limit(mix * db(lift))
    return cues, stems, mix, out, reduced, most, data


def clock(t):
    return f'{(t + LEAD_TICKS) / 60:.2f}'


def table(cues, data):
    rel = {'own': 'You', 'threat': 'Enemy, threat', 'enemy': 'Enemy', 'ally': 'Ally', 'public': 'Everyone'}
    rows = ['| Time (s) | Tick | Sim event | Who | Sound | Counts as | Level (LUFS) | Pan | Decision |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |']
    ev = {'windup': 'castStarted', 'release': 'castFired', 'interrupt': 'castInterrupted', 'fuse': 'areaSpawned', 'move': 'teleport', 'hurt': 'damage', 'absorb': 'shieldAbsorbed', 'confirm': 'damage', 'status': 'statusApplied', 'heal': 'heal', 'projectile': 'projectile seen'}
    melee, area = ('hargrim', 'skerrow'), ('Ground Slam', 'Firecracker', 'Supernova')
    for q in cues:
        e = ev.get(q['event'], q['event'])
        if q['event'] == 'impact':
            e = 'areaTick' if q['what'].startswith(area) else 'meleeArc, damage' if q['who'] in melee else 'projectileHit'
        p = q['pan'] if np.isscalar(q['pan']) else None
        pan = 'moves' if p is None else 'centre' if abs(p) < .03 else f'{"L" if p < 0 else "R"} {abs(p) * 100:.0f}'
        lv = 'moves' if q['lufs'] is None else f'{q["lufs"]:.0f}'
        note = q['note'] + ('; ' if q['note'] and q.get('ducks') else '') + ('pushes the rest down' if q.get('ducks') else '')
        rows.append(f'| {clock(q["t"])} | {q["t"]} | `{e}` | {(q["who"] or "").capitalize() or "All"} | {q["what"]} | {rel[q["rel"]]} | {lv} | {pan} | {note} |')
    quiet = ['| Time (s) | Tick | What happens | Why nobody hears it |', '| --- | --- | --- | --- |']
    for c in data['silent']:
        if c['phase'] in ('windup', 'miss', 'move'):
            what = {'windup': 'winds up', 'miss': 'swings', 'move': 'starts'}[c['phase']]
            quiet.append(f'| {clock(c["t"])} | {c["t"]} | Skerrow {what} {ABILITY[(c["champion"], c["slot"])]} behind the pillar | Team A does not see it (`delivered` is false) |')
    return '\n'.join(rows), '\n'.join(quiet)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    samples()
    cues, stems, mix, out, reduced, most, data = fight()
    write('10-crowded-3v3.wav', out, f'| limiter at most {reduced:.1f} dB, {len(cues)} cues, at most {most} voices at once')
    rows, quiet = table(cues, data)
    (OUT / 'tables.md').write_text(rows + '\n\n' + quiet + '\n')

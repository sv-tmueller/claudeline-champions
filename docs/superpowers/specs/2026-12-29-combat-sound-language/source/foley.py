"""The sound samples of the combat sound language (#516), made from CC0 recordings.

Every sound is a function of a random generator and returns stereo samples at 48 kHz, two rows. Sample 0 is the moment
of its sim event. A recording is cut to its attack, slowed down so that it gets deeper and larger, and layered with
others. Only the filters, the public cues and the echo of the court come from synth.py.
"""
import numpy as np

import synth
from recordings import load
from synth import SR, TICK, conv, court, curve, db, loudness, secs, today, true_peak  # noqa: F401  mix.py uses some

# --- Tools.
def _each(f):
    return lambda x, *a, **k: np.stack([f(c, *a, **k) for c in x]) if np.ndim(x) == 2 else f(x, *a, **k)


lp, hp, bp, fade = _each(synth.lp), _each(synth.hp), _each(synth.bp), _each(lambda y, t=.01: synth.fade(np.array(y), t))


def size(x):
    return np.shape(x)[-1]


def norm(y, peak=1.0):
    return y * (peak / (np.abs(y).max() + 1e-12))


def _four(x):
    m = len(x)
    return np.fft.irfft(np.concatenate([np.fft.rfft(x), np.zeros(m * 2 - m // 2)]), m * 4) * 4


_cache = {}


def take(name, a, b, rate=1.0):
    """A piece of a recording. A rate under 1 plays it slower and deeper."""
    key = (name, round(a, 4), round(b, 4), round(rate, 4))
    if key not in _cache:
        x = load(name)[max(0, secs(a)):secs(b)]
        x = np.pad(x, (0, len(x) % 2))
        _cache[key] = np.interp(np.arange(int(len(x) / rate)) * rate * 4, np.arange(len(x) * 4), _four(x)) if rate != 1 else x
    return _cache[key].copy()


def bend(name, a, b, *rates):
    """The same with a speed that moves: `rates` are (second, rate) points of the result."""
    x = load(name)[secs(a):secs(b)]
    x = np.pad(x, (0, len(x) % 2))
    pos = np.cumsum(curve(secs(rates[-1][0]), *rates)) * 4
    return np.interp(pos, np.arange(len(x) * 4), _four(x), right=0)


def hit(name, a, b, rate=1.0, pre=.0015, out=.04):
    """Cut to the attack: sample 0 lies 1.5 ms before the first value over 30% of the peak."""
    x = take(name, a, b, rate)
    p = np.abs(x)
    x = x[max(0, int(np.argmax(p > .3 * p.max())) - secs(pre)):].copy()
    k = min(secs(.0008), len(x))
    x[:k] *= np.linspace(0, 1, k)
    return fade(x, out)


def even(x):
    """The same loudness over the first 0.12 s, whatever the recording."""
    return x / (np.sqrt((x[:secs(.12)] ** 2).mean()) + 1e-9) * .1


def peak(x):
    return x / (np.abs(x).max() + 1e-9) * .42


def shape(x, *points):
    return x * curve(size(x), *points)


def ring(x, tau, attack=0.0):
    """Lets a struck note die sooner, and softens its attack if it helps somebody."""
    y = x * np.exp(-np.arange(size(x)) / SR / tau)
    if attack:
        k = secs(attack)
        y[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    return y


class Bed:
    def __init__(self, seconds):
        self.y = np.zeros((2, secs(seconds)))

    def add(self, x, at=0.0, g=0.0, pan=0.0, level=even):
        x = (level(x) if level else x) * db(g)
        a = (pan + 1) * np.pi / 4
        i = secs(at)
        m = min(len(x), size(self.y) - i)
        self.y[0, i:i + m] += x[:m] * np.cos(a) * 1.414
        self.y[1, i:i + m] += x[:m] * np.sin(a) * 1.414
        return self

    def crest(self, x, at, g=0.0, pan=0.0):
        """Puts the loudest moment of a whoosh at `at`."""
        e = np.convolve(np.abs(x), np.ones(480) / 480, 'same')
        i = int(e.argmax()) - secs(at)
        x = x[i:].copy() if i > 0 else np.concatenate([np.zeros(-i), x])
        k = min(secs(.01), len(x))
        x[:k] *= np.linspace(0, 1, k)
        return self.add(peak(x), 0, g, pan, None)

    def done(self, out=.05, glue=0.0):
        y = self.y
        if glue:  # soft saturation, the same for both sides
            y = np.tanh(y / np.abs(y).max() * glue)
        return fade(norm(y), out)


def pick(r, *things):
    return things[int(r.integers(len(things)))]


# --- Hargrim: limestone and heavy iron.
LIME = ((14.2, 15.2), (46.1, 47.1), (37.4, 38.4), (28.7, 29.6), (1.75, 2.6), (4.9, 5.8), (69.2, 70.1), (43.3, 44.2))
STONES = ((16.9, 17.35), (17.4, 17.75), (10.05, 10.6), (11.9, 12.3), (28.1, 28.6), (6.5, 6.9), (20.35, 20.75), (8.25, 8.75))


def lime(i, rate):
    return hit('limestone', *LIME[i % len(LIME)], rate)


def maul_swing(r):
    """Windup and swing in one breath, loudest at tick 9, when the maul arrives."""
    p = r.uniform(.92, 1.08)
    b = Bed(.34)
    b.crest(take(pick(r, 'whoosh-5', 'whoosh-6'), 0, .52, .80 * p), .150, 0, -.1)
    b.crest(take('sword-air', 0, .46, .52 * p), .145, -5, .15)
    b.crest(hp(take('whoosh-9', 0, .37, .70 * p), 90), .155, -4)
    b.add(shape(hp(take('chain', .95, 1.3, .8 * p), 900), (0, 0), (.05, 1), (.3, 0)), 0, -20, .2)
    return b.done(.06)


def maul_hit(r):
    p = r.uniform(.94, 1.07)
    i = int(r.integers(8))
    b = Bed(.55)
    b.add(hp(hit('stone', *pick(r, (1.6, 2.0), (13.1, 13.4), (24.95, 25.2)), .84 * p), 200), 0, 2)
    b.add(ring(lime(i, .74 * p), .10), 0, 3, -.12)
    b.add(ring(lime(i + 3, .86 * p), .08), .004, -1, .25)
    b.add(ring(hit('iron-1', .04, .68, .80 * p), .09), 0, 0, .05)
    b.add(ring(hp(hit('thump', 0, .21, .95 * p, 0), 85), .05), 0, 1)
    b.add(peak(hp(hit('stone', *STONES[i], .8 * p), 300)), .10, -10, r.uniform(-.5, .5), None)
    return b.done(.12, 2.2)


def slam_windup(r, n=24 * TICK):
    """The maul goes up: a stone slab drags, the strain rises, and the last two ticks hold their breath."""
    t = n / SR
    up = ((0, 0), (.05, .22), (.2, .45), (t - .06, 1), (t - .03, .1), (t, 0))
    b = Bed(t)
    b.add(shape(lp(hp(take('slab', 16.9, 17.5, .82), 90), 2300)[:n], *up), 0, 0)
    b.add(shape(hp(take('limestone-pour', 2.6, 3.6, .62), 350)[:n], *up), 0, -6, -.15)
    b.add(shape(lp(take('iron-swell', .22, .52, .72), 3800)[:n], (0, 0), (t - .08, 1), (t - .03, .05), (t, 0)), 0, -9, .12)
    return b.y


def slam(r, ex=False, other=None):
    """Thomas's choice C: twice the size, a deep blow, a slab that gives way, and stones that settle."""
    other = int(r.integers(2)) if other is None else other
    k = .74 if not other else .77
    o = 4 * other
    b = Bed(2.7 if ex else 2.4)
    for (a, e), g, rate, pan in (((1.6, 2.0), 0, .86, 0), ((11.6, 11.9), -2, .70, -.2), ((13.1, 13.4), -3, .78, .2), ((24.95, 25.2), -4, .60, 0)):
        b.add(hp(hit('stone', a, e, rate * k), 180), 0, g + 2, pan if not other else -pan)
    b.add(hit('hammer', .5, .7, .62 * k), 0, -6)
    b.add(lime(0 + o, .52 * k), 0, 5)
    b.add(lime(1 + o, .66 * k), .004, 1, -.55)
    b.add(lime(2 + o, .62 * k), .007, 1, .55)
    b.add(hit('rock-break', 0, .44, .70 * k), 0, 3)
    b.add(hit('rock-crack', 0, .55, .58 * k), .055, -1, .25)
    b.add(lime(3 + o, .74 * k), .085, -3, -.3)
    b.add(hit('slam', 0, .56, .72 * k), .010, -1)
    b.add(lp(hit('thump', 0, .21, .62 * k, 0), 170), 0, 9)
    b.add(lp(take('boulder', .045, .65, .90 * k), 190), 0, 10)
    b.add(hit('iron-1', .04, .68, .74), 0, -1)
    b.add(hit('iron-2', .04, .57, .80), .002, -2, -.12)
    b.add(ring(lp(hit('anvil', 4.25, 5.4, .27), 5200), .22), 0, -11, .1)
    if ex:
        # EX is the same slam with one more line in it: the maul's iron rings through. Then the slabs settle again.
        b.add(ring(lp(hit('anvil', 4.25, 5.6, .30), 5000), .30), 0, -3, -.1)
        b.add(ring(hit('iron-ring', 0, 1.0, .62), .50), .001, 3, .12)
        b.add(lime(5, .50), .13, 0, .35)
        b.add(lp(hit('thump', 0, .21, .40, 0), 120), .0, 7)
    last, count = (1.55, 17) if ex else (1.35, 13)
    for i in range(count):
        at = .13 + last * (i + r.random() * .7) / count
        b.add(peak(hp(hit('stone', *STONES[i % 8], r.uniform(.5, .85) * k), 150)), at, (1 if ex else -1) - 9 * (at / last) + r.uniform(-3, 1), r.uniform(-.75, .75), None)
    for name, at, g, pan, rate in (('rock-fall-1', .12, -4, -.5, .72), ('rock-fall-2', .20, -5, .5, .70)):
        b.add(peak(fade(take(name, 0, .8, rate * k), .1)), at, g, pan, None)
    dust = hp(take('limestone-pour', 5.9, 7.2, .72 * k), 260)
    b.add(shape(dust, (0, 0), (.05, 1), (.3, .35), (1.1, .06), (size(dust) / SR, 0)), .03, -9)
    return b.done(.3, 1.5)


def iron_raise(r):
    """Iron Hide: three plates close from below to above."""
    b = Bed(1.0)
    b.add(hit('iron-1', .04, .68, .78), 0, 0, -.3)
    b.add(hit('iron-2', .04, .57, .95), .055, 1, .3)
    b.add(hit('iron-close', .02, .5, .88), .110, 1, 0)
    b.add(ring(lp(hit('slam', 0, .56, .8), 300), .1), 0, -1)
    return b.done(.2, 1.3)


def iron_absorb(r):
    p = r.uniform(.94, 1.06)
    b = Bed(.5)
    b.add(ring(hit('iron-3', 0, .4, .85 * p), .10), 0, 1)
    b.add(ring(hp(hit('slam', 0, .56, 1.0 * p), 90), .06), 0, -1)
    return b.done(.1, 1.3)


# --- Quillon: real glass. The wine glass sings at 1019, 2732 and 5082 Hz.
def glass(f, long=False):
    return hit('glass', 1.405 if long else .99, 2.8 if long else 1.17, f / 1019)


def singing(f, seconds, at=8.0):
    """The rubbed bowl holds a note as long as it takes. Its strong note is 866 Hz."""
    rate = f / 866
    return take('bowl-sung', at, at + seconds * rate + .05, rate)[:secs(seconds)]


def lance_windup(r, n=36 * TICK):
    """Four measured steps, nine ticks each. The charge can be counted."""
    t = n / SR
    b = Bed(t)
    for i, f in enumerate((880.0, 987.8, 1174.7, 1318.5)):
        at = i * 9 / 60
        left = t - at
        b.add(ring(glass(f, True)[:secs(left)], .09), at, -5 + 1.6 * i, (-.35, .35, -.2, .2)[i])
        b.add(ring(hit('ice', *((.06, .16), (.22, .32), (.40, .47), (.50, .58))[i], .9 + .08 * i), .05), at, 1 + 1.6 * i, (.2, -.2, .1, -.1)[i])
        b.add(shape(singing(f, left, 6 + 3 * i), (0, 0), (min(.08, left), .6), (left, 1)), at, -9 + 2 * i, (.3, -.3, .15, -.15)[i], peak)
    spark = hp(take('sparkler', 18.0, 18.0 + t, 1.0)[:n], 5000)
    b.add(shape(spark, (0, 0), (.1, .15), (t - .02, 1), (t, .6)), 0, -6, 0, peak)
    b.add(shape(lp(take('thunder-roll', 1.5, 2.2, .9), 260)[:n], (0, 0), (.15, .3), (t, 1)), 0, -17, 0, peak)
    return fade(norm(b.y) * .8, .004)


def lance_release(r):
    b = Bed(.85)
    b.add(hp(hit('snap', 0, .3, .80), 250), 0, 2)
    b.add(ring(hit('ice', .22, .40, .8), .08), 0, 0, -.15)
    b.add(ring(glass(1318.5), .04), .001, -5, .2)
    air = take('sword-air', .13, .46, .85)
    b.add(shape(air, (0, 1), (size(air) / SR, 0)), 0, 1)
    b.add(ring(hp(lp(hit('cracker-1', 0, .6, .95), 420), 70), .06), 0, 1)
    b.add(hp(take('sparkler', 18.9, 19.4), 4500) * np.exp(-np.arange(secs(.5)) / SR / .12), .01, -9)
    return b.done(.2, 1.4)


def lance_travel(r, n=43 * TICK):
    """One straight line of sound. The mix moves it with the bolt."""
    t = n / SR
    b = Bed(t)
    a = float(r.uniform(5, 9))
    b.add(singing(1318.5, t, a), 0, -13, -.2)
    b.add(hp(take('air', 3, 3 + t)[:n], 3800), 0, -3)
    b.add(hp(take('sparkler', 17.8, 17.8 + t)[:n], 5500), 0, -9)
    return b.y * np.minimum(1, np.arange(n) / SR / .01)


def lance_hit(r):
    p = r.uniform(.97, 1.03)
    b = Bed(1.25)
    b.add(ring(hit('mirror', 0, .6, .86 * p), .20), 0, 4)
    b.add(ring(hit('glass-break', .06, .9, .80 * p), .22), 0, 1, -.35)
    b.add(ring(hit('bauble', .08, .7, .74 * p), .2), .002, 0, .35)
    b.add(ring(hit('snap', 0, .3, .62), .1), 0, 1)
    b.add(ring(lp(hit('cracker-2', 0, .8, .80), 260), .10), 0, 2)
    for i in range(9):
        a, e = pick(r, (.92, 1.05), (1.06, 1.2), (1.54, 1.7))
        b.add(peak(hp(hit('glass-shards', a, e, r.uniform(.8, 1.3)), 1500)), .06 + .75 * r.random() ** 1.3, -9 - r.uniform(0, 9), r.uniform(-.8, .8), None)
    return b.done(.25, 1.5)


def lance_broken(r):
    """The glass cracks and its note sinks, within 10 ticks. No push and no whistle, so it is never a release."""
    t = 10 / 60
    b = Bed(t)
    b.add(bend('glass', 1.41, 2.6, (0, 1.15), (.05, .86), (t, .42)), 0, -5)
    b.add(shape(singing(1174.7, .06), (0, 1), (.06, 0)), 0, -8)
    b.add(hit('ice', .20, .42, .72), .004, 1, -.15)
    return fade(lp(b.done(.05), 4200), .04)


def rod_bolt(r):
    p = r.uniform(.96, 1.05)
    b = Bed(.30)
    b.add(ring(hit('ice', *pick(r, (.06, .16), (.22, .32), (.40, .47)), 1.15 * p), .025), 0, 1)
    b.add(ring(hit(pick(r, 'clink-1', 'clink-2'), 0, .44, .9 * p), .014), 0, -5)
    b.add(shape(hp(take('whoosh-9', .13, .37, 1.25 * p), 200), (0, 1), (.15, 0), (.3, 0)), 0, -1)
    b.add(ring(hp(hit('snap', 0, .2, 1.1 * p), 500), .02), 0, -3)
    return b.done(.06)


def rod_hit(r):
    p = r.uniform(.94, 1.07)
    b = Bed(.35)
    b.add(ring(hit('glass-break', .06, .4, .85 * p), .03), 0, -1)
    b.add(ring(hit('ice', .22, .40, .85 * p), .04), 0, -1)
    b.add(ring(hp(hit('knock', 0, .3, .95 * p), 120), .04), 0, 1)
    return b.done(.08, 1.2)


# --- Lumeth: a low thumb piano, breath and warm air, in D major. No bells. Nothing starts hard: 12 ms or more.
def thumb(f, tau, attack=.022, top=1500):
    """A thumb piano, low and dark, like a warm drop of wood. Its notes are 143, 346 and 520 Hz."""
    name, a, own = ('thumb-low', .58, 143) if f < 210 else ('thumb-1', .115, 346) if f < 430 else ('thumb-2', .03, 520)
    return lp(ring(hit(name, a, a + min(2.0, .1 + 5 * tau * f / own), f / own), tau, attack), top)


def warm(f, seconds, *points):
    """The rubbed bowl swells without a strike. The hum of the rubbing is taken out, because help has no bass."""
    return shape(lp(hp(hp(singing(f, seconds, 7.0), 180), 180), 1400), *points)


def sigh(a, seconds, top=3200):
    return lp(hp(take('breath', a, a + seconds), 350), top)


def surge_windup(r, n=18 * TICK):
    t = n / SR
    b = Bed(t)
    b.add(warm(293.7, t, (0, 0), (t, 1)), 0, 0, -.2, peak)
    b.add(warm(440.0, t, (0, 0), (t * .4, .2), (t, 1)), 0, -4, .2, peak)
    b.add(shape(sigh(24.2, t)[:n], (0, 0), (t, 1)), 0, -5, 0, peak)
    return fade(norm(b.y) * .7, .008)


def surge_release(r):
    b = Bed(.8)
    b.add(thumb(146.8, .22, .034), 0, 0, -.1)
    b.add(thumb(293.7, .16), .03, -3, .15)
    b.add(shape(take('whoosh-7', .2, .7, .8), (0, 0), (.06, 1), (.4, 0), (.62, 0)), 0, -10, 0, peak)
    return b.done(.2)


def surge_travel(r, n=38 * TICK):
    t = n / SR
    b = Bed(t)
    b.add(hp(hp(singing(293.7, t, 5), 180), 180), 0, -4, -.2)
    b.add(sigh(23.9, min(t, 1.0))[:n], 0, 0)
    return b.y * np.minimum(1, np.arange(size(b.y)) / SR / .04)


def surge_heal(r):
    """The heal lands: three low, warm steps up, carried by breath and by a swell that has no strike."""
    b = Bed(1.7)
    for i, (f, g) in enumerate(((293.7, 0), (370.0, 0), (440.0, 0))):
        b.add(thumb(f, .20, .022, 2200), .085 * i, g, (-.25, .25, 0)[i])
    b.add(thumb(146.8, .28), 0, 0)
    b.add(warm(293.7, 1.5, (0, 0), (.18, 1), (.5, .5), (1.5, 0)), 0, -6, -.4, peak)
    b.add(warm(440.0, 1.4, (0, 0), (.25, 1), (.6, .4), (1.4, 0)), .05, -8, .4, peak)
    b.add(shape(sigh(24.1, .9, 5000), (0, 0), (.12, 1), (.35, .4), (.9, 0)), 0, -6, .1, peak)
    return b.done(.4)


def mend_bolt(r):
    b = Bed(.35)
    b.add(shape(sigh(pick(r, 24.0, 24.3, 24.6), .25, 3500), (0, 0), (.02, 1), (.09, .4), (.25, 0)), 0, 0, 0, peak)
    b.add(thumb(293.7 * pick(r, 1, 1.122), .05, .012, 1100), 0, -5)
    return b.done(.08)


def mend_heal(r):
    b = Bed(.6)
    b.add(thumb(293.7, .09), 0, 0, -.15)
    b.add(thumb(pick(r, 370.0, 440.0), .10), .06, 0, .15)
    b.add(shape(sigh(pick(r, 24.0, 24.4), .4), (0, 0), (.05, 1), (.15, .4), (.4, 0)), 0, -8, 0, peak)
    return b.done(.12)


def heal_pulse(r):
    b = Bed(.45)
    b.add(thumb(220.0, .10, .02, 1200), 0, 0)
    b.add(shape(sigh(24.3, .35), (0, 0), (.08, 1), (.35, 0)), 0, -8, 0, peak)
    return b.done(.1)


# --- Skerrow: cloth and thin steel, two beats, then nothing.
def twin_cut(r):
    """Two swishes, the second one loudest at tick 6, when the cut lands."""
    p = r.uniform(.94, 1.07)
    b = Bed(.30)
    b.crest(hp(take('sword-air', 0, .46, 1.75 * p), 300), .036, -3, -.25)
    b.crest(hp(take('sword-air', 0, .46, 1.45 * p), 250), .100, 0, .25)
    b.crest(take(pick(r, 'steel-1', 'steel-2'), .2, .75, 1.25 * p), .036, -13, -.2)
    b.crest(take(pick(r, 'steel-2', 'steel-3'), .2, .75, 1.05 * p), .104, -10, .2)
    return b.done(.05)


def cut_hit(r):
    p = r.uniform(.94, 1.08)
    b = Bed(.36)
    b.add(ring(hit('tear', 4.40, 4.7, .95 * p), .05), 0, 1)
    b.add(ring(hp(hit('flap', *pick(r, (.40, .52), (.68, .78), (.95, 1.05)), .80 * p), 110), .05), 0, 1)
    b.add(ring(hit('steel-clash', 10.1, 10.3, .95 * p), .03), 0, -2)
    b.add(ring(hp(hit('body', 0, .5, 1.1 * p), 110), .04), 0, -1)
    return b.done(.08, 2.5)


def whisper(a, seconds, low, high, rate=1.0):
    """Cloth on cloth through two narrow bands, like a mouth. No voice is in it."""
    x = take('coat', a, a + seconds * rate, rate)[:secs(seconds)]
    m = len(x)
    move = lambda f: curve(m, (0, f * 1.2), (seconds, f * .8))
    return even(synth.sweep(x, move(low), 3.0)) + .8 * even(synth.sweep(x, move(high), 4.5)) + .25 * even(hp(x, 6000))


def vanish_leave(r):
    """First beat, where she was: cloth snaps shut."""
    b = Bed(.30)
    b.add(ring(hp(hit('flag', .60, .9, .72), 120), .06), 0, -1)
    b.add(ring(hit('flap', .40, .55, .62), .07), 0, 1, -.1)
    w = whisper(5.88, .20, 900, 2300)
    b.add(shape(w, (0, .4), (.03, 1), (.08, .7), (.12, .2), (.15, 0), (.2, 0)), .005, -1)
    return b.done(.05)


def vanish_arrive(r):
    """Second beat, where she is: a whispered word and a thin edge of steel, cut short."""
    b = Bed(.55)
    for at, lo, hi, g in ((0, 700, 1900, -1), (.055, 1250, 2700, 0), (.12, 850, 2100, -2)):
        b.add(shape(whisper(5.9, .11, lo, hi), (0, 0), (.02, 1), (.06, .5), (.11, 0)), at, g, (at * 4) - .2)
    b.add(ring(hit('steel-3', .33, 1.0, .82), .14), .004, 4)
    b.add(shape(hp(take('sword-draw', .16, .50, .9), 1500), (0, 1), (.2, .5), (.3, 0), (.38, 0)), .004, -4, .15)
    b.add(ring(hp(hit('flap', .68, .78, .7), 100), .05), 0, 0)
    return fade(b.done(.02) * curve(size(b.y), (0, 1), (.30, 1), (.36, .12), (.55, 0)), .02)


# --- Brimwick: a real fuse, real firecrackers, real fireworks.
def cracker_windup(r, n=24 * TICK):
    t = n / SR
    b = Bed(t)
    b.add(shape(hp(take('fuse', .45, .45 + t)[:n], 900), (0, 0), (.02, .45), (t, 1)), 0, 0)
    b.add(shape(hp(take('sparkler', 18.55, 18.55 + t)[:n], 6000), (0, 0), (.04, .3), (t, 1)), 0, 4, .2)
    b.add(ring(hp(hit('match', .24, .5, 1.1), 400), .03), 0, -5, -.1)
    return fade(norm(b.y), .003)


def cracker(r):
    v = int(r.integers(2))
    b = Bed(1.8)
    b.add(hit(('cracker-1', 'cracker-2')[v], 0, 1.2, .72), 0, 4)
    b.add(ring(hit('cracker-3', 0, 1.2, .55), .20), 0, 2, .1)
    b.add(ring(hit('cracker-snap', 7.02, 7.4, .60), .12), 0, 2, -.15)
    b.add(ring(hit('snap', .48, .9, .52), .10), .002, 0, .2)
    b.add(lp(ring(hit('cracker-2', 0, 1.2, .42), .16), 150), 0, 3)
    string = hp(take('fireworks', *((147.0, 148.4), (150.0, 151.4))[v], .85), 300)
    b.add(shape(string, (0, 0), (.05, .9), (.35, 1), (.8, .35), (size(string) / SR, 0)), .05, 1, -.25)
    for i in range(9):
        at = .09 + .7 * (i + r.random()) / 9
        b.add(peak(ring(hp(hit('snap', *pick(r, (.48, .7), (1.06, 1.3), (1.78, 1.95)), r.uniform(.75, 1.2)), 200), .06)), at, -1 - 11 * at, r.uniform(-.8, .8), None)
    spark = hp(take('sparkler', 19.0, 20.2), 3500)
    b.add(shape(spark, (0, 0), (.06, 1), (.5, .3), (1.2, 0)), .02, -5, .3)
    return b.done(.3, 3.0)


def spark(r):
    p = r.uniform(.93, 1.08)
    b = Bed(.32)
    b.add(ring(hit('match', .24, .6, 1.25 * p), .07), 0, 0)
    b.add(shape(take('whoosh-9', .12, .37, 1.15 * p), (0, 1), (.2, 0)), 0, -3)
    b.add(shape(hp(take('sparkler', 18.6, 18.9), 3000), (0, 1), (.25, 0), (.3, 0)), 0, -8)
    return b.done(.06)


def spark_hit(r):
    p = r.uniform(.92, 1.08)
    b = Bed(.38)
    b.add(ring(hp(hit('snap', *pick(r, (.48, .9), (1.06, 1.5), (0, .4)), .74 * p), 110), .05), 0, 2)
    b.add(ring(hp(hit('cracker-3', 0, .5, 1.1 * p), 100), .035), 0, 0)
    b.add(shape(hp(take('sparkler', 19.1, 19.45), 3000), (0, 1), (.25, 0), (.35, 0)), 0, -8, .2)
    return b.done(.08, 3.0)


def flash_powder(r):
    """Whoomp and white hiss, then a ring in the ears that says stun."""
    b = Bed(1.2)
    b.add(lp(ring(hit('cracker-1', 0, 1.2, .62), .10, .003), 900), 0, 3)
    b.add(ring(hp(take('fuse', 1.0, 1.7), 1400), .12, .002), 0, 2)
    b.add(ring(hit('match-flare', 4.30, 4.8, .8), .10), 0, 0, .1)
    b.add(shape(hp(take('air', 2, 2.9), 3500), (0, 0), (.05, 1), (.9, 0)), .02, -9, -.1)
    return b.done(.3, 1.3)


# --- Ysmeer: the night sky. Deep swells, thunder and falling sparks. One great gong, only when the star lands.
def swell(name, a, b_, rate, n):
    """A passage that grows and has its loudest moment at the end."""
    x = take(name, a, b_, rate)
    e = np.convolve(np.abs(x), np.ones(2400) / 2400, 'same')
    i = int(e.argmax())
    x = x[max(0, i - n):i]
    return np.concatenate([np.zeros(n - len(x)), x])


def sparks(a, seconds, low=3000):
    return hp(take('sparkler', a, a + seconds), low)


def nova_windup(r, n=24 * TICK):
    t = n / SR
    b = Bed(t)
    up = ((0, 0), (t * .5, .3), (t, 1))
    b.add(shape(swell('space-2', .8, 3.2, 2.2, n), *up), 0, 0, -.2, peak)
    b.add(shape(swell('space-1', .5, 4.5, 2.0, n), *up), 0, 0, .2, peak)
    # Rushing air that rises to 2.2 kHz: the part of this windup that a small speaker plays through a fight.
    b.add(synth.sweep(take('air', 6, 6 + t)[:n], curve(n, (0, 1100), (t, 2200)), 2.5) * curve(n, (0, .1), (t, 1)), 0, 0, 0, peak)
    return fade(norm(b.y) * .8, .006)


def nova_fuse(r, n=90 * TICK):
    """The star falls and grows. Six deep beats, one every 15 ticks, count it down. Four ticks before it lands the sky
    holds its breath."""
    t = n / SR
    b = Bed(t)
    grow = ((0, .06), (.4, .18), (t - .07, 1), (t, 1))
    for i in range(6):
        at = i * 15 / 60
        b.add(ring(hit('thumb-low', .58, 1.6, .50 + .03 * i), .12)[:secs(t - at)], at, -8 + 1.6 * i, 0, peak)
        b.add(ring(hit('rock-crack', 0, .55, .55 + .05 * i), .05)[:secs(t - at)], at, -12 + 1.6 * i, (-.3, .3, -.2, .2, -.1, 0)[i], peak)
    fall = 700 + 2100 * (1 - np.linspace(0, 1, n) ** 2.2)
    b.add(synth.sweep(take('air', 4, 4 + t)[:n], fall, 1.6) * curve(n, *grow), 0, -3, 0, peak)
    b.add(shape(swell('space-3', 2, 9, 1.6, n), *grow), 0, 0, -.2, peak)
    b.add(shape(swell('space-1', .5, 5, 1.3, n), *grow), 0, 0, .2, peak)
    hush = curve(n, (0, 1), (t - .075, 1), (t - .055, .22), (t, .15))
    return fade(norm(b.y * hush) * .8, .004)


def nova(r):
    b = Bed(4.2)
    # The landing: the sky cracks, the great gong and the chord, and the court breaks under it.
    b.add(hit('thunder-crack', 3.95, 5.0, .82), 0, 5)
    b.add(lp(hit('cracker-2', 0, 1.6, .34), 190), 0, 11)
    b.add(lp(take('boulder', .045, .65, .45), 140), 0, 9)
    b.add(hit('cracker-3', 0, 1.4, .60), 0, 4)
    b.add(hit('slam', 0, .56, .45), 0, 3)
    for i, (rate, pan) in enumerate(((.40, 0), (.48, -.6), (.45, .6))):
        b.add(lime(i, rate), .003 * i, 3, pan)
    b.add(ring(hit('gong-big', .08, 5.0, .30), .8), 0, -1)
    b.add(ring(hit('crash', 0, 4.0, .45), .35), 0, 0, .15)
    b.add(ring(hit('mirror', 0, 1.0, .45), .3), .004, 0, -.2)
    # The echo, 22 ticks later: the sky answers, and sparks of the star fall. No bass and no hard edge.
    for name, a, e, rate, g, pan in (('space-1', 2.6, 6.0, 1.2, 0, -.5), ('space-4', 3.6, 7.0, 1.2, 0, .5)):
        x = hp(take(name, a, e, rate), 250)
        b.add(shape(x, (0, 0), (.25, 1), (.8, .5), (2.4, 0), (size(x) / SR, 0)), .37, g, pan, peak)
    for at, a, g, pan in ((.45, 18.0, -2, -.6), (.60, 20.5, -3, .6), (.9, 15.5, -6, 0)):
        b.add(shape(sparks(a, 2.0, 2500), (0, 0), (.15, 1), (.7, .4), (2.0, 0)), at, g, pan, peak)
    return b.done(1.2, 2.0)


def starbolt(r):
    p = r.uniform(.95, 1.06)
    b = Bed(.34)
    b.add(ring(hp(hit('snap', .48, .8, .62 * p), 150), .02), 0, -2)
    x = take('space-2', 1.9, 2.9, 2.6 * p)
    b.add(shape(x, (0, 1), (.2, 0), (size(x) / SR, 0)), 0, 1)
    b.add(shape(sparks(18.6, .3), (0, 1), (.2, 0), (.3, 0)), 0, -7)
    return b.done(.08)


def star_hit(r):
    p = r.uniform(.95, 1.06)
    b = Bed(.42)
    b.add(ring(hp(hit('thump', 0, .21, .95 * p, 0), 85), .06), 0, 2)
    b.add(ring(hit('mirror', 0, .5, .55 * p), .05), 0, 0, .1)
    b.add(shape(sparks(pick(r, 18.9, 19.6), .4), (0, 1), (.3, 0), (.4, 0)), 0, -5, -.1)
    return b.done(.08, 2.0)


# --- Bodies and signals that belong to no champion.
def hurt(r):
    """What the player's own body answers: short, dry and low, without any attacker in it."""
    p = r.uniform(.94, 1.07)
    b = Bed(.32)
    b.add(ring(hp(hit('body', 0, .7, .95 * p), 110), .06), 0, 2)
    b.add(ring(hit('flap', *pick(r, (.40, .52), (.68, .78), (.95, 1.05)), .7 * p), .04), 0, -1)
    return b.done(.08, 1.3)


def landed(r):
    """You hit somebody you see: one small dry knock, 8 ticks after the blow, where the blow leaves room for it."""
    p = r.uniform(.98, 1.02)
    b = Bed(.3)
    b.add(ring(hit('knock-wood', 0, .4, 2.3 * p), .03), 8 / 60, -6)
    # A tock near 1.75 kHz. It dies fast, so it knocks and does not ring.
    b.add(ring(lp(hit('thumb-5', .125, .6, 1.68 * p), 2600), .045), 8 / 60, 4, 0, peak)
    return b.done(.04, 3.0)


def stunned(r):
    """The ringing of your own ears: two rubbed notes that beat against each other. Nothing is struck."""
    t = 1.0
    b = Bed(t)
    for f, pan, at in ((1244.5, -.4, 6.0), (1318.5, .4, 11.0)):
        sway = [(q, f / 866 * (1 + .012 * np.sin(2 * np.pi * 5.5 * q))) for q in np.arange(0, t, .02)] + [(t, f / 866)]
        b.add(shape(bend('bowl-sung', at, at + 1.7, *sway), (0, 0), (.05, 1), (.3, .6), (t, 0)), 0, 0, pan, peak)
    b.add(shape(hp(take('air', 3, 3.8), 5000), (0, 0), (.05, 1), (.8, 0)), 0, -8, 0, peak)
    b.add(ring(lp(hit('body', 0, .7, .7), 500), .08), 0, 2)
    return b.done(.3)


def later(x, seconds):
    return np.concatenate([np.zeros((2, secs(seconds))), x], 1)

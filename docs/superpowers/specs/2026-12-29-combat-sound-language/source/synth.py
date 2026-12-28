"""The sound samples of the combat sound language (#516). Every sound is computed here, from sines and
noise: no recording, no sample library, no other person's audio, no AI audio service. Needs numpy only.

A sound is a function of a random generator and returns mono samples at 48 kHz. Sample 0 is the moment of its
sim event, so nothing sounds before the event. One tick is 800 samples.
"""
import numpy as np

SR = 48000
TICK = SR // 60


def secs(s):
    return int(round(s * SR))


def db(x):
    return 10 ** (x / 20)


# --- Filters. A biquad runs as its impulse response, so it is causal and nothing rings before a hit.
_ir = {}


def _biquad(kind, f, q):
    key = (kind, round(f, 2), round(q, 3))
    if key in _ir:
        return _ir[key]
    w = 2 * np.pi * min(f, SR * 0.47) / SR
    c, al = np.cos(w), np.sin(w) / (2 * q)
    b = {'lp': ((1 - c) / 2, 1 - c, (1 - c) / 2), 'hp': ((1 + c) / 2, -(1 + c), (1 + c) / 2), 'bp': (al, 0.0, -al)}[kind]
    a0, a1, a2 = 1 + al, -2 * c, 1 - al
    b0, b1, b2, a1, a2 = b[0] / a0, b[1] / a0, b[2] / a0, a1 / a0, a2 / a0
    n = int(min(SR * 0.6, max(512, 14 * q * SR / (np.pi * f))))
    h = np.zeros(n)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(n):
        x = 1.0 if i == 0 else 0.0
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        h[i] = y
        x2, x1, y2, y1 = x1, x, y1, y
    _ir[key] = h
    return h


def conv(x, h, keep=True):
    n = len(x) + len(h) - 1
    m = 1 << int(np.ceil(np.log2(n)))
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(h, m), m)
    return y[: len(x)] if keep else y[:n]


def lp(x, f, q=0.707):
    return conv(x, _biquad('lp', f, q))


def hp(x, f, q=0.707):
    return conv(x, _biquad('hp', f, q))


def bp(x, f, q=1.0):
    return conv(x, _biquad('bp', f, q))


def sweep(x, f, q):
    """Band-pass whose centre moves: `f` is one frequency a sample."""
    g = np.tan(np.pi * np.clip(f, 20, SR * 0.45) / SR).tolist()
    k = 1.0 / q
    out = [0.0] * len(x)
    s1 = s2 = 0.0
    for i, v in enumerate(x.tolist()):
        gi = g[i]
        d = 1.0 / (1.0 + gi * (gi + k))
        v1 = d * (s1 + gi * (v - s2))
        v2 = s2 + gi * v1
        s1, s2 = 2 * v1 - s1, 2 * v2 - s2
        out[i] = v1 * k
    return np.array(out)


# --- Building blocks.
def noise(n, r):
    return r.standard_normal(n) * 0.33


def t_of(n):
    return np.arange(n) / SR


def decay(n, tau, attack=0.0005):
    t = t_of(n)
    return np.exp(-t / tau) * np.minimum(1, t / attack) if attack > 0 else np.exp(-t / tau)


def curve(n, *points):
    """Straight lines through (time in s, value)."""
    return np.interp(t_of(n), [p[0] for p in points], [p[1] for p in points])


def tone(n, f0, f1, tau):
    """A sine that glides from f0 to f1 with time constant tau."""
    t = t_of(n)
    return np.sin(2 * np.pi * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau))))


def glide(f):
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def modes(n, table, r, spread=0.0):
    """Ringing body: (frequency, decay in s, gain) a partial."""
    t = t_of(n)
    y = np.zeros(n)
    for f, tau, g in table:
        f = f * (1 + spread * r.uniform(-1, 1))
        y += g * np.exp(-t / tau) * np.sin(2 * np.pi * f * t + r.uniform(0, 2 * np.pi))
    return y


def struck(n, table, r, hard, spread=0.0):
    """The same body hit by a short noise burst, `hard` seconds long: softer hits are longer."""
    m = max(8, secs(hard * 5))
    hit = noise(m, r) * np.exp(-t_of(m) / hard)
    y = conv(modes(n, table, r, spread), np.concatenate([hit, np.zeros(1)]))
    return y / (np.max(np.abs(y)) + 1e-9)


def norm(y, peak=1.0):
    return y * peak / (np.max(np.abs(y)) + 1e-9)


def drive(y, k):
    """Soft saturation. It gives a low hit the overtones a small speaker can play."""
    return np.tanh(k * y) / np.tanh(k)


def put(out, y, at, g=1.0):
    i = secs(at)
    if i >= len(out):
        return
    m = min(len(y), len(out) - i)
    out[i:i + m] += g * y[:m]


def fade(y, s=0.01):
    m = min(len(y), secs(s))
    y = y.copy()
    y[-m:] *= np.linspace(1, 0, m) ** 2
    return y


def pebbles(n, r, count, first, last, lo, hi, tau=0.006):
    """Broken stone landing: many short dull clicks, dense first, then rare and quieter."""
    out = np.zeros(n)
    for _ in range(count):
        u = r.random() ** 1.7
        at = first + (last - first) * u
        f = np.exp(r.uniform(np.log(lo), np.log(hi)))
        d = tau * (1500 / f) ** 0.35 * r.uniform(0.6, 1.5)
        m = secs(d * 7)
        g = struck(m, [(f, d, 1), (f * 1.83, d * 0.6, 0.5), (f * 2.71, d * 0.4, 0.3)], r, 0.0006)
        put(out, g, at, r.uniform(0.2, 1) ** 1.6 * (1 - 0.75 * u))
    return out


def layers(n, *parts):
    """Adds layers by loudness, not by peak: each is set to `level` dB by its loudest 20 ms."""
    out = np.zeros(n)
    w = secs(.02)
    for y, level in parts:
        c = np.concatenate([np.zeros(1), np.cumsum(y ** 2)])
        k = min(w, len(y))
        loud = np.sqrt(np.max(c[k:] - c[:-k]) / k)
        m = min(n, len(y))
        out[:m] += y[:m] * db(level) / (loud + 1e-9)
    return out


def crush(n, r, tau, lo, hi, grain=2600, attack=.0008):
    """Stone being crushed: noise that is broken into thousands of small breaks, so it grinds and does not hiss."""
    broken = np.where(r.random(n) < grain / SR, r.standard_normal(n), 0.0) * 4 + .25 * noise(n, r)
    return hp(lp(broken, hi, .6), lo, .6) * decay(n, tau, attack)


# --- Bodies of material: partials measured in ratios, chosen for a material and not from any recording.
STONE = [(172, 0.075, 1), (281, 0.06, .9), (433, 0.045, .8), (637, 0.032, .7), (921, 0.022, .55), (1390, 0.014, .45), (2150, 0.009, .35)]
IRON = [(118, 0.35, .6), (326, 0.30, 1), (639, 0.24, .75), (1055, 0.17, .55), (1577, 0.11, .4), (2203, 0.07, .3), (2935, 0.045, .2)]
GLASS = [(1.0, 1.0, 1), (2.32, .7, .55), (4.25, .45, .4), (6.63, .3, .26), (9.38, .2, .16)]
BOWL = [(1.0, 1.0, 1), (2.0, .8, .32), (3.01, .55, .2), (4.17, .4, .1), (5.43, .3, .06)]
BELL = [(0.5, 1.4, .55), (1.0, 1.0, 1), (1.19, .8, .5), (1.56, .7, .35), (2.0, .6, .5), (2.66, .4, .28), (3.01, .3, .2), (4.1, .2, .12)]
BLADE = [(3110, .10, 1), (4730, .085, .8), (6890, .06, .6), (9240, .04, .4), (12100, .025, .25)]


def body(table, f, tau, stretch=1.0):
    return [(f * k ** stretch, tau * d, g) for k, d, g in table]


# --- Hargrim: crushing stone, heavy iron, deep impacts.
def maul_swing(r):
    """Windup and swing in one breath: the air gets louder until the maul arrives at tick 9."""
    n = secs(0.30)
    p = r.uniform(0.9, 1.12)
    f = curve(n, (0, 170 * p), (0.10, 330 * p), (0.155, 760 * p), (0.21, 420 * p), (0.30, 200 * p))
    a = curve(n, (0, 0), (0.03, .10), (0.10, .35), (0.15, 1), (0.19, .45), (0.30, 0))
    air = sweep(noise(n, r), f, 1.3) * a
    low = sweep(noise(n, r), f * 0.45, 1.6) * a
    chain = struck(n, [(1480 * p, .03, 1), (2210 * p, .02, .7), (3480 * p, .015, .5)], r, .002) * 0.05
    return fade(norm(air + 0.8 * low) * 0.75 + chain, .03)


def maul_hit(r):
    n = secs(0.34)
    p = r.uniform(0.89, 1.12)
    y = layers(
        n,
        (drive(tone(n, 210 * p, 78 * p, .022) * decay(n, .045), 2.4), -3),
        (crush(n, r, .028 * p, 420 * p, 3600 * p), 0),
        (hp(noise(n, r), 2200) * decay(n, .007, 0), -5),
        (struck(n, STONE, r, .0025, .07), -3),
        (struck(n, body(IRON, 0.98 * p, .30), r, .0012, .03), r.uniform(-10, -6)),
        (pebbles(n, r, int(r.integers(6, 12)), .02, .20, 1100, 4200), r.uniform(-15, -11)),
    )
    return fade(norm(drive(norm(y), 1.6)), .05)


def slam_windup(r, n=24 * TICK):
    """The maul goes up: iron drags over stone, the strain rises, and the last three ticks hold their breath."""
    t = n / SR
    a = curve(n, (0, 0), (0.04, .25), (t - .06, 1), (t - .035, .12), (t, .05))
    teeth = (np.sin(2 * np.pi * np.cumsum(curve(n, (0, 19), (t, 46))) / SR) > 0) * 1.0
    drag = sweep(noise(n, r) * lp(.35 + teeth, 260), curve(n, (0, 420), (t, 1500)), 1.6)
    scrape = crush(n, r, 9.0, 1400, 5200, 900)
    strain = glide(curve(n, (0, 116), (t, 184))) + .5 * glide(curve(n, (0, 233), (t, 369)))
    y = layers(n, (drag * a, 0), (scrape * a, -8), (strain * a, -7), (struck(n, body(IRON, 1.35, .5), r, .004, .02), -13))
    return fade(norm(y) * .7, .004)


def slam(r, ex=False):
    n = secs(1.5 if ex else 1.0)
    # One hit, then the slabs give way within 60 ms: six to nine cracks of their own.
    slabs = np.zeros(n)
    for k in range(9 if ex else 6):
        s = r.uniform(.75, 2.2)
        m = secs(.16)
        put(slabs, struck(m, body([(1, 1, 1), (1.62, .8, .8), (2.4, .6, .7), (3.7, .4, .6), (5.9, .25, .4)], 230 * s, .055 / s), r, .0010, .08) + .7 * norm(crush(m, r, .012, 700, 5000)), .003 + .055 * r.random(), r.uniform(.4, .8))
    dust = bp(noise(n, r), 1100, .6) * curve(n, (0, 0), (.03, 1), (.18, .45), (.7, .08), (n / SR, 0))
    parts = [
        (drive(tone(n, 150, 47, .045) * decay(n, .13 if not ex else .16), 3.0), 0 if not ex else 1),
        (drive(tone(n, 290, 118, .03) * decay(n, .075), 2.4), -2),
        (crush(n, r, .065 if not ex else .085, 330, 4200), 0),
        (hp(noise(n, r), 1800) * decay(n, .011, 0), -3),
        (slabs, -2),
        (pebbles(n, r, 100 if ex else 60, .06, .95 if ex else .62, 700, 5200), -11 if not ex else -9),
        (dust, -14),
    ]
    if ex:
        # EX is the same slam with one more line in it: the maul's iron rings through, and the slabs settle once more.
        settle = np.zeros(n)
        put(settle, crush(secs(.3), r, .05, 260, 2600) * .5 + norm(tone(secs(.3), 130, 62, .05) * decay(secs(.3), .07)) * .6, .115)
        parts += [(drive(tone(n, 92, 36, .09) * decay(n, .26), 2.4), -3), (struck(n, body(IRON, 1.0, 1.25), r, .0010), -6), (settle, -7)]
    return fade(norm(drive(norm(layers(n, *parts)), 1.7)), .5 if ex else .2)


def iron_raise(r):
    """Iron Hide goes up: plates close from below to above."""
    n = secs(.55)
    y = np.zeros(n)
    for i, f in enumerate((.9, 1.2, 1.6)):
        put(y, struck(secs(.4), body(IRON, f, .5), r, .002, .02), .055 * i, .5 + .2 * i)
    return fade(norm(y + .4 * tone(n, 90, 150, .1) * decay(n, .12, .02)), .1)


def iron_absorb(r):
    n = secs(.35)
    return fade(norm(struck(n, body(IRON, r.uniform(1.4, 1.6), .45), r, .0008, .03) + .5 * drive(tone(n, 230, 120, .02) * decay(n, .04), 2)), .08)


# --- Quillon: crystal and exact discharges. Her notes are A and its glass partials.
def lance_windup(r, n=36 * TICK):
    """Four measured steps, nine ticks each, a whole tone apart in strength: the charge can be counted."""
    t = t_of(n)
    y = np.zeros(n)
    for i, f in enumerate((880.0, 987.8, 1174.7, 1318.5)):
        at = i * 9 / 60
        m = n - secs(at)
        put(y, struck(min(m, secs(.35)), body(GLASS, f, .11), r, .0004), at, .34 + .07 * i)
        g = np.minimum(1, t_of(m) / .06) * (.05 + .035 * i)
        put(y, np.sin(2 * np.pi * f * t_of(m)) * g + .5 * np.sin(2 * np.pi * f * 1.004 * t_of(m)) * g, at)
    end = n / SR
    y += sweep(noise(n, r), curve(n, (0, 1800), (end, 7200)), 5) * curve(n, (0, 0), (end - .03, .5), (end, .3))
    y += .16 * glide(curve(n, (0, 110), (end, 220))) * curve(n, (0, 0), (.1, .5), (end, 1))
    return fade(y * .8, .004)


def lance_release(r):
    n = secs(.50)
    y = layers(
        n,
        (glide(1300 + 5200 * np.exp(-t_of(n) / .016)) * decay(n, .05), 0),
        (drive(tone(n, 380, 150, .02) * decay(n, .045), 2.2), -3),
        (struck(n, body(GLASS, 1760, .16), r, .0003), -7),
        (hp(noise(n, r), 3200) * decay(n, .022, 0), -4),
    )
    return fade(norm(y), .08)


def lance_travel(r, n=43 * TICK):
    """One straight line of sound. The mix moves it with the bolt."""
    t = t_of(n)
    y = .5 * np.sin(2 * np.pi * 1760 * t) + .5 * np.sin(2 * np.pi * 1769 * t) + .3 * np.sin(2 * np.pi * 440 * t)
    y += 1.6 * bp(noise(n, r), 4300, 3)
    return y * .35 * np.minimum(1, t / .01)


def lance_hit(r):
    n = secs(.55)
    chips = np.zeros(n)
    for _ in range(22):
        put(chips, struck(secs(.09), body(GLASS, r.uniform(2400, 5600), .02), r, .0002), .012 + .24 * r.random() ** 1.6, r.uniform(.2, 1))
    y = layers(
        n,
        (drive(tone(n, 420, 170, .014) * decay(n, .035), 2.6), -2),
        (hp(noise(n, r), 1400) * decay(n, .010, 0), -1),
        (struck(n, body(GLASS, 1318, .09), r, .0003, .01) + .7 * struck(n, body(GLASS, 2093, .07), r, .0003, .01), -3),
        (chips, -10),
    )
    return fade(norm(drive(norm(y), 1.4)), .1)


def lance_broken(r):
    """An interrupted charge falls and goes dark within 10 ticks. No zing and no push, so it is never a release."""
    n = secs(.165)
    t = n / SR
    f = curve(n, (0, 1174), (.05, 880), (t, 520))
    y = .30 * glide(f) * curve(n, (0, 1), (t, 0)) + .18 * glide(f * 2.32) * curve(n, (0, 1), (.06, .2), (t, 0))
    y += .22 * struck(n, body(GLASS, 610, .03), r, .003)
    return fade(lp(y, 2600), .03)


def rod_bolt(r):
    n = secs(.16)
    p = r.uniform(.96, 1.04)
    y = glide(p * (1400 + 2600 * np.exp(-t_of(n) / .010))) * decay(n, .022) + .5 * struck(n, body(GLASS, 2350 * p, .03), r, .0003)
    return fade(norm(y + .35 * tone(n, 420, 210, .01) * decay(n, .018)), .03)


def rod_hit(r):
    n = secs(.18)
    p = r.uniform(.95, 1.06)
    return fade(norm(.8 * drive(tone(n, 520 * p, 240 * p, .008) * decay(n, .022), 2) + .5 * struck(n, body(GLASS, 1900 * p, .035), r, .0003) + .4 * norm(hp(noise(n, r), 2500) * decay(n, .002, 0))), .04)


# --- Lumeth: warm resonance, healing pulses. D major, always rising, no hard edge: 12 ms attack or more.
def soft(n, f, tau, r, attack=.018):
    m = np.minimum(1, t_of(n) / attack)
    y = modes(n, body(BOWL, f, tau), r) + .6 * modes(n, body(BOWL, f * 1.0035, tau), r)
    return y * np.sin(m * np.pi / 2) ** 2


def surge_windup(r, n=18 * TICK):
    end = n / SR
    a = curve(n, (0, 0), (end, 1)) ** 1.4
    y = sum(g * np.sin(2 * np.pi * f * t_of(n)) for f, g in ((293.7, .8), (440.0, .8), (587.3, .6), (880.0, .25)))
    air = sweep(noise(n, r), curve(n, (0, 700), (end, 2600)), 1.2)
    return fade(norm(layers(n, (y * a, 0), (air * a, -7))) * .7, .008)


def surge_release(r):
    n = secs(.55)
    y = np.zeros(n)
    put(y, soft(n, 293.7, .22, r), 0, 1)
    put(y, soft(n - secs(.05), 440.0, .20, r), .05, .8)
    y += .5 * norm(sweep(noise(n, r), curve(n, (0, 1500), (.1, 900), (.55, 500)), .9) * decay(n, .09, .02))
    return fade(norm(y), .1)


def surge_travel(r, n=38 * TICK):
    t = t_of(n)
    wave = .6 + .4 * np.sin(2 * np.pi * 7 * t)
    y = (.4 * np.sin(2 * np.pi * 587.3 * t) + .3 * np.sin(2 * np.pi * 880 * t)) * wave + .8 * bp(noise(n, r), 1700, 1.4)
    return y * .4 * np.minimum(1, t / .04)


def surge_heal(r):
    """The heal lands: three warm steps up, then petals."""
    n = secs(1.05)
    y = np.zeros(n)
    for i, (f, g) in enumerate(((587.3, 1), (740.0, .85), (880.0, .8), (1174.7, .45))):
        put(y, soft(n - secs(.075 * i), f, .26, r), .075 * i, g)
    put(y, soft(n, 146.8, .20, r, .03), 0, .6)
    for _ in range(26):
        f = r.choice([2349.3, 2960.0, 3520.0, 4698.6]) * r.uniform(.997, 1.003)
        m = secs(.12)
        put(y, np.sin(2 * np.pi * f * t_of(m)) * decay(m, .03, .008), .12 + .6 * r.random(), r.uniform(.03, .10))
    return fade(norm(y), .2)


def mend_bolt(r):
    n = secs(.22)
    f = 587.3 * r.choice([1, 1.122])
    return fade(norm(soft(n, f, .06, r, .006) + .35 * bp(noise(n, r), 2000, 1) * decay(n, .03, .008)), .05)


def mend_heal(r):
    n = secs(.38)
    y = soft(n, 740.0, .09, r, .012)
    put(y, soft(n - secs(.05), 880.0, .10, r, .012), .05, .9)
    return fade(norm(y), .1)


# --- Skerrow: whispers and blades, two beats close together, then gone.
def whisper(n, r, path, a):
    x = noise(n, r)
    y = sweep(x, curve(n, *path), 3.2) + .75 * sweep(x, curve(n, *[(t, 2.45 * f) for t, f in path]), 5) + .5 * hp(x, 6000) * .35
    return y * a


def vanish_leave(r):
    """First beat, where she was: cloth snaps shut and the air is pulled in."""
    n = secs(.17)
    a = curve(n, (0, .5), (.012, 1), (.05, .45), (.12, .7), (.16, 0), (.17, 0))
    y = layers(
        n,
        (whisper(n, r, ((0, 2100), (.06, 1000), (.17, 520)), a), 0),
        (bp(noise(n, r), 750, .8) * decay(n, .012, .001), -4),
        (drive(tone(n, 210, 105, .03) * decay(n, .035, .002), 2), -9),
    )
    return fade(norm(y), .01)


def vanish_arrive(r):
    """Second beat, where she is: a whispered word and a thin edge of steel, cut short."""
    n = secs(.40)
    word = np.zeros(n)
    for at, f, g in ((0, 700, .8), (.055, 1500, 1), (.12, 980, .7)):
        m = secs(.10)
        put(word, whisper(m, r, ((0, f * 1.25), (.10, f * .85)), curve(m, (0, 0), (.02, 1), (.05, .5), (.10, 0))), at, g)
    y = layers(
        n,
        (word, 0),
        (struck(n, BLADE, r, .0003, .01) * np.minimum(1, t_of(n) / .004), -6),
        (drive(tone(n, 180, 110, .03) * decay(n, .04, .003), 2), -11),
    )
    return fade(norm(y) * curve(n, (0, 1), (.27, 1), (.32, .0), (.4, 0)), .01)


def twin_cut(r):
    """Two swishes, the second one loudest at tick 6, when the cut lands."""
    n = secs(.24)
    p = r.uniform(.93, 1.08)
    y = np.zeros(n)
    for at, g in ((0, .8), (.065, 1)):
        m = secs(.10)
        s = sweep(noise(m, r), curve(m, (0, 2200 * p), (.04, 5600 * p), (.10, 2600 * p)), 1.8) * curve(m, (0, 0), (.035, 1), (.10, 0))
        put(y, norm(s) + .10 * struck(m, body(BLADE, p, .35), r, .0003), at, g)
    return fade(norm(y), .02)


def cut_hit(r):
    n = secs(.16)
    p = r.uniform(.92, 1.1)
    y = layers(
        n,
        (hp(noise(n, r), 2400) * decay(n, .009, 0), 0),
        (bp(noise(n, r), 900 * p, .9) * decay(n, .020, .001), -1),
        (drive(tone(n, 300 * p, 150 * p, .012) * decay(n, .025), 2), -5),
        (struck(n, body(BLADE, p, .5), r, .0003), -10),
    )
    return fade(norm(y), .04)


# --- Brimwick: fuses, fireworks, pops.
def pops(n, r, rate, tau=.0009, lo=2500):
    """Crackle: `rate` is pops a second, one value a sample."""
    y = np.zeros(n)
    for i in np.nonzero(r.random(n) < np.asarray(rate) / SR)[0]:
        m = min(secs(tau * 9), n - i)
        if m > 8:
            y[i:i + m] += r.standard_normal(m) * np.exp(-t_of(m) / (tau * r.uniform(.5, 1.6))) * r.uniform(.2, 1) ** 1.5
    return hp(y, lo)


def bang(n, r, f, tau):
    """The first instant of an explosion: pressure up and down in under a millisecond, then torn air."""
    snap = np.zeros(n)
    m = min(n, secs(.0011))
    snap[:m] = np.linspace(1, -1, m)
    return layers(
        n,
        (snap, -8),
        (hp(noise(n, r), 1500) * decay(n, .014, 0), -1),
        (bp(noise(n, r), 800, .45) * decay(n, max(.012, tau * .55), 0), 0),
        (drive(tone(n, f * 3, f, .018) * decay(n, tau), 2.6), 0),
    )


def cracker_windup(r, n=24 * TICK):
    end = n / SR
    fizz = hp(noise(n, r), 4200) * curve(n, (0, 0), (.03, .35), (end, 1)) * (.7 + .3 * lp(r.standard_normal(n), 60) * 8)
    return fade(.30 * fizz + .55 * pops(n, r, curve(n, (0, 40), (end, 170))), .003)


def cracker(r):
    n = secs(1.0)
    string = np.zeros(n)
    at = .060
    while at < .55:
        m = secs(.10)
        put(string, norm(bang(m, r, r.uniform(210, 420), .010)), at, r.uniform(.35, 1) * (1 - at))
        at += r.exponential(.042) + .012
    paper = bp(noise(n, r), 2700, .9) * (0.5 + .5 * np.sin(2 * np.pi * np.cumsum(curve(n, (0, 31), (1, 17))) / SR)) ** 3
    y = layers(
        n,
        (bang(n, r, 76, .07), 0),
        (string, -6),
        (pops(n, r, curve(n, (0, 0), (.04, 320), (.45, 70), (.9, 0))), -12),
        (paper * curve(n, (0, 0), (.25, 0), (.4, 1), (1, 0)), -20),
    )
    return fade(norm(drive(norm(y), 1.8)), .15)


def spark(r):
    n = secs(.18)
    p = r.uniform(.9, 1.1)
    y = norm(sweep(noise(n, r), curve(n, (0, 5200 * p), (.05, 2600 * p), (.18, 1500 * p)), 1.4) * decay(n, .03, .001))
    return fade(norm(y + .7 * pops(n, r, np.full(n, 130.0)) * decay(n, .06, 0) + .35 * tone(n, 600 * p, 260 * p, .01) * decay(n, .015)), .03)


def spark_hit(r):
    n = secs(.2)
    return fade(norm(bang(n, r, r.uniform(190, 240), .02) + .5 * pops(n, r, np.full(n, 160.0)) * decay(n, .05, 0)), .04)


def flash_powder(r):
    """Whoomp and white hiss: soft body, so it is not a blast, then a ring that says stun."""
    n = secs(.75)
    y = layers(
        n,
        (drive(tone(n, 260, 105, .03) * decay(n, .06, .004), 2.2), -3),
        (hp(noise(n, r), 2600) * decay(n, .07, .002), 0),
        (modes(n, [(2637, .20, 1), (2651, .20, 1)], r) * np.minimum(1, t_of(n) / .02), -9),
    )
    return fade(norm(y), .15)


# --- Ysmeer: bells of the night sky. Her chord is E, B, F sharp, G sharp: open and cold.
STARS = (164.8, 246.9, 370.0, 415.3, 493.9, 740.0)


def nova_windup(r, n=24 * TICK):
    end = n / SR
    a = curve(n, (0, 0), (end, 1)) ** 1.3
    chord = sum(g * glide(curve(n, (0, f), (end, f * k))) for f, g, k in ((82.4, .5, 1), (164.8, .8, 1.005), (246.9, .8, .997), (493.9, .45, 1.003), (740.0, .25, 1)))
    air = sweep(noise(n, r), curve(n, (0, 500), (end, 2400)), 1.4)
    # High stars that begin to flicker: the part of this windup that a small speaker plays through a fight.
    high = sum(g * glide(np.full(n, f)) for f, g in ((1479.98, 1), (1975.5, .8), (2960.0, .6))) * (.65 + .35 * np.sin(2 * np.pi * 15 * t_of(n)))
    return fade(norm(layers(n, (chord * a, 0), (air * a, -5), (high * a, -3))) * .7, .006)


def nova_fuse(r, n=90 * TICK):
    """The star chart: six notes, one every 15 ticks, so the last stretch is the sixth. The star itself falls and
    grows, and four ticks before it lands the sky holds its breath."""
    end = n / SR
    chart = np.zeros(n)
    for i, f in enumerate(STARS):
        at = i * 15 / 60
        m = n - secs(at)
        put(chart, struck(m, body(BELL, f * 2, .5), r, .0008, .002), at, .7 + .08 * i)
        put(chart, np.sin(2 * np.pi * f * 2 * t_of(m)) * np.minimum(1, t_of(m) / .1), at, .05 + .02 * i)
    grow = curve(n, (0, .05), (.4, .16), (end - .07, 1), (end, 1))
    f = 700 + 2100 * (1 - np.linspace(0, 1, n) ** 2.2)
    y = layers(
        n,
        (chart, -4),
        (sweep(noise(n, r), f, 3) * grow, 0),
        (glide(f) * grow, -8),
        (drive(glide(curve(n, (0, 62), (end, 118))), 1.8) * grow, -5),
    )
    hush = curve(n, (0, 1), (end - .075, 1), (end - .055, .22), (end, .15))
    return fade(norm(y * hush) * .8, .004)


def nova(r):
    n = secs(3.0)
    bells = np.zeros(n)
    for f, g in zip(STARS, (1, .9, .8, .7, .7, .6)):
        bells += g * struck(n, body(BELL, f, .75), r, .0015, .002)
    # The echo, 22 ticks later: the chord answers from above and sparks of star fall. No low end and no hard edge,
    # so it is never a second hit.
    e = n - secs(.37)
    answer = sum(soft(e, f * 2, .55, r, .09) for f in STARS[1:5])
    for _ in range(70):
        f = r.choice(STARS) * r.choice([8, 12, 16])
        m = secs(.16)
        put(answer, np.sin(2 * np.pi * min(f, 11000) * t_of(m)) * decay(m, .035, .004), 1.3 * r.random() ** 1.3, r.uniform(.1, .5))
    echo = np.zeros(n)
    put(echo, answer, .37)
    y = layers(
        n,
        (bang(n, r, 62, .16), 0),
        (drive(tone(n, 130, 34, .10) * decay(n, .36), 2.6), 0),
        (crush(n, r, .16, 300, 6000, 6000), -2),
        (bells, -4),
        (bp(noise(n, r), 1700, .5) * curve(n, (0, 1), (.08, .7), (.5, .16), (1.4, 0), (3, 0)), -8),
        (echo, -11),
    )
    return fade(norm(drive(norm(y), 1.8)), .9)


def starbolt(r):
    n = secs(.22)
    f = r.choice([1480.0, 1661.2])
    return fade(norm(struck(n, body(BELL, f, .05), r, .0006) + .3 * sweep(noise(n, r), curve(n, (0, 6000), (.2, 2500)), 3) * decay(n, .05)), .04)


def star_hit(r):
    n = secs(.24)
    return fade(norm(struck(n, body(BELL, r.uniform(960, 1040), .05), r, .0004) + .7 * drive(tone(n, 380, 190, .01) * decay(n, .025), 2)), .05)


# --- Bodies and signals that belong to no champion.
def hurt(r):
    """What the player's own body answers: short, dry and low, without any attacker in it."""
    n = secs(.2)
    p = r.uniform(.92, 1.08)
    y = layers(n, (drive(tone(n, 210 * p, 104 * p, .015) * decay(n, .035, .001), 2.6), 0), (bp(noise(n, r), 620 * p, .7) * decay(n, .022, .001), 0), (bp(noise(n, r), 1900 * p, .8) * decay(n, .014, .0005), -1))
    return fade(norm(y), .05)


def landed(r):
    """You hit somebody you see: one small high knock, 5 ticks after the blow, where the blow leaves room for it."""
    late = secs(5 / 60)
    n = secs(.14)
    p = r.uniform(.98, 1.02)
    y = layers(n, (tone(n, 2900 * p, 2637 * p, .004) * decay(n, .024, .0004), 0), (tone(n, 1400 * p, 1318 * p, .004) * decay(n, .016, .0004), -4))
    return np.concatenate([np.zeros(late), fade(norm(y), .03)])


def stunned(r):
    """Two beating tones that sway: the player's own stun."""
    n = secs(.8)
    t = t_of(n)
    sway = 1 + .02 * np.sin(2 * np.pi * 5.5 * t)
    y = glide(1244.5 * sway) + .8 * glide(1318.5 * sway) + .5 * glide(622.3 * sway)
    return fade(norm(y * curve(n, (0, 0), (.01, 1), (.25, .5), (.8, 0))), .1)


def heal_pulse(r):
    n = secs(.3)
    return fade(norm(soft(n, 880.0, .08, r, .02)), .1)


def today(kind, hz, tau):
    """A cue of the game as it is now (packages/client/src/audio.ts): one oscillator and one decay."""
    n = secs(tau * 8)
    ph = (hz * t_of(n)) % 1
    y = np.zeros(n)
    for k in range(1, int(SR * .45 / hz) + 1):  # band-limited, as Web Audio's oscillators are
        if kind == 'sine' and k > 1:
            break
        if kind == 'sawtooth':
            y += 2 / np.pi * (-1) ** (k + 1) * np.sin(2 * np.pi * k * hz * t_of(n)) / k
        elif kind == 'triangle' and k % 2:
            y += 8 / np.pi ** 2 * (-1) ** ((k - 1) // 2) * np.sin(2 * np.pi * k * hz * t_of(n)) / k ** 2
        elif kind == 'sine':
            y += np.sin(2 * np.pi * ph)
    return y * np.exp(-t_of(n) / tau)


# --- The court: short, light and open. Early walls, then a tail that loses its highs first.
def court(r, length=.9, late=.55):
    n = secs(length)
    out = []
    for side in (0, 1):
        h = np.zeros(n)
        for at, g in ((.013, .5), (.021, .38), (.034, .30), (.049, .22), (.067, .16)):
            h[secs(at * (1 + .13 * side) + r.uniform(0, .002))] += g * r.choice([-1, 1])
        x = noise(n, r)
        for lo, hi, tau in ((180, 700, 1), (700, 2600, .72), (2600, 9000, .36)):
            h += late * .055 * hp(lp(x, hi), lo) * np.exp(-t_of(n) / (length * .16 * tau * 1.6)) * np.minimum(1, t_of(n) / .03)
        out.append(hp(h, 160))
    return np.stack(out)


# --- Measuring. BS.1770 loudness and true peak.
def k_weight(x):
    # The two K-weighting filters of ITU-R BS.1770, at 48 kHz.
    def run(b, a, x):
        h = np.zeros(4096)
        x1 = x2 = y1 = y2 = 0.0
        for i in range(4096):
            v = 1.0 if i == 0 else 0.0
            y = b[0] * v + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2
            h[i] = y
            x2, x1, y2, y1 = x1, v, y1, y
        return conv(x, h)
    if 'k1' not in _ir:
        _ir['k1'] = run((1.53512485958697, -2.69169618940638, 1.19839281085285), (-1.69065929318241, 0.73248077421585), np.eye(1, 4096)[0])
        _ir['k2'] = run((1.0, -2.0, 1.0), (-1.99004745483398, 0.99007225036621), np.eye(1, 4096)[0])
    return conv(conv(x, _ir['k1']), _ir['k2'])


def loudness(st, window=.4, hop=.05):
    """Loudest momentary loudness (LUFS over 400 ms) and the gated integrated one. `st` is (2, n)."""
    st = np.atleast_2d(st)
    w, h = secs(window), secs(hop)
    p = sum(np.concatenate([np.zeros(1), np.cumsum(k_weight(np.pad(c, (0, w))) ** 2)]) for c in st)
    starts = np.arange(0, len(p) - w - 1, h)
    e = (p[starts + w] - p[starts]) / w
    lufs = -0.691 + 10 * np.log10(e + 1e-12)
    gated = e[lufs > -70]
    rel = -0.691 + 10 * np.log10(gated.mean() + 1e-12) - 10
    return float(lufs.max()), float(-0.691 + 10 * np.log10(gated[(-0.691 + 10 * np.log10(gated)) > rel].mean() + 1e-12))


def true_peak(st):
    peak = 0.0
    for c in np.atleast_2d(st):
        m = len(c)
        up = np.fft.irfft(np.concatenate([np.fft.rfft(c), np.zeros(m * 2 - m // 2)]), m * 4) * 4
        peak = max(peak, float(np.max(np.abs(up))))
    return 20 * np.log10(peak + 1e-12)

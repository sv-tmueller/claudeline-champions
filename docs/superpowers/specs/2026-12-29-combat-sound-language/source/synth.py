"""The tools of the combat sound samples (#516): filters, the echo of the stone court, the three public cues of the
game, and loudness. Needs numpy only. One tick is 800 samples.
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


def curve(n, *points):
    """Straight lines through (time in s, value)."""
    return np.interp(t_of(n), [p[0] for p in points], [p[1] for p in points])


def norm(y, peak=1.0):
    return y * peak / (np.max(np.abs(y)) + 1e-9)


def fade(y, s=0.01):
    m = min(len(y), secs(s))
    y = y.copy()
    y[-m:] *= np.linspace(1, 0, m) ** 2
    return y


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

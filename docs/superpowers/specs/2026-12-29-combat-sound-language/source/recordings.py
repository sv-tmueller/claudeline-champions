"""The recordings behind the samples, by the names that foley.py uses.

recordings.tsv lists each one: the file, the page it came from, its licence and its checksum. All are CC0. The files are
not in this repo. To make the samples again, put them into one folder and give it to mix.py as the second argument. They
are converted to 48 kHz with `afconvert`, a tool of macOS. A file that is not the listed one is refused.
"""
import hashlib
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

LIST = {row[0]: row[1:] for row in (line.split('\t') for line in (Path(__file__).parent / 'recordings.tsv').read_text().splitlines()[1:])}
_loaded = {}


def load(name):
    """One recording as mono samples at 48 kHz."""
    if name not in _loaded:
        file, _page, _licence, checksum = LIST[name]
        path = Path(sys.argv[2]) / file
        if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
            raise SystemExit(f'{path} is not the file in recordings.tsv')
        with tempfile.TemporaryDirectory() as folder:
            wav = Path(folder) / 'x.wav'
            subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEF32@48000', str(path), str(wav)], check=True)
            _loaded[name] = _samples(wav.read_bytes()).mean(0)
    return _loaded[name]


def _samples(data):
    at, channels = 12, 1
    while at <= len(data) - 8:
        kind, length = data[at:at + 4], int.from_bytes(data[at + 4:at + 8], 'little')
        if kind == b'fmt ':
            channels = int.from_bytes(data[at + 10:at + 12], 'little')
        if kind == b'data':
            body = data[at + 8:at + 8 + length]
            return np.frombuffer(body[:len(body) // (4 * channels) * (4 * channels)], '<f4').reshape(-1, channels).T.astype(float)
        at += 8 + length + (length & 1)
    raise SystemExit('no samples in the file')

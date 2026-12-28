import glob, itertools, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = np.dtype(
    [(k, "f4") for k in ("spread", "runover", "hold", "cross")]
    + [(k, "i4") for k in ("passive", "crossed", "most")]
)
BUILD = [
    "2019-01-30",
    "2019-07-30",
    "2019-08-30",
    "2019-10-18",
    "2019-10-30",
    "2019-12-30",
    "2021-07-13",
    "2021-08-13",
    "2025-12-08",
    "2025-12-09",
]
GRID = [
    r
    for r in itertools.product(
        (0, 0.1, 0.2, 0.3, 0.4), (99, 1, 0.5, 0.25), (0, 0.02, 0.05, 0.1), (0, 0.05, 0.1), (1, 5, 20)
    )
]
FEE = 0.30  # cents a share to cross the gap


def run(days, rules, tag, jobs=3):
    """one row of OUT per rule for every stock-day that qualifies"""
    d = f"{ROOT}/data/big/maker/{tag}"
    os.makedirs(d, exist_ok=True)
    text = "\n".join(" ".join(map(str, r)) for r in rules) + "\n"
    files = [f for day in days for f in sorted(glob.glob(f"{ROOT}/raw/{day}/*.bin.gz")) if "QQQ" not in f]

    def one(f):
        day, s = f.split("/")[-2], os.path.basename(f)[:-7]
        o = f"{d}/{day}_{s}"
        if os.path.exists(o):
            os.remove(o)
        subprocess.run(["nice", f"{ROOT}/engine/maker", f, o], input=text, text=True, check=True)
        return (day, s, np.fromfile(o, OUT)) if os.path.exists(o) else None

    with ThreadPoolExecutor(jobs) as ex:
        return [r for r in ex.map(one, files) if r]


def net(o, rebate):
    """cents earned in the day after everything"""
    return o["spread"] + o["runover"] + o["hold"] + o["cross"] + rebate * o["passive"] - FEE * o["crossed"]


def ci(x, n=None):
    """mean of x (or sum x / sum n) with a 95% range from resampling stock-days"""
    x = np.asarray(x, float)
    n = np.ones(len(x)) if n is None else np.asarray(n, float)
    b = np.random.default_rng(1).integers(0, len(x), (10000, len(x)))
    z = x[b].sum(1) / np.maximum(n[b].sum(1), 1e-9)
    return [float(v) for v in (x.sum() / max(n.sum(), 1e-9), *np.percentile(z, [2.5, 97.5]))]

"""First look: how much more often each stock moves, the same way or the other way, in the time after another stock moved."""

import numpy as np, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DT = np.dtype([("t", "u8"), ("s", "i2"), ("d", "i1"), ("_", "u1"), ("bp", "f4")])
SY = sorted(
    "INTC MU AMD CSCO CMCSA F BAC T PFE C WFC KO VZ HPQ ORCL FCX UBER SNAP AAL KHC CSX GE WBD SOFI PLTR NVDA AAPL QQQ".split()
)
E = np.array([0, 1e3, 3e3, 1e4, 3e4, 1e5, 3e5, 1e6, 3e6, 1e7, 1e8, 1e9, 1e10])
load = lambda d: np.fromfile(f"{ROOT}/data/big/moves/{d}.bin", DT)


def counts(ta, tb):
    """how many b fall in each lag bin after each a, summed"""
    c = np.array([np.searchsorted(tb, ta + np.uint64(int(e)), "right").sum() for e in E], float)
    return np.diff(c)


if __name__ == "__main__":
    M = load(sys.argv[1])
    src = SY.index(sys.argv[2])
    T = M["t"].max() - M["t"].min()
    A = M[M["s"] == src]
    print("lag edges us", (E / 1e3).tolist(), "moves", len(A))
    for k, n in enumerate(SY):
        B = M[M["s"] == k]
        if len(B) < 50:
            continue
        same = sum(counts(A["t"][A["d"] == d], B["t"][B["d"] == d]) for d in (1, -1))
        opp = sum(counts(A["t"][A["d"] == d], B["t"][B["d"] == -d]) for d in (1, -1))
        base = len(A) * len(B) / 2 / T * np.diff(E)
        print(
            f"{n:6s}{len(B):6d}",
            "same x",
            " ".join(f"{x:7.0f}" for x in same / base),
            "| opp x",
            " ".join(f"{x:5.0f}" for x in opp / base),
            "| extra per move",
            round(float((same - base)[:9].sum() / len(A)), 3),
        )

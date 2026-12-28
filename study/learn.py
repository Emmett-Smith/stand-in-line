"""Longstaff-Schwartz on a place in line: repeat { regress what staying earned on the state; leave wherever the forecast is below zero }.
usage: learn.py DAYS [trees depth rate leaf train_horizon rounds]"""

import sys, time
from common import *

rng = np.random.default_rng(7)
PAT = (-0.04, -0.02, 0, 0.02, 0.04, 0.07, 0.1, 0.15, 0.2, 0.3)


class Day:
    def __init__(s, d, k=0):
        s.d = d
        s.O, s.X, s.T, s.S = load(d)
        s.leave = np.zeros(len(s.T), bool)
        if k:
            f, n = s.O["first"].astype(int), s.O["n"].astype(int)
            p = np.repeat(np.minimum(1, k / n), n)
            keep = rng.random(len(s.T)) < p
            keep[f] = True
            s.rows = np.flatnonzero(keep)

    def run(s, leave=None, **kw):
        return outcome(s.O, s.T, s.leave if leave is None else leave, **kw)


def fpredict(X, m):
    return np.concatenate([predict(X[i : i + 2_000_000], m) for i in range(0, len(X), 2_000_000)])


def ci(D, vals, place=None):
    """Average over orders (at one place, or all), with a 95% range from resampling whole stock-days."""
    s, n = [], []
    for d, v in zip(D, vals):
        m = np.ones(len(d.O), bool) if place is None else d.O["place"] == place
        u, i = np.unique(d.S[m], return_inverse=True)
        s += list(np.bincount(i, v[m]))
        n += list(np.bincount(i))
    s, n = np.array(s), np.array(n)
    b = np.random.default_rng(1).integers(0, len(s), (10000, len(s)))
    z = s[b].sum(1) / n[b].sum(1)
    return s.sum() / n.sum(), np.percentile(z, 2.5), np.percentile(z, 97.5), int((s > 0).sum()), len(s)


def simple(D, a, f):
    """The traders' rule: leave when your side gets thin against the other side (a), or while too far back in the line (f)."""
    return [d.run((d.X[:, 4] < a) | (d.X[:, 1] > f))[1] for d in D]


GRID = [(a, f) for a in (0, 0.1, 0.2, 0.3, 0.4, 0.5) for f in (0.02, 0.05, 0.1, 0.2, 0.4, 1.1)]


def fit(A, m, B=(), rounds=2, horizon="pay10", verbose=True, **kw):
    X = np.concatenate([d.X[d.rows] for d in A]).astype("f4")
    f = lambda D: " ".join(f"{x:+.4f}" for x in ci(D, [d.run()[1] for d in D])[:3])
    for d in list(A) + list(B):
        d.leave[:] = False
    for r in range(rounds):
        t = time.time()
        train(X, np.concatenate([d.run(h=horizon)[0][d.rows] for d in A]), m, **kw)
        for d in list(A) + list(B):
            d.v = fpredict(d.X, m)
        # stay until the forecast falls below -patience; pick the patience that earned most on the building days
        tab = {c: ci(A, [d.run(d.v < -c)[1] for d in A])[0] for c in PAT}
        best = max(tab, key=tab.get)
        for d in list(A) + list(B):
            d.leave = d.v < -best
        if verbose:
            print(
                f"  round {r+1} patience {best} build {f(A)} check {f(B) if B else ''} {time.time()-t:.0f}s",
                flush=True,
            )
    return best


if __name__ == "__main__":  # leave one building day out at a time
    v = sys.argv[2:] + ["100", "4", "0.06", "5000", "pay10", "2"][len(sys.argv) - 2 :]
    ds = sys.argv[1].split(",")
    D = [Day(d, 25) for d in ds]
    got, sim, stay, front = [], [], [], []
    print(v)
    grid = {g: simple(D, *g) for g in GRID}
    for i, d in enumerate(D):
        A = D[:i] + D[i + 1 :]
        idx = [k for k in range(len(D)) if k != i]
        fit(
            A,
            f"{ROOT}/data/try{i}.model",
            [d],
            trees=int(v[0]),
            depth=int(v[1]),
            rate=float(v[2]),
            leaf=int(v[3]),
            horizon=v[4],
            rounds=int(v[5]),
        )
        got.append(d.run()[1])
        g = max(GRID, key=lambda g: ci(A, [grid[g][k] for k in idx])[0])
        sim.append(grid[g][i])
        stay.append(d.run(np.zeros(len(d.T), bool))[1])
        print(
            f"{d.d} model {ci([d],[got[-1]])[0]:+.4f} simple rule {g} {ci([d],[sim[-1]])[0]:+.4f} stay {ci([d],[stay[-1]])[0]:+.4f}",
            flush=True,
        )
    for n, x in (
        ("model", got),
        ("simple", sim),
        ("stay", stay),
        ("model - simple", [a - b for a, b in zip(got, sim)]),
    ):
        print(
            f"{n:15s}",
            *[f"place {p}: {'%+.4f [%+.4f %+.4f] %d/%d' % ci(D, x, p)} |" for p in (None, 0, 2, 4)],
        )

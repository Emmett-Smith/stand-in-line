"""Checks on building days: simple rules, a placebo with scrambled clocks, and made-up data with a known answer."""

import sys
from common import *

T = f"/tmp/pb-0967/"
m = T + "chk.m"
what = sys.argv[1]
if what == "rules":
    for a, b in [("2025-12-08", "2025-12-09"), ("2021-07-13", "2021-08-13"), ("2019-10-18", "2019-10-30")]:
        for late in (0, 1e6, 1e8):
            fit(m, [a], "all", late)
            R, e = score(m, b)
            r = rules(load(b), late)
            print(
                b,
                "late ms",
                late / 1e6,
                "model %.3f" % hit(R["gd"], R["d"]).mean(),
                {k: round(hit(g, R["d"]).mean(), 3) for k, g in r.items()},
                flush=True,
            )
if what == "placebo":
    for d in ("2025-12-08", "2025-12-09"):
        M = load(d).copy()
        a, b = 34500 * 10**9, 57300 * 10**9
        t = M["t"].astype("i8") + M["s"].astype("i8") * 791 * 10**9
        M["t"] = a + (t - a) % (b - a)
        M = M[np.argsort(M["t"], kind="stable")]
        M.tofile(T + d + ".scr")
    for mode in ("own", "all"):
        fit(m, [T + "2025-12-08.scr"], mode)
        R, e = score(m, T + "2025-12-09.scr")
        print(
            "scrambled",
            mode,
            "bits %.3f" % bits(R, e),
            "way %.3f" % hit(R["gd"], R["d"]).mean(),
            "credit",
            R["credit"].mean(0).round(3),
        )
if what == "known":
    # simulate a day from a fitted model by its branching form, refit, compare
    fit(m, ["2025-12-08"])
    A, mu = read(m)
    rng = np.random.default_rng(5)
    W = np.diff(EDGE) / 1e9
    ev = []
    for s in range(S):
        for d in (-1, 1):
            for j in range(BASE):
                n = rng.poisson(mu[s, j] * 600)
                ev.append(np.c_[34500e9 + (j + rng.random(n)) * 600e9, np.full(n, s), np.full(n, d)])
    g = np.concatenate(ev)
    allv = [g]
    push = A * W
    cum = push.transpose(1, 0, 2, 3).reshape(S, -1)
    tot = cum.sum(1)
    p = [np.cumsum(c) / max(c.sum(), 1e-12) for c in cum]
    while len(g):
        n = rng.poisson(tot[g[:, 1].astype(int)])
        par = np.repeat(np.arange(len(g)), n)
        P = g[par]
        kid = np.zeros((len(par), 3))
        s = P[:, 1].astype(int)
        for a in range(S):
            k = np.flatnonzero(s == a)
            if not len(k):
                continue
            z = np.minimum(np.searchsorted(p[a], rng.random(len(k))), len(p[a]) - 1)
            b, o, lag = np.unravel_index(z, (S, 2, K))
            kid[k, 0] = P[k, 0] + EDGE[lag] + rng.random(len(k)) * np.diff(EDGE)[lag] + 1
            kid[k, 1] = b
            kid[k, 2] = np.where(o == 0, P[k, 2], -P[k, 2])
        g = kid[kid[:, 0] < 57300e9]
        allv.append(g)
    X = np.concatenate(allv)
    X = X[np.argsort(X[:, 0])]
    Z = np.zeros(len(X), MOVE)
    Z["t"] = X[:, 0]
    Z["s"] = X[:, 1]
    Z["d"] = X[:, 2]
    Z.tofile(T + "sim.bin")
    base = sum(map(len, allv[:1])) / len(X)
    fit(m, [T + "sim.bin"])
    B, _ = read(m)
    R, e = score(m, T + "sim.bin")
    off = ~np.eye(S, dtype=bool)
    print(
        "simulated",
        len(X),
        "real",
        len(load("2025-12-08")),
        "true base share %.3f" % base,
        "recovered %.3f" % R["credit"][:, 0].mean(),
    )
    for name, f in (
        ("own, same way", lambda q: (q * W).sum(-1)[~off][:, 0]),
        ("own, other way", lambda q: (q * W).sum(-1)[~off][:, 1]),
        ("others, same way", lambda q: (q * W)[..., :7].sum(-1)[off][:, 0]),
        ("others, other way", lambda q: (q * W)[..., :7].sum(-1)[off][:, 1]),
    ):
        a, b = f(A), f(B)
        print(
            f"{name:18s} total true {a.sum():.2f} found {b.sum():.2f} pair correlation {np.corrcoef(a, b)[0,1]:.3f}"
        )
if what == "pairs":
    W = np.diff(EDGE) / 1e9
    f = lambda d: (fit(m, d), (read(m)[0] * W)[..., :7].sum(-1)[..., 0])[1]
    Q = {
        k: f(v)
        for k, v in {
            "2019a": ["2019-01-30", "2019-07-30", "2019-08-30"],
            "2019b": ["2019-10-18", "2019-10-30", "2019-12-30"],
            "2021": ["2021-07-13", "2021-08-13"],
            "1208": ["2025-12-08"],
            "1209": ["2025-12-09"],
        }.items()
    }
    off = ~np.eye(S, dtype=bool)
    from itertools import combinations

    rk = lambda x: np.argsort(np.argsort(x)).astype(float)
    for a, b in combinations(Q, 2):
        ok = off & (Q[a] > 0) & (Q[b] > 0)
        print(
            a,
            b,
            ok.sum(),
            "corr of log %.3f" % np.corrcoef(np.log(Q[a][ok] + 1e-4), np.log(Q[b][ok] + 1e-4))[0, 1],
            "rank %.3f" % np.corrcoef(rk(Q[a][ok]), rk(Q[b][ok]))[0, 1],
        )

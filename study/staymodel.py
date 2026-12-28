"""The number on the ticket: what a place is worth if you stay. Trained on building days, exported for the page, checked on days it never saw.
usage: staymodel.py fit | check DAYS"""

import sys
from learn import *

M = f"{ROOT}/data/stay.model"
if sys.argv[1] == "fit":
    A = [Day(d, 25) for d in BUILD if os.path.isdir(f"{ROOT}/data/big/{d}")]
    X = np.concatenate([d.X[d.rows] for d in A]).astype("f4")
    train(
        X,
        np.concatenate([d.run(np.zeros(len(d.T), bool))[0][d.rows] for d in A]),
        M,
        trees=100,
        depth=4,
        rate=0.06,
        leaf=5000,
    )
    print(len(X), "rows", [d.d for d in A])
    L = open(M).read().split("\n")
    nf, k, b = L[0].split()
    i = 1
    T = []
    for _ in range(int(k)):
        n = int(L[i])
        N = [L[i + 1 + j].split() for j in range(n)]
        i += n + 1
        t = []
        for f, c, l, r, v in N:
            t += (
                [-1, round(float(v), 5), 0, 0]
                if f == "-1"
                else [int(f), float(f"{float(c):.4g}"), int(l) * 4, int(r) * 4]
            )
        T.append(t)
    open(f"{ROOT}/web/model.js", "w").write(
        "window.MODEL="
        + json.dumps(dict(base=float(b), patience=0.04, trees=T), separators=(",", ":"))
        + ";\n"
    )
else:
    p, y, g = [], [], []
    for d in sys.argv[2].split(","):
        D = Day(d)
        s = np.random.default_rng(0).choice(len(D.T), min(len(D.T), 1_000_000), replace=False)
        s.sort()
        own = np.repeat(np.arange(len(D.O)), D.O["n"].astype(int))[s]
        p.append(predict(np.asarray(D.X[s]), M))
        y.append(D.run(np.zeros(len(D.T), bool))[0][s])
        g.append(np.char.add(d + " ", D.S)[own])
    p, y, g = map(np.concatenate, (p, y, g))
    q = np.quantile(p, np.arange(1, 10) / 10)
    b = np.digitize(p, q)
    u, gi = np.unique(g, return_inverse=True)
    out = []
    for k in range(10):
        m = b == k
        s, n = np.bincount(gi[m], y[m], len(u)), np.bincount(gi[m], minlength=len(u))
        z = np.random.default_rng(1).integers(0, len(u), (4000, len(u)))
        r = s[z].sum(1) / np.maximum(1, n[z].sum(1))
        out.append([round(float(v), 4) for v in (p[m].mean(), y[m].mean(), *np.percentile(r, [2.5, 97.5]))])
        print(out[-1])
    s = np.corrcoef(p, y)[0, 1]
    print("correlation", s)
    json.dump(
        dict(days=sys.argv[2].split(","), deciles=out, corr=round(float(s), 4)),
        open(f"{ROOT}/data/results_model.json", "w"),
    )

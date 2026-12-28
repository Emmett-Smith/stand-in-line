import numpy as np, os, subprocess, json, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SY = sorted(
    "INTC MU AMD CSCO CMCSA F BAC T PFE C WFC KO VZ HPQ ORCL FCX UBER SNAP AAL KHC CSX GE WBD SOFI PLTR NVDA AAPL QQQ".split()
)
S, K, SHARED, BASE = 28, 12, 10, 38
EDGE = np.array([0, 1e4, 3e4, 1e5, 3e5, 1e6, 3e6, 1e7, 1e8, 1e9, 1e10, 1e11, 6e11])
MOVE = np.dtype([("t", "u8"), ("s", "i2"), ("d", "i1"), ("_", "u1"), ("bp", "f4")])
ROW = np.dtype(
    [
        ("t", "u8"),
        ("s", "i2"),
        ("d", "i1"),
        ("gd", "i1"),
        ("gs", "i2"),
        ("gsd", "i1"),
        ("_", "u1"),
        ("rate", "f4"),
        ("other", "f4"),
        ("total", "f4"),
        ("credit", "f4", 4),
    ]
)
path = lambda d: d if "/" in d else f"{ROOT}/data/big/moves/{d}.bin"
load = lambda d: np.fromfile(path(d), MOVE)


def fit(model, days, mode="all", late=0, pull=500):
    subprocess.run(
        [f"{ROOT}/engine/shock", "fit", model, mode, str(late), str(pull), *map(path, days)], check=True
    )


def read(model):
    b = np.fromfile(model, "f8")
    n = S * S * 2 * K
    return b[:n].reshape(S, S, 2, K), b[n : n + S * BASE].reshape(S, BASE)


def score(model, day):
    with tempfile.NamedTemporaryFile() as f:
        r = json.loads(
            subprocess.run(
                [f"{ROOT}/engine/shock", "score", model, path(day), f.name],
                check=True,
                capture_output=True,
                text=True,
            ).stdout
        )
        return np.fromfile(f.name, ROW), r["expected"]


bits = lambda R, e: (np.log(R["rate"]).sum() - e) / np.log(2) / len(R)


def rules(M, late=0):
    """Simple guesses for which way a move goes, told who moves and what happened at least `late` ns earlier. 0 = no guess."""
    t = M["t"].astype("i8")
    d = M["d"].astype("i8")
    out = {}
    n = len(M)
    i = np.searchsorted(t, t - int(late), "left") - 1  # last move strictly before now - late
    if late:
        i = np.searchsorted(t, t - int(late), "right") - 1
    any_ = np.where(i >= 0, d[np.maximum(i, 0)], 0)
    out["same way as the last move of any stock"] = any_
    own = np.zeros(n, int)
    q = np.zeros(n, int)
    tq = t[M["s"] == 20]
    dq = d[M["s"] == 20]
    for s in range(S):
        k = np.flatnonzero(M["s"] == s)
        if not len(k):
            continue
        j = np.searchsorted(t[k], t[k] - int(late), "right" if late else "left") - 1
        own[k] = np.where(j >= 0, d[k][np.maximum(j, 0)], 0)
    j = np.searchsorted(tq, t - int(late), "right" if late else "left") - 1
    q = np.where(j >= 0, dq[np.maximum(j, 0)], 0)
    out["bounce back from its own last move"] = -own
    out["same way as QQQ last went"] = q
    # majority of all moves in the last 10 ms, 1 s
    c = np.concatenate([[0], np.cumsum(d)])
    for w, name in ((1e7, "10 ms"), (1e9, "1 s")):
        hi = np.searchsorted(t, t - int(late), "right" if late else "left")
        lo = np.searchsorted(t, t - int(late) - int(w), "left")
        out[f"majority of moves in the last {name}"] = np.sign(c[hi] - c[lo])
    return out


hit = lambda g, d: np.where(g == 0, 0.5, g == d)

GROUPS = [["NVDA", "AMD", "MU", "INTC"], ["BAC", "C", "WFC"], ["T", "VZ", "CMCSA"], ["KO", "KHC"]]


def closeness(P):
    """How much more two stocks follow each other within 10 ms than their overall activity would suggest."""
    F = P[:, :, 0, :7].sum(-1) * ~np.eye(S, dtype=bool)
    L = F / (F.sum(1, keepdims=True) @ F.sum(0, keepdims=True) / F.sum() + 1e-12)
    return np.sqrt((L + 0.05) * (L.T + 0.05)) * ~np.eye(S, dtype=bool)


def partners(P):
    """For the stocks in GROUPS: is the closest partner in the same group?"""
    L = closeness(P)
    near = {s: SY[int(np.argmax(L[SY.index(s)]))] for g in GROUPS for s in g}
    return near, sum(near[s] in g for g in GROUPS for s in g)

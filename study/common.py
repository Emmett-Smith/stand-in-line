import numpy as np, os, glob, json, subprocess, tempfile
from numba import njit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = ["2019-01-30", "2019-07-30", "2019-08-30", "2019-10-18", "2019-10-30", "2019-12-30"]
FINAL = ["2021-07-13", "2021-08-13", "2025-12-08", "2025-12-09"]
NF, REBATE, LATE = 26, 0.20, 1_000_000
NAMES = (
    "ahead_log,ahead_frac,behind_log,opp_log,imbalance,ahead_vs_usual,opp_vs_usual,next_level_log,opp_next_level_log,spread,"
    "hit_1s,hit_10s,lift_1s,lift_10s,add_1s,cancel_1s,opp_cancel_1s,ret_1s,ret_10s,ret_60s,qqq_01s,qqq_1s,qqq_10s,since_move,vol_5m,waited"
).split(",")
ODT = np.dtype(
    [
        ("moment", "i4"),
        ("side", "u1"),
        ("place", "u1"),
        ("end", "u1"),
        ("px", "i4"),
        ("t0", "u8"),
        ("t1", "u8"),
        ("pay1", "f4"),
        ("pay10", "f4"),
        ("pay60", "f4"),
        ("first", "u4"),
        ("n", "u4"),
        ("ahead0", "i4"),
        ("level0", "i4"),
    ]
)


def load(day):
    """All test orders and their states for a day, states grouped by order. Sorted once, then read from disk as needed."""
    b = f"{ROOT}/data/big/{day}"
    if not os.path.exists(b + "/S.npy"):
        O, T, S, base = [], [], [], 0
        fs = sorted(glob.glob(b + "/*.orders"))
        tot = sum(os.path.getsize(f[:-7] + ".owner") // 4 for f in fs)
        X = np.lib.format.open_memmap(b + "/X.npy", "w+", "f2", (tot, NF))
        for f in fs:
            p = f[:-7]
            o = np.fromfile(f, ODT)
            w = np.fromfile(p + ".owner", "u4")
            if not len(o):
                continue
            k = np.argsort(w, kind="stable")
            X[base : base + len(w)] = np.fromfile(p + ".states", "f2").reshape(-1, NF)[k]
            T.append(np.fromfile(p + ".times", "u8")[k])
            o["first"] = base + np.concatenate([[0], np.cumsum(o["n"])[:-1]])
            base += len(w)
            O.append(o)
            S += [os.path.basename(p)] * len(o)
        X.flush()
        np.save(b + "/O.npy", np.concatenate(O))
        np.save(b + "/T.npy", np.concatenate(T))
        np.save(b + "/S.npy", np.array(S))
        for f in fs:
            os.remove(f[:-7] + ".states")
    return (
        np.load(b + "/O.npy"),
        np.load(b + "/X.npy", mmap_mode="r"),
        np.load(b + "/T.npy"),
        np.load(b + "/S.npy"),
    )


@njit(cache=True)
def follow(first, n, filled, t1, pay, T, leave, late):
    """What each order really earned if it leaves at the first flagged state. Also, for every state, what staying put
    at that state and following the flags afterwards earned (the target of the regression)."""
    stay = np.zeros(len(T), np.float32)
    val = np.zeros(len(n), np.float32)
    hit = np.zeros(len(n), np.bool_)
    for p in range(len(n)):
        v = pay[p] if filled[p] else 0.0
        h = filled[p]
        for i in range(first[p] + n[p] - 1, first[p] - 1, -1):
            stay[i] = v
            if leave[i]:
                caught = filled[p] and t1[p] <= T[i] + late and i != first[p]
                v = pay[p] if caught else 0.0
                h = caught
        val[p] = v
        hit[p] = h
    return stay, val, hit


def outcome(O, T, leave, late=LATE, rebate=REBATE, h="pay10"):
    pay = np.nan_to_num(O[h]) + rebate
    return follow(
        O["first"].astype("i8"), O["n"].astype("i8"), O["end"] == 1, O["t1"], pay.astype("f4"), T, leave, late
    )


def train(X, y, model, trees=200, depth=6, rate=0.08, leaf=2000, val=None):
    with tempfile.TemporaryDirectory(dir=f"{ROOT}/data/big") as d:
        X.astype("f4").tofile(f"{d}/x")
        y.astype("f4").tofile(f"{d}/y")
        a = [
            f"{ROOT}/engine/gbm",
            "train",
            f"{d}/x",
            f"{d}/y",
            str(len(y)),
            str(X.shape[1]),
            model,
            str(trees),
            str(depth),
            str(rate),
            str(leaf),
        ]
        if val:
            val[0].astype("f4").tofile(f"{d}/vx")
            val[1].astype("f4").tofile(f"{d}/vy")
            a += [f"{d}/vx", f"{d}/vy", str(len(val[1]))]
        return subprocess.run(a, check=True, capture_output=True, text=True).stdout


def predict(X, model):
    with tempfile.TemporaryDirectory(dir=f"{ROOT}/data/big") as d:
        X.astype("f4").tofile(f"{d}/x")
        subprocess.run(
            [f"{ROOT}/engine/gbm", "predict", f"{d}/x", str(len(X)), str(X.shape[1]), model, f"{d}/p"],
            check=True,
        )
        return np.fromfile(f"{d}/p", "f4")

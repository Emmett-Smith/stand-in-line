"""Scores the predictions in SHOCKWAVE_RULES.md, once. usage: final.py [test days] (defaults to the sealed ones)"""

import sys
from common import *

FIT = ["2025-12-08", "2025-12-09"]
TEST = sys.argv[1].split(",") if len(sys.argv) > 1 else ["2026-05-15", "2026-05-18", "2026-06-12"]
OUT = f"{ROOT}/data/shock"
os.makedirs(OUT, exist_ok=True)
out = dict(fit=FIT, test=TEST, days={})


def ci(values, blocks):
    """mean of per-move values with a 95% range from resampling ten-minute blocks"""
    u, i = np.unique(blocks, return_inverse=True)
    s, n = np.bincount(i, values), np.bincount(i)
    b = np.random.default_rng(1).integers(0, len(u), (10000, len(u)))
    z = s[b].sum(1) / n[b].sum(1)
    return [round(float(x), 4) for x in (values.mean(), *np.percentile(z, [2.5, 97.5]))]


for late, name in ((0, "now"), (1e5, "100us"), (1e6, "1ms"), (1e7, "10ms"), (1e8, "100ms"), (1e9, "1s")):
    fit(f"{OUT}/all_{name}.m", FIT, "all", late)
fit(f"{OUT}/own.m", FIT, "own")
fit(f"{OUT}/none.m", FIT, "none")
way, base, block = {}, {}, []
for d in TEST:
    M = load(d)
    row = dict(moves=len(M))
    block.append(np.char.add(d, ((M["t"] - np.uint64(34500 * 10**9)) // np.uint64(600 * 10**9)).astype(str)))
    for m in ("none", "own", "all_now"):
        R, e = score(f"{OUT}/{m}.m", d)
        row[m] = dict(
            bits=round(float(bits(R, e)), 4),
            expected=round(e),
            who_and_way=round(float(((R["gs"] == R["s"]) & (R["gsd"] == R["d"])).mean()), 4),
            credit=[round(float(x), 4) for x in R["credit"].mean(0)],
        )
        if m == "own":
            way.setdefault("own", []).append(hit(R["gd"], R["d"]))
    for late, name in ((0, "now"), (1e5, "100us"), (1e6, "1ms"), (1e7, "10ms"), (1e8, "100ms"), (1e9, "1s")):
        R, e = score(f"{OUT}/all_{name}.m", d)
        way.setdefault(name, []).append(hit(R["gd"], R["d"]))
        for k, g in rules(M, late).items():
            base.setdefault(name, {}).setdefault(k, []).append(hit(g, R["d"]))
    row["way"] = round(float(way["now"][-1].mean()), 4)
    out["days"][d] = row
block = np.concatenate(block)
way = {k: np.concatenate(v) for k, v in way.items()}
out["own_way"] = ci(way["own"], block)
out["way"] = {}
for name in base:
    r = {k: np.concatenate(v) for k, v in base[name].items()}
    best = max(r, key=lambda k: r[k].mean())
    out["way"][name] = dict(
        model=ci(way[name], block),
        best_rule=best,
        rule=ci(r[best], block),
        gap=ci(way[name] - r[best], block),
        rules={k: round(float(v.mean()), 4) for k, v in r.items()},
    )
W = np.diff(EDGE) / 1e9
fast = lambda m: (read(m)[0] * W)[..., :7].sum(-1)[..., 0]
fit(f"{OUT}/test.m", TEST)
A, B = fast(f"{OUT}/all_now.m"), fast(f"{OUT}/test.m")
ok = ~np.eye(S, dtype=bool) & (A > 0) & (B > 0)
rank = lambda x: np.argsort(np.argsort(x)).astype(float)
out["pairs"] = dict(n=int(ok.sum()), rank=round(float(np.corrcoef(rank(A[ok]), rank(B[ok]))[0, 1]), 4))
near, same = partners(read(f"{OUT}/test.m")[0] * W)
out["partners"] = dict(near=near, same=same, of=len(near))
json.dump(out, open(f"{OUT}/final.json", "w"), indent=1)
w = out["way"]
P = {
    "1 other stocks matter": all(
        r["all_now"]["bits"] - r["own"]["bits"] >= 0.2 for r in out["days"].values()
    ),
    "2 direction": w["now"]["model"][0] >= 0.6 and w["now"]["gap"][1] > 0,
    "3 100 ms late": w["100ms"]["model"][0] >= 0.55 and w["100ms"]["gap"][1] > 0,
    "4 count": all(abs(r["all_now"]["expected"] / r["moves"] - 1) <= 0.25 for r in out["days"].values()),
    "5 pairs": out["pairs"]["rank"] >= 0.6,
    "6 industries": out["partners"]["same"] >= 9,
}
print(json.dumps(out, indent=1))
print(P)

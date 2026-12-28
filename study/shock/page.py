"""Collects what the Shockwave page shows into web/shock/results.js. Run after final.py."""

from common import *
from scipy.cluster.hierarchy import linkage, optimal_leaf_ordering, leaves_list
from scipy.spatial.distance import squareform

F = json.load(open(f"{ROOT}/data/shock/final.json"))
W = np.diff(EDGE) / 1e9
YEARS = {
    "2019": ["2019-01-30", "2019-07-30", "2019-08-30", "2019-10-18", "2019-10-30", "2019-12-30"],
    "2021": ["2021-07-13", "2021-08-13"],
    "2025": F["fit"],
    F["test"][0][:4]: F["test"],
}
speed = {}
for y, days in YEARS.items():
    m = f"{ROOT}/data/shock/year_{y}.m"
    fit(m, days)
    P = read(m)[0] * W
    n = sum(np.bincount(load(d)["s"], minlength=S) for d in days)
    # echoes in other stocks, going the same way, within a second, by how late they come
    lag = (P[:, :, 0, :9] * ~np.eye(S, dtype=bool)[..., None] * n[None, :, None]).sum((0, 1))
    speed[y] = [round(float(x), 4) for x in np.cumsum(lag) / lag.sum()]
P = read(f"{ROOT}/data/shock/test.m")[0] * W
L = closeness(P)
D = 1 / (L + 0.2)
np.fill_diagonal(D, 0)
Z = linkage(squareform(D, checks=False), "average")
order = [int(i) for i in leaves_list(optimal_leaf_ordering(Z, squareform(D, checks=False)))]
fast = P[:, :, 0, :7].sum(-1)
out = dict(
    final=F,
    speed=speed,
    order=order,
    close=[[round(float(x), 2) for x in r] for r in L],
    fast=[[round(float(x), 3) for x in r] for r in fast],
)
json.dump(speed, open(f"{ROOT}/data/shock/speed.json", "w"), indent=1)
open(f"{ROOT}/web/shock/results.js", "w").write("window.RES=" + json.dumps(out, separators=(",", ":")) + ";\n")
print([SY[i] for i in order])
print(speed)

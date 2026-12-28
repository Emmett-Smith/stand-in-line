"""Collects the results the page shows. usage: report.py build|final"""

import sys
from common import *
from places import rows, boot

which = sys.argv[1]
days = BUILD if which == "build" else FINAL
days = [d for d in days if os.path.isdir(f"{ROOT}/data/big/{d}-places")]
R = rows(days)
names = ["front", "quarter", "half", "threeq", "end", "ms01", "ms1", "us10", "ms100", "s1"]
r4 = lambda t: [round(float(x), 4) for x in t]
out = dict(
    days=days,
    stockdays=len(R),
    stocks=sorted({r[1] for r in R}),
    orders=int(sum(len(o) for *_, o in R)),
    fills=int(sum((o["end"] == 1).sum() for *_, o in R)),
)
for p, n in enumerate(names):
    a = np.concatenate([o["ahead0"][o["place"] == p] for _, _, o in R])
    e = np.concatenate([o["end"][o["place"] == p] for _, _, o in R])
    out[n] = dict(
        raw=r4(boot(R, p, 0, per="fill")),
        raw1=r4(boot(R, p, 0, "pay1", "fill")),
        raw60=r4(boot(R, p, 0, "pay60", "fill")),
        net=r4(boot(R, p, 0.2)),
        ahead=int(np.median(a)),
        filled=round(float((e == 1).mean()), 3),
        n=len(a),
    )
# same stock, same moment: front minus end
s = np.array(
    [
        ((np.nan_to_num(o["pay10"]) + 0.2) * (o["end"] == 1))[o["place"] == 0].sum()
        - ((np.nan_to_num(o["pay10"]) + 0.2) * (o["end"] == 1))[o["place"] == 4].sum()
        for *_, o in R
    ]
)
k = np.array([(o["place"] == 0).sum() for *_, o in R])
b = np.random.default_rng(3).integers(0, len(R), (10000, len(R)))
z = s[b].sum(1) / k[b].sum(1)
out["front_minus_end"] = r4((s.sum() / k.sum(), *np.percentile(z, [2.5, 97.5])))
out["by_day"] = {d: r4(boot([r for r in R if r[0] == d], 6, 0, per="fill")) for d in days}
out["by_year"] = {
    y: r4(boot([r for r in R if r[0][:4] == y], 6, 0, per="fill")) for y in sorted({d[:4] for d in days})
}
born = [
    json.loads(l)
    for d in days
    for q in sorted({r[1] for r in R if r[0] == d})
    for l in subprocess.run(
        [f"{ROOT}/engine/born", f"{ROOT}/raw/{d}/{q}.bin.gz"], capture_output=True, text=True
    ).stdout.splitlines()
]
out["born"] = [
    dict(day=x["f"].split("/")[-2], s=x["f"].split("/")[-1][:-7], n=x["n"], sh=x["sh"]) for x in born
]
json.dump(out, open(f"{ROOT}/data/results_{which}.json", "w"), indent=0)
allr = {
    w: json.load(open(f"{ROOT}/data/results_{w}.json"))
    for w in ("build", "final")
    if os.path.exists(f"{ROOT}/data/results_{w}.json")
}
for w in ("model", "leave", "late"):
    if os.path.exists(f"{ROOT}/data/results_{w}.json"):
        allr[w] = json.load(open(f"{ROOT}/data/results_{w}.json"))
open(f"{ROOT}/web/results.js", "w").write("const RESULTS=" + json.dumps(allr, separators=(",", ":")) + ";\n")
print(json.dumps({k: v for k, v in out.items() if k != "born"}, indent=0)[:3000])

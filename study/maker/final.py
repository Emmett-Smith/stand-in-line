"""Predictions 8 to 10 in RULES.md, scored once on the 2026 days. usage: final.py [days]"""

from common import *

DAYS = sys.argv[1].split(",") if len(sys.argv) > 1 else ["2026-05-15", "2026-05-18", "2026-06-12"]
RULES = [(0, 99, 0, 0, 5), (0.3, 0.5, 0, 0, 20)]
R = run(DAYS, RULES, "final")
O = np.array([r[2] for r in R])
out = dict(days=DAYS, stockdays=[r[:2] for r in R])
for k, name in enumerate(("always", "tuned")):
    o = O[:, k]
    n = o["passive"]
    out[name] = dict(
        shares=int(n.sum()),
        parts={p: ci(o[p], n) for p in ("spread", "runover", "hold", "cross")},
        crossed=int(o["crossed"].sum()),
    )
    for reb in (0.2, 0.3):
        out[name][f"per_share_{reb}"] = ci(net(o, reb), n)
        out[name][f"dollars_{reb}"] = ci(net(o, reb) / 100)
if DAYS[0] >= "2026":
    json.dump(out, open(f"{ROOT}/data/results_maker.json", "w"), indent=1)
print(json.dumps(out, indent=1))
a, t = out["always"], out["tuned"]
print(
    {
        "8 about nothing": -0.15 <= a["per_share_0.3"][0] <= 0.05,
        "9 loses at 0.20": a["per_share_0.2"][2] < 0,
        "10 tuning does not rescue it": not t["dollars_0.3"][1] > 0,
    }
)

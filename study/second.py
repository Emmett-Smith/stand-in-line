"""The second round in RULES.md: predictions 5 to 7 on the 2026 days, scored once. Nothing is fitted here.
Run engine/probe.sh for each day first (see engine/second.sh)."""

from learn import *
from places import rows, boot

DAYS = sys.argv[1].split(",") if len(sys.argv) > 1 else ["2026-05-15", "2026-05-18", "2026-06-12"]
r4 = lambda t: [round(float(x), 4) for x in t]
R = rows(DAYS)
out = dict(days=DAYS, stockdays=len(R), stocks={d: sorted(r[1] for r in R if r[0] == d) for d in DAYS})
out["new_line_1ms"] = r4(boot(R, 6, 0, per="fill"))
out["new_line_by_day"] = {
    d: r4(boot([r for r in R if r[0] == d], 6, 0, per="fill")) for d in DAYS if any(r[0] == d for r in R)
}
out["front_net"] = r4(boot(R, 0, REBATE))
out["front_raw"] = r4(boot(R, 0, 0, per="fill"))
out["end_raw"] = r4(boot(R, 4, 0, per="fill"))
pay = lambda o, p: ((np.nan_to_num(o["pay10"]) + REBATE) * (o["end"] == 1))[o["place"] == p]
s = np.array([pay(o, 0).sum() - pay(o, 4).sum() for *_, o in R])
k = np.array([(o["place"] == 0).sum() for *_, o in R])
b = np.random.default_rng(3).integers(0, len(R), (10000, len(R)))
z = s[b].sum(1) / k[b].sum(1)
out["front_minus_end"] = r4((s.sum() / k.sum(), *np.percentile(z, [2.5, 97.5])))
out["front_won"] = int((s > 0).sum())
L = json.load(open(f"{ROOT}/data/results_leave.json"))
D = [Day(d) for d in DAYS if glob.glob(f"{ROOT}/data/big/{d}/*.orders")]
model = []
for d in D:
    d.leave = fpredict(d.X, f"{ROOT}/data/leave.model") < -L["patience"]
    model.append(d.run()[1])
rule = simple(D, *L["rule"])
gap = [a - c for a, c in zip(model, rule)]
stay = [d.run(np.zeros(len(d.T), bool))[1] for d in D]
for n, v in (("model", model), ("simple", rule), ("stay", stay), ("gap", gap)):
    out[n] = {str(p): r4(ci(D, v, p)[:3]) for p in (None, 0, 2, 4)}
json.dump(out, open(f"{ROOT}/data/results_second.json", "w"), indent=1)
print(json.dumps(out, indent=1))
c = [-x for x in out["new_line_1ms"]]
print(
    {
        "5 cost above 0.305, whole interval": min(c[1:]) > 0.305,
        "6 front beats end": out["front_minus_end"][1] > 0,
        "7 model beats simple rule": out["gap"]["None"][1] > 0,
    }
)

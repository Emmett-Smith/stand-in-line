"""The extra views RULES.md promised for the leaving model: how late you react, what the shares are priced at, and the rebate.
Nothing is fitted here. It reuses the model, patience and simple rule that final.py chose on the building days.
"""

from learn import *

R = json.load(open(f"{ROOT}/data/results_leave.json"))
B = [Day(d) for d in FINAL]
thin, far = R["rule"]
rows = []
for d in B:
    d.leave = fpredict(d.X, f"{ROOT}/data/leave.model") < -R["patience"]
    d.simple = (d.X[:, 4] < thin) | (d.X[:, 1] > far)


def score(name, **kw):
    model = [d.run(**kw)[1] for d in B]
    simple = [d.run(d.simple, **kw)[1] for d in B]
    stay = [d.run(np.zeros(len(d.T), bool), **kw)[1] for d in B]
    r = lambda v, p: [round(float(x), 4) for x in ci(B, v, p)[:3]]
    row = dict(name=name)
    for p, n in ((None, "all"), (0, "front")):
        row[n] = dict(
            model=r(model, p),
            simple=r(simple, p),
            stay=r(stay, p),
            gap=r([a - b for a, b in zip(model, simple)], p),
        )
    rows.append(row)
    print(
        name,
        {n: {k: v[0] if k != "gap" else v for k, v in row[n].items()} for n in ("all", "front")},
        flush=True,
    )


for ms in (0, 1, 10, 100):
    score(f"late {ms} ms", late=int(ms * 1e6))
for h in ("pay1", "pay60"):
    score(f"priced at {h[3:]} s", h=h)
for reb in (0.0, 0.3):
    score(f"rebate {reb:.2f}", rebate=reb)
filled = lambda leave: sum(d.run(leave(d))[2][d.O["place"] == 0].sum() for d in B) / sum(
    (d.O["place"] == 0).sum() for d in B
)
out = dict(
    rows=rows,
    front_filled=dict(
        model=round(float(filled(lambda d: d.leave)), 3),
        simple=round(float(filled(lambda d: d.simple)), 3),
        stay=round(float(filled(lambda d: np.zeros(len(d.T), bool))), 3),
    ),
    orders=int(sum(len(d.O) for d in B)),
)
json.dump(out, open(f"{ROOT}/data/results_late.json", "w"), indent=1)
print(out["front_filled"], out["orders"])
# When does it walk away: straight at the start (it never really joins) or later?
first = lambda d: d.O["first"].astype(int)
front = [d.O["place"] == 0 for d in B]
at_start = sum(d.leave[first(d)][m].sum() for d, m in zip(B, front)) / sum(m.sum() for m in front)
ever = sum(
    np.add.reduceat(d.leave.astype(int), first(d))[m].astype(bool).sum() for d, m in zip(B, front)
) / sum(m.sum() for m in front)
only_start = [d.run(np.isin(np.arange(len(d.T)), first(d)) & d.leave)[1] for d in B]
out["front_leaves"] = dict(
    at_start=round(float(at_start), 3),
    ever=round(float(ever), 3),
    value_if_it_only_chose_whether_to_join=[round(float(x), 4) for x in ci(B, only_start, 0)[:3]],
)
json.dump(out, open(f"{ROOT}/data/results_late.json", "w"), indent=1)
print(out["front_leaves"])

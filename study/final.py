"""Prediction 4, scored once: the leaving model against the best simple rule, both chosen on the building days."""

from learn import *

A = [Day(d, 40) for d in BUILD]
g = max(GRID, key=lambda g: ci(A, simple(A, *g))[0])
m = f"{ROOT}/data/leave.model"
pat = fit(A, m, trees=100, depth=4, rate=0.06, leaf=5000, rounds=2)
build = ci(A, [a - b for a, b in zip([d.run()[1] for d in A], simple(A, *g))])
del A
B = [Day(d) for d in FINAL]
mod, sim, stay = [], [], []
for d in B:
    d.leave = fpredict(d.X, m) < -pat
    mod.append(d.run()[1])
    stay.append(d.run(np.zeros(len(d.T), bool))[1])
sim = simple(B, *g)
out = dict(rule=g, patience=pat, build_gap=build)
for n, x in (("model", mod), ("simple", sim), ("stay", stay), ("gap", [a - b for a, b in zip(mod, sim)])):
    out[n] = {str(p): [round(float(v), 4) for v in ci(B, x, p)] for p in (None, 0, 2, 4)}
json.dump(out, open(f"{ROOT}/data/results_leave.json", "w"), indent=1)
print(json.dumps(out, indent=1))

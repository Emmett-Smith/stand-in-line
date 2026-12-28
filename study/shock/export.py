"""Writes web/shock/net.js: the fitted pushes the page plays back, and a floor plan drawn from them."""

from common import *

m = f"{ROOT}/data/shock/all_now.m"
DAYS = ["2025-12-08", "2025-12-09"]
if not os.path.exists(m):
    fit(m, DAYS)
A, mu = read(m)
W = np.diff(EDGE) / 1e9
P = (A * W)[..., :9]  # expected echoes per move, by lag bin up to a second
c = sum(np.bincount(load(d)["s"], minlength=S) for d in DAYS) / len(DAYS)
off = ~np.eye(S, dtype=bool)

# Floor plan. Two stocks stand close if either follows the other more than their activity alone would suggest.
L = closeness(P)
D = np.where(off, np.clip(1 / L, 0.08, 6) ** 0.5, 0)
rng = np.random.default_rng(4)
best = None
w = np.where(off, 1 / np.maximum(D, 1e-9) ** 2, 0)
for trial in range(40):  # stress majorisation from many random starts
    X = rng.normal(size=(S, 2))
    pinv = np.linalg.pinv(np.diag(w.sum(1)) - w)
    for _ in range(400):
        d = np.sqrt(((X[:, None] - X[None]) ** 2).sum(-1)) + 1e-9
        B = -w * D / d
        np.fill_diagonal(B, 0)
        np.fill_diagonal(B, -B.sum(1))
        X = pinv @ B @ X
    d = np.sqrt(((X[:, None] - X[None]) ** 2).sum(-1))
    s = (w * (d - D) ** 2).sum()
    if best is None or s < best[0]:
        best = (s, X)
X = best[1] - best[1].mean(0)
u, s, vt = np.linalg.svd(X, full_matrices=False)
X = X @ vt.T
X /= np.abs(X).max(0)
# use the whole floor: halfway between the true position and evenly spread ranks, which keeps neighbours together
ranks = np.argsort(np.argsort(X, axis=0), axis=0) / (S - 1) * 2 - 1
X = 0.45 * X + 0.55 * ranks
if __name__ == "__main__":
    G = P.sum(-1).sum(2)
    print("largest eigenvalue", round(float(np.abs(np.linalg.eigvals(G)).max()), 3))
    r = lambda a, n: [float(f"{x:.{n}g}") for x in np.ravel(a)]
    near = [[int(j) for j in np.argsort(-L[i])[:3]] for i in range(S)]
    out = dict(names=SY, at=[r(x, 3) for x in X], busy=[round(float(x)) for x in c], push=r(np.where(P < 2e-5, 0, P), 3), near=near)
    os.makedirs(f"{ROOT}/web/shock", exist_ok=True)
    open(f"{ROOT}/web/shock/net.js", "w").write("window.NET=" + json.dumps(out, separators=(",", ":")) + ";\n")

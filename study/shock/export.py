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
if __name__ == "__main__":
    near = {SY[i]: [SY[j] for j in np.argsort(-L[i] * off[i])[:4]] for i in range(S)}
    print("closest by pushes", near)
    G = P.sum(-1).sum(2)  # everything a move sets off within a second, one step
    print("largest eigenvalue", round(float(np.abs(np.linalg.eigvals(G)).max()), 3))
    T = np.linalg.inv(np.eye(S) - G)
    print("whole cascade", {SY[i]: round(float(T[:, i].sum()), 1) for i in np.argsort(-T.sum(0))})
    others = {SY[i]: round(float(T[:, i].sum() - T[i, i]), 1) for i in np.argsort(-(T.sum(0) - np.diag(T)))}
    print("in other stocks", others)
    np.save("/tmp/pb-0967/X.npy", X)

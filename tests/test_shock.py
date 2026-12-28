"""Two made-up stocks: B copies A's move about 50 microseconds later, six times out of ten. The model has to find that."""
import os, sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "study", "shock"))
from common import *


def test_follower():
    g = np.random.default_rng(0)
    n = 4000
    t = np.sort(g.uniform(34500e9, 57300e9, n))
    d = g.choice([-1, 1], n)
    k = g.random(n) < 0.6
    M = np.zeros(n + k.sum(), MOVE)
    M["t"] = np.concatenate([t, t[k] + g.uniform(3.1e4, 9.9e4, k.sum())])
    M["s"] = np.repeat([0, 1], [n, k.sum()])
    M["d"] = np.concatenate([d, d[k]])
    M = M[np.argsort(M["t"])]
    with tempfile.TemporaryDirectory() as f:
        M.tofile(f + "/day")
        fit(f + "/m", [f + "/day"], pull=1)
        A, _ = read(f + "/m")
        R, e = score(f + "/m", f + "/day")
    push = (A * np.diff(EDGE) / 1e9).sum(-1)
    assert abs(push[1, 0, 0] - 0.6) < 0.04, push[1, 0]
    assert push[1, 0, 1] < 0.03 and push[0, 1].sum() < 0.03 and push[0, 0].sum() < 0.06
    assert abs(A[1, 0, 0, 2] * 7e-5 - 0.6) < 0.04  # all of it in the 30 to 100 microsecond bin
    b = R[R["s"] == 1]
    assert (b["gd"] == b["d"]).mean() > 0.99
    assert abs(e / len(R) - 1) < 0.01


if __name__ == "__main__":
    test_follower()
    print("ok")

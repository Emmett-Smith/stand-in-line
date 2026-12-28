"""The tree model must recover a known answer on made-up data."""

import numpy as np, subprocess, tempfile, os

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_gbm():
    r = np.random.default_rng(1)
    f = lambda X: np.where(X[:, 0] * X[:, 1] > 0, 1, -1) + X[:, 2]
    with tempfile.TemporaryDirectory() as d:
        for k, n in (("train", 300000), ("val", 50000)):
            X = r.normal(size=(n, 6)).astype("f4")
            (f(X) + r.normal(size=n)).astype("f4").tofile(f"{d}/{k}.y")
            X.tofile(f"{d}/{k}.x")
        g = f"{R}/engine/gbm"
        subprocess.run(
            [
                g,
                "train",
                f"{d}/train.x",
                f"{d}/train.y",
                "300000",
                "6",
                f"{d}/m",
                "150",
                "5",
                ".1",
                "50",
                f"{d}/val.x",
                f"{d}/val.y",
                "50000",
            ],
            check=True,
        )
        subprocess.run([g, "predict", f"{d}/val.x", "50000", "6", f"{d}/m", f"{d}/p"], check=True)
        y, p = np.fromfile(f"{d}/val.y", "f4"), np.fromfile(f"{d}/p", "f4")
        assert (
            0.62 < 1 - ((y - p) ** 2).sum() / ((y - y.mean()) ** 2).sum() < 0.68
        )  # 0.667 is the most any model could get


if __name__ == "__main__":
    test_gbm()
    print("ok")

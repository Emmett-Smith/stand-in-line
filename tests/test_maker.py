"""A made-up day for the market maker, worked out by hand: it buys 100 at 10.00, sells 100 at 10.01, and stops flat."""

import gzip, os, struct, subprocess, sys, tempfile

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, R + "/study/maker")
import numpy as np
from common import OUT, net


def test_round_trip():
    ns = lambda h, m, s=0: int((h * 3600 + m * 60 + s) * 1e9)
    ev = []
    a = lambda t, ty, side, i, sh, px=0: ev.append(
        struct.pack("<QIII", t | ord(ty) << 48 | ord(side) << 56, i, sh, px * 100)
    )
    t = ns(9, 30, 1)
    a(t, "A", "B", 0, 5000, 1000)
    a(t + 1, "A", "S", 1, 5000, 1001)
    a(t + 2, "A", "B", 2, 9000, 999)
    a(t + 3, "A", "S", 3, 9000, 1002)
    n = 4
    for k in range(31 * 60):  # a clock tick each second, far from the action
        a(ns(9, 31, k), "A", "B", n, 100, 990)
        n += 1
    t = ns(10, 5)
    a(t, "A", "B", n, 900, 1000)  # joins behind the maker
    a(t + 1, "A", "S", n + 1, 900, 1001)
    a(t + ns(0, 0, 1), "E", "B", 0, 5000)  # everyone ahead trades
    a(t + ns(0, 0, 2), "E", "B", n, 100)  # and 100 more: the maker has bought
    a(t + ns(0, 0, 30), "E", "S", 1, 5000)
    a(t + ns(0, 0, 31), "E", "S", n + 1, 100)  # and now sold
    a(ns(15, 51), "A", "B", n + 2, 100, 990)
    a(ns(15, 52), "A", "B", n + 3, 100, 990)
    with tempfile.TemporaryDirectory() as d:
        gzip.open(d + "/x.bin.gz", "wb").write(b"".join(ev))
        subprocess.run(
            [R + "/engine/maker", d + "/x.bin.gz", d + "/o"], input="0 99 0 0 1\n", text=True, check=True
        )
        o = np.fromfile(d + "/o", OUT)[0]
    assert o["passive"] == 200 and o["crossed"] == 0 and o["most"] == 100, o
    assert abs(o["spread"] - 100) < 1e-3  # half a cent on each of 200 shares
    assert abs(net(o, 0.3) - (100 + 60)) < 1e-3, net(o, 0.3)  # a one-cent round trip plus the rebate


if __name__ == "__main__":
    test_round_trip()
    print("ok")

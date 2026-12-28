"""A tiny made-up day where the right answer is known by hand."""

import gzip, struct, subprocess, tempfile, os, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, R + "/study")


def test_known_day():
    import numpy as np
    from common import ODT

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
    for k in range(29 * 60):
        a(ns(9, 31, k), "A", "B", 4 + k, 100, 990)  # a clock tick each second
    n = 4 + 29 * 60
    t = ns(10, 0, 8)
    a(t, "A", "B", n, 300, 1000)  # the test order joins here, behind 5,300 shares
    a(t + int(1e9), "E", "B", 0, 5000)
    a(t + int(2e9), "D", "B", n, 0)  # 5,000 trade ahead of it, 300 cancel
    a(t + int(2e9) + 5, "A", "B", n + 1, 900, 1000)
    a(t + int(3e9), "E", "B", n + 1, 60)
    a(t + int(4e9), "E", "B", n + 1, 60)  # 60 then 60 behind it: filled on the second
    a(t + int(20e9), "E", "B", n + 1, 780)
    a(ns(15, 59), "A", "B", n + 2, 100, 900)
    with tempfile.TemporaryDirectory() as d:
        gzip.open(d + "/T.bin.gz", "wb").write(b"".join(ev))
        open(d + "/q", "wb").write(struct.pack("<QQf", 1, 1, 2e4))
        subprocess.run(
            [R + "/engine/sim", "probe", d + "/T.bin.gz", d + "/q", d + "/o", "100000", "04", "0"],
            check=True,
            capture_output=True,
        )
        o = np.fromfile(d + "/o.orders", ODT)
    end = o[(o["side"] == 0) & (o["place"] == 4)][0]
    front = o[(o["side"] == 0) & (o["place"] == 0)][0]
    assert (
        end["ahead0"] == 5300 and end["end"] == 1 and end["t1"] == t + int(4e9) and end["pay10"] == 0.5
    )  # price held: half a cent better than it paid
    assert front["end"] == 1 and front["t1"] == t + int(1e9) and front["pay10"] == 0.5


if __name__ == "__main__":
    test_known_day()
    print("ok")

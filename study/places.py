"""What each place in line earned, and the rebate at which the last place breaks even."""

import sys, json
from common import *


def rows(days, tag="-places"):
    out = []
    for d in days:
        for f in sorted(glob.glob(f"{ROOT}/data/big/{d}{tag}/*.orders")):
            o = np.fromfile(f, ODT)
            if len(o):
                out.append((d, os.path.basename(f)[:-7], o))
    return out


def boot(R, place, rebate, h="pay10", per="order", n=10000):
    s = np.array(
        [((np.nan_to_num(o[h]) + rebate) * (o["end"] == 1))[o["place"] == place].sum() for _, _, o in R]
    )
    k = np.array(
        [
            (o["place"] == place).sum() if per == "order" else ((o["place"] == place) & (o["end"] == 1)).sum()
            for _, _, o in R
        ]
    )
    b = np.random.default_rng(3).integers(0, len(R), (n, len(R)))
    z = s[b].sum(1) / k[b].sum(1)
    return s.sum() / k.sum(), *np.percentile(z, [2.5, 97.5])


if __name__ == "__main__":
    R = rows(sys.argv[1].split(","))
    print(len(R), "stock-days", len({r[1] for r in R}), "stocks")
    names = ["front", "1/4 back", "halfway", "3/4 back", "end", "0.1 ms", "1 ms", "0.01 ms", "100 ms", "1 s"]
    for p in range(10):
        a = np.concatenate([o["ahead0"][o["place"] == p] for _, _, o in R])
        print(
            f"{names[p]:9s} per order at 0.20 {'%+.4f [%+.4f %+.4f]' % boot(R, p, .2)}  per fill, no rebate: 10s {'%+.3f [%+.3f %+.3f]' % boot(R, p, 0, per='fill')}  1s {boot(R, p, 0, 'pay1', 'fill')[0]:+.3f}  60s {boot(R, p, 0, 'pay60', 'fill')[0]:+.3f}  ahead {np.median(a):.0f}"
        )

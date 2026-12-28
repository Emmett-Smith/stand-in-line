"""Model choices, on building days only. Fit on one day, score the next one in the files."""

import sys
from common import *

pairs = [("2025-12-08", "2025-12-09"), ("2021-07-13", "2021-08-13"), ("2019-10-18", "2019-10-30")]
m = f"/tmp/pb-0967/dev{os.getpid()}.m"
for a, b in pairs:
    print(a, "->", b)
    for mode, pull, late in [
        ("none", 500, 0),
        ("own", 500, 0),
        ("all", 100, 0),
        ("all", 500, 0),
        ("all", 2000, 0),
        ("all", 8000, 0),
        ("all", 2000, 1e5),
        ("all", 2000, 1e6),
        ("all", 2000, 1e7),
        ("all", 2000, 1e8),
    ]:
        fit(m, [a], mode, late, pull)
        R, e = score(m, b)
        k = R["gd"] != 0
        print(
            f"{mode:5s} pull {pull:5d} late {late/1e3:9.0f}us bits/move {bits(R,e):7.3f} expected/real {e/len(R):.2f} who+way {np.mean((R['gs']==R['s'])&(R['gsd']==R['d'])):.3f} way {np.where(k,R['gd']==R['d'],.5).mean():.3f} credit {R['credit'].mean(0).round(3)}",
            flush=True,
        )
os.remove(m)

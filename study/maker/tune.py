"""Tries every rule setting on the building days, and asks how well a setting picked on some days does on the others."""

from common import *
import pickle

p = f"{ROOT}/data/big/maker/grid.pkl"
if not os.path.exists(p):
    pickle.dump(run(BUILD, GRID, "grid"), open(p, "wb"))
R = pickle.load(open(p, "rb"))
days = np.array([r[0] for r in R])
O = np.array([r[2] for r in R])  # stock-day x rule
print(len(R), "stock-days")
always = GRID.index((0, 99, 0, 0, 5))
for reb in (0.2, 0.3):
    N = net(O, reb) / 100  # dollars
    m = N.mean(0)
    print(
        f"rebate {reb}: always quote both sides, cap 500: ${m[always]:.2f} a stock-day {np.round(ci(N[:, always]), 2)}, a share {np.round(ci(N[:, always] * 100, O[:, always]['passive']), 4)}"
    )
    for i in np.argsort(-m)[:6]:
        print(
            "   ",
            GRID[i],
            f"${m[i]:.2f}",
            np.round(ci(N[:, i]), 2),
            "shares a day",
            int(O[:, i]["passive"].mean()),
            "per share",
            round(100 * N[:, i].sum() / O[:, i]["passive"].sum(), 3),
        )
    out = []
    for d in np.unique(days):
        k = np.argmax(N[days != d].mean(0))
        out.append(N[days == d][:, k])
    print("   picked on the other days:", np.round(ci(np.concatenate(out)), 2))
    for y in ("2019", "2021", "2025"):
        k = np.char.startswith(days, y)
        print(
            "   ",
            y,
            k.sum(),
            "always",
            np.round(ci(N[k][:, always]), 2),
            "best overall",
            np.round(ci(N[k][:, np.argmax(m)]), 2),
        )

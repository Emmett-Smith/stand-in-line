"""Longstaff-Schwartz on a place in line: repeat { regress what staying earned on the state; leave wherever the forecast is below zero }.
usage: learn.py BUILD_DAYS CHECK_DAYS [trees depth rate leaf train_horizon rounds]"""
import sys, time
from common import *
rng = np.random.default_rng(7)
PAT = (-.04, -.02, 0, .02, .04, .07, .1, .15, .2, .3)

class Day:
    def __init__(s, d, k=0):
        s.d = d; s.O, s.X, s.T, s.S = load(d); s.leave = np.zeros(len(s.T), bool)
        if k:
            f, n = s.O['first'].astype(int), s.O['n'].astype(int); p = np.repeat(np.minimum(1, k / n), n)
            keep = rng.random(len(s.T)) < p; keep[f] = True; s.rows = np.flatnonzero(keep)
    def run(s, leave=None, **kw): return outcome(s.O, s.T, s.leave if leave is None else leave, **kw)

def fpredict(X, m): return np.concatenate([predict(X[i:i + 2_000_000], m) for i in range(0, len(X), 2_000_000)])

def ci(D, vals, place=None):
    """Average over orders (at one place, or all), with a 95% range from resampling whole stock-days."""
    s, n = [], []
    for d, v in zip(D, vals):
        m = np.ones(len(d.O), bool) if place is None else d.O['place'] == place; u, i = np.unique(d.S[m], return_inverse=True); s += list(np.bincount(i, v[m])); n += list(np.bincount(i))
    s, n = np.array(s), np.array(n); b = np.random.default_rng(1).integers(0, len(s), (10000, len(s))); z = s[b].sum(1) / n[b].sum(1)
    return s.sum() / n.sum(), np.percentile(z, 2.5), np.percentile(z, 97.5), int((s > 0).sum()), len(s)

def fit(A, m, B=(), rounds=4, horizon='pay10', verbose=True, **kw):
    X = np.concatenate([d.X[d.rows] for d in A]).astype('f4')
    for d in list(A) + list(B): d.leave[:] = False
    for r in range(rounds):
        t = time.time(); y = np.concatenate([d.run(h=horizon)[0][d.rows] for d in A]); train(X, y, m, **kw)
        for d in list(A) + list(B): d.v = fpredict(d.X, m)
        # stay until the forecast falls below -patience; pick the patience that earned most on the building days
        best = max(PAT, key=lambda c: ci(A, [d.run(d.v < -c)[1] for d in A])[0])
        if verbose: print('   patience ', ' '.join(f"{c}:{ci(A,[d.run(d.v<-c)[1] for d in A])[0]:+.4f}/{ci(B,[d.run(d.v<-c)[1] for d in B])[0] if B else 0:+.4f}" for c in PAT))
        for d in list(A) + list(B): d.leave = d.v < -best
        if verbose:
            f = lambda D: ' '.join(f'{x:+.4f}' for x in ci(D, [d.run()[1] for d in D])[:3])
            print(f"round {r+1}  build {f(A)}  check {f(B) if B else ''}  {time.time()-t:.0f}s", flush=True)
            for p in (0, 2, 4): print(f'      place {p}/4  build {ci(A, [d.run()[1] for d in A], p)[0]:+.4f}  check {ci(B, [d.run()[1] for d in B], p)[0] if B else 0:+.4f}')
if __name__ == '__main__':
    v = sys.argv[3:] + ['150', '4', '0.05', '5000', 'pay10', '4'][len(sys.argv) - 3:]
    A = [Day(d, 25) for d in sys.argv[1].split(',')]; B = [Day(d) for d in sys.argv[2].split(',')]; print(sum(len(d.rows) for d in A), 'rows', v)
    for D in (A, B):
        for p in (None, 0, 2, 4): print([d.d for d in D], 'stay', '%+.4f %+.4f %+.4f' % ci(D, [d.run()[1] for d in D], p)[:3], '| place', p, 'thin side', {c: round(float(ci(D, [d.run(d.X[:, 4] < c)[1] for d in D], p)[0]), 4) for c in (.1, .2, .3, .4, .5, .6, .7)})
    fit(A, f'{ROOT}/data/try.model', B, trees=int(v[0]), depth=int(v[1]), rate=float(v[2]), leaf=int(v[3]), horizon=v[4], rounds=int(v[5]))

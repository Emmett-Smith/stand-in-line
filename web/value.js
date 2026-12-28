// Reads the state of the line the way the study does (engine/sim.cpp) and asks the trained trees what a place is worth.
(function (root) {
  const lg = (x) => Math.log1p(Math.max(0, x) / 100);
  class Decay {
    constructor(tau) {
      this.tau = tau;
      this.v = 0;
      this.t = 0;
    }
    add(t, x) {
      this.v = this.get(t) + x;
      this.t = t;
    }
    get(t) {
      return this.v * Math.exp(-(t - this.t) / this.tau);
    }
  }
  class Watch {
    constructor(ex) {
      const two = (tau) => [new Decay(tau), new Decay(tau)];
      this.ex = ex;
      this.h1 = two(1);
      this.h10 = two(10);
      this.a1 = two(1);
      this.c1 = two(1);
      this.usual = two(600);
      this.w = new Decay(600);
      this.vr = new Decay(300);
      this.mids = [];
      this.last = ex.t;
      this.moved = ex.t;
      this.mid = 0;
      this.look(ex.t);
    }
    // call after every instant at which something happened
    look(t) {
      const e = this.ex,
        m = (e.best[0] + e.best[1]) / 2;
      if (m !== this.mid) {
        if (this.mid) this.vr.add(t, (m - this.mid) ** 2);
        this.mid = m;
        this.moved = t;
        this.mids.push([t, m]);
        while (this.mids.length > 2 && this.mids[1][0] < t - 61) this.mids.shift();
      }
    }
    // call before the clock moves on by dt with the book unchanged
    pass(dt) {
      const e = this.ex,
        t = e.t;
      this.w.add(t, dt * 1000);
      for (const s of [0, 1]) this.usual[s].add(t, dt * 1000 * e.lane(s, e.best[s]).sh);
    }
    event(type, s, o, sh, t) {
      if (!o) return;
      const e = this.ex;
      if (type === "E") {
        this.h1[s].add(t, sh);
        this.h10[s].add(t, sh);
      } else if (type === "A") {
        if (o.px === e.best[s]) this.a1[s].add(t, sh);
      } else if (s === 0 ? o.px >= e.best[0] : o.px <= e.best[1]) this.c1[s].add(t, sh);
    }
    at(t) {
      let v = NaN;
      for (const [a, m] of this.mids) {
        if (a > t) break;
        v = m;
      }
      return v;
    }
    // ahead: shares in front of the place. own: shares there that belong to the player and should not count
    features(s, px, ahead, t0, own = 0) {
      const e = this.ex,
        t = e.t,
        z = 1 - s,
        dir = s ? -1 : 1,
        lvl = Math.max(0, e.lane(s, px).sh - own),
        ob = e.best[z],
        opp = e.lane(z, ob).sh,
        w = Math.max(1e-9, this.w.get(t));
      const u = (k) => Math.max(100, this.usual[k].get(t) / w),
        rel = (d) => {
          const a = this.at(t - d);
          return isNaN(a) ? 0 : dir * (this.mid - a);
        };
      return [
        lg(ahead),
        ahead / Math.max(1, lvl + 100),
        lg(lvl - ahead),
        lg(opp),
        (lvl + 100) / (lvl + 100 + opp),
        Math.log((ahead + 100) / u(s)),
        Math.log((opp + 100) / u(z)),
        lg(e.lane(s, px - dir).sh),
        lg(e.lane(z, ob + (z ? 1 : -1)).sh),
        e.best[1] - e.best[0],
        lg(this.h1[s].get(t)),
        lg(this.h10[s].get(t)),
        lg(this.h1[z].get(t)),
        lg(this.h10[z].get(t)),
        lg(this.a1[s].get(t)),
        lg(this.c1[s].get(t)),
        lg(this.c1[z].get(t)),
        rel(1),
        rel(10),
        rel(60),
        0,
        0,
        0,
        Math.log1p(t - this.moved),
        Math.sqrt(this.vr.get(t)),
        Math.log1p(t - t0),
      ];
    }
  }
  function worth(M, x) {
    let v = M.base;
    for (const t of M.trees) {
      let i = 0;
      while (t[i] >= 0) i = x[t[i]] < t[i + 1] ? t[i + 2] : t[i + 3];
      v += t[i + 1];
    }
    return v;
  }
  const api = { Watch, worth };
  if (typeof module !== "undefined") module.exports = api;
  else root.LineValue = api;
})(this);

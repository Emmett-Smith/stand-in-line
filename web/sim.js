// A small stock exchange. People join, leave and trade at the rates measured on real NASDAQ days (flow.js),
// which depend on how long the lines are. Every order keeps its place: first come, first served.
// Works in the page and in node. No libraries.
(function (root) {
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  class Lane {
    constructor() {
      this.q = [];
      this.sh = 0;
    }
  }
  class Exchange {
    constructor(flow, seed = 1, price = 3000, news = flow.news || 0) {
      this.news = news; // how many times an hour someone who knows where the price is going clears a whole line
      this.f = flow;
      this.r = rng(seed);
      this.t = 0;
      this.id = 0;
      this.lanes = [new Map(), new Map()];
      this.best = [price, price + 1];
      this.on = null;
      this.gap = -1;
      this.hit = [-9, -9];
      for (const s of [0, 1])
        for (let d = 0; d < 12; d++)
          this.fill(s, this.best[s] + (s ? d : -d), this.pick(d ? flow.line : flow.line));
    }
    pick(a) {
      return Math.max(1, Math.round(a[Math.floor(this.r() * a.length)]));
    }
    lane(s, p) {
      let l = this.lanes[s].get(p);
      if (!l) this.lanes[s].set(p, (l = new Lane()));
      return l;
    }
    tell(type, s, o, sh) {
      if (this.on) this.on(type, s, o, sh, this.t);
    }
    add(s, px, sh, extra) {
      const o = Object.assign({ id: this.id++, px, sh, full: sh, s, t: this.t }, extra);
      const l = this.lane(s, px);
      l.q.push(o);
      if (!o.me) {
        l.sh += sh;
        this.tell("A", s, o, sh);
      }
      return o;
    }
    // put an order at a chosen spot in the line (only for the "what if you were first" button)
    insert(s, px, sh, k, extra) {
      const o = Object.assign({ id: this.id++, px, sh, full: sh, s, t: this.t }, extra);
      const l = this.lane(s, px);
      l.q.splice(k, 0, o);
      if (!o.me) l.sh += sh;
      return o;
    }
    fill(s, px, total) {
      while (total > 0) {
        const k = Math.min(total, this.pick(this.f.join_size));
        this.add(s, px, k);
        total -= k;
      }
    }
    cut(s, o, sh, type) {
      const l = this.lane(s, o.px);
      sh = Math.min(sh, o.sh);
      o.sh -= sh;
      if (!o.me) l.sh -= sh;
      if (o.sh <= 0) l.q.splice(l.q.indexOf(o), 1);
      this.tell(type, s, o, sh);
      return sh;
    }
    cancel(o) {
      if (o.sh > 0) this.cut(o.s, o, o.sh, "D");
      this.settle();
    }
    trade(s, sh) {
      this.hit[s] = this.t;
      this.tell("T", s, null, sh);
      const px = this.best[s];
      while (sh > 0) {
        const o = this.lane(s, px).q.find((o) => !o.me);
        if (!o) break;
        sh -= this.cut(s, o, sh, "E");
      }
      this.settle();
    }
    empty(s, p) {
      const l = this.lanes[s].get(p);
      return !l || l.sh <= 0;
    }
    settle() {
      // after a line empties, the best price moves back until the gap is refilled
      for (const s of [0, 1]) {
        let moved = false;
        while (this.empty(s, this.best[s])) {
          this.best[s] += s ? 1 : -1;
          moved = true;
          if (this.empty(s, this.best[s])) this.fill(s, this.best[s], this.pick(this.f.line));
        }
        if (moved) this.gap = s;
      }
      for (const s of [0, 1])
        for (let d = 1; d < 12; d++) {
          const p = this.best[s] + (s ? d : -d);
          if (this.empty(s, p)) this.fill(s, p, this.pick(this.f.line));
        }
      for (const s of [0, 1])
        for (const p of this.lanes[s].keys()) if (!this.lane(s, p).q.length) this.lanes[s].delete(p);
    }
    // 0 quiet, 1 this side was hit within a second, 2 the other side was, 3 this side was hit within 50 ms
    heat(s) {
      const a = this.t - this.hit[s],
        z = this.t - this.hit[1 - s];
      return a < 0.05 ? 3 : a < 1 && a <= z ? 1 : z < 1 ? 2 : 0;
    }
    bucket(q) {
      let i = 0;
      while (i < 9 && q >= this.f.edges[i]) i++;
      return i;
    }
    rate(m, i, j) {
      if (m[i][j] >= 0) return m[i][j];
      for (let k = 1; k < 10; k++) for (const n of [i - k, i + k]) if (m[n] && m[n][j] >= 0) return m[n][j];
      return 0;
    }
    rates() {
      const e = [];
      let sum = 0;
      const put = (r, f) => {
        if (r > 0) {
          sum += r;
          e.push([sum, f]);
        }
      };
      const F = this.f,
        q = [0, 1].map((s) => this.lane(s, this.best[s]).sh);
      if (this.best[1] - this.best[0] > 1) {
        const v = this.gap < 0 ? 0 : this.gap;
        put(F.gap_refill_same_per_s, () => this.born(v));
        put(F.gap_refill_other_per_s, () => this.born(1 - v));
        return [sum, e];
      }
      for (const s of [0, 1]) {
        const own = q[s],
          opp = q[1 - s],
          i = this.bucket(own),
          j = (own < opp * 0.5 ? 0 : own <= opp * 2 ? 1 : 2) + 3 * this.heat(s),
          px = this.best[s];
        put(this.rate(F.join, i, j), () => {
          for (let n = this.pick(F.join_count); n--;) this.add(s, px, this.pick(F.join_size));
        });
        put(this.rate(F.leave, i, j), () => {
          for (let n = this.pick(F.leave_count); n-- && this.best[s] === px;) this.quit(s, px);
        });
        put(this.rate(F.trade, i, j), () =>
          this.trade(
            s,
            Math.ceil(
              (own *
                this.pick(
                  own < 2000 ? F.trade_share_short : own < 7500 ? F.trade_share_mid : F.trade_share_long,
                )) /
                1000,
            ),
          ),
        );
        for (let d = 1; d < 4; d++) {
          const p = px + (s ? d : -d),
            k = this.bucket(this.lane(s, p).sh);
          put(this.rate1(F.join_deep[d - 1], k), () => this.add(s, p, this.pick(F.join_size)));
          put(this.rate1(F.leave_deep[d - 1], k), () => this.quit(s, p));
        }
      }
      put(this.news / 3600, () => this.informed(this.r() < 0.5 ? 0 : 1));
      return [sum, e];
    }
    informed(s) {
      this.trade(s, this.lane(s, this.best[s]).sh);
      if (this.best[1] - this.best[0] > 1) this.born(1 - s);
    }
    rate1(a, i) {
      if (a[i] >= 0) return a[i];
      for (let k = 1; k < 10; k++) for (const n of [i - k, i + k]) if (a[n] >= 0) return a[n];
      return 0;
    }
    quit(s, px) {
      const l = this.lane(s, px);
      if (!l.q.length) return;
      let u = this.r(),
        d = 0;
      while (d < 9 && (u -= this.f.leave_from[d]) > 0) d++;
      let at = ((d + this.r()) / 10) * l.sh,
        k = 0;
      while (k < l.q.length - 1 && (at -= l.q[k].sh) > 0) k++;
      const o = l.q[k];
      if (o.me) return;
      this.cut(s, o, o.sh, "D");
      this.settle();
    }
    born(s) {
      const px = s ? this.best[1] - 1 : this.best[0] + 1;
      this.best[s] = px;
      this.tell("N", s, null, 0);
      this.fill(s, px, this.pick(this.f.line_after_100us));
    }
    cool() {
      let n = Infinity;
      for (const h of this.hit) for (const d of [0.05, 1]) if (h + d > this.t) n = Math.min(n, h + d + 1e-9);
      return n;
    }
    // run until time `to`
    run(to) {
      for (;;) {
        const [sum, e] = this.rates();
        const dt = -Math.log(1 - this.r()) / sum;
        const next = this.cool();
        if (this.t + dt > next && next < to) {
          this.t = next;
          continue;
        }
        if (this.t + dt > to) {
          this.t = to;
          return;
        }
        this.t += dt;
        const u = this.r() * sum;
        let k = 0;
        while (k < e.length - 1 && e[k][0] < u) k++;
        e[k][1]();
      }
    }
  }
  const api = { Exchange, rng };
  if (typeof module !== "undefined") module.exports = api;
  else root.LineSim = api;
})(this);

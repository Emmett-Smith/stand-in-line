// One shock and everything it sets off. Each move sets off a random number of others, with the average, the target,
// the direction and the delay taken from the fitted model (net.js). Works in the page and in node.
(function (root) {
  const S = 28,
    B = 9,
    EDGE = [0, 1e-5, 3e-5, 1e-4, 3e-4, 1e-3, 3e-3, 1e-2, 1e-1, 1]; // seconds
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  class Cascade {
    constructor(net, seed = 1) {
      this.net = net;
      this.r = rng(seed);
      // for each stock that moved: every kind of echo it can set off, with running totals to draw from
      this.kinds = [];
      for (let a = 0; a < S; a++) {
        const list = [];
        let sum = 0;
        for (let b = 0; b < S; b++)
          for (let o = 0; o < 2; o++)
            for (let k = 0; k < B; k++) {
              const p = net.push[((b * S + a) * 2 + o) * B + k];
              if (p > 0) list.push([(sum += p), b, o, k]);
            }
        this.kinds.push({ list, sum });
      }
    }
    poisson(m) {
      let n = 0,
        p = this.r();
      const l = Math.exp(-m);
      while (p > l) {
        n++;
        p *= this.r();
      }
      return n;
    }
    // returns moves in time order: { s, d, t, from (index of the move that set it off), gen, run }
    run(s, d, runs = 1, end = 1) {
      const all = [];
      for (let run = 0; run < runs; run++) {
        const queue = [{ s, d, t: 0, from: null, gen: 0, run }];
        while (queue.length) {
          const m = queue.pop();
          all.push(m);
          const { list, sum } = this.kinds[m.s];
          for (let n = this.poisson(sum); n--;) {
            const u = this.r() * sum;
            let lo = 0,
              hi = list.length - 1;
            while (lo < hi) {
              const c = (lo + hi) >> 1;
              if (list[c][0] < u) lo = c + 1;
              else hi = c;
            }
            const [, b, o, k] = list[lo],
              t = m.t + EDGE[k] + this.r() * (EDGE[k + 1] - EDGE[k]);
            if (t <= end) queue.push({ s: b, d: o ? -m.d : m.d, t, from: m, gen: m.gen + 1, run });
          }
        }
      }
      return all.sort((x, y) => x.t - y.t);
    }
  }
  root.Cascade = Cascade;
  root.EDGE = EDGE;
})(typeof window === "undefined" ? globalThis : window);

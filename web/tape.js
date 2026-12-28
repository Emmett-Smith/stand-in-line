// Plays back a stretch of a real day in the same hall. The people in it are real, so they cannot react to you.
(function (root) {
  root.tapeHall = (Base) =>
    class extends Base {
      constructor(tape, tellFirst) {
        super(FLOW, 1);
        this.tape = tape;
        this.k = 0;
        this.t = 0;
        this.next = null;
        this.map = new Map();
        this.lanes = [new Map(), new Map()];
        this.best = tape.best.slice();
        this.id = 1e9;
        for (const [s, id, sh, px] of tape.book) this.put(s, id, sh, px);
        this.due = tape.ev[0][0] / 1e6;
      }
      put(s, id, sh, px) {
        const o = { id, px, sh, full: sh, s, t: this.t, rank: id },
          l = this.lane(s, px);
        l.q.push(o);
        l.sh += sh;
        this.map.set(id, o);
        return o;
      }
      settle() {
        for (const s of [0, 1]) {
          let g = 0;
          while (this.empty(s, this.best[s]) && g++ < 60) this.best[s] += s ? 1 : -1;
        }
      }
      get over() {
        return this.k >= this.tape.ev.length;
      }
      // one real event
      step() {
        const [, ty, s, id, sh, px] = this.tape.ev[this.k++];
        if (ty === 0) {
          const o = this.put(s, id, sh, px);
          this.best[s] = s ? Math.min(this.best[1], px) : Math.max(this.best[0], px);
          this.tell("A", s, o, sh);
        } else {
          const o = this.map.get(id);
          if (o) {
            this.cut(s, o, sh, ty === 1 ? "E" : "D");
            if (o.sh <= 0) this.map.delete(id);
            this.settle();
          }
        }
        if (!this.over) this.due += this.tape.ev[this.k][0] / 1e6;
      }
    };
})(window);

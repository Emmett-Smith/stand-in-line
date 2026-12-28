(function () {
  const $ = (id) => document.getElementById(id),
    { Exchange } = LineSim,
    { Watch, worth } = LineValue,
    S = LineScene,
    cents = (v) => (Math.abs(v) < 0.005 ? "" : v < 0 ? "−" : "+") + Math.abs(v).toFixed(2) + "¢",
    num = (v) => Math.round(v).toLocaleString("en-US");
  const Q = new URLSearchParams(location.search),
    still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let speed = 5,
    spot = 4,
    news = FLOW.news,
    me = null,
    watching = [],
    done = [],
    busy = 0;
  const scene = new S($("gl"));
  let W = null;
  const path = [];
  class Hall extends Exchange {
    tell(type, s, o, sh) {
      if (W) W.event(type, s, o, sh, this.t);
      if (!o) return;
      if (type === "E" || type === "D") {
        for (const g of watching) hit(g, type, s, o, sh);
        if (o.sh <= 0) {
          scene.left(o, type);
        }
      }
    }
  }
  const REAL = !!window.TAPE,
    ex = REAL ? new (tapeHall(Hall))(TAPE) : new Hall(FLOW, +(Q.get("seed") || 11));
  ex.t = 0;
  W = new Watch(ex);
  // run the market, keeping the running averages the model needs
  function market(to) {
    if (REAL) {
      while (!ex.over && ex.due <= to) {
        if (ex.due > ex.t) {
          W.pass(ex.due - ex.t);
          ex.t = ex.due;
        }
        do ex.step();
        while (!ex.over && ex.due <= ex.t);
        W.look(ex.t);
        moved();
        if (!path.length || path[path.length - 1][1] !== W.mid) path.push([ex.t, W.mid]);
      }
      W.pass(to - ex.t);
      ex.t = to;
      while (path.length > 2 && path[1][0] < ex.t - 320) path.shift();
      return;
    }
    for (let guard = 0; guard < 4000; guard++) {
      const [sum, ev] = ex.rates(),
        dt = -Math.log(1 - ex.r()) / sum,
        next = Math.min(ex.cool(), to);
      if (ex.t + dt > next) {
        W.pass(next - ex.t);
        ex.t = next;
        if (next >= to) break;
        continue;
      }
      W.pass(dt);
      ex.t += dt;
      const u = ex.r() * sum;
      let k = 0;
      while (k < ev.length - 1 && ev[k][0] < u) k++;
      ev[k][1]();
      W.look(ex.t);
      moved();
      if (!path.length || path[path.length - 1][1] !== W.mid) path.push([ex.t, W.mid]);
    }
    while (path.length > 2 && path[1][0] < ex.t - 320) path.shift();
  }
  market(400);
  // the same order if it had never left: filled once 100 shares behind its place have traded
  function ahead(g) {
    let a = 0;
    const l = ex.lanes[g.s].get(g.px);
    if (l) for (const o of l.q) if (o !== g.o && o.rank < g.rank) a += o.sh;
    return a;
  }
  function hit(g, type, s, o, sh) {
    if (g.end || type !== "E" || s !== g.s || o === g.o) return;
    if (o.px === g.px ? o.rank > g.rank && (g.need -= sh) <= 0 : s ? o.px > g.px : o.px < g.px) trade(g);
  }
  function trade(g) {
    g.end = [ex.t, true];
    if (g !== me) return;
    const l = ex.lane(g.s, g.px);
    l.q = l.q.filter((o) => o !== g.o);
    g.o.sh = 0;
    scene.left(g.o, "E");
    over(g, "fill");
  }
  // the price moved away, or it came through and traded with you
  function moved() {
    for (const g of watching) {
      if (g.end) continue;
      if (g.s ? ex.best[1] < g.px : ex.best[0] > g.px) {
        g.end = [ex.t, false];
        if (me === g) {
          ex.cancel(g.o);
          over(g, "away");
        }
      } else if (g.s ? ex.best[0] >= g.px : ex.best[1] <= g.px) trade(g);
    }
  }
  if (REAL) {
    document.querySelector(".slide").hidden = true;
    const p = document.querySelector("header p");
    p.textContent = `${TAPE.name}. Every block is a real order from that day.`;
    const c = document.createElement("p");
    c.id = "clock";
    p.after(c);
  }
  const base = ex.add.bind(ex);
  ex.add = (s, px, sh, x) => {
    const o = base(s, px, sh, x);
    o.rank = o.id;
    return o;
  };
  for (const s of [0, 1]) for (const l of ex.lanes[s].values()) for (const o of l.q) o.rank = o.id;
  function join(s) {
    if (me || ex.best[1] - ex.best[0] > 1) return;
    const px = ex.best[s],
      q = ex.lane(s, px).q,
      k = spot === 4 ? q.length : spot === 2 ? half(q) : 0;
    let o;
    if (k >= q.length) o = ex.add(s, px, 100, { me: true });
    else {
      o = ex.insert(s, px, 100, k, { me: true });
      o.rank = k ? (q[k - 1].rank + q[k + 1].rank) / 2 : q[1].rank - 0.5;
    }
    me = { s, px, o, rank: o.rank, t0: ex.t, need: 100, line: [], spot };
    watching.push(me);
    $("ticket").hidden = false;
    $("result").hidden = true;
    ui();
  }
  function half(q) {
    const all = q.reduce((a, o) => a + o.sh, 0);
    let a = 0,
      k = 0;
    while (k < q.length && a < all / 2) a += q[k++].sh;
    return k;
  }
  function leave(why) {
    const g = me;
    ex.cancel(g.o);
    g.o.sh = 0;
    over(g, why || "left");
  }
  function over(g, how) {
    g.how = how;
    g.at = ex.t;
    me = null;
    $("ticket").hidden = true;
    ui();
    done.push(g);
    if (how === "fill")
      say(
        `${g.s ? "Sold" : "Bought"} 100 shares at $${(g.px / 100).toFixed(2)}`,
        "Where is the price 10 seconds later?",
      );
    else if (how === "away") say("The price moved away", "You never traded. No gain, no loss.");
    else
      say(
        how === "model" ? "The model left the line" : "You left the line",
        "Watching what would have happened.",
      );
  }
  function say(a, b, ms) {
    const r = $("result");
    r.innerHTML = "";
    const x = document.createElement("b");
    x.textContent = a;
    r.append(x, b);
    r.hidden = false;
    clearTimeout(busy);
    busy = setTimeout(() => (r.hidden = true), ms || 5200);
  }
  function pay(g, t) {
    return (g.s ? -1 : 1) * (W.at(t + 10) - g.px) + 0.2;
  }
  function settle() {
    for (const g of done) {
      if (!g.mine && g.how !== "fill") g.mine = { v: 0 };
      if (!g.mine && ex.t >= g.at + 10) {
        g.mine = { v: pay(g, g.at) };
        say(
          g.mine.v >= 0 ? `Good trade: ${cents(g.mine.v)} a share` : `Bad trade: ${cents(g.mine.v)} a share`,
          g.mine.v >= 0
            ? "The price held after you traded."
            : g.s
              ? "The price rose right after you sold."
              : "The price fell right after you bought.",
        );
      }
      if (!g.stay) {
        if (g.how === "fill") {
          if (g.mine) g.stay = g.mine;
        } else if (g.end && !g.end[1]) g.stay = { v: 0 };
        else if (ex.t - g.t0 > 300 && !g.end) {
          g.end = [ex.t, false];
          g.stay = { v: 0 };
        } else if (g.end && ex.t >= g.end[0] + 10) {
          g.stay = { v: pay(g, g.end[0]) };
          if (g.how !== "away")
            say(
              g.stay.v < 0 ? "Good call" : "Left too early",
              `Staying would have made ${cents(g.stay.v)} a share.`,
            );
        }
      }
    }
    watching = watching.filter((g) => !g.end || g === me);
    const f = (k) => {
      const a = done.filter((g) => g.mine && g.stay);
      if (!a.length) return "none yet";
      const m = a.reduce((x, g) => x + g[k].v, 0) / a.length;
      return `${cents(m)} a share over ${a.length} order${a.length > 1 ? "s" : ""}`;
    };
    $("s1").textContent = f("mine");
    $("s2").textContent = f("stay");
  }
  function read() {
    if (!me) return;
    const a = ahead(me),
      t = ex.t;
    me.a = a;
    if (window.MODEL) {
      me.w = worth(MODEL, W.features(me.s, me.px, a, me.t0));
      me.line.push([t, me.w]);
      if ($("auto").checked && me.w < -MODEL.patience && ex.lane(me.s, me.px).q.length > 1) {
        leave("model");
        return;
      }
    }
    $("tside").textContent = me.s
      ? `Selling 100 shares at $${(me.px / 100).toFixed(2)}`
      : `Buying 100 shares at $${(me.px / 100).toFixed(2)}`;
    $("tahead").textContent = num(a);
    $("taheadw").textContent = a ? "shares ahead of you" : "ahead. You are next.";
    if (me.w !== undefined)
      $("tworth").textContent = `Staying is worth about ${cents(me.w)} a share, the model says`;
    graph();
  }
  function graph() {
    const c = $("tline"),
      g = c.getContext("2d"),
      L = me.line,
      w = c.width,
      h = c.height;
    g.clearRect(0, 0, w, h);
    const Y = (v) => h / 2 - Math.max(-0.25, Math.min(0.25, v)) * h * 1.9;
    g.strokeStyle = "rgba(255,255,255,.6)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.stroke();
    if (L.length < 2) return;
    const t0 = L[0][0],
      t1 = Math.max(L[L.length - 1][0], t0 + 10);
    g.strokeStyle = "#fff";
    g.lineWidth = 5;
    g.lineJoin = "round";
    g.beginPath();
    L.forEach(([t, v], i) => g[i ? "lineTo" : "moveTo"](((t - t0) / (t1 - t0)) * (w - 6) + 3, Y(v)));
    g.stroke();
  }
  // The race. A new line forms, you press as fast as you can, then the first 100 microseconds play back slowly.
  // Arrival times follow the measured curve: the middle stock-day on the chart below.
  const CURVE = [
    [0, 0.09],
    [10, 0.13],
    [30, 0.98],
    [100, 1],
  ];
  let R = null;
  function arrival(f) {
    if (f <= CURVE[0][1]) return 0;
    for (let i = 1; i < CURVE.length; i++)
      if (f <= CURVE[i][1]) {
        const [a, x] = CURVE[i - 1],
          [b, y] = CURVE[i];
        return a + ((b - a) * (f - x)) / (y - x);
      }
    return 1000;
  }
  function race() {
    if (me || R) return;
    R = { mode: "wait", at: performance.now() + 1800 + Math.random() * 2600 };
    ui();
    panel(`<b>Get ready</b>When a new blue line forms, press Space or tap here.`);
  }
  function panel(html) {
    clearTimeout(busy);
    const r = $("result");
    r.innerHTML = html;
    r.hidden = false;
  }
  function press() {
    if (!R) return false;
    if (R.mode === "wait") {
      R = null;
      ui();
      say("Too early", "The line had not formed yet. Try again.");
      return true;
    }
    if (R.mode === "go") {
      R.ms = performance.now() - R.t0;
      R.mode = "slow";
      R.t0 = performance.now() + 700;
      const q = ex.lane(0, R.px).q;
      let a = 0;
      R.when = q.map((o) => {
        const u = arrival(a / R.total);
        a += o.sh;
        return [o.id, u];
      });
      scene.hidden = new Set(q.map((o) => o.id));
      return true;
    }
    return R.mode === "slow";
  }
  function racing(now) {
    if (!R) return;
    if (R.mode === "wait" && now > R.at) {
      ex.informed(1);
      W.look(ex.t);
      path.push([ex.t, W.mid]);
      R.px = ex.best[0];
      R.total = ex.lane(0, R.px).sh;
      if (R.total < 4000) {
        R.at = now + 900;
        return;
      }
      R.mode = "go";
      R.t0 = performance.now();
      panel("<b>Now!</b>Press Space or tap here.");
    }
    if (R.mode === "go" && now - R.t0 > 4000) {
      R = null;
      ui();
      say("The line has moved on", "Press Race the machines to try again.");
    }
    if (R.mode === "slow") {
      const us = Math.max(0, Math.min(100, (now - R.t0) / 55));
      let sh = 0,
        k = 0;
      for (const [id, u] of R.when)
        if (u <= us) {
          scene.hidden.delete(id);
          k++;
        }
      for (const o of ex.lane(0, R.px).q) if (!scene.hidden.has(o.id)) sh += o.sh;
      panel(
        `<span class="slow">${us.toFixed(0)} </span><br>millionths of a second. ${num(sh)} shares are already in line`,
      );
      if (us >= 100) {
        const ms = R.ms;
        scene.hidden = null;
        R.mode = "done";
        panel(
          `<b>You took ${Math.round(ms)} milliseconds</b>The line was full within 0.03 milliseconds. You were about ${num(Math.round(ms / 3) * 100)} times slower, with ${num(R.total)} shares ahead of you.<br>`,
        );
        const b = document.createElement("button");
        b.textContent = "Race again";
        b.onclick = (e) => {
          e.stopPropagation();
          R = null;
          race();
        };
        const x = document.createElement("button");
        x.textContent = "Close";
        x.style.marginLeft = "8px";
        x.onclick = (e) => {
          e.stopPropagation();
          R = null;
          $("result").hidden = true;
          ui();
        };
        $("result").append(b, x);
      }
    }
  }
  const tags = new Map();
  function tag(k, cls, text, x, y, z, dx = 0, center) {
    let e = tags.get(k);
    if (!e) {
      e = document.createElement("span");
      $("tags").append(e);
      tags.set(k, e);
    }
    e.className = cls;
    if (e.textContent !== text) e.textContent = text;
    const [a, b] = scene.screen(x, y, z);
    e.style.transform = `translate(${(a + dx).toFixed(1)}px,${b.toFixed(1)}px)${center ? " translate(-50%,-50%)" : " translate(0,-50%)"}`;
    e.used = true;
  }
  function labels() {
    for (const e of tags.values()) e.used = false;
    const small = innerWidth < 760;
    for (let [s, px, k, sh] of scene.fronts) {
      if (scene.hidden && !s && !k)
        sh = ex.lane(0, px).q.reduce((x, o) => x + (scene.hidden.has(o.id) ? 0 : o.sh), 0);
      if (k > 3 || (small && k > 0)) continue;
      const z = -k * S.LANE;
      if (k === 0) {
        tag(
          "p" + s,
          s ? "sell" : "buy",
          `${s ? "Sell" : "Buy"} $${(px / 100).toFixed(2)}`,
          (s ? 1 : -1) * 3.4,
          0,
          small ? 1.7 : 1.25,
          0,
          true,
        );
        tag(
          "n" + s,
          "far " + (s ? "sell" : "buy"),
          small ? `${num(sh)} waiting` : `${num(sh)} shares waiting`,
          (s ? 1 : -1) * 3.4,
          0,
          small ? 2.9 : 1.9,
          0,
          true,
        );
      } else
        tag("p" + s + k, "far " + (s ? "sell" : "buy"), `$${(px / 100).toFixed(2)}`, 0, 0.1, z, s ? 6 : -44);
    }
    if (me) {
      const v = scene.v.get(me.o.id);
      if (v) tag("me", "me", "You", v.x, 2.5, v.z, 0, true);
    }
    if (!small) tag("w", "wall", "Price, last 5 minutes", -14.5, -0.25, -LineScene.LANE * 6 - 1.2);
    for (const [k, e] of tags)
      if (!e.used) {
        e.remove();
        tags.delete(k);
      }
  }
  function ui() {
    for (const b of document.querySelectorAll(".join")) b.disabled = !!me || !!R;
    $("race").disabled = !!me || !!R;
    for (const b of $("place").children) b.disabled = !!me;
  }
  for (const id of ["place", "speed"])
    $(id).addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      for (const x of $(id).children) x.setAttribute("aria-pressed", x === b);
      if (id === "place") spot = +b.dataset.v;
      else speed = +b.dataset.v;
    });
  $("buy").onclick = () => join(0);
  $("sell").onclick = () => join(1);
  $("leave").onclick = () => me && leave();
  $("race").onclick = (e) => {
    race();
    e.target.blur();
  };
  if (REAL) $("race").hidden = true;
  $("result").addEventListener("pointerdown", (e) => {
    if (e.target.tagName !== "BUTTON") press();
  });
  addEventListener("keydown", (e) => {
    if (e.code === "Space" && R && R.mode !== "done") {
      e.preventDefault();
      press();
      return;
    }
    if (e.code === "Space" && me && !/INPUT|BUTTON/.test(e.target.tagName)) {
      e.preventDefault();
      leave();
    }
  });
  $("news").value = news;
  const nv = () => {
    ex.news = +$("news").value;
    $("newsv").textContent = ex.news ? `${ex.news} an hour` : "none";
  };
  $("news").oninput = nv;
  nv();
  addEventListener("resize", () => scene.size());
  let last = performance.now(),
    acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!R || R.mode === "wait") market(ex.t + dt * (R ? 1 : speed));
    racing(performance.now());
    acc += dt;
    if (acc > 0.09) {
      acc = 0;
      read();
      if (!R) settle();
      if (REAL) {
        const n = Math.floor(TAPE.start + ex.t),
          d = (v) => String(v).padStart(2, "0");
        $("clock").textContent = ex.over
          ? "End of the recording"
          : `${Math.floor(n / 3600)}:${d(Math.floor(n / 60) % 60)}:${d(n % 60)}`;
      }
    }
    scene.fly(
      me && scene.v.get(me.o.id) && innerWidth > 760
        ? Math.max(-7, Math.min(7, scene.v.get(me.o.id).x * 0.4))
        : 0,
    );
    scene.draw(still ? 1 : dt, ex, path.concat([[ex.t, W.mid]]));
    labels();
    requestAnimationFrame(frame);
  }
  window.HALL = {
    ex,
    join,
    leave,
    step(dt) {
      market(ex.t + dt);
      read();
      settle();
    },
    at(k) {
      spot = k;
    },
    ghosts: () => watching.length,
    race,
    press,
    get R() {
      return R;
    },
    get me() {
      return me;
    },
    done,
    scene,
    W,
    market,
  };
  ui();
  requestAnimationFrame(frame);
})();

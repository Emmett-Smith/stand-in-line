// The results half of the page. Numbers come from results.js, written by study/report.py.
(function () {
  const F = RESULTS.final || RESULTS.build,
    NS = "http://www.w3.org/2000/svg",
    $ = (id) => document.getElementById(id),
    cents = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? "" : v < 0 ? "−" : "+") + Math.abs(v).toFixed(d) + "¢";
  const el = (p, t, a, x) => {
    const e = document.createElementNS(NS, t);
    for (const k in a) e.setAttribute(k, a[k]);
    if (x !== undefined) e.textContent = x;
    p.append(e);
    return e;
  };
  const tip = document.createElement("div");
  tip.id = "tip";
  tip.hidden = true;
  document.body.append(tip);
  const hover = (e, text) => {
    e.setAttribute("tabindex", 0);
    e.setAttribute("role", "img");
    e.setAttribute("aria-label", text);
    const on = (ev) => {
      tip.textContent = text;
      tip.hidden = false;
      const r = e.getBoundingClientRect();
      tip.style.left = Math.min(innerWidth - 270, Math.max(8, r.left + r.width / 2 - 130)) + "px";
      tip.style.top = r.top + scrollY - 12 + "px";
    };
    e.addEventListener("pointerenter", on);
    e.addEventListener("focus", on);
    e.addEventListener("pointerleave", () => (tip.hidden = true));
    e.addEventListener("blur", () => (tip.hidden = true));
  };
  // 1. what a trade earns from each place, with the rebate as a slider
  const P = [
    ["front", "Front"],
    ["quarter", "¼ back"],
    ["half", "Halfway"],
    ["threeq", "¾ back"],
    ["end", "End"],
    ["us10", "10 µs"],
    ["ms01", "100 µs"],
    ["ms1", "1 ms"],
    ["ms100", "100 ms"],
  ];
  function places() {
    const box = $("c1");
    box.innerHTML = "";
    const small = box.clientWidth < 620,
      W = small ? 380 : 940,
      H = small ? 330 : 380,
      L = 46,
      B = 62,
      T = 34,
      reb = +$("reb").value / 100,
      s = el(box, "svg", { viewBox: `0 0 ${W} ${H}`, role: "group" }),
      Y = (v) => T + ((0.14 - v) / 0.6) * (H - T - B),
      gap = small ? 14 : 44,
      cw = (W - L - 8 - gap) / 9,
      X = (i) => L + cw * (i + 0.5) + (i > 4 ? gap : 0);
    for (const v of [0.1, 0, -0.1, -0.2, -0.3, -0.4]) {
      el(s, "line", { x1: L, x2: W - 8, y1: Y(v), y2: Y(v), class: v ? "grid" : "zero" });
      el(s, "text", { x: L - 8, y: Y(v) + 5, class: "ax", "text-anchor": "end" }, v ? cents(v, 1) : "0");
    }
    el(s, "text", { x: L, y: 18, class: "lab" }, "Join a waiting line");
    el(
      s,
      "text",
      { x: X(5) - cw / 2, y: 18, class: "lab" },
      small ? "Join a new line after" : "Join a brand-new line, this long after it forms",
    );
    const yr = Y(-reb);
    el(s, "rect", { x: L, width: W - 8 - L, y: yr, height: Math.max(0, H - B - yr), class: "loss" });
    el(s, "line", { x1: L, x2: W - 8, y1: yr, y2: yr, class: "reb" });
    el(
      s,
      "text",
      { x: W - 10, y: yr - 7, class: "reblab", "text-anchor": "end" },
      small ? "Above: the rebate covers it" : "Above this line, the rebate covers the loss",
    );
    P.forEach(([k, n], i) => {
      const [m, a, b] = F[k].raw,
        good = m + reb > 0,
        g = el(s, "g", { class: good ? "pt good" : "pt bad" });
      el(g, "line", { x1: X(i), x2: X(i), y1: Y(a), y2: Y(b), class: "ci" });
      el(g, "circle", { cx: X(i), cy: Y(m), r: small ? 6 : 8 });
      el(g, "rect", { x: X(i) - cw / 2, width: cw, y: T, height: H - T - B, fill: "transparent" });
      el(
        s,
        "text",
        { x: X(i), y: H - B + 22, class: "ax", "text-anchor": "middle" },
        small ? ["Front", "¼", "½", "¾", "End", "10", "100 µs", "1", "100 ms"][i] : n,
      );
      if (!small) el(s, "text", { x: X(i), y: H - B + 42, class: "val", "text-anchor": "middle" }, cents(m));
      hover(
        g,
        `${n}: ${cents(m, 3)} a share per trade before rebate, range ${cents(a)} to ${cents(b)}. With a ${reb.toFixed(2)}¢ rebate: ${cents(m + reb)}.`,
      );
    });
    $("rebv").textContent = reb.toFixed(2) + "¢ a share";
  }
  // 2. the race
  function race() {
    const box = $("c2");
    box.innerHTML = "";
    const small = box.clientWidth < 620,
      W = small ? 380 : 940,
      H = small ? 280 : 340,
      L = 52,
      B = 44,
      T = 16,
      t = [1, 3, 10, 30, 100, 1000, 10000, 100000],
      lab = ["1 µs", "3", "10 µs", "30", "100 µs", "1 ms", "10 ms", "100 ms"],
      X = (u) => L + (Math.log10(u) / 5) * (W - L - 16),
      s = el(box, "svg", { viewBox: `0 0 ${W} ${H}`, role: "group" }),
      Y = (v) => T + (1 - v / 1.12) * (H - T - B);
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      el(s, "line", { x1: L, x2: W - 16, y1: Y(v), y2: Y(v), class: v ? "grid" : "zero" });
      el(s, "text", { x: L - 8, y: Y(v) + 5, class: "ax", "text-anchor": "end" }, v * 100 + "%");
    }
    t.forEach(
      (u, i) =>
        (small && i % 2 && i !== 5) ||
        el(s, "text", { x: X(u), y: H - 16, class: "ax", "text-anchor": "middle" }, lab[i]),
    );
    const D = F.born
      .filter((b) => b.sh[6] > 0)
      .map((b) => ({ b, v: b.sh.slice(1, 9).map((x) => x / b.sh[6]) }));
    const path = (v) =>
      v.map((y, i) => (i ? "L" : "M") + X(t[i]).toFixed(1) + " " + Y(Math.min(1.1, y)).toFixed(1)).join("");
    for (const { b, v } of D) el(s, "path", { d: path(v), class: "thin" });
    const mid = t.map((_, i) => {
      const a = D.map((d) => d.v[i]).sort((x, y) => x - y);
      return a[a.length >> 1];
    });
    el(s, "path", { d: path(mid), class: "thick" });
    t.forEach((u, i) => {
      const g = el(s, "g", {});
      el(g, "circle", { cx: X(u), cy: Y(mid[i]), r: 5, class: "dot" });
      el(g, "rect", { x: X(u) - 26, width: 52, y: T, height: H - T - B, fill: "transparent" });
      hover(
        g,
        `${lab[i].replace(/^(3|30)$/, "$1 µs")} after it forms, a new line holds ${Math.round(mid[i] * 100)}% of the shares it will have at 1 ms.`,
      );
    });
  }
  // 3. does joining a new line cost what the rebate pays?
  function cost() {
    const box = $("c3");
    box.innerHTML = "";
    const small = box.clientWidth < 620,
      W = small ? 380 : 940,
      H = RESULTS.second ? 229 : 190,
      L = small ? 62 : 150,
      X = (v) => L + (v / 0.5) * (W - L - 20),
      s = el(box, "svg", { viewBox: `0 0 ${W} ${H}`, role: "group" }),
      rows = [
        ["2019", RESULTS.build.by_year["2019"], small ? "" : "while building"],
        ["2021", F.by_year["2021"], small ? "" : "sealed"],
        ["2025", F.by_year["2025"], small ? "" : "sealed"],
        ...(RESULTS.second ? [["2026", RESULTS.second.new_line_1ms, small ? "" : "sealed later"]] : []),
      ];
    el(s, "rect", { x: X(0.29), width: X(0.305) - X(0.29), y: 24, height: H - 68, class: "band" });
    el(
      s,
      "text",
      { x: X(0.2975), y: 15, class: "reblab", "text-anchor": "middle" },
      "Best rebates NASDAQ paid",
    );
    for (const v of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
      el(s, "line", { x1: X(v), x2: X(v), y1: 24, y2: H - 44, class: v ? "grid" : "zero" });
      el(
        s,
        "text",
        { x: X(v), y: H - 24, class: "ax", "text-anchor": "middle" },
        v ? v.toFixed(1) + "¢" : "0",
      );
    }
    rows.forEach(([y, [m, a, b], w], i) => {
      const cy = 46 + i * 39,
        g = el(s, "g", { class: "pt good" });
      el(s, "text", { x: 0, y: cy + 6, class: "val" }, y);
      el(s, "text", { x: 42, y: cy + 6, class: "ax" }, w);
      el(g, "line", { x1: X(-b), x2: X(-a), y1: cy, y2: cy, class: "ci" });
      el(g, "circle", { cx: X(-m), cy, r: 8 });
      hover(
        g,
        `${y}: joining a new line after 1 millisecond cost ${(-m).toFixed(3)}¢ a share per trade before rebate, range ${(-b).toFixed(2)} to ${(-a).toFixed(2)}¢.`,
      );
    });
    el(
      s,
      "text",
      { x: X(0.25), y: H - 3, class: "ax", "text-anchor": "middle" },
      "Cost per share traded, before rebate",
    );
  }
  // 4. the model's forecasts, sorted into ten groups, against what those orders went on to earn
  function forecast() {
    const box = $("c4");
    box.innerHTML = "";
    const small = box.clientWidth < 620,
      W = small ? 380 : 940,
      H = small ? 300 : 340,
      L = 52,
      T = 30,
      B = 46,
      rows = RESULTS.model.deciles,
      cw = (W - L - 8) / rows.length,
      s = el(box, "svg", { viewBox: `0 0 ${W} ${H}`, role: "group" }),
      X = (i) => L + cw * (i + 0.5),
      Y = (v) => T + ((0.09 - v) / 0.24) * (H - T - B);
    for (const v of [0.05, 0, -0.05, -0.1]) {
      el(s, "line", { x1: L, x2: W - 8, y1: Y(v), y2: Y(v), class: v ? "grid" : "zero" });
      el(s, "text", { x: L - 8, y: Y(v) + 5, class: "ax", "text-anchor": "end" }, v ? cents(v) : "0");
    }
    const line = rows.map(([f], i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(f).toFixed(1)).join("");
    el(s, "path", { d: line, class: "guess" });
    const at = small ? 7 : 8;
    el(
      s,
      "text",
      { x: X(at), y: Y(rows[at + 1][0]) - 2, class: "reblab", "text-anchor": "end" },
      "What the model expected",
    );
    el(s, "text", { x: X(small ? 4 : 5), y: Y(-0.105), class: "bluelab" }, "What they earned");
    rows.forEach(([f, m, a, b], i) => {
      const g = el(s, "g", { class: "pt good" });
      el(g, "line", { x1: X(i), x2: X(i), y1: Y(a), y2: Y(b), class: "ci" });
      el(g, "circle", { cx: X(i), cy: Y(m), r: small ? 6 : 8 });
      el(g, "rect", { x: X(i) - cw / 2, width: cw, y: T, height: H - T - B, fill: "transparent" });
      hover(
        g,
        `Group ${i + 1} of 10: the model expected ${cents(f, 3)} a share, and they earned ${cents(m, 3)} (${cents(a)} to ${cents(b)}).`,
      );
    });
    el(
      s,
      "text",
      { x: X(0) - cw / 2, y: H - 14, class: "ax" },
      small ? "Worst places" : "Worst places, says the model",
    );
    el(
      s,
      "text",
      { x: W - 8, y: H - 14, class: "ax", "text-anchor": "end" },
      small ? "Best places" : "Best places, says the model",
    );
  }
  // 5. a market maker's day, in cents per share: what it collects and what it gives back
  function maker() {
    const box = $("c5"),
      M = RESULTS.maker;
    if (!M) return;
    box.innerHTML = "";
    const small = box.clientWidth < 620,
      W = small ? 380 : 940,
      H = small ? 320 : 360,
      L = 52,
      T = 26,
      B = 58,
      reb = 0.3,
      A = M.always,
      p = A.parts,
      out = p.cross[0] - (0.3 * A.crossed) / A.shares,
      steps = [
        [small ? "Gap" : "Half the gap", p.spread[0], "It buys below the middle price and sells above it."],
        [small ? "Rebate" : "The rebate", reb, "NASDAQ's best published rebate for waiting in line."],
        [
          small ? "Run over" : "Run over",
          p.runover[0],
          "The price moves against it in the 10 seconds after each trade.",
        ],
        [small ? "Holding" : "Holding shares", p.hold[0], "What it holds keeps moving after that."],
        [small ? "Exit" : "Getting out", out, "Crossing the gap to sell what is left at the end of the day."],
      ],
      s = el(box, "svg", { viewBox: `0 0 ${W} ${H}`, role: "group" }),
      top = Math.max(0.9, steps[0][1] + reb + 0.05),
      Y = (v) => T + ((top - v) / (top + 0.25)) * (H - T - B),
      cw = (W - L - 8) / 6;
    for (const v of [-0.2, 0, 0.2, 0.4, 0.6, 0.8]) {
      el(s, "line", { x1: L, x2: W - 8, y1: Y(v), y2: Y(v), class: v ? "grid" : "zero" });
      el(s, "text", { x: L - 8, y: Y(v) + 5, class: "ax", "text-anchor": "end" }, v ? cents(v, 1) : "0");
    }
    let at = 0;
    const bar = (i, a, b, name, v, text, fill) => {
      const g = el(s, "g", {}),
        x = L + cw * i + cw * 0.14;
      el(g, "rect", {
        x,
        y: Math.min(Y(a), Y(b)),
        width: cw * 0.72,
        height: Math.max(2, Math.abs(Y(a) - Y(b))),
        fill,
      });
      el(
        g,
        "text",
        { x: x + cw * 0.36, y: Math.min(Y(a), Y(b)) - 8, class: "val", "text-anchor": "middle" },
        cents(v),
      );
      el(
        g,
        "text",
        { x: x + cw * 0.36, y: H - B + 26, class: small ? "ax tight" : "ax", "text-anchor": "middle" },
        name,
      );
      hover(g, `${name}: ${cents(v, 3)} a share. ${text}`);
    };
    steps.forEach(([name, v, text], i) => {
      bar(i, at, at + v, name, v, text, v > 0 ? "#2c62b0" : "#d9811b");
      at += v;
      if (i < 5)
        el(s, "line", {
          x1: L + cw * (i + 0.86),
          x2: L + cw * (i + 1.14),
          y1: Y(at),
          y2: Y(at),
          class: "zero",
        });
    });
    bar(5, 0, at, small ? "Left" : "What is left", at, "After everything.", "#16302b");
  }
  $("reb").addEventListener("input", places);
  let w = 0;
  const all = () => {
    if (innerWidth === w) return;
    w = innerWidth;
    places();
    race();
    cost();
    forecast();
    maker();
  };
  addEventListener("resize", all);
  all();
})();

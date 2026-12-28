// The results half of the Shockwave page. Numbers come from results.js, written by study/shock/page.py.
(function () {
  const F = RES.final,
    N = NET.names,
    NS = "http://www.w3.org/2000/svg",
    $ = (id) => document.getElementById(id),
    pct = (v, d = 0) => (100 * v).toFixed(d) + "%",
    days = Object.values(F.days);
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
  function hover(e, text, focus = true) {
    if (focus) {
      e.setAttribute("tabindex", 0);
      e.setAttribute("role", "img");
      e.setAttribute("aria-label", text);
    }
    const on = () => {
        tip.textContent = text;
        tip.hidden = false;
        const r = e.getBoundingClientRect();
        tip.style.left = Math.min(innerWidth - 270, Math.max(8, r.left + r.width / 2 - 130)) + "px";
        tip.style.top = r.top + scrollY - 10 + "px";
      },
      off = () => (tip.hidden = true);
    e.addEventListener("pointerenter", on);
    e.addEventListener("focus", on);
    e.addEventListener("pointerleave", off);
    e.addEventListener("blur", off);
  }
  function board(id, h, hs) {
    const box = $(id);
    box.innerHTML = "";
    const small = box.clientWidth < 620,
      W = small ? 380 : 940,
      H = small ? hs : h;
    return { small, W, H, s: el(box, "svg", { viewBox: `0 0 ${W} ${H}`, role: "group" }) };
  }
  const moves = days.reduce((a, d) => a + d.moves, 0),
    credit = [0, 1, 2, 3].map((k) => days.reduce((a, d) => a + d.all_now.credit[k] * d.moves, 0) / moves);

  // 1. where the credit for a move goes
  function share() {
    const { small, W, s } = board("c1", 112, 190),
      parts = [
        [credit[1], "Its own earlier moves", "#9db4d6", "#16302b"],
        [credit[2] + credit[3], "Other stocks", "#2c62b0", "#fff"],
        [credit[0], "Fresh", "#e6ebe8", "#16302b"],
      ];
    let x = 0;
    parts.forEach(([v, name, fill, ink], i) => {
      const w = v * W,
        g = el(s, "g", {});
      el(g, "rect", { x: x + (i ? 1.5 : 0), y: 0, width: w - 3, height: 64, fill });
      el(g, "text", { x: x + 14, y: 41, class: "share", fill: ink }, pct(v));
      if (small) {
        el(s, "rect", { x: 0, y: 84 + i * 32, width: 16, height: 16, fill });
        el(s, "text", { x: 26, y: 98 + i * 32, class: "lab" }, name);
      } else el(s, "text", { x: x + 2, y: 90, class: "lab" }, name);
      hover(g, `${name}: ${pct(v, 1)} of the credit for all moves on the last three days.`);
      x += w;
    });
  }
  // 2. direction right, by how old the newest thing you know is
  const LATE = ["now", "100us", "1ms", "10ms", "100ms", "1s"],
    LATEN = ["no delay", "0.1 ms", "1 ms", "10 ms", "100 ms", "1 s"];
  function way() {
    const { small, W, H, s } = board("c2", 350, 300),
      L = 50,
      T = 20,
      B = 56,
      X = (i) => L + 26 + (i * (W - L - 60)) / 5,
      Y = (v) => T + ((0.7 - v) / 0.22) * (H - T - B);
    for (const v of [0.5, 0.55, 0.6, 0.65, 0.7]) {
      el(s, "line", { x1: L, x2: W, y1: Y(v), y2: Y(v), class: v === 0.5 ? "zero" : "grid" });
      el(s, "text", { x: L - 8, y: Y(v) + 5, class: "ax", "text-anchor": "end" }, pct(v));
    }
    el(s, "text", { x: L + 6, y: Y(0.5) - 7, class: "ax" }, "Coin flip");
    const line = (key, cls) =>
      el(s, "path", {
        class: cls,
        d: LATE.map((l, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(F.way[l][key][0]).toFixed(1)).join(
          "",
        ),
      });
    line("rule", "ruleline");
    line("model", "thick");
    LATE.forEach((l, i) => {
      const w = F.way[l],
        g = el(s, "g", { class: "pt good" }),
        [m, a, b] = w.model,
        [q, c, d] = w.rule;
      el(g, "line", { x1: X(i), x2: X(i), y1: Y(c), y2: Y(d), class: "ci" }).style.stroke = "#7d8d87";
      el(g, "circle", { cx: X(i), cy: Y(q), r: small ? 5 : 6 }).style.fill = "#7d8d87";
      el(g, "line", { x1: X(i), x2: X(i), y1: Y(a), y2: Y(b), class: "ci" });
      el(g, "circle", { cx: X(i), cy: Y(m), r: small ? 6 : 8 });
      el(g, "rect", { x: X(i) - 30, width: 60, y: T, height: H - T - B, fill: "transparent" });
      el(
        s,
        "text",
        { x: X(i), y: H - B + 24, class: "ax", "text-anchor": "middle" },
        small ? LATEN[i].replace("no delay", "none") : LATEN[i],
      );
      hover(
        g,
        `Newest news ${LATEN[i] === "no delay" ? "just in" : LATEN[i] + " old"}: the model is right ${pct(m, 1)} of the time. Best simple rule (${w.best_rule}): ${pct(q, 1)}.`,
      );
    });
    el(
      s,
      "text",
      { x: L, y: H - 6, class: "ax" },
      small ? "How old your newest information is" : "How old the newest thing you know is",
    );
    el(s, "text", { x: X(1) + 4, y: Y(F.way["100us"].model[0]) - 16, class: "bluelab" }, "Model");
    el(s, "text", { x: X(1) + 4, y: Y(F.way["100us"].rule[0]) + 26, class: "ax" }, "Best simple rule");
  }
  // 3. who moves with whom
  const mix = (v) => {
    const a = [240, 244, 242],
      b = [28, 74, 142];
    return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * v)).join(",")})`;
  };
  function map() {
    const { small, W, s } = board("c3", 640, 380),
      O = RES.order,
      n = O.length,
      L = small ? 38 : 64,
      T = small ? 34 : 56,
      side = small ? W - L : 580,
      c = side / n;
    s.setAttribute("viewBox", `0 0 ${W} ${T + side + 4}`);
    O.forEach((i, r) => {
      const f = small ? 9 : 14;
      el(
        s,
        "text",
        {
          x: L - 6,
          y: T + (r + 0.5) * c + f * 0.35,
          class: "ax",
          "text-anchor": "end",
          style: `font-size:${f}px`,
        },
        N[i],
      );
      el(
        s,
        "text",
        {
          transform: `translate(${L + (r + 0.5) * c + f * 0.35},${T - 6}) rotate(-90)`,
          class: "ax",
          style: `font-size:${f}px`,
        },
        N[i],
      );
      O.forEach((j, q) => {
        const g = el(s, "rect", {
          x: L + q * c + 0.5,
          y: T + r * c + 0.5,
          width: c - 1,
          height: c - 1,
          fill: i === j ? "#fff" : mix(Math.min(1, Math.sqrt(RES.close[i][j] / 9))),
        });
        if (i !== j)
          hover(
            g,
            `${N[i]} and ${N[j]} follow each other ${RES.close[i][j].toFixed(1)} times as much as their overall activity would suggest.`,
            false,
          );
      });
    });
    if (!small) {
      const x = L + side + 34;
      el(s, "text", { x, y: T + 14, class: "lab" }, "How much two stocks");
      el(s, "text", { x, y: T + 34, class: "lab" }, "follow each other");
      [0.25, 1, 3, 9].forEach((v, k) => {
        el(s, "rect", { x, y: T + 52 + k * 30, width: 22, height: 22, fill: mix(Math.sqrt(v / 9)) });
        el(
          s,
          "text",
          { x: x + 32, y: T + 68 + k * 30, class: "ax" },
          v === 1
            ? "as expected"
            : v < 1
              ? "a quarter of expected"
              : `${v} times expected${v === 9 ? " or more" : ""}`,
        );
      });
    }
  }
  // 4. how much of the echo has arrived by when, in each year
  function speed() {
    const { small, W, H, s } = board("c4", 330, 280),
      L = 50,
      R = small ? 14 : 70,
      T = 12,
      B = 46,
      E = [10, 30, 100, 300, 1e3, 3e3, 1e4, 1e5, 1e6],
      name = ["10 µs", "", "100 µs", "", "1 ms", "", "10 ms", "100 ms", "1 s"],
      X = (u) => L + (Math.log10(u / 10) / 5) * (W - L - R),
      Y = (v) => T + (1 - v) * (H - T - B),
      ink = ["#b9c9e3", "#7f9fce", "#4a78bd", "#1c4a8e"];
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      el(s, "line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v ? "grid" : "zero" });
      el(s, "text", { x: L - 8, y: Y(v) + 5, class: "ax", "text-anchor": "end" }, pct(v));
    }
    E.forEach(
      (u, i) =>
        name[i] &&
        !(small && i === 2) &&
        el(s, "text", { x: X(u), y: H - 18, class: "ax", "text-anchor": "middle" }, name[i]),
    );
    const Y4 = Object.entries(RES.speed);
    Y4.forEach(([y, v], k) => {
      el(s, "path", {
        class: "yearline",
        style: `stroke:${ink[k]}`,
        d: v.map((q, i) => (i ? "L" : "M") + X(E[i]).toFixed(1) + " " + Y(q).toFixed(1)).join(""),
      });
      el(s, "line", {
        x1: L + 14,
        x2: L + 40,
        y1: T + 14 + k * 22,
        y2: T + 14 + k * 22,
        class: "yearline",
        style: `stroke:${ink[k]}`,
      });
      el(s, "text", { x: L + 48, y: T + 19 + k * 22, class: "lab" }, y);
    });
    E.forEach((u, i) => {
      const g = el(s, "rect", { x: X(u) - 18, y: T, width: 36, height: H - T - B, fill: "transparent" });
      hover(
        g,
        `Within ${u < 1000 ? u + " µs" : u < 1e6 ? u / 1000 + " ms" : "1 second"}: ` +
          Y4.map(([y, v]) => `${y} ${pct(v[i])}`).join(", "),
      );
    });
  }
  // words
  const w = F.way,
    echo = credit[1] + credit[2] + credit[3],
    near = F.partners;
  $("h1").textContent = `${pct(echo)} of moves are echoes`;
  $("p1").textContent =
    `On the last three days, ${moves.toLocaleString("en-US")} moves, the model traces ${pct(echo)} of the credit back to an earlier move. ${pct(credit[2] + credit[3])} goes to other stocks. The rest is the base rate: moves with nothing before them to explain them.`;
  $("n1").textContent =
    "When I scrambled the clocks, other stocks still got 6% of the credit by luck, so take that much off. Echoes are counted for up to a second from other stocks and up to ten minutes from the stock itself.";
  $("p2").textContent =
    `Tell the model which stock is about to move and what came before, and it gets the direction right ${pct(w.now.model[0])} of the time. The best of five simple rules gets ${pct(w.now.rule[0])}. Speed helps, but even with news a tenth of a second old it is right ${pct(w["100ms"].model[0])} of the time. Once the news is a full second old there is little left, and the simple rule does slightly better.`;
  $("n2").textContent =
    `Fitted on two days in December 2025, scored on ${F.test.length} days in 2026 it had never seen. The simple rule shown is whichever did best on those same days.`;
  $("n3").textContent =
    `Both ways, on the 2026 days. Of 12 stocks I put in four industries beforehand, ${near.same} have their closest partner in the same industry. Luck would give about one.`;
  const S = RES.speed,
    ys = Object.keys(S),
    lo = Math.min(...ys.map((y) => S[y][6])),
    hi = Math.max(...ys.map((y) => S[y][6]));
  $("p4").textContent =
    `The quickest echoes land within ten millionths of a second, but most take much longer. In every year, only ${pct(lo)} to ${pct(hi)} of a second's echoes had arrived after ten thousandths of a second. It slowed down after 2019 and sped up again by 2026, with no steady trend.`;
  const D = days.map((d) => [d.all_now.bits - d.own.bits, d.all_now.expected / d.moves - 1]),
    span = (k, f) => D.map((d) => f(d[k])).join(", "),
    sg = (v) => (v < 0 ? "−" : "+") + Math.abs(100 * v).toFixed(0) + "%",
    rows = [
      [
        "Other stocks matter: at least 0.2 bits better per move, every day",
        span(0, (v) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(2)) + " bits",
        D.every((d) => d[0] >= 0.2),
      ],
      [
        "Direction right at least 60% of the time, and better than every simple rule",
        `${pct(w.now.model[0], 1)} against ${pct(w.now.rule[0], 1)}`,
        w.now.model[0] >= 0.6 && w.now.gap[1] > 0,
      ],
      [
        "With news 100 ms old, still at least 55%, and better than every simple rule",
        `${pct(w["100ms"].model[0], 1)} against ${pct(w["100ms"].rule[0], 1)}`,
        w["100ms"].model[0] >= 0.55 && w["100ms"].gap[1] > 0,
      ],
      [
        "Expected number of moves within 25% of the real number, every day",
        span(1, sg),
        D.every((d) => Math.abs(d[1]) <= 0.25),
      ],
      [
        "Who follows whom lasts from 2025 to 2026: rank correlation at least 0.6",
        F.pairs.rank.toFixed(2),
        F.pairs.rank >= 0.6,
      ],
      [
        "Closest partner in the same industry for at least 9 of 12 stocks",
        `${near.same} of ${near.of}`,
        near.same >= 9,
      ],
    ];
  $("preds").innerHTML =
    "<tr><th>I predicted</th><th>What happened</th><th></th></tr>" +
    rows
      .map(
        ([a, b, ok]) =>
          `<tr><td>${a}</td><td>${b}</td><td class="${ok ? "held" : "failed"}">${ok ? "Held" : "Failed"}</td></tr>`,
      )
      .join("");
  let wide = 0;
  const all = () => {
    if (innerWidth === wide) return;
    wide = innerWidth;
    share();
    way();
    map();
    speed();
  };
  addEventListener("resize", all);
  all();
})();

(function () {
  const $ = (id) => document.getElementById(id),
    N = NET.names,
    REST = ShockScene.REST,
    FULL = {
      AAL: "American Airlines",
      AAPL: "Apple",
      AMD: "AMD",
      BAC: "Bank of America",
      C: "Citigroup",
      CMCSA: "Comcast",
      CSCO: "Cisco",
      CSX: "CSX railroad",
      F: "Ford",
      FCX: "Freeport copper",
      GE: "General Electric",
      HPQ: "HP",
      INTC: "Intel",
      KHC: "Kraft Heinz",
      KO: "Coca-Cola",
      MU: "Micron",
      NVDA: "Nvidia",
      ORCL: "Oracle",
      PFE: "Pfizer",
      PLTR: "Palantir",
      QQQ: "Nasdaq-100 fund",
      SNAP: "Snap",
      SOFI: "SoFi",
      T: "AT&T",
      UBER: "Uber",
      VZ: "Verizon",
      WBD: "Warner Bros.",
      WFC: "Wells Fargo",
    },
    Q = new URLSearchParams(location.search),
    still = matchMedia("(prefers-reduced-motion: reduce)").matches,
    // the clock runs on a stretched scale: every ten-fold step in time takes equally long to watch
    T0 = 2e-5,
    T1 = 1,
    LONG = still ? 1.2 : 11;
  const scene = new ShockScene($("gl"), NET),
    sim = new Cascade(NET, +(Q.get("seed") || 7));
  let many = 40,
    run = null;
  N.map((n, i) => [n, i])
    .sort((a, b) => a[0].localeCompare(b[0]))
    .forEach(([n, i]) => $("stock").add(new Option(FULL[n] === n ? n : `${FULL[n]} (${n})`, i)));

  function kick(s, d) {
    const moves = sim.run(s, d, many);
    $("stock").value = s;
    scene.clear(s);
    run = {
      s,
      d,
      moves,
      at: 0,
      p: 0,
      net: new Array(28).fill(0),
      count: new Array(28).fill(0),
      same: 0,
      others: 0,
    };
    scene.p[s].want = d > 0 ? 1.7 : 0.12;
    $("who").textContent =
      `${FULL[N[s]]} moved ${d > 0 ? "up" : "down"}${many > 1 ? `, ${many} times over` : ""}`;
    show();
  }
  const step = () => (many > 1 ? 7 / many : 0.75);
  function time() {
    return run.p >= 1 ? T1 : T0 * Math.pow(T1 / T0, run.p);
  }
  function show() {
    const t = time(),
      us = t * 1e6;
    $("clock").textContent =
      us < 1000
        ? Math.round(us)
        : us < 9950
          ? (us / 1000).toFixed(1)
          : us < 1e6
            ? Math.round(us / 1000)
            : "1";
    $("unit").textContent =
      us < 1000
        ? "millionths of a second later"
        : us < 1e6
          ? "thousandths of a second later"
          : "second later";
    const { others: o, same } = run,
      k = run.count.filter((c, i) => c && i !== run.s).length;
    $("tally").textContent = o
      ? `${o} move${o > 1 ? "s" : ""} set off in ${k} other stock${k > 1 ? "s" : ""}, ${o > 4 ? Math.round((100 * same) / o) + "%" : same} the same way`
      : run.p >= 1
        ? "Nothing else moved. That happens a lot. Push it again."
        : "Nothing else has moved yet";
    const top = run.count
        .map((c, i) => [c, i])
        .filter(([c, i]) => c && i !== run.s)
        .sort((a, b) => b[0] - a[0])
        .slice(0, 5),
      max = top.length ? top[0][0] : 1;
    $("hit").innerHTML = top
      .map(
        ([c, i]) => `<li><span>${N[i]}</span><i style="width:${(100 * c) / max}%"></i><span>${c}</span></li>`,
      )
      .join("");
  }
  function advance(dt) {
    if (!run || run.p >= 1) return;
    run.p = Math.min(1, run.p + dt / LONG);
    const t = time();
    while (run.at < run.moves.length && run.moves[run.at].t <= t) {
      const m = run.moves[run.at++];
      if (!m.from) continue;
      if (m.from.s !== m.s) scene.leap(m.from.s, m.s, m.d > 0, many > 1 ? 0.036 : 0.06);
      if (m.s === run.s) continue;
      run.net[m.s] += m.d;
      run.count[m.s]++;
      run.others++;
      if (m.d === run.d) run.same++;
      scene.bump(m.s, REST + run.net[m.s] * step(), m.d > 0);
    }
    show();
  }

  const tags = NET.names.map((n) => {
    const e = document.createElement("span");
    e.textContent = n;
    e.className = "stock";
    e.title = FULL[n];
    $("tags").append(e);
    return e;
  });
  const groups = [
    ["Chips", ["NVDA", "AMD", "MU", "INTC"], -0.6, -3.6],
    ["Banks", ["BAC", "C", "WFC"], 2.9, 0.4],
    ["Telecom", ["T", "VZ"], 0.2, 1.5],
    ["Food", ["KO", "KHC"], 1.6, -0.9],
  ].map(([name, list, dx, dz]) => {
    const e = document.createElement("span");
    e.textContent = name;
    e.className = "group";
    $("tags").append(e);
    const P = list.map((n) => scene.p[N.indexOf(n)]);
    return {
      e,
      x: P.reduce((a, p) => a + p.x, 0) / P.length + dx,
      z: P.reduce((a, p) => a + p.z, 0) / P.length + dz,
    };
  });
  function labels() {
    const put = (e, x, y, z) => {
      const [a, b] = scene.screen(x, y, z);
      e.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px) translate(-50%,-50%)`;
    };
    scene.p.forEach((p, i) => {
      put(tags[i], p.x, p.h + 0.42, p.z);
      tags[i].classList.toggle("src", i === scene.src);
    });
    for (const g of groups) put(g.e, g.x, 0, g.z);
  }

  // until someone touches it, the floor keeps showing one stock after another
  const TOUR = [
    ["BAC", 1],
    ["NVDA", -1],
    ["T", 1],
    ["QQQ", -1],
    ["KO", 1],
    ["MU", 1],
    ["QQQ", 1],
  ];
  let touring = !still && !Q.has("stock"),
    turn = 0,
    rest = 0;
  for (const e of ["pointerdown", "keydown"]) $("stage").addEventListener(e, () => (touring = false), true);
  function tour(dt) {
    if (!touring || run.p < 1 || scrollY > innerHeight * 0.6) return;
    rest += dt;
    if (rest < 3.5) return;
    rest = 0;
    const [n, d] = TOUR[turn++ % TOUR.length];
    kick(N.indexOf(n), d);
  }
  $("up").onclick = () => kick(+$("stock").value, 1);
  $("down").onclick = () => kick(+$("stock").value, -1);
  $("stock").onchange = () => kick(+$("stock").value, 1);
  $("many").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    for (const x of $("many").children) x.setAttribute("aria-pressed", x === b);
    many = +b.dataset.v;
    kick(run.s, run.d);
  };
  scene.onpick = (i) => kick(i, 1);
  addEventListener("resize", () => scene.size());
  kick(Math.max(0, N.indexOf((Q.get("stock") || "QQQ").toUpperCase())), 1);
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    advance(dt);
    tour(dt);
    scene.draw(dt);
    labels();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.SHOCK = {
    scene,
    sim,
    kick,
    get run() {
      return run;
    },
    stop() {
      touring = false;
    },
    skip(p) {
      run.p = p;
    },
  };
})();

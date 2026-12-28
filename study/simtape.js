// Writes days from the page's simulator in the same record format as the real days, so the same C++ code can measure both.
// node study/simtape.js FLOW.json OUTDIR N
const fs = require("fs"),
  zlib = require("zlib"),
  { Exchange } = require("../web/sim.js");
const [, , flow, out, n] = process.argv;
const news = +(process.argv[5] || 0),
  quiet = +(process.argv[6] || 1);
const F = JSON.parse(fs.readFileSync(flow));
for (const r of F.trade)
  r.forEach((v, i) => {
    if (v > 0) r[i] *= quiet;
  });
fs.mkdirSync(out, { recursive: true });
for (let k = 0; k < +n; k++) {
  const B = [];
  let b = Buffer.alloc(20 * 65536),
    i = 0,
    last = 0;
  const ex0 = 9.4 * 3600;
  const rec = (t, ty, side, id, sh, px) => {
    let ns = Math.round((ex0 + t) * 1e9);
    if (ns <= last) ns = last + (ty === "E" || ty === "A" ? 0 : 1);
    last = ns;
    if (i === 65536) {
      B.push(b);
      b = Buffer.alloc(20 * 65536);
      i = 0;
    }
    const o = i++ * 20;
    b.writeUIntLE(ns, o, 6);
    b[o + 6] = ty.charCodeAt(0);
    b[o + 7] = side ? 83 : 66;
    b.writeUInt32LE(id, o + 8);
    b.writeUInt32LE(sh, o + 12);
    b.writeUInt32LE(px * 100, o + 16);
  };
  const E = class extends Exchange {
    constructor(...a) {
      super(...a);
    }
    tell(ty, s, o, sh) {
      if (o) rec(this.t, ty, s, o.id, ty === "D" ? 0 : sh, o.px);
    }
  };
  const e = new E(F, 100 + k, 3000 + 100 * k, news);
  for (let t = 60; t <= 6.6 * 3600; t += 1) {
    e.run(t);
  }
  B.push(b.subarray(0, i * 20));
  fs.writeFileSync(`${out}/SIM${k}.bin.gz`, zlib.gzipSync(Buffer.concat(B), { level: 1 }));
  console.log(`SIM${k}`, B.length * 65536, "records, last price", e.best);
}

// Draws the two lines. Every block is one order; its length is its number of shares.
(function (root) {
  const T = THREE,
    C = { floor: 0xc9d4cf, buy: 0x2c62b0, sell: 0xe0891c, you: 0xe0187a, ink: 0x16302b };
  const LANE = 1.5,
    GAP = 1.15,
    MAXN = 2600,
    ROWS = 6;
  class Scene {
    constructor(canvas) {
      this.r = new T.WebGLRenderer({ canvas, antialias: true });
      this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      this.r.shadowMap.enabled = true;
      this.r.shadowMap.type = T.PCFSoftShadowMap;
      const s = (this.s = new T.Scene());
      s.background = new T.Color(0xc8d2cd);
      this.cam = new T.PerspectiveCamera(38, 1, 0.1, 200);
      s.add(new T.HemisphereLight(0xffffff, 0x9fb3ab, 1.5));
      const sun = new T.DirectionalLight(0xffffff, 2.2);
      sun.position.set(-9, 18, 12);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 16, bottom: -16, far: 60 });
      sun.shadow.radius = 4;
      s.add(sun);
      const floor = new T.Mesh(
        new T.PlaneGeometry(200, 120),
        new T.MeshStandardMaterial({ color: C.floor, roughness: 0.55 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      s.add(floor);
      // painted lanes
      for (const d of [-1, 1])
        for (let k = 0; k < ROWS; k++) {
          const m = new T.Mesh(
            new T.PlaneGeometry(60, 0.05),
            new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: k ? 0.5 : 0.95 }),
          );
          m.rotation.x = -Math.PI / 2;
          m.position.set(d * (GAP + 30), 0.011, -k * LANE + 0.62);
          s.add(m);
        }
      const pad = new T.Mesh(
        new T.PlaneGeometry(2 * GAP - 0.25, 1.15),
        new T.MeshBasicMaterial({ color: 0xffffff }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.012;
      s.add(pad);
      this.pad = pad;
      const g = new T.BoxGeometry(1, 1, 1);
      this.mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.62 }), MAXN);
      this.mesh.castShadow = this.mesh.receiveShadow = true;
      this.mesh.frustumCulled = false;
      s.add(this.mesh);
      this.wall = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: C.ink }), 700);
      this.wall.frustumCulled = false;
      s.add(this.wall);
      this.v = new Map();
      this.gone = [];
      this.scale = 0.0014;
      this.yaw = 0;
      this.pitch = 0.5;
      this.dist = 20.5;
      this.look = new T.Vector3(0, 0, -3);
      this.o = new T.Group();
      this.c = new T.Color();
      this.path = [];
      this.drag(canvas);
      this.size();
    }
    drag(el) {
      let p = null;
      el.addEventListener("pointerdown", (e) => {
        p = [e.clientX, e.clientY];
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener("pointermove", (e) => {
        if (!p) return;
        this.yaw = Math.max(-1.1, Math.min(1.1, this.yaw - (e.clientX - p[0]) * 0.004));
        this.pitch = Math.max(0.12, Math.min(1.35, this.pitch + (e.clientY - p[1]) * 0.004));
        p = [e.clientX, e.clientY];
      });
      el.addEventListener("pointerup", () => (p = null));
      el.addEventListener(
        "wheel",
        (e) => {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          this.dist = Math.max(9, Math.min(46, this.dist * Math.exp(e.deltaY * 0.002)));
        },
        { passive: false },
      );
    }
    size() {
      const w = this.r.domElement.clientWidth,
        h = this.r.domElement.clientHeight;
      this.r.setSize(w, h, false);
      this.cam.aspect = w / h;
      this.wide = w / h;
      this.cam.updateProjectionMatrix();
    }
    // where an order should stand
    layout(ex) {
      const long = Math.max(9000, ...[0, 1].map((s) => (ex.lanes[s].get(ex.best[s]) || { sh: 0 }).sh));
      this.scale += (Math.min(0.0016, (this.wide < 1 ? 7.5 : 12.6) / long) - this.scale) * 0.06;
      this.want = new Map();
      this.fronts = [];
      for (const s of [0, 1]) {
        const dir = s ? 1 : -1;
        for (let k = 0; k < ROWS; k++) {
          const px = ex.best[s] + (s ? k : -k),
            l = ex.lanes[s].get(px);
          if (!l) continue;
          let x = GAP;
          this.fronts.push([s, px, k, l.sh]);
          for (const o of l.q) {
            if (this.hidden && this.hidden.has(o.id)) continue;
            const w = Math.max(o.me ? 0.34 : 0.07, o.sh * this.scale);
            if (x < 34)
              this.want.set(o.id, {
                x: dir * (x + w / 2),
                z: -k * LANE,
                w: Math.max(0.05, w - 0.06),
                k,
                s,
                o,
              });
            x += w;
          }
        }
      }
    }
    left(o, how) {
      const v = this.v.get(o.id);
      if (!v) return;
      this.v.delete(o.id);
      if (this.gone.length < 300) {
        v.how = how;
        v.age = 0;
        this.gone.push(v);
      }
    }
    draw(dt, ex, price) {
      this.layout(ex);
      const a = 1 - Math.exp(-dt * 11);
      let n = 0;
      for (const [id, w] of this.want) {
        let v = this.v.get(id);
        if (!v) {
          v = {
            x: w.x + (w.s ? 1 : -1) * 1.2,
            z: w.z,
            y: 1.4,
            w: w.w,
            s: w.s,
            me: w.o.me,
            tone: ((id * 2654435761) >>> 0) / 4294967296,
          };
          this.v.set(id, v);
        }
        v.x += (w.x - v.x) * a;
        v.z += (w.z - v.z) * a;
        v.w += (w.w - v.w) * a;
        v.y += (0 - v.y) * a;
        v.k = w.k;
        this.put(n++, v, 1);
        if (n >= MAXN - 310) break;
      }
      for (const id of this.v.keys()) if (!this.want.has(id)) this.v.delete(id);
      for (const v of this.gone) {
        v.age += dt;
        const f = v.age / (v.how === "E" ? 0.35 : 0.5);
        if (f >= 1) {
          v.dead = true;
          continue;
        }
        if (v.how === "E") {
          v.x += (0 - v.x) * Math.min(1, dt * 14);
          v.y = Math.sin(f * 3.1) * 0.5;
          this.put(n++, v, 1 - f * f, true);
        } else {
          v.y += dt * 2.4;
          this.put(n++, v, 1 - f);
        }
      }
      this.gone = this.gone.filter((v) => !v.dead);
      this.mesh.count = n;
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      this.trace(price);
      const d = this.wide < 1 ? 24 : this.dist / Math.min(1, this.wide / 1.5);
      this.cam.position.set(
        this.look.x + d * Math.sin(this.yaw) * Math.cos(this.pitch),
        d * Math.sin(this.pitch),
        this.look.z + d * Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      this.cam.lookAt(this.look.x, 0.9, this.look.z);
      this.r.render(this.s, this.cam);
    }
    put(i, v, f, hot) {
      const h = v.me ? 1.8 : 0.85;
      this.o.position.set(v.x, (h * f) / 2 + v.y, v.z);
      this.o.scale.set(v.w * (hot ? f : 1), h * f, 0.92 * f);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
      this.c.setHex(v.me ? C.you : v.s ? C.sell : C.buy);
      if (!v.me) {
        const fade = v.k ? 0.28 + 0.09 * v.k : 0;
        this.c.offsetHSL(0, 0, (v.tone - 0.5) * 0.09);
        this.c.lerp(Scene.pale, Math.min(0.72, fade));
      }
      if (hot) this.c.lerp(Scene.white, 0.45);
      this.mesh.setColorAt(i, this.c);
    }
    // price of the last few minutes, standing at the back of the hall
    trace(p) {
      let n = 0;
      const Z = -ROWS * LANE - 1.2,
        W = 30;
      if (p && p.length > 1) {
        const t1 = p[p.length - 1][0],
          span = 300,
          mid = p[p.length - 1][1];
        if (this.y0 === undefined) this.y0 = mid;
        this.y0 += (mid - this.y0) * 0.03;
        let pv = null;
        for (let i = Math.max(0, p.length - 330); i < p.length - 1; i++) {
          const x0 = W / 2 - ((t1 - p[i][0]) / span) * W,
            x1 = W / 2 - ((t1 - p[i + 1][0]) / span) * W;
          if (x1 < -W / 2) continue;
          const y = Math.max(0.1, Math.min(6.5, 2.6 + (p[i][1] - this.y0) * 0.55));
          this.bar(n++, (Math.max(x0, -W / 2) + x1) / 2, y, x1 - Math.max(x0, -W / 2) + 0.07, 0.07, Z);
          if (pv !== null && pv !== y && n < 690)
            this.bar(n++, Math.max(x0, -W / 2), (y + pv) / 2, 0.07, Math.abs(y - pv) + 0.07, Z);
          pv = y;
        }
      }
      this.wall.count = n;
      this.wall.instanceMatrix.needsUpdate = true;
    }
    bar(i, x, y, w, h, z) {
      this.o.position.set(x, y, z);
      this.o.scale.set(w, h, 0.07);
      this.o.updateMatrix();
      this.wall.setMatrixAt(i, this.o.matrix);
    }
    screen(x, y, z) {
      const v = new T.Vector3(x, y, z).project(this.cam);
      return [
        ((v.x + 1) / 2) * this.r.domElement.clientWidth,
        ((1 - v.y) / 2) * this.r.domElement.clientHeight,
        v.z,
      ];
    }
    fly(x) {
      this.look.x += (x - this.look.x) * 0.04;
    }
  }
  Scene.pale = new T.Color(0xc9d4cf);
  Scene.white = new T.Color(0xffffff);
  Object.assign(Scene, { LANE, GAP, C });
  root.LineScene = Scene;
})(window);

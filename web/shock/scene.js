// The floor: one pillar per stock, placed by how closely it moves with the others. Lines leap from a stock that moved
// to each stock it set off.
(function (root) {
  const T = THREE,
    C = { floor: 0xc9d4cf, up: 0x2c62b0, down: 0xe0891c, you: 0xe0187a, rest: 0xf1f5f3 },
    SEG = 22, // straight pieces in one leap
    MAXL = 420, // leaps drawn at once
    REST = 0.5; // height of a pillar that has not moved
  class Scene {
    constructor(canvas, net) {
      this.r = new T.WebGLRenderer({ canvas, antialias: true });
      this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      this.r.shadowMap.enabled = true;
      this.r.shadowMap.type = T.PCFSoftShadowMap;
      const s = (this.s = new T.Scene());
      s.background = new T.Color(0xc8d2cd);
      this.cam = new T.PerspectiveCamera(36, 1, 0.1, 200);
      s.add(new T.HemisphereLight(0xffffff, 0x9fb3ab, 1.6));
      const sun = new T.DirectionalLight(0xffffff, 2.1);
      sun.position.set(-10, 17, 9);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, far: 60 });
      sun.shadow.radius = 4;
      s.add(sun);
      const floor = new T.Mesh(
        new T.PlaneGeometry(200, 140),
        new T.MeshStandardMaterial({ color: C.floor, roughness: 0.55 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      s.add(floor);
      const most = Math.max(...net.busy);
      this.p = net.at.map(([x, z], i) => {
        const rad = 0.2 + 0.5 * Math.sqrt(net.busy[i] / most),
          mesh = new T.Mesh(
            new T.CylinderGeometry(rad, rad, 1, 40),
            new T.MeshStandardMaterial({ color: C.rest, roughness: 0.6 }),
          );
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.i = i;
        s.add(mesh);
        const ring = new T.Mesh(
          new T.RingGeometry(rad + 0.05, rad + 0.1, 48),
          new T.MeshBasicMaterial({ color: 0xffffff }),
        );
        ring.rotation.x = -Math.PI / 2;
        s.add(ring);
        const at = { x: x * 9 - 1.6, z: z * 5.6 };
        mesh.position.set(at.x, REST / 2, at.z);
        ring.position.set(at.x, 0.012, at.z);
        return { ...at, rad, mesh, ring, h: REST, want: REST, heat: 0, tone: 0 };
      });
      this.spread();
      const g = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
      g.rotateX(Math.PI / 2);
      this.leaps = new T.InstancedMesh(g, new T.MeshBasicMaterial(), MAXL * SEG);
      this.leaps.frustumCulled = false;
      this.leaps.count = 0;
      s.add(this.leaps);
      this.live = [];
      this.o = new T.Object3D();
      this.c = new T.Color();
      this.a = new T.Vector3();
      this.b = new T.Vector3();
      this.yaw = 0;
      this.pitch = 0.72;
      this.dist = 25;
      this.src = -1;
      this.drag(canvas);
      this.size();
    }
    // nudge pillars apart so that none touch
    spread() {
      for (let it = 0; it < 200; it++)
        for (const a of this.p)
          for (const b of this.p) {
            if (a === b) continue;
            const dx = b.x - a.x,
              dz = b.z - a.z,
              d = Math.hypot(dx, dz) || 1e-6,
              need = a.rad + b.rad + 0.8;
            if (d < need) {
              const m = (0.5 * (need - d)) / d;
              a.x -= dx * m * 0.5;
              a.z -= dz * m * 0.5;
              b.x += dx * m * 0.5;
              b.z += dz * m * 0.5;
            }
          }
      for (const p of this.p) {
        p.mesh.position.x = p.ring.position.x = p.x;
        p.mesh.position.z = p.ring.position.z = p.z;
      }
    }
    drag(el) {
      let p = null,
        moved = 0;
      el.addEventListener("pointerdown", (e) => {
        p = [e.clientX, e.clientY];
        moved = 0;
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener("pointermove", (e) => {
        if (!p) return;
        moved += Math.abs(e.clientX - p[0]) + Math.abs(e.clientY - p[1]);
        this.yaw -= (e.clientX - p[0]) * 0.005;
        this.pitch = Math.max(0.2, Math.min(1.45, this.pitch + (e.clientY - p[1]) * 0.004));
        p = [e.clientX, e.clientY];
      });
      el.addEventListener("pointerup", (e) => {
        if (p && moved < 6) {
          const i = this.under(e);
          if (i >= 0 && this.onpick) this.onpick(i);
        }
        p = null;
      });
      el.addEventListener("pointercancel", () => (p = null));
      el.addEventListener(
        "wheel",
        (e) => {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          this.dist = Math.max(11, Math.min(44, this.dist * Math.exp(e.deltaY * 0.002)));
        },
        { passive: false },
      );
    }
    under(e) {
      const q = this.r.domElement.getBoundingClientRect(),
        ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(((e.clientX - q.left) / q.width) * 2 - 1, 1 - ((e.clientY - q.top) / q.height) * 2),
        this.cam,
      );
      const h = ray.intersectObjects(this.p.map((p) => p.mesh))[0];
      return h ? h.object.userData.i : -1;
    }
    size() {
      const c = this.r.domElement,
        w = c.clientWidth,
        h = c.clientHeight;
      this.r.setSize(w, h, false);
      this.cam.aspect = this.wide = w / h;
      this.cam.updateProjectionMatrix();
    }
    clear(src) {
      this.src = src;
      this.live = [];
      for (const p of this.p) {
        p.want = REST;
        p.heat = p.tone = 0;
      }
    }
    // a line leaves stock a at once and lands on b; `up` colours it
    leap(a, b, up, thick) {
      if (this.live.length >= MAXL) this.live.shift();
      const A = this.p[a],
        B = this.p[b],
        d = Math.hypot(A.x - B.x, A.z - B.z);
      // many shocks at once would draw on top of each other, so each leap is a little different
      const j = () => Math.random() - 0.5;
      this.live.push({
        a,
        b,
        up,
        thick,
        age: 0,
        high: Math.min(4.4, 0.9 + d * 0.27) * (0.8 + Math.random() * 0.4),
        jx: j() * 0.5,
        jz: j() * 0.5,
        lx: (j() * d) / 7,
        lz: (j() * d) / 7,
      });
    }
    bump(i, height, up) {
      const p = this.p[i];
      p.want = Math.max(0.06, height);
      p.heat = 1;
      p.tone = up ? 1 : -1;
    }
    point(l, u, v) {
      const A = this.p[l.a],
        B = this.p[l.b],
        k = 4 * u * (1 - u);
      return v.set(
        A.x + (B.x - A.x) * u + l.jx * A.rad * (1 - u) + l.lx * k,
        A.h * (1 - u) + B.h * u + l.high * k,
        A.z + (B.z - A.z) * u + l.jz * A.rad * (1 - u) + l.lz * k,
      );
    }
    draw(dt) {
      const FLY = 0.5,
        FADE = 1.6;
      let n = 0;
      for (const l of this.live) {
        l.age += dt;
        const head = Math.min(1, l.age / FLY),
          old = Math.max(0, (l.age - FLY) / FADE);
        if (old >= 1) {
          l.dead = true;
          continue;
        }
        for (let i = 0; i < SEG; i++) {
          const u0 = i / SEG,
            u1 = Math.min(head, (i + 1) / SEG);
          if (u0 >= head) break;
          this.point(l, u0, this.a);
          this.point(l, u1, this.b);
          this.o.position.copy(this.a).add(this.b).multiplyScalar(0.5);
          this.o.lookAt(this.b);
          const tip = 1 - Math.min(1, (head - u1) * 3),
            th = l.thick * (1 - old) * (0.6 + 0.9 * tip * (head < 1 ? 1 : 0));
          this.o.scale.set(th, th, this.a.distanceTo(this.b) + 0.02);
          this.o.updateMatrix();
          this.leaps.setMatrixAt(n, this.o.matrix);
          this.c.setHex(l.up ? C.up : C.down).lerp(Scene.pale, old * 0.6);
          this.leaps.setColorAt(n++, this.c);
        }
      }
      this.live = this.live.filter((l) => !l.dead);
      this.leaps.count = n;
      this.leaps.instanceMatrix.needsUpdate = true;
      if (this.leaps.instanceColor) this.leaps.instanceColor.needsUpdate = true;
      const a = 1 - Math.exp(-dt * 10);
      this.p.forEach((p, i) => {
        p.h += (p.want - p.h) * a;
        p.heat *= Math.exp(-dt * 1.4);
        p.mesh.scale.y = p.h;
        p.mesh.position.y = p.h / 2;
        const off = p.want - REST,
          m = p.mesh.material.color;
        if (i === this.src) m.setHex(C.you);
        else {
          this.c.setHex(off > 0.001 ? C.up : off < -0.001 ? C.down : C.rest);
          const k = off === 0 ? p.heat : Math.min(1, 0.35 + Math.abs(off) * 0.5 + p.heat * 0.4);
          m.setHex(C.rest).lerp(
            off === 0 ? this.c.setHex(p.tone > 0 ? C.up : p.tone < 0 ? C.down : C.rest) : this.c,
            k,
          );
        }
      });
      const d = this.dist * Math.max(1, 1.45 / this.wide) * (this.wide < 1 ? 0.92 : 1);
      this.cam.position.set(
        d * Math.sin(this.yaw) * Math.cos(this.pitch),
        d * Math.sin(this.pitch),
        d * Math.cos(this.yaw) * Math.cos(this.pitch),
      );
      this.cam.lookAt(this.wide < 1 ? -1.1 : 0.7, 0, this.wide < 1 ? 0 : -0.35);
      this.r.render(this.s, this.cam);
    }
    screen(x, y, z) {
      const v = this.a.set(x, y, z).project(this.cam),
        c = this.r.domElement;
      return [((v.x + 1) / 2) * c.clientWidth, ((1 - v.y) / 2) * c.clientHeight];
    }
  }
  Scene.pale = new T.Color(C.floor);
  Object.assign(Scene, { REST });
  root.ShockScene = Scene;
})(window);

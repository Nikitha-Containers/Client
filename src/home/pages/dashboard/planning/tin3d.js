// 3D view of one order: a printed sheet that becomes a tin.
// Stages 0-8 follow the nine departments. Nothing is drawn while it is still.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);
const step = (p, from) => ease(clamp(p - from));
const mix = (a, b, t) => a + (b - a) * t;

// "101MMDIA X 75MM (HT)" or "75 MM X 75 MM X 100 MM (HT)"
export function sizeOf(text = "", shape = "") {
  const oval = /oval/i.test(shape + " " + text);
  const n = (text.match(/\d+(?:\.\d+)?(?=\s*MM)/gi) || []).map(Number);
  if (/dia/i.test(text) && n.length >= 2 && !oval) return { round: true, w: n[0], d: n[0], h: n[1] };
  if (n.length >= 3) return { round: false, oval, w: n[0], d: n[1], h: n[2] };
  if (oval) return { round: false, oval, w: 90, d: 55, h: 100, guess: true };
  if (/rect|square/i.test(shape)) return { round: false, w: 90, d: 60, h: 90, guess: true };
  return { round: true, w: 100, d: 100, h: 75, guess: true };
}

// "ARGUS COSMETICS LTD - CHENNAI" becomes ["ARGUS", "COSMETICS"]
export function labelOf(name = "") {
  const words = name
    .split(/\s+[-\u2013]\s+/)[0]
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(pvt|private|ltd|limited|llp|m\/s)\b\.?/gi, " ")
    .toUpperCase()
    .split(/\s+/)
    .filter((w) => /[^\s.,&-]/.test(w) || w === "&");
  if (!words.length) return ["NIKITA", "CONTAINERS"];
  // Two or three lines of similar length.
  const total = words.join(" ").length, rows = Math.min(words.length, total > 22 ? 3 : 2);
  const lines = [];
  for (const w of words) {
    const last = lines.length - 1, joined = lines[last] + " " + w;
    if (last >= 0 && (joined.length <= Math.max(6, total / rows + 2) || lines.length === rows)) lines[last] = joined;
    else lines.push(w);
  }
  return lines;
}

export function mountTin(canvas, options = {}) {
  const o = { coat: "#c3ccd3", inside: "#c3ccd3", inks: [], size: sizeOf(), ...options };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.65;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const key = new THREE.DirectionalLight("#fff4e0", 1.7);
  key.position.set(-4, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
  key.shadow.radius = 6;
  scene.add(key);
  const root = new THREE.Group();
  scene.add(root);

  // Size, in units where the tin is about two high or wide.
  const k = 2.1 / Math.max(o.size.w, o.size.d, o.size.h);
  const W = o.size.w * k, D = o.size.d * k, H = o.size.h * k;
  const r = o.size.round ? W / 2 : Math.min(W, D) * (o.size.oval ? 0.499 : 0.14);
  const sides = o.size.round ? [0, 0, 0, 0] : [W - 2 * r, D - 2 * r, W - 2 * r, D - 2 * r];
  const L = sides.reduce((a, b) => a + b, 0) + 2 * Math.PI * r;
  // How sharply the sheet bends at a distance s from the middle of the front.
  const corner = (Math.PI / 2) * r;
  function bend(s) {
    if (o.size.round) return 1 / r;
    let x = (((s + sides[0] / 2) % L) + L) % L;
    for (const side of sides) {
      if (x < side) return 0;
      x -= side;
      if (x < corner) return 1 / r;
      x -= corner;
    }
    return 0;
  }
  const N = 240;
  function outline(t) {
    const pts = new Array(N + 1), ds = L / N;
    pts[N / 2] = [0, 0, 0];
    for (const dir of [1, -1]) {
      let x = 0, z = 0, a = 0;
      for (let i = 1; i <= N / 2; i++) {
        a += dir * bend(dir * (i - 0.5) * ds) * t * ds;
        const m = a - (dir * bend(dir * (i - 0.5) * ds) * t * ds) / 2;
        x += dir * Math.cos(m) * ds;
        z -= dir * Math.sin(m) * ds;
        pts[N / 2 + dir * i] = [x, z, a];
      }
    }
    return pts;
  }

  // The sheet
  const geo = new THREE.PlaneGeometry(L, H, N, 1);
  const art = document.createElement("canvas");
  art.width = 3072;
  art.height = Math.round(clamp((3072 * H) / L, 160, 1536));
  const g = art.getContext("2d");
  const map = new THREE.CanvasTexture(art);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const outer = new THREE.MeshPhysicalMaterial({ map, metalness: 0.75, roughness: 0.42, clearcoatRoughness: 0.08 });
  const inner = new THREE.MeshPhysicalMaterial({ color: "#cfd6db", metalness: 0.85, roughness: 0.4, side: THREE.BackSide });
  const sheet = new THREE.Group();
  for (const m of [outer, inner]) {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    sheet.add(mesh);
  }
  const body = new THREE.Group();
  body.add(sheet);
  root.add(body);

  function print(x0, x1) {
    const w = art.width, h = art.height;
    g.save();
    g.beginPath();
    g.rect(x0, 0, x1 - x0, h);
    g.clip();
    // One house design for every order. It is not the customer's artwork.
    const inks = o.inks, a = inks[0], b = inks[1] || a, c = inks[2] || b;
    g.fillStyle = a;
    g.fillRect(0, 0, w, h * 0.13);
    g.fillRect(0, h * 0.87, w, h * 0.13);
    g.fillStyle = b;
    const u = Math.min(w / 48, h * 0.11), n = Math.round(w / u), gap = w / n;
    for (let i = 0; i < n; i++)
      for (const y of [h * 0.2, h * 0.8]) {
        g.beginPath();
        g.moveTo((i + 0.5) * gap, y - u * 0.42);
        g.lineTo((i + 0.92) * gap, y);
        g.lineTo((i + 0.5) * gap, y + u * 0.42);
        g.lineTo((i + 0.08) * gap, y);
        g.fill();
      }
    // The largest text whose lines all stay inside the oval.
    const lines = labelOf(o.label), rx = w * 0.115, ry = h * 0.24;
    const font = (px) => `700 ${px}px Inter, Arial, sans-serif`;
    const top = (i, px) => (i - (lines.length - 1) / 2) * px * 1.12;
    const fits = (px) => {
      g.font = font(px);
      return lines.every((line, i) => {
        const y = (Math.abs(top(i, px)) + px * 0.38) / ry;
        return y < 0.95 && g.measureText(line).width < 1.88 * rx * Math.sqrt(1 - y * y);
      });
    };
    let px = h * 0.2;
    while (px > 8 && !fits(px)) px *= 0.95;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const cx of [0, w / 2, w]) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(cx, h / 2, rx, ry, 0, 0, 7);
      g.fill();
      g.fillStyle = "#fff";
      g.font = font(px);
      lines.forEach((line, i) => g.fillText(line, cx, h / 2 + top(i, px)));
    }
    g.restore();
  }
  let painted = "";
  function paint(lines, coat, inked) {
    const id = [lines, coat, inked].map((v) => v.toFixed(3)).join();
    if (id === painted) return;
    painted = id;
    const w = art.width, h = art.height;
    g.fillStyle = "#c3ccd3";
    g.fillRect(0, 0, w, h);
    if (lines > 0) {
      g.globalAlpha = lines;
      g.strokeStyle = "#0b4f7d";
      g.lineWidth = 5;
      g.setLineDash([26, 16]);
      g.strokeRect(24, 24, w - 48, h - 48);
      for (let i = 1; i < 4; i++) {
        g.beginPath();
        g.moveTo((w * i) / 4, 24);
        g.lineTo((w * i) / 4, h - 24);
        g.stroke();
      }
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
    if (coat > 0) {
      g.fillStyle = o.coat;
      g.fillRect(0, 0, w * coat, h);
    }
    if (inked > 0 && o.inks.length) print(0, w * inked);
    map.needsUpdate = true;
  }

  // Lid and base follow the finished outline.
  const ring = outline(1).slice(0, N);
  const cx = ring.reduce((n, q) => n + q[0], 0) / N, cz = ring.reduce((n, q) => n + q[1], 0) / N;
  function cap(grow, depth) {
    const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2((x - cx) * grow, -(z - cz) * grow)));
    const cg = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 1 });
    cg.rotateX(-Math.PI / 2);
    return cg;
  }
  const metal = new THREE.MeshPhysicalMaterial({ color: o.coat, metalness: 0.85, roughness: 0.26, clearcoat: 0.6, clearcoatRoughness: 0.1 });
  const lidDepth = Math.min(0.42, H * 0.2);
  const lid = new THREE.Mesh(cap(1.015, lidDepth), metal);
  const base = new THREE.Mesh(cap(1.0, 0.03), metal);
  lid.castShadow = base.castShadow = true;
  body.add(lid, base);

  // Planning: a stack of sheets waiting under the first one.
  const stack = new THREE.Group();
  const plain = new THREE.MeshStandardMaterial({ color: "#aab5bd", metalness: 0.7, roughness: 0.45 });
  for (let i = 1; i <= 7; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, H, 0.035), plain);
    m.position.set((i % 3) * 0.02, (i % 2) * 0.02, -0.075 * i);
    m.castShadow = m.receiveShadow = true;
    stack.add(m);
  }
  sheet.add(stack);

  // Printing Manager: colour swatches. Film Plate: one clear film per ink.
  const inks = o.inks.length ? o.inks : ["#8a97a3"];
  const chips = new THREE.Group(), films = new THREE.Group();
  [o.coat, ...inks].forEach((c, i, all) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 40), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 1 }));
    m.rotation.x = Math.PI / 2;
    m.position.set((i - (all.length - 1) / 2) * 0.85, 0, 0);
    m.castShadow = true;
    chips.add(m);
  });
  const edge = new THREE.EdgesGeometry(new THREE.PlaneGeometry(L * 0.98, H * 0.96));
  inks.forEach((c) => {
    const f = new THREE.Group();
    f.add(new THREE.Mesh(new THREE.PlaneGeometry(L * 0.98, H * 0.96), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })));
    f.add(new THREE.LineSegments(edge, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0 })));
    films.add(f);
  });
  sheet.add(chips, films);

  // One roller for coating, printing and varnish.
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, H * 1.18, 48), new THREE.MeshPhysicalMaterial({ color: o.coat, roughness: 0.3, clearcoat: 1 }));
  roller.castShadow = true;
  sheet.add(roller);

  // Dispatch: an open carton with other tins already packed.
  const gap = 0.12, cols = 3, cw = (W + gap) * cols + gap, cd = (D + gap) * 2 + gap, ch = (H + lidDepth) * 0.62;
  const carton = new THREE.Group();
  const card = new THREE.MeshStandardMaterial({ color: "#b98a56", roughness: 0.9 });
  const wall = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), card);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    carton.add(m);
  };
  wall(cw, 0.05, cd, 0, 0.025, 0);
  for (const s of [1, -1]) {
    wall(cw + 0.05, ch, 0.05, 0, ch / 2, (s * cd) / 2);
    wall(0.05, ch, cd, (s * cw) / 2, ch / 2, 0);
  }
  const slot = (i, j) => [(i - 1) * (W + gap), (j - 0.5) * (D + gap)];
  const done = new THREE.PlaneGeometry(L, H, N, 1);
  outline(1).forEach(([x, z, a], i) => {
    for (const n of [i, N + 1 + i]) {
      done.attributes.position.setX(n, x - cx);
      done.attributes.position.setZ(n, z - cz);
      done.attributes.normal.setXYZ(n, Math.sin(a), 0, Math.cos(a));
    }
  });
  const packed = new THREE.Mesh(done, outer);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < 2; j++) {
      if (i === 1 && j === 1) continue;
      const [x, z] = slot(i, j), t = new THREE.Group(), a = packed.clone(), b = lid.clone();
      a.position.y = 0.05 + H / 2;
      a.rotation.y = o.size.round ? ((i * 2 + j * 3) % 4) * 0.35 - 0.4 : 0;
      b.position.y = 0.05 + H - lidDepth * 0.55;
      a.castShadow = b.castShadow = true;
      t.add(a, b);
      t.position.set(x, 0, z);
      carton.add(t);
    }
  root.add(carton);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  let p = 0, target = 0, from = 0, began = 0, span = 0, turn = 0, spin = 0, frame = 0, dead = false, lastBend = -1;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function pose() {
    const coat = step(p, 3), ink = step(p, 4), gloss = step(p, 5), roll = step(p, 6), box = step(p, 7);
    paint(1 - step(p, 2.6), coat, ink);
    outer.clearcoat = gloss;
    outer.roughness = mix(0.46, 0.24, gloss);
    inner.color.set("#cfd6db").lerp(new THREE.Color(o.inside), coat);
    const t = ease(clamp(roll / 0.72));
    if (t !== lastBend) {
      lastBend = t;
      const line = outline(t), pos = geo.attributes.position, nor = geo.attributes.normal;
      for (let i = 0; i <= N; i++)
        for (let row = 0; row < 2; row++) {
          const n = row * (N + 1) + i, [x, z, a] = line[i];
          pos.setX(n, x);
          pos.setZ(n, z);
          nor.setXYZ(n, Math.sin(a), 0, Math.cos(a));
        }
      pos.needsUpdate = nor.needsUpdate = true;
      geo.computeBoundingSphere();
    }
    // Lying on the bed at first, standing once it is a tin.
    const lie = 1 - ease(clamp(roll / 0.6));
    sheet.rotation.x = -1.12 * lie;
    sheet.position.set(-cx * t, 0, -cz * t);
    const caps = ease(clamp((roll - 0.7) / 0.3));
    lid.visible = base.visible = roll > 0.62;
    lid.position.y = H / 2 - lidDepth * 0.55 + (1 - caps) * 0.75;
    base.position.y = -H / 2 - (1 - caps) * 0.5;
    const hold = step(p, 2) * (1 - clamp(roll * 3));
    stack.visible = hold > 0.01;
    stack.position.z = -0.02 - (1 - hold) * 1.4;
    plain.transparent = hold < 1;
    plain.opacity = hold;
    const chip = clamp(1 - Math.abs(p - 1));
    chips.visible = chip > 0.01;
    chips.scale.setScalar(ease(chip) || 0.001);
    chips.position.z = 0.35 + 0.35 * chip;
    const film = clamp(1 - Math.abs(p - 2));
    films.visible = film > 0.01;
    films.children.forEach((f, i) => {
      f.position.z = 0.15 + (i + 1) * 0.42 * ease(film);
      f.children[0].material.opacity = 0.26 * film;
      f.children[1].material.opacity = 0.95 * film;
    });
    const pass = p > 3 && p < 6 ? p - Math.floor(p) : 0;
    roller.visible = pass > 0;
    if (pass) {
      const s = Math.floor(p);
      roller.position.set((ease(pass) - 0.5) * L, 0, 0.25);
      roller.material.color.set(s === 3 ? o.coat : s === 4 ? (o.inks.length ? inks[0] : "#5b6b78") : "#e8f2f8");
    }
    const lowerY = H / 2 + 0.06;
    const up = Math.sin(Math.PI * box) * (H * 0.9);
    const [sx, sz] = slot(1, 1);
    body.position.set(sx * box, mix(mix(0.95, H / 2 + 0.05, 1 - lie), lowerY, box) + up, sz * box);
    carton.visible = box > 0.01;
    carton.position.y = (1 - ease(clamp(box * 2))) * -2.5;
    carton.traverse((m) => m.isMesh && (m.castShadow = box > 0.5));
    body.rotation.y = turn * t * (1 - box) + (1 - box) * t * -0.35;
    root.rotation.y = turn * (1 - t * (1 - box)) + mix(0, -0.42, box);
    const flat = 1 - t;
    const aspect = camera.aspect;
    // Step back early enough for the carton and the raised films.
    const packing = ease(clamp(box * 2.2));
    const need = Math.max(mix(mix(L * (1.14 + 0.24 * film), W * 1.9, t), cw * 1.75, packing) / aspect, mix(mix(H * 1.9, H * 1.7, t), (H + cd) * 1.2, packing));
    const dist = need / 2 / Math.tan((camera.fov * Math.PI) / 360) + 1;
    const high = mix(mix(0.72, 0.28, t), 0.62, box);
    const look = mix(mix(0.95, H * 0.52, t), H * 0.42, box);
    camera.position.set(0, look + Math.sin(high) * dist, Math.cos(high) * dist);
    camera.lookAt(0, look, 0);
    renderer.render(scene, camera);
  }
  function tick(now) {
    frame = 0;
    if (dead) return;
    if (p !== target) {
      const t = clamp((now - began) / span);
      p = t >= 1 ? target : mix(from, target, span > 1500 ? t : ease(t));
      options.onMove?.(p);
    }
    if (Math.abs(spin) > 0.0005) {
      turn += spin;
      spin *= 0.94;
    } else spin = 0;
    pose();
    if (p !== target || spin) draw();
  }
  const draw = () => {
    if (!frame && !dead) frame = requestAnimationFrame(tick);
  };
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!frame) pose();
  });
  resize.observe(canvas);
  let grab = null;
  const down = (e) => {
    grab = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (grab == null) return;
    const d = (e.clientX - grab) * 0.009;
    grab = e.clientX;
    turn += d;
    spin = still.matches ? 0 : d * 0.6;
    draw();
  };
  const up = () => (grab = null);
  const lost = (e) => {
    e.preventDefault();
    dead = true;
    options.onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  return {
    go(stage, instant, ms) {
      target = clamp(stage, 0, 8);
      if (instant || still.matches) {
        p = target;
        options.onMove?.(p);
      }
      from = p;
      began = performance.now();
      span = ms || Math.min(5000, 700 + 1100 * Math.abs(target - p));
      draw();
    },
    get position() {
      return p;
    },
    dispose() {
      dead = true;
      canvas.removeEventListener("webglcontextlost", lost);
      cancelAnimationFrame(frame);
      resize.disconnect();
      scene.traverse((m) => {
        m.geometry?.dispose();
        [].concat(m.material || []).forEach((x) => x.dispose());
      });
      map.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

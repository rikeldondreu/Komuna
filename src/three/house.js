// The house: every component is generated procedurally and registered with an
// assembly so it flies into place at its moment in the scroll timeline.
//
// Room: 10 m (x: -5..5) × 7 m (z: -3.5..3.5) × 3 m high. Front (z = +3.5) is a
// steel-and-glass wall so the camera can look in and finally walk inside.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { InstancedAssembly, ObjectAssembly, schedule, explode, rand, range, ease } from './assembly.js';

export { T } from './timeline.js';

const W = 5, D = 3.5, H = 3;           // half width, half depth, height
const SD = 0.14, ST = 0.038;           // stud depth / thickness (2x6)
const IN = W - SD;                     // interior face x = ±4.86
const BACK_IN = -D + SD;               // interior face of back wall z = -3.36
const DW = 0.0127;                     // drywall thickness

// Openings, in each wall's own coordinate along the wall (s) and height (y)
const OPENINGS = {
  back: [{ s0: -0.9, s1: 0.9, y0: 1.1, y1: 2.3 }],
  left: [{ s0: -1.6, s1: 1.6, y0: 0.6, y1: 2.5 }],
  right: [{ s0: 0.4, s1: 1.4, y0: 0, y1: 2.2 }],
};

const unitBox = new THREE.BoxGeometry(1, 1, 1);

export function buildHouse(scene, mat, quality) {
  const motion = quality.reducedMotion ? 0.12 : 1;
  const root = new THREE.Group();
  root.name = 'house';
  scene.add(root);
  const updaters = [];
  const objects = new ObjectAssembly();
  updaters.push((p) => objects.update(p));

  const inst = (items, material, opts) => {
    const a = new InstancedAssembly(unitBox, material, items, opts);
    root.add(a.mesh);
    updaters.push((p) => a.update(p));
    return a;
  };

  // ---------------------------------------------------------------- slab
  const slab = new THREE.Mesh(unitBox, mat.concrete);
  slab.scale.set(10.4, 0.4, 7.4);
  slab.position.set(0, -0.2, 0);
  slab.receiveShadow = true;
  root.add(slab);
  updaters.push((p) => {
    const t = ease.outCubic(range(p, 0.13, 0.2));
    slab.visible = t > 0;
    slab.position.y = -0.2 - (1 - t) * 0.6;
    slab.scale.x = 10.4 * (0.6 + 0.4 * t);
    slab.scale.z = 7.4 * (0.6 + 0.4 * t);
  });

  // ---------------------------------------------------------------- framing
  // wall descriptors: map (s, y) -> world, member sizes
  const walls = {
    back: { s0: -W, s1: W, place: (s, y, len, horiz) => ({ pos: [s, y, -D + SD / 2], scale: horiz ? [len, ST, SD] : [ST, len, SD] }), hscale: (len, h) => [len, h, SD] },
    left: { s0: -D + SD, s1: D, place: (s, y, len, horiz) => ({ pos: [-W + SD / 2, y, s], scale: horiz ? [SD, ST, len] : [SD, len, ST] }), hscale: (len, h) => [SD, h, len] },
    right: { s0: -D + SD, s1: D, place: (s, y, len, horiz) => ({ pos: [W - SD / 2, y, s], scale: horiz ? [SD, ST, len] : [SD, len, ST] }), hscale: (len, h) => [SD, h, len] },
  };
  const studs = [], plates = [];
  const vert = (wall, s, y0, y1) => { const it = walls[wall].place(s, (y0 + y1) / 2, y1 - y0, false); it.wall = wall; studs.push(it); };
  const horiz = (wall, s0, s1, y0, h, list = plates) => {
    const it = walls[wall].place((s0 + s1) / 2, y0 + h / 2, s1 - s0, true);
    it.scale = walls[wall].hscale(s1 - s0, h);
    it.wall = wall; list.push(it); return it;
  };
  const studTop = H - 2 * ST;
  for (const name of Object.keys(walls)) {
    const w = walls[name];
    const ops = OPENINGS[name];
    horiz(name, w.s0, w.s1, 0, ST);                 // bottom plate
    horiz(name, w.s0, w.s1, H - 2 * ST, ST);        // top plate
    horiz(name, w.s0, w.s1, H - ST, ST);            // double top plate
    for (let s = w.s0 + ST / 2; s <= w.s1 - ST / 2 + 1e-6; s += 0.406) {
      const o = ops.find((o) => s > o.s0 - 0.06 && s < o.s1 + 0.06);
      if (!o) { vert(name, s, ST, studTop); continue; }
      if (o.y0 > 0.05) vert(name, s, ST, o.y0 - ST);        // cripple under sill
      vert(name, s, o.y1 + 0.24, studTop);                   // cripple over header
    }
    for (const o of ops) {
      vert(name, o.s0 - 0.06, ST, studTop); vert(name, o.s1 + 0.06, ST, studTop);   // king studs
      vert(name, o.s0 - 0.022, ST, o.y1); vert(name, o.s1 + 0.022, ST, o.y1);       // jack studs
      horiz(name, o.s0 - 0.08, o.s1 + 0.08, o.y1, 0.24);                            // header
      if (o.y0 > 0.05) horiz(name, o.s0, o.s1, o.y0 - ST, ST);                      // sill
    }
  }
  // ceiling joists + front beam (LVL)
  const joists = [];
  for (let x = -W + 0.3; x <= W - 0.3 + 1e-6; x += 0.6) joists.push({ pos: [x, H + 0.118, (BACK_IN + D) / 2 - 0.0], scale: [ST, 0.235, D - BACK_IN] });
  const beam = [{ pos: [0, H - 0.15, D - 0.09], scale: [2 * IN, 0.3, 0.18] }];
  // timing: plates first, studs sweep around the room, headers, then joists
  const angleOrder = (it) => (Math.atan2(it.pos[2], it.pos[0]) + Math.PI) / (2 * Math.PI);
  const bottoms = plates.filter((it) => it.pos[1] < 0.1);
  const uppers = plates.filter((it) => it.pos[1] >= 0.1);
  schedule(bottoms, 0.155, 0.2, { dur: 0.5 });
  schedule(studs, 0.17, 0.262, { dur: 0.2, orderFn: angleOrder });
  schedule(uppers, 0.235, 0.278, { dur: 0.45, orderFn: (it) => it.pos[1] / H });
  schedule(beam, 0.262, 0.285, { dur: 1 });
  schedule(joists, 0.268, 0.298, { dur: 0.3, orderFn: (it) => (it.pos[0] + W) / (2 * W) });
  [...bottoms, ...studs, ...uppers, ...joists, ...beam].forEach((it) => explode(it, { dist: 5, lift: 3.5, spin: 1.6, motion }));
  joists.forEach((it) => { it.from.offset.set(0, 4 * motion, 0); });
  inst(studs, mat.pineV, { name: 'studs' });
  inst([...plates, ...joists], mat.pineH, { name: 'plates' });
  inst(beam, mat.lvl, { name: 'beam' });

  // ---------------------------------------------------------------- drywall
  const panels = [];
  const wallPanels = (name, sA, sB, toWorld) => {
    for (let s = sA; s < sB - 0.01; s += 1.22) {
      const e = Math.min(sB, s + 1.22);
      let rects = [[s, e, 0, H]];
      for (const o of OPENINGS[name]) rects = rects.flatMap((r) => subtract(r, o));
      rects.forEach((r) => { const it = toWorld(r); it.wall = name; panels.push(it); });
    }
  };
  const dwWall = { back: 0xece6dc, left: 0xd9d0c1, right: 0x1e283d };
  wallPanels('back', -IN, IN, ([a, b, y0, y1]) => ({ pos: [(a + b) / 2, (y0 + y1) / 2, BACK_IN + DW / 2], scale: [b - a - 0.003, y1 - y0, DW], color: dwWall.back }));
  wallPanels('left', BACK_IN + DW, D, ([a, b, y0, y1]) => ({ pos: [-IN + DW / 2, (y0 + y1) / 2, (a + b) / 2], scale: [DW, y1 - y0, b - a - 0.003], color: dwWall.left }));
  wallPanels('right', BACK_IN + DW, D, ([a, b, y0, y1]) => ({ pos: [IN - DW / 2, (y0 + y1) / 2, (a + b) / 2], scale: [DW, y1 - y0, b - a - 0.003], color: dwWall.right }));
  const wallOrder = { left: 0, back: 1, right: 2 };
  schedule(panels, 0.31, 0.43, {
    dur: 0.16,
    orderFn: (it) => {
      const s = it.wall === 'back' ? (it.pos[0] + W) / (2 * W) : it.wall === 'left' ? (D - it.pos[2]) / (2 * D) : (it.pos[2] + D) / (2 * D);
      return (wallOrder[it.wall] + s) / 3;
    },
  });
  panels.forEach((it) => {
    const inward = it.wall === 'back' ? [0, 0, 1] : it.wall === 'left' ? [1, 0, 0] : [-1, 0, 0];
    explode(it, { dir: inward, dist: 3.2, lift: 1.4, spin: 0.5, motion });
  });
  inst(panels, mat.drywall, { name: 'drywall' });
  updaters.push((p) => { mat.drywall.userData.uPaint.value = -0.06 + range(p, 0.455, 0.545) * 1.12; });

  // ---------------------------------------------------------------- floor planks
  const planks = [];
  const PW = 0.19;
  let row = 0;
  for (let z = BACK_IN + PW / 2; z < D; z += PW, row++) {
    let x = -IN + (row * 0.53 % 1.4) - 1.4;
    while (x < IN) {
      const len = rand(1.1, 2.1);
      const x0 = Math.max(x, -IN), x1 = Math.min(x + len, IN);
      if (x1 - x0 > 0.05) {
        const tone = rand(0.82, 1.08);
        planks.push({ pos: [(x0 + x1) / 2, 0.0075, Math.min(z, D - PW / 2)], scale: [x1 - x0 - 0.004, 0.015, PW - 0.003], color: new THREE.Color(tone, tone * rand(0.96, 1.0), tone * rand(0.92, 1.0)), row });
      }
      x += len;
    }
  }
  const rows = row;
  schedule(planks, 0.47, 0.585, { dur: 0.1, orderFn: (it) => (it.row + (it.pos[0] + W) / (2 * W) * 0.8) / (rows + 0.8) });
  planks.forEach((it) => { it.from = { offset: new THREE.Vector3(0, 0.9 * motion + 0.05, 0.25 * motion), rot: [0.5 * motion, 0, rand(-0.2, 0.2) * motion] }; it.arc = 0.1; });
  inst(planks, mat.oak, { name: 'floor', castShadow: false });

  // ---------------------------------------------------------------- trim (baseboards, casings, crown)
  const trims = [];
  const tz = BACK_IN + DW, lx = -IN + DW, rx = IN - DW;
  const base = (h, y, t) => {
    trims.push({ pos: [0, y, tz + t / 2], scale: [2 * IN - 2 * DW, h, t] });
    trims.push({ pos: [lx + t / 2, y, (tz + D) / 2], scale: [t, h, D - tz] });
    trims.push({ pos: [rx - t / 2, y, (tz + 0.4) / 2], scale: [t, h, 0.4 - tz] });
    trims.push({ pos: [rx - t / 2, y, (1.4 + D) / 2], scale: [t, h, D - 1.4] });
  };
  base(0.13, 0.08, 0.016);        // baseboards
  base(0.09, H - 0.045, 0.03);    // crown
  // window + door casings
  const casing = (wall, o) => {
    const w = 0.07, t = 0.02;
    const put = (s, y, ls, ly) => {
      if (wall === 'back') trims.push({ pos: [s, y, tz + t / 2], scale: [ls, ly, t] });
      else if (wall === 'left') trims.push({ pos: [lx + t / 2, y, s], scale: [t, ly, ls] });
      else trims.push({ pos: [rx - t / 2, y, s], scale: [t, ly, ls] });
    };
    put(o.s0 - w / 2, (o.y0 + o.y1) / 2, w, o.y1 - o.y0);
    put(o.s1 + w / 2, (o.y0 + o.y1) / 2, w, o.y1 - o.y0);
    put((o.s0 + o.s1) / 2, o.y1 + w / 2, o.s1 - o.s0 + 2 * w, w);
    if (o.y0 > 0.05) put((o.s0 + o.s1) / 2, o.y0 - w / 2, o.s1 - o.s0 + 2 * w, w);
  };
  casing('back', OPENINGS.back[0]); casing('left', OPENINGS.left[0]); casing('right', OPENINGS.right[0]);
  schedule(trims, 0.55, 0.6, { dur: 0.4 });
  trims.forEach((it) => explode(it, { dist: 0.9, lift: 0.5, spin: 0.2, motion }));
  inst(trims, mat.trim, { name: 'trim', castShadow: false });

  // ---------------------------------------------------------------- helpers for unique objects
  const add = (obj, t0, t1, opts = {}) => {
    root.add(obj);
    const item = { t0, t1 };
    explode(Object.assign(item, { pos: obj.position.toArray() }), { dist: 2.4, lift: 1.6, spin: 0.7, motion, ...opts });
    if (opts.from) item.from = { offset: new THREE.Vector3(...opts.from).multiplyScalar(motion), rot: (opts.fromRot || [0, 0, 0]).map((r) => r * motion) };
    objects.add(obj, item);
    return obj;
  };
  const box = (w, h, d, material, { r = 0, cast = true } = {}) => {
    const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    return mesh;
  };
  const at = (obj, x, y, z, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; return obj; };
  const group = (...children) => { const g = new THREE.Group(); children.forEach((c) => g.add(c)); return g; };

  // ---------------------------------------------------------------- kitchen
  const kz = BACK_IN + DW;           // face of back wall
  const LD = 0.6, LH = 0.87;
  // lower run x -3.6..3.6 in 0.6 units
  const lowers = [];
  for (let i = 0, x = -3.6; x < 3.6 - 0.01; x += 0.6, i++) lowers.push({ x: x + 0.3, i });
  lowers.forEach(({ x, i }) => {
    const carcass = group(at(box(0.598, 0.75, LD - 0.02, mat.navy), 0, 0.1 + 0.375, 0), at(box(0.598, 0.1, LD - 0.08, mat.rubber, { cast: false }), 0, 0.05, -0.03));
    add(at(carcass, x, 0, kz + LD / 2 - 0.01), 0.605 + i * 0.0032, 0.645 + i * 0.0032, { dir: [0, 0, 1], dist: 2.2, lift: 0.4 });
    const front = box(0.586, 0.735, 0.02, mat.navy, { r: 0.006 });
    const handle = at(box(0.012, 0.012, 0.32, mat.brass, { cast: false }), 0.2, 0.3, 0.025); handle.rotation.x = Math.PI / 2;
    const doorG = group(front, handle);
    add(at(doorG, x, 0.1 + 0.375, kz + LD + 0.0), 0.635 + i * 0.003, 0.672 + i * 0.003, { from: [rand(-0.3, 0.3), 0.6, 1.8], fromRot: [0, rand(-1.2, 1.2), 0] });
  });
  // countertops + backsplash
  const counterL = box(7.24, 0.04, 0.64, mat.marble, { r: 0.006 });
  add(at(counterL, 0, LH + 0.02, kz + 0.32), 0.66, 0.692, { from: [0, 2.2, 0.6] });
  const splashL = box(2.69, 0.58, 0.015, mat.marble); add(at(splashL, -2.245, LH + 0.04 + 0.29, kz + 0.008), 0.675, 0.705, { from: [0, 0, 1.5] });
  const splashR = box(2.69, 0.58, 0.015, mat.marble); add(at(splashR, 2.245, LH + 0.04 + 0.29, kz + 0.008), 0.678, 0.708, { from: [0, 0, 1.5] });
  const splashC = box(1.8, 0.19, 0.015, mat.marble); add(at(splashC, 0, LH + 0.04 + 0.095, kz + 0.008), 0.68, 0.71, { from: [0, 0, 1.5] });
  // sink + faucet
  const sink = box(0.7, 0.012, 0.42, mat.steel, { cast: false }); add(at(sink, 0, LH + 0.041, kz + 0.33), 0.69, 0.715, { from: [0, 1.2, 0] });
  const faucet = new THREE.Group();
  const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.32, 16), mat.brass); fStem.position.y = 0.16;
  const fArc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 10, 24, Math.PI), mat.brass); fArc.position.set(0, 0.32, 0.1); fArc.rotation.y = Math.PI / 2;
  faucet.add(fStem, fArc);
  add(at(faucet, 0, LH + 0.04, kz + 0.08), 0.7, 0.722, { from: [0, 1.2, 0.4] });
  // cooktop + hood
  const cook = box(0.76, 0.008, 0.5, mat.blackGlass, { cast: false }); add(at(cook, -2.4, LH + 0.044, kz + 0.32), 0.69, 0.715, { from: [0, 1.2, 0] });
  const hood = new THREE.Group();
  const hoodBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.62, 0.45, 4, 1), mat.brass); hoodBody.rotation.y = Math.PI / 4; hoodBody.scale.z = 0.62; hoodBody.position.y = 0.225; hoodBody.castShadow = true;
  const chimney = box(0.3, H - 2.05 - 0.45, 0.25, mat.brass); chimney.position.y = 0.45 + (H - 2.05 - 0.45) / 2;
  hood.add(hoodBody, chimney);
  add(at(hood, -2.4, 2.05, kz + 0.28), 0.685, 0.72, { from: [0, 2.5, 0.5] });
  // uppers
  const upperRuns = [[-3.6, -2.95], [-1.85, -1.1], [1.1, 3.6]];
  let ui = 0;
  for (const [a, b] of upperRuns) {
    const n = Math.max(1, Math.round((b - a) / 0.62));
    const w = (b - a) / n;
    for (let k = 0; k < n; k++, ui++) {
      const x = a + w * (k + 0.5);
      const ug = group(at(box(w - 0.004, 0.9, 0.34, mat.lightOak, { r: 0.005 }), 0, 0, 0));
      const pull = at(box(0.1, 0.012, 0.012, mat.brass, { cast: false }), 0, -0.4, 0.178); ug.add(pull);
      add(at(ug, x, 1.47 + 0.45, kz + 0.17), 0.648 + ui * 0.004, 0.69 + ui * 0.004, { from: [0, 0.5, 2], fromRot: [0.5, 0, 0] });
    }
  }
  // LED strip under uppers
  const ledMat = mat.bulb.clone(); ledMat.color.set(0x000000);
  for (const [a, b] of upperRuns) { const s = box(b - a - 0.04, 0.008, 0.02, ledMat, { cast: false }); add(at(s, (a + b) / 2, 1.465, kz + 0.3), 0.7, 0.72, { from: [0, -0.3, 0] }); }
  // tall pantry / fridge column
  for (let k = 0; k < 2; k++) {
    const w = (IN - DW - 3.6) / 2;
    const col = group(at(box(w - 0.004, 2.55, 0.64, mat.navy, { r: 0.006 }), 0, 0, 0));
    const pull = at(box(0.014, 0.9, 0.014, mat.brass, { cast: false }), k === 0 ? w / 2 - 0.06 : -w / 2 + 0.06, 0.05, 0.33); col.add(pull);
    add(at(col, 3.6 + w * (k + 0.5), 1.275 + 0.02, kz + 0.32), 0.612 + k * 0.01, 0.655 + k * 0.01, { from: [2, 0.3, 1.2], fromRot: [0, -0.6, 0] });
  }
  // island with marble waterfall
  const iz = -1.1;
  const islandBody = box(3.1, 0.86, 0.9, mat.navy, { r: 0.008 });
  add(at(islandBody, 0, 0.43, iz), 0.625, 0.67, { from: [0, -1.2, 0] });
  const islandTop = box(3.3, 0.05, 1.05, mat.marble, { r: 0.006 });
  add(at(islandTop, 0, 0.885, iz), 0.665, 0.7, { from: [0, 2.4, 0], fromRot: [0, 0.4, 0] });
  for (const sx of [-1, 1]) {
    const fall = box(0.05, 0.86, 1.05, mat.marble, { r: 0.006 });
    add(at(fall, sx * 1.625, 0.43, iz), 0.672, 0.705, { from: [sx * 1.8, 0.2, 0] });
  }
  // stools
  [-0.95, 0, 0.95].forEach((x, i) => {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.07, 32), mat.leather); seat.position.y = 0.68; seat.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 8, 32), mat.brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.28;
    g.add(seat, ring);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.66, 8), mat.brass);
      leg.position.set(Math.cos(a) * 0.15, 0.33, Math.sin(a) * 0.15); leg.castShadow = true; g.add(leg);
    }
    add(at(g, x, 0, iz + 0.78), 0.765 + i * 0.01, 0.8 + i * 0.01, { from: [0, 2, 1], fromRot: [0, 2, 0] });
  });

  // ---------------------------------------------------------------- windows, door, front glazing
  const frame = (w, h, depth = 0.06) => {
    const g = new THREE.Group();
    const s = 0.045;
    [[0, h / 2 - s / 2, w, s], [0, -h / 2 + s / 2, w, s], [-w / 2 + s / 2, 0, s, h], [w / 2 - s / 2, 0, s, h]].forEach(([x, y, a, b]) => {
      const m = box(a, b, depth, mat.steel); m.position.set(x, y, 0); g.add(m);
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - s, h - s), mat.glass); g.add(glass);
    return g;
  };
  { // back window
    const o = OPENINGS.back[0];
    const f = frame(o.s1 - o.s0, o.y1 - o.y0);
    f.add(at(box(0.03, o.y1 - o.y0, 0.05, mat.steel), 0, 0, 0));
    add(at(f, 0, (o.y0 + o.y1) / 2, -D + SD / 2), 0.615, 0.65, { from: [0, 0, -2.5] });
  }
  { // left window: 3 lites
    const o = OPENINGS.left[0];
    const f = frame(o.s1 - o.s0, o.y1 - o.y0);
    [-0.53, 0.53].forEach((s) => f.add(at(box(0.03, o.y1 - o.y0, 0.05, mat.steel), s, 0, 0)));
    f.rotation.y = Math.PI / 2;
    add(at(f, -W + SD / 2, (o.y0 + o.y1) / 2, 0, Math.PI / 2), 0.62, 0.655, { from: [-2.5, 0, 0] });
  }
  { // entry door (right wall): walnut slab + long brass pull
    const o = OPENINGS.right[0];
    const g = new THREE.Group();
    const slab = box(0.05, o.y1 - 0.01, o.s1 - o.s0 - 0.01, mat.walnut, { r: 0.006 }); slab.position.y = (o.y1 - 0.01) / 2;
    const pull = box(0.02, 1.1, 0.02, mat.brass); pull.position.set(-0.05, 1.05, -0.38);
    g.add(slab, pull);
    add(at(g, W - SD / 2, 0, (o.s0 + o.s1) / 2), 0.655, 0.695, { from: [2.6, 0.4, 0], fromRot: [0, 1.2, 0] });
  }
  // (front is left open as an architectural cut-away so the camera can glide inside)

  // ---------------------------------------------------------------- ceiling (appears as we move inside)
  const ceil = [];
  for (let x = -IN; x < IN - 0.01; x += 2.44) for (let z = BACK_IN; z < D - 0.01; z += 1.22) {
    const x1 = Math.min(IN, x + 2.44), z1 = Math.min(D, z + 1.22);
    ceil.push({ pos: [(x + x1) / 2, H - DW / 2, (z + z1) / 2], scale: [x1 - x - 0.003, DW, z1 - z - 0.003], color: 0xf3efe8 });
  }
  schedule(ceil, 0.79, 0.845, { dur: 0.3, orderFn: (it) => (D - it.pos[2]) / (2 * D) });
  ceil.forEach((it) => { it.from = { offset: new THREE.Vector3(0, 2.2 * motion + 0.05, 0), rot: [rand(-0.3, 0.3) * motion, 0, rand(-0.3, 0.3) * motion] }; });
  inst(ceil, mat.drywall, { name: 'ceiling', castShadow: true, receiveShadow: true });

  // ---------------------------------------------------------------- furniture & decor
  // rug
  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.012, 2.5), mat.rug); rug.receiveShadow = true;
  add(at(rug, -2.2, 0.021, 1.95), 0.755, 0.79, { from: [0, 1.4, 0], fromRot: [0, 0.6, 0] });
  // sofa (facing the kitchen)
  const sofa = new THREE.Group();
  const sb = box(2.6, 0.32, 0.98, mat.fabric, { r: 0.06 }); sb.position.y = 0.22;
  const sback = box(2.6, 0.46, 0.24, mat.fabric, { r: 0.09 }); sback.position.set(0, 0.58, 0.37);
  const armL = box(0.24, 0.5, 0.98, mat.fabric, { r: 0.09 }); armL.position.set(-1.18, 0.38, 0);
  const armR = armL.clone(); armR.position.x = 1.18;
  const c1 = box(1.06, 0.16, 0.74, mat.fabric, { r: 0.07 }); c1.position.set(-0.54, 0.45, -0.08);
  const c2 = c1.clone(); c2.position.x = 0.54;
  const p1 = box(0.48, 0.42, 0.14, mat.fabricDark, { r: 0.07 }); p1.position.set(-0.78, 0.68, 0.18); p1.rotation.set(-0.25, 0.25, 0.06);
  sofa.add(sb, sback, armL, armR, c1, c2, p1);
  for (const lx2 of [-1.2, 1.2]) for (const lz of [-0.42, 0.42]) { const leg = box(0.05, 0.06, 0.05, mat.brass, { cast: false }); leg.position.set(lx2, 0.03, lz); sofa.add(leg); }
  sofa.rotation.y = 0;
  add(at(sofa, -2.15, 0, 2.86), 0.765, 0.81, { from: [-1.5, 2.2, 1.5], fromRot: [0, -0.8, 0.2] });
  // coffee table: marble top, walnut drum
  const ct = new THREE.Group();
  const cTop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.045, 48), mat.marble); cTop.position.y = 0.4; cTop.castShadow = true;
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.38, 48), mat.walnut); cBase.position.y = 0.19; cBase.castShadow = true;
  const vase = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.09, 0.08], [0.05, 0.2], [0.04, 0.24]].map(([a, b]) => new THREE.Vector2(a, b)), 24), mat.ceramic); vase.position.set(0.15, 0.425, 0.05);
  ct.add(cTop, cBase, vase);
  add(at(ct, -2.2, 0, 1.75), 0.775, 0.815, { from: [0, 2.4, 0], fromRot: [0, 1.5, 0] });
  // armchair (cognac leather)
  const ac = new THREE.Group();
  const aSeat = box(0.86, 0.28, 0.82, mat.leather, { r: 0.08 }); aSeat.position.y = 0.3;
  const aBack = box(0.86, 0.5, 0.18, mat.leather, { r: 0.08 }); aBack.position.set(0, 0.62, -0.34); aBack.rotation.x = -0.12;
  const aArmL = box(0.14, 0.34, 0.8, mat.leather, { r: 0.06 }); aArmL.position.set(-0.38, 0.5, 0);
  const aArmR = aArmL.clone(); aArmR.position.x = 0.38;
  ac.add(aSeat, aBack, aArmL, aArmR);
  for (const ax of [-0.36, 0.36]) for (const az of [-0.34, 0.34]) { const l = box(0.04, 0.16, 0.04, mat.walnut, { cast: false }); l.position.set(ax, 0.08, az); ac.add(l); }
  add(at(ac, -3.95, 0, 1.55, Math.PI / 2 - 0.3), 0.78, 0.82, { from: [-2, 1.5, 0], fromRot: [0, 1.2, 0] });
  // arc floor lamp
  const lamp = new THREE.Group();
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 32), mat.marble); lBase.position.y = 0.02; lBase.castShadow = true;
  const arc = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.04, 0), new THREE.Vector3(0, 1.4, 0), new THREE.Vector3(0.3, 2.05, 0), new THREE.Vector3(1.0, 2.1, 0), new THREE.Vector3(1.45, 1.8, 0)]);
  const lArc = new THREE.Mesh(new THREE.TubeGeometry(arc, 64, 0.012, 8), mat.brass); lArc.castShadow = true;
  const lShade = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat.shade); lShade.position.set(1.45, 1.72, 0);
  const lIn = new THREE.Mesh(new THREE.SphereGeometry(0.195, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat.shadeInner); lIn.position.copy(lShade.position);
  const lBulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 8), mat.bulb); lBulb.position.set(1.45, 1.68, 0);
  lamp.add(lBase, lArc, lShade, lIn, lBulb);
  add(at(lamp, -4.5, 0, 2.2, Math.PI / 4), 0.79, 0.83, { from: [0, 3, 0] });
  // dining table + chairs + pendant
  const dt = new THREE.Group();
  const dTop = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.045, 48), mat.walnut); dTop.position.y = 0.75; dTop.castShadow = true;
  const dPed = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.32, 0.72, 32), mat.walnut); dPed.position.y = 0.36; dPed.castShadow = true;
  dt.add(dTop, dPed);
  add(at(dt, 2.75, 0, 2.0), 0.77, 0.81, { from: [1.5, 2.2, 0.5], fromRot: [0, -1.4, 0] });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const ch = new THREE.Group();
    const seat = box(0.46, 0.06, 0.44, mat.fabricDark, { r: 0.025 }); seat.position.y = 0.46;
    const back = box(0.46, 0.38, 0.05, mat.walnut, { r: 0.02 }); back.position.set(0, 0.7, 0.21); back.rotation.x = 0.08;
    ch.add(seat, back);
    for (const cx of [-0.2, 0.2]) for (const cz of [-0.18, 0.18]) { const l = box(0.03, 0.44, 0.03, mat.walnut, { cast: false }); l.position.set(cx, 0.22, cz); ch.add(l); }
    ch.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    add(at(ch, 2.75 + Math.cos(a) * 0.82, 0, 2.0 + Math.sin(a) * 0.82, -a - Math.PI / 2), 0.785 + k * 0.006, 0.825 + k * 0.006, { from: [Math.cos(a) * 2, 1.4, Math.sin(a) * 2], fromRot: [0, 2, 0] });
  }
  // plant in the back-left corner
  const plant = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.5, 32), mat.ceramic); pot.position.y = 0.25; pot.castShadow = true;
  plant.add(pot);
  const leafGeo = new THREE.SphereGeometry(0.16, 12, 8); leafGeo.scale(0.35, 0.05, 1);
  for (let k = 0; k < 34; k++) {
    const leaf = new THREE.Mesh(leafGeo, mat.plant);
    const a = rand(0, Math.PI * 2), h = rand(0.6, 1.9), r = rand(0.05, 0.38) * (1.4 - h / 2);
    leaf.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    leaf.rotation.set(rand(-0.9, 0.9), a, rand(-0.6, 0.6));
    leaf.castShadow = true; plant.add(leaf);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.5, 6), mat.walnut); stem.position.y = 1.15; plant.add(stem);
  add(at(plant, -4.35, 0, -2.75), 0.8, 0.84, { from: [0, 2.4, 0], fromRot: [0, 2, 0] });
  // artwork
  const art1 = group(at(box(0.92, 1.14, 0.03, mat.walnut), 0, 0, 0), at(new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.06), mat.art), 0, 0, 0.016));
  add(at(art1, -IN + DW + 0.03, 1.65, 2.55, Math.PI / 2), 0.81, 0.845, { from: [1.2, 0, 0], fromRot: [0, 0.8, 0] });
  const art2 = group(at(box(1.3, 0.94, 0.03, mat.walnut), 0, 0, 0), at(new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.86), mat.art), 0, 0, 0.016));
  add(at(art2, IN - DW - 0.03, 1.6, -1.2, -Math.PI / 2), 0.815, 0.85, { from: [-1.2, 0, 0], fromRot: [0, -0.8, 0] });

  // ---------------------------------------------------------------- lighting fixtures + lights
  const lights = [];
  const pendant = (x, y, z, kind, i) => {
    const g = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, H - y, 8), mat.brass); rod.position.y = (H - y) / 2;
    g.add(rod);
    if (kind === 'globe') {
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 16), mat.globe); g.add(gl);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.05, 16), mat.brass); cap.position.y = 0.15; g.add(cap);
    } else {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2.4), mat.shade);
      const shIn = new THREE.Mesh(new THREE.SphereGeometry(0.335, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2.4), mat.shadeInner);
      sh.position.y = -0.2; shIn.position.y = -0.2; g.add(sh, shIn);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 8), mat.bulb); b.position.y = -0.02; g.add(b);
    }
    add(at(g, x, y, z), 0.775 + i * 0.008, 0.815 + i * 0.008, { from: [0, 2.5, 0] });
    return g;
  };
  [-0.95, 0, 0.95].forEach((x, i) => pendant(x, 2.05, iz, 'globe', i));
  pendant(2.75, 2.15, 2.0, 'dome', 3);

  const warm = 0xffb46b;
  const mkLight = (x, y, z, power, dist, onAt) => {
    const l = new THREE.PointLight(warm, 0, dist, 2);
    l.position.set(x, y, z);
    l.userData = { power, onAt };
    root.add(l); lights.push(l);
    return l;
  };
  if (quality.tier === 'low') {
    mkLight(0, 1.9, iz, 6, 7, 0.83);
    mkLight(-2.5, 1.9, 2.3, 4, 6, 0.85);
  } else {
    [-0.95, 0, 0.95].forEach((x, i) => mkLight(x, 1.9, iz, 2.4, 5, 0.83 + i * 0.008));
    mkLight(2.75, 1.85, 2.0, 3.2, 5, 0.856);
    mkLight(-3.47, 1.55, 1.17, 2.6, 5, 0.862);   // arc lamp
    mkLight(0, 1.35, kz + 0.45, 1.8, 3.5, 0.87);  // under-cabinet wash
  }

  // recessed ceiling cans
  const cans = [];
  for (const x of [-3.2, -1.1, 1.1, 3.2]) for (const z of [-2.0, 0.6, 2.6]) cans.push([x, z]);
  const canGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.01, 24);
  const canMesh = new THREE.InstancedMesh(canGeo, mat.bulb, cans.length);
  cans.forEach(([x, z], i) => canMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, H - DW - 0.004, z)));
  root.add(canMesh);

  updaters.push((p) => {
    canMesh.visible = p > 0.845;
    const on = (at0) => {
      const t = range(p, at0, at0 + 0.025);
      // a quick, deterministic flicker as each fixture "switches on"
      const flick = t > 0 && t < 0.6 ? (Math.sin(p * 2900 + at0 * 100) > 0.2 ? 1 : 0.25) : 1;
      return ease.smooth(t) * flick;
    };
    for (const l of lights) l.intensity = l.userData.power * on(l.userData.onAt);
    mat.globe.emissiveIntensity = 2.2 * on(0.83);
    mat.bulb.emissiveIntensity = 4 * on(0.855);
    mat.shadeInner.emissiveIntensity = 1.2 * on(0.856);
    ledMat.emissiveIntensity = 0;
    ledMat.emissive.setHex(0xffc27a);
    ledMat.emissiveIntensity = 3 * on(0.87);
  });

  return {
    root,
    update(p) { for (const u of updaters) u(p); },
  };
}

// remove a rectangular opening from a panel rect [s0, s1, y0, y1]
function subtract(r, o) {
  const [a, b, y0, y1] = r;
  if (o.s1 <= a || o.s0 >= b || o.y1 <= y0 || o.y0 >= y1) return [r];
  const out = [];
  if (o.s0 > a) out.push([a, o.s0, y0, y1]);
  if (o.s1 < b) out.push([o.s1, b, y0, y1]);
  const ca = Math.max(a, o.s0), cb = Math.min(b, o.s1);
  if (o.y0 > y0) out.push([ca, cb, y0, o.y0]);
  if (o.y1 < y1) out.push([ca, cb, o.y1, y1]);
  return out;
}

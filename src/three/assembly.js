// Scroll-scrubbed "exploded view" assembly.
// Every piece has a final transform and an exploded start transform. Given the
// global scroll progress p (0..1) each piece computes where it is, so the whole
// build is a pure function of p: it plays forward and reverses perfectly.
import * as THREE from 'three';

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const range = (p, a, b) => clamp01((p - a) / (b - a));
export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  smooth: (t) => t * t * (3 - 2 * t),
};

// Seeded random so the explosion looks identical on every visit.
let _s = 42;
export const rand = (a = 0, b = 1) => { _s = (_s * 16807) % 2147483647; return a + ((_s - 1) / 2147483646) * (b - a); };

const CENTER = new THREE.Vector3(0, 1.2, 0);

/**
 * Give every item a time window inside [start, end].
 * order: a number 0..1 per item (e.g. normalised x, or row index) controls the stagger.
 */
export function schedule(items, start, end, { dur = 0.3, orderFn = (it, i, n) => i / Math.max(1, n - 1) } = {}) {
  const span = end - start;
  const d = span * dur;
  items.forEach((it, i) => {
    const o = clamp01(orderFn(it, i, items.length));
    it.t0 = start + (span - d) * o;
    it.t1 = it.t0 + d;
  });
  return items;
}

/** Default explosion: push outward from the house centre, lift up, add a spin. */
export function explode(item, { dist = 4, lift = 3, spin = 1.2, dir = null, motion = 1 } = {}) {
  const p = new THREE.Vector3(...item.pos);
  const out = dir ? new THREE.Vector3(...dir).normalize() : p.clone().sub(CENTER).setY(0).normalize();
  if (!isFinite(out.x)) out.set(0, 0, 1);
  item.from = {
    offset: out.multiplyScalar(dist * motion * rand(0.7, 1.3)).add(new THREE.Vector3(rand(-0.6, 0.6) * motion, lift * motion * rand(0.6, 1.3), rand(-0.6, 0.6) * motion)),
    rot: [rand(-spin, spin) * motion, rand(-spin, spin) * motion, rand(-spin, spin) * motion],
  };
  return item;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _s3 = new THREE.Vector3(), _e = new THREE.Euler();

function pose(item, t, outPos, outQuat) {
  const e = ease.outExpo(t);
  const er = ease.inOutCubic(t);
  outPos.set(...item.pos);
  if (item.from) {
    const k = 1 - e;
    outPos.x += item.from.offset.x * k;
    outPos.y += item.from.offset.y * k + Math.sin(Math.PI * e) * (item.arc ?? 0.6) * (item.from.offset.length() > 0.01 ? 1 : 0);
    outPos.z += item.from.offset.z * k;
  }
  _e.set(...(item.rot || [0, 0, 0]));
  outQuat.setFromEuler(_e);
  if (item.from) {
    _e.set(item.from.rot[0], item.from.rot[1], item.from.rot[2]);
    _q0.setFromEuler(_e).premultiply(outQuat);
    outQuat.slerp(_q0, 1 - er); // from exploded rotation to final
  }
}

/** Many same-shaped pieces drawn in one draw call (studs, panels, planks…). Uses a unit geometry scaled per instance. */
export class InstancedAssembly {
  constructor(geometry, material, items, { castShadow = true, receiveShadow = true, name = '' } = {}) {
    this.items = items;
    this.mesh = new THREE.InstancedMesh(geometry, material, items.length);
    this.mesh.name = name;
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = receiveShadow;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    items.forEach((it, i) => { if (it.color) this.mesh.setColorAt(i, new THREE.Color(it.color)); });
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this._last = -1;
  }
  update(p) {
    if (p === this._last) return;
    this._last = p;
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const t = range(p, it.t0, it.t1);
      if (t <= 0) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); continue; }
      pose(it, t, _p, _q);
      const pop = ease.outCubic(Math.min(1, t / 0.18));
      _s3.set(it.scale[0] * pop, it.scale[1] * pop, it.scale[2] * pop);
      _m.compose(_p, _q, _s3);
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Unique objects (sofa, island, lamps…): animates an Object3D's transform the same way. */
export class ObjectAssembly {
  constructor() { this.entries = []; this._last = -1; }
  add(object, item) {
    item.pos = item.pos || object.position.toArray();
    item.rot = item.rot || [object.rotation.x, object.rotation.y, object.rotation.z];
    item.scale = object.scale.toArray();
    this.entries.push({ object, item });
    return object;
  }
  update(p) {
    if (p === this._last) return;
    this._last = p;
    for (const { object, item } of this.entries) {
      const t = range(p, item.t0, item.t1);
      object.visible = t > 0;
      if (!object.visible) continue;
      pose(item, t, object.position, object.quaternion);
      const pop = ease.outCubic(Math.min(1, t / 0.18));
      object.scale.set(item.scale[0] * pop, item.scale[1] * pop, item.scale[2] * pop);
    }
  }
}

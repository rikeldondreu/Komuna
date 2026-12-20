// Cinematic camera rail: Catmull-Rom splines for position and look-at target,
// keyed to scroll progress. Continuous velocity between keys = no "stops".
import * as THREE from 'three';

const KEYS = [
  // p      position               target
  [0.00, [0.0, 2.6, 15.0], [0.0, 2.0, 0.0]],
  [0.10, [3.5, 4.4, 13.0], [0.0, 1.4, 0.0]],
  [0.20, [9.0, 7.5, 10.5], [0.0, 0.8, 0.0]],
  [0.30, [-6.5, 6.4, 10.0], [0.0, 1.1, 0.0]],
  [0.40, [4.8, 2.6, 10.5], [-0.6, 1.3, -1.5]],
  [0.50, [0.3, 4.2, 10.2], [0.0, 0.4, -1.0]],
  [0.60, [-5.5, 3.6, 8.6], [0.2, 1.0, -1.6]],
  [0.70, [3.0, 1.95, 6.8], [-0.4, 1.2, -2.2]],
  [0.80, [0.4, 1.75, 5.4], [-0.4, 1.25, -1.8]],
  [0.88, [-2.0, 1.62, 4.0], [0.0, 1.15, -1.8]],
  [1.00, [-4.2, 1.55, 3.2], [0.9, 1.05, -1.7]],
];

export function createCameraRig(camera) {
  const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
  const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[2])), false, 'centripetal');
  const n = KEYS.length - 1;
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), off = new THREE.Vector3();

  // map global progress → curve parameter so that each key lands exactly on its p
  function u(p) {
    for (let i = 1; i < KEYS.length; i++) {
      if (p <= KEYS[i][0]) {
        const a = KEYS[i - 1][0], b = KEYS[i][0];
        return (i - 1 + (p - a) / (b - a)) / n;
      }
    }
    return 1;
  }

  return {
    update(p, pointer, time, reduced) {
      const k = u(Math.min(1, Math.max(0, p)));
      posCurve.getPoint(k, pos);
      tgtCurve.getPoint(k, tgt);
      if (!reduced) {
        // gentle hand-held drift + pointer parallax (smaller once inside the house)
        const amp = p > 0.8 ? 0.35 : 1;
        off.set(pointer.x * 0.45 * amp + Math.sin(time * 0.21) * 0.06, pointer.y * 0.25 * amp + Math.sin(time * 0.33) * 0.04, 0);
        off.applyQuaternion(camera.quaternion);
        pos.add(off);
      }
      camera.position.copy(pos);
      camera.lookAt(tgt);
    },
  };
}

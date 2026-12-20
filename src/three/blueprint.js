// Stage 1: a glowing architectural blueprint floats in the dark, gold wall
// outlines rise out of it like a hologram, then it swings down and settles
// onto the foundation as the plan the framing is built on.
import * as THREE from 'three';
import { blueprintCanvas, tex } from './textures.js';
import { range, ease } from './assembly.js';

export function buildBlueprint(scene, quality) {
  const group = new THREE.Group();
  group.name = 'blueprint';
  scene.add(group);

  const map = tex.toTexture(blueprintCanvas(quality.tier === 'low' ? 1024 : 2048), { aniso: quality.aniso });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const size = 12.8; // the canvas draws 1 m = 160 px on 2048 px
  const planeMat = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), planeMat);
  plane.rotation.x = -Math.PI / 2;
  plane.renderOrder = 1;
  group.add(plane);

  // glowing frame edge
  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(size, size)),
    new THREE.LineBasicMaterial({ color: 0x8fc2ff, transparent: true, opacity: 0.6 }),
  );
  edge.rotation.x = -Math.PI / 2;
  group.add(edge);

  // holographic wall outlines that extrude upward from the plan
  const holo = new THREE.Group();
  const holoMat = new THREE.LineBasicMaterial({ color: 0xffbd0d, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const wallBox = (w, h, d, x, y, z) => {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), holoMat);
    l.position.set(x, y, z); holo.add(l);
  };
  wallBox(10, 3, 0.14, 0, 1.5, -3.43);
  wallBox(0.14, 3, 7, -4.93, 1.5, 0);
  wallBox(0.14, 3, 7, 4.93, 1.5, 0);
  wallBox(1.8, 1.2, 0.2, 0, 1.7, -3.43);    // back window
  wallBox(0.2, 1.9, 3.2, -4.93, 1.55, 0);   // left window
  wallBox(0.2, 2.2, 1.0, 4.93, 1.1, 0.9);   // door
  wallBox(3.2, 0.9, 1.0, 0, 0.45, -1.1);    // island
  wallBox(7.2, 0.9, 0.6, 0, 0.45, -3.06);   // kitchen run
  group.add(holo);

  // a scan line that sweeps across the sheet
  const scanMat = new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(size, 0.05), scanMat);
  scan.rotation.x = -Math.PI / 2;
  scan.position.y = 0.01;
  group.add(scan);

  const A = { pos: new THREE.Vector3(0, 2.0, 0), rot: new THREE.Euler(1.12, -0.32, 0.06), s: 0.52 };
  const B = { pos: new THREE.Vector3(0, 0.006, 0), rot: new THREE.Euler(0, 0, 0), s: 1 };
  const qa = new THREE.Quaternion().setFromEuler(A.rot), qb = new THREE.Quaternion().setFromEuler(B.rot);

  return {
    group,
    update(p, time) {
      const t = ease.inOutCubic(range(p, 0.1, 0.205));
      const idle = (1 - t) * (quality.reducedMotion ? 0 : 1);
      group.position.lerpVectors(A.pos, B.pos, t);
      group.position.y += Math.sin(time * 0.8) * 0.08 * idle;
      group.quaternion.slerpQuaternions(qa, qb, t);
      group.rotateY(Math.sin(time * 0.3) * 0.04 * idle);
      group.scale.setScalar(A.s + (B.s - A.s) * t);

      const fade = 1 - range(p, 0.2, 0.3);
      planeMat.opacity = 0.95 * fade;
      edge.material.opacity = 0.6 * fade;
      group.visible = fade > 0.001;

      holo.scale.y = Math.max(0.0001, ease.outCubic(range(p, 0.035, 0.12)));
      holoMat.opacity = 0.9 * (1 - range(p, 0.16, 0.24)) * (0.85 + 0.15 * Math.sin(time * 3));
      holo.visible = holoMat.opacity > 0.01 && p > 0.03;

      const sweep = (time * 0.18) % 1;
      scan.position.z = (sweep - 0.5) * size;
      scanMat.opacity = 0.55 * fade * (1 - range(p, 0.12, 0.2)) * Math.sin(sweep * Math.PI);
    },
  };
}

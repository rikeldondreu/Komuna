// Stage-driven lighting rig, ground, floating dust and volumetric sun shafts.
import * as THREE from 'three';
import { range, ease } from './assembly.js';

const lerp = (a, b, t) => a + (b - a) * t;
// piecewise-linear keyframe sampler: keys = [[p, value], ...]
function keyed(keys, p) {
  if (p <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i][0]) {
      const t = ease.smooth((p - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
      const a = keys[i - 1][1], b = keys[i][1];
      return Array.isArray(a) ? a.map((v, k) => lerp(v, b[k], t)) : lerp(a, b, t);
    }
  }
  return keys[keys.length - 1][1];
}

export function buildAtmosphere(scene, renderer, quality) {
  // ---------- background + fog
  scene.background = new THREE.Color(0x04070e);
  scene.fog = new THREE.FogExp2(0x04070e, 0.028);

  // ---------- ground: dark, slightly glossy studio floor + fading grid
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(60, 64),
    new THREE.MeshStandardMaterial({ color: 0x0a0f1b, roughness: 0.62, metalness: 0.35 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.4;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(60, 120, 0x2a4a8a, 0x15264a);
  grid.position.y = -0.395;
  grid.material.transparent = true;
  grid.material.depthWrite = false;
  scene.add(grid);

  // ---------- lights
  const hemi = new THREE.HemisphereLight(0x8fa8ff, 0x0a0d16, 0.3);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  sun.target.position.set(0, 0.5, 0);
  scene.add(sun, sun.target);

  const rim = new THREE.DirectionalLight(0x4d74ff, 1.2);
  rim.position.set(-3, 6, -12);
  scene.add(rim);

  const spot = new THREE.SpotLight(0xffbd0d, 0, 22, 0.5, 0.7, 1.2);
  spot.position.set(0, 9, 4);
  spot.target.position.set(0, 1.5, 0);
  scene.add(spot, spot.target);

  // ---------- environment reflections (studio HDR generated in-engine)
  // TODO (optional): swap for a real HDRI from polyhaven.com for richer reflections.
  scene.environmentIntensity = 0.2;

  // ---------- volumetric sun shafts through the left window
  const sunEnd = new THREE.Vector3(-10, 5, 2.5);
  const dir = sunEnd.clone().multiplyScalar(-1).normalize();
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 }, uColor: { value: new THREE.Color(0xffc98a) } },
    vertexShader: `
      attribute float along; attribute float across;
      varying float vAlong; varying float vAcross; varying vec3 vWP;
      void main(){ vAlong = along; vAcross = across; vec4 wp = modelMatrix*vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `
      uniform float uTime; uniform float uIntensity; uniform vec3 uColor;
      varying float vAlong; varying float vAcross; varying vec3 vWP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        float fall = pow(1.0 - vAlong, 1.6) * smoothstep(0.0, 0.06, vAlong);
        float side = smoothstep(0.0, 0.35, vAcross) * smoothstep(1.0, 0.65, vAcross);
        float n = 0.75 + 0.25 * sin(vWP.y * 3.0 + vWP.z * 2.0 + uTime * 0.6);
        float a = fall * side * n * uIntensity * 0.16;
        if (vWP.y < 0.0) discard;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  });
  const shafts = new THREE.Group();
  const L = 7;
  const lites = [[-1.57, -0.56], [-0.5, 0.5], [0.56, 1.57]];
  for (const [z0, z1] of lites) {
    const x = -4.86, y0 = 0.62, y1 = 2.48;
    const c = [new THREE.Vector3(x, y0, z0), new THREE.Vector3(x, y1, z0), new THREE.Vector3(x, y1, z1), new THREE.Vector3(x, y0, z1)];
    const far = c.map((v) => v.clone().addScaledVector(dir, L));
    // build 4 quads (prism sides) + 2 cross planes for a fuller volume
    const pos = [], along = [], across = [];
    const quad = (a, b, cc, d, acA, acB) => {
      [a, b, cc, a, cc, d].forEach((v, i) => { pos.push(v.x, v.y, v.z); });
      along.push(0, 0, 1, 0, 1, 1);
      across.push(acA, acB, acB, acA, acB, acA);
    };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(c[i], c[j], far[j], far[i], 0, 1); }
    const mid = (a, b) => a.clone().lerp(b, 0.5);
    quad(mid(c[0], c[1]), mid(c[3], c[2]), mid(far[3], far[2]), mid(far[0], far[1]), 0, 1);
    quad(mid(c[0], c[3]), mid(c[1], c[2]), mid(far[1], far[2]), mid(far[0], far[3]), 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
    g.setAttribute('across', new THREE.Float32BufferAttribute(across, 1));
    const m = new THREE.Mesh(g, shaftMat);
    m.renderOrder = 5; m.frustumCulled = false;
    shafts.add(m);
  }
  scene.add(shafts);

  // ---------- floating dust / embers
  const N = quality.particles;
  const pPos = new Float32Array(N * 3), pSeed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 16;
    pPos[i * 3 + 1] = Math.random() * 6;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    pSeed[i] = Math.random();
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pg.setAttribute('seed', new THREE.BufferAttribute(pSeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.6 }, uPR: { value: renderer.getPixelRatio() }, uWarm: { value: 0 } },
    vertexShader: `
      attribute float seed; uniform float uTime; uniform float uPR; varying float vSeed;
      void main(){
        vec3 p = position;
        p.x += sin(uTime * 0.12 + seed * 40.0) * 0.4;
        p.y = mod(p.y + uTime * (0.03 + seed * 0.05), 6.0);
        p.z += cos(uTime * 0.1 + seed * 30.0) * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.2 + seed * 2.4) * uPR * (6.0 / -mv.z);
        vSeed = seed;
      }`,
    fragmentShader: `
      uniform float uOpacity; uniform float uWarm; varying float vSeed;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * uOpacity * (0.35 + vSeed * 0.65);
        vec3 c = mix(vec3(0.6, 0.75, 1.0), vec3(1.0, 0.8, 0.45), uWarm);
        gl_FragColor = vec4(c * a, a);
      }`,
  });
  const dust = new THREE.Points(pg, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // ---------- keyframes (scroll progress → look)
  const sunPos = [[0, [-6, 12, 9]], [0.3, [-7, 11, 8]], [0.5, [-9, 7, 4]], [0.75, [-10, 5, 2.5]], [1, [-10, 4.2, 2.5]]];
  const sunInt = [[0, 0.15], [0.14, 0.4], [0.22, 2.2], [0.6, 2.6], [0.78, 2.4], [0.9, 1.5], [1, 1.25]];
  const sunCol = [[0, [0.85, 0.9, 1]], [0.4, [1, 0.95, 0.88]], [0.7, [1, 0.83, 0.62]], [1, [1, 0.62, 0.36]]];
  const hemiInt = [[0, 0.2], [0.2, 0.45], [0.6, 0.55], [0.85, 0.3], [1, 0.25]];
  const envInt = [[0, 0.12], [0.25, 0.4], [0.6, 0.55], [0.85, 0.32], [1, 0.3]];
  const rimInt = [[0, 1.6], [0.3, 1.0], [0.7, 0.5], [1, 0.3]];
  const spotInt = [[0, 40], [0.12, 40], [0.25, 0]];
  const shaftInt = [[0, 0], [0.42, 0], [0.55, 0.8], [0.8, 1], [0.9, 0.85], [1, 0.8]];
  const fogD = [[0, 0.04], [0.3, 0.03], [0.75, 0.024], [1, 0.022]];

  return {
    update(p, time) {
      sun.position.fromArray(keyed(sunPos, p));
      sun.intensity = keyed(sunInt, p);
      const sc = keyed(sunCol, p); sun.color.setRGB(sc[0], sc[1], sc[2]);
      hemi.intensity = keyed(hemiInt, p);
      rim.intensity = keyed(rimInt, p);
      spot.intensity = keyed(spotInt, p);
      scene.environmentIntensity = keyed(envInt, p);
      scene.fog.density = keyed(fogD, p);
      grid.material.opacity = 0.35 * (1 - range(p, 0.2, 0.4));
      grid.visible = grid.material.opacity > 0.005;
      shaftMat.uniforms.uIntensity.value = keyed(shaftInt, p);
      shaftMat.uniforms.uTime.value = time;
      shafts.visible = shaftMat.uniforms.uIntensity.value > 0.001;
      dustMat.uniforms.uTime.value = quality.reducedMotion ? 0 : time;
      dustMat.uniforms.uWarm.value = range(p, 0.4, 0.8);
      dustMat.uniforms.uOpacity.value = 0.7 - range(p, 0.3, 0.5) * 0.35 + range(p, 0.75, 0.9) * 0.2;
    },
    setPixelRatio(pr) { dustMat.uniforms.uPR.value = pr; },
  };
}

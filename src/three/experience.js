import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createMaterials } from './materials.js';
import { buildHouse } from './house.js';
import { buildBlueprint } from './blueprint.js';
import { buildAtmosphere } from './atmosphere.js';
import { createCameraRig } from './camera.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export class Experience {
  constructor(canvas, quality) {
    this.canvas = canvas;
    this.quality = quality;
    this.target = 0;      // progress requested by scroll
    this.progress = 0;    // damped progress actually rendered
    this.pointer = new THREE.Vector2();
    this.pointerTarget = new THREE.Vector2();
    this.running = false;
    this.visible = true;
    this.inView = true;
  }

  /** Builds everything in small steps so the loader can show real progress. */
  async init(onProgress = () => {}) {
    const q = this.quality;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: q.tier !== 'low', powerPreference: 'high-performance', alpha: false }));
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, q.maxDPR);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = q.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    onProgress(0.1); await nextFrame();

    const scene = (this.scene = new THREE.Scene());
    const camera = (this.camera = new THREE.PerspectiveCamera(38, 1, 0.05, 120));
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    onProgress(0.2); await nextFrame();

    this.atmosphere = buildAtmosphere(scene, renderer, q);
    this.blueprint = buildBlueprint(scene, q);
    onProgress(0.35); await nextFrame();

    const mat = (this.materials = createMaterials(q));
    onProgress(0.65); await nextFrame();

    this.house = buildHouse(scene, mat, q);
    this.rig = createCameraRig(camera);
    onProgress(0.8); await nextFrame();

    // post-processing: bloom on the gold, lights and blueprint glow
    this.composer = null;
    if (q.bloom) {
      const composer = (this.composer = new EffectComposer(renderer));
      composer.addPass(new RenderPass(scene, camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.55, 0.82);
      composer.addPass(this.bloom);
      composer.addPass(new OutputPass());
    }

    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (!q.reducedMotion) {
      window.addEventListener('pointermove', (e) => {
        this.pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
      }, { passive: true });
    }
    document.addEventListener('visibilitychange', () => { this.visible = !document.hidden; });

    // warm up: render every stage once so shaders compile before the user scrolls
    for (const p of [0, 0.25, 0.5, 0.7, 0.9, 1]) { this.apply(p, 0); }
    renderer.compile(scene, camera);
    this.apply(0, 0);
    this.render();
    onProgress(1);
  }

  setProgress(p) { this.target = Math.min(1, Math.max(0, p)); }

  apply(p, time) {
    this.blueprint.update(p, time);
    this.house.update(p);
    this.atmosphere.update(p, time);
    this.rig.update(p, this.pointer, time, this.quality.reducedMotion);
    if (this.bloom) {
      // the blueprint and the lights-on moment get a stronger glow
      const glow = 0.55 * (1 - Math.min(1, p / 0.25)) + 0.18 + 0.32 * Math.min(1, Math.max(0, (p - 0.82) / 0.1));
      this.bloom.strength = glow;
    }
    this.renderer.toneMappingExposure = 1.0 + 0.12 * Math.min(1, Math.max(0, (p - 0.85) / 0.15));
  }

  render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const aspect = w / h;
    this.camera.aspect = aspect;
    // portrait screens: widen the lens so the house still fits
    this.camera.fov = aspect < 1 ? Math.min(68, 38 / Math.pow(aspect, 0.75)) : 38;
    // portrait: frame the subject in the upper part of the screen, leaving room for the copy below
    if (aspect < 1) this.camera.setViewOffset(w, h, 0, h * 0.16, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(w, h);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    const timer = new THREE.Timer();
    timer.connect?.(document);
    let frames = 0, acc = 0, checked = false;
    const loop = (now) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      timer.update(now);
      const dt = Math.min(timer.getDelta(), 0.1);
      if (!this.visible || !this.inView) return;
      const time = timer.getElapsed();

      // damp scroll progress for a weighty, cinematic feel (instant when reduced motion)
      const k = this.quality.reducedMotion ? 1 : 1 - Math.exp(-dt * 5.5);
      this.progress += (this.target - this.progress) * k;
      if (Math.abs(this.target - this.progress) < 1e-5) this.progress = this.target;
      this.pointer.lerp(this.pointerTarget, 1 - Math.exp(-dt * 3));

      this.apply(this.progress, time);
      this.render();

      // adaptive quality: if the first ~2 s run slow, lower the pixel ratio once
      if (!checked) {
        frames++; acc += dt;
        if (acc > 2) {
          checked = true;
          const fps = frames / acc;
          if (fps < 38 && this.pixelRatio > 1) {
            this.pixelRatio = Math.max(1, this.pixelRatio * 0.7);
            this.renderer.setPixelRatio(this.pixelRatio);
            this.atmosphere.setPixelRatio(this.pixelRatio);
            this.resize();
          }
        }
      }
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
}

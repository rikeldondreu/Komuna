import * as THREE from 'three';
import { woodCanvas, oakCanvas, marbleCanvas, drywallCanvas, fabricCanvas, rugCanvas, artCanvas, fbm, tex } from './textures.js';

export function createMaterials(quality) {
  const T = (c, o) => tex.toTexture(c, { aniso: quality.aniso, ...o });
  const size = quality.texSize;

  const pine = woodCanvas({ size });
  const pineV = T(pine);
  pineV.center.set(0.5, 0.5); pineV.rotation = Math.PI / 2; // grain along V for studs
  const pineH = T(pine);
  const oak = T(oakCanvas(size));
  const walnut = T(woodCanvas({ size, base: [120, 78, 50], dark: [58, 34, 20], lines: 7, knots: false, seed: 3 }));
  const lightOak = T(woodCanvas({ size, base: [206, 170, 126], dark: [150, 110, 70], lines: 8, knots: false, seed: 11 }));
  const marble = T(marbleCanvas(Math.min(1024, size * 2)));
  const drywall = T(drywallCanvas(size));
  const concrete = T((() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d'); const img = ctx.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const x = i % 256, y = (i / 256) | 0; const v = 92 + fbm(x / 20, y / 20, 4) * 50; img.data.set([v, v, v + 4, 255], i * 4); }
    ctx.putImageData(img, 0, 0); return c;
  })(), { repeat: [4, 3] });

  const m = {
    pineV: new THREE.MeshStandardMaterial({ map: pineV, roughness: 0.78 }),
    pineH: new THREE.MeshStandardMaterial({ map: pineH, roughness: 0.78 }),
    lvl: new THREE.MeshStandardMaterial({ map: pineH, color: 0xd9a865, roughness: 0.7 }),
    concrete: new THREE.MeshStandardMaterial({ map: concrete, color: 0x8a8f99, roughness: 0.92 }),
    drywall: makePaintMaterial(drywall),
    oak: new THREE.MeshPhysicalMaterial({ map: oak, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.38 }),
    navy: new THREE.MeshPhysicalMaterial({ color: 0x1c263d, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    lightOak: new THREE.MeshStandardMaterial({ map: lightOak, roughness: 0.55 }),
    walnut: new THREE.MeshPhysicalMaterial({ map: walnut, roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    marble: new THREE.MeshPhysicalMaterial({ map: marble, roughness: 0.14, clearcoat: 0.7, clearcoatRoughness: 0.08 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd8a84a, metalness: 1, roughness: 0.24 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.7, roughness: 0.38 }),
    stainless: new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 1, roughness: 0.22 }),
    blackGlass: new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.08, clearcoat: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd6ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }),
    fabric: new THREE.MeshStandardMaterial({ map: T(fabricCanvas(256), { repeat: [3, 3] }), roughness: 0.95 }),
    fabricDark: new THREE.MeshStandardMaterial({ map: T(fabricCanvas(256, [70, 78, 96]), { repeat: [3, 3] }), roughness: 0.95 }),
    leather: new THREE.MeshPhysicalMaterial({ color: 0x8a5531, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
    rug: new THREE.MeshStandardMaterial({ map: T(rugCanvas(512)), roughness: 1 }),
    art: new THREE.MeshStandardMaterial({ map: T(artCanvas()), roughness: 0.8 }),
    plant: new THREE.MeshStandardMaterial({ color: 0x2f5a3a, roughness: 0.7, side: THREE.DoubleSide }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.35 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0x302820, emissive: 0xffc070, emissiveIntensity: 0, roughness: 0.3 }),
    globe: new THREE.MeshPhysicalMaterial({ color: 0xfff2dc, emissive: 0xffb860, emissiveIntensity: 0, roughness: 0.15, transmission: 0, transparent: true, opacity: 0.92 }),
    ledStrip: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    shade: new THREE.MeshStandardMaterial({ color: 0x14161b, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide }),
    shadeInner: new THREE.MeshStandardMaterial({ color: 0xfff0d8, emissive: 0xffb860, emissiveIntensity: 0, side: THREE.BackSide }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.9 }),
  };
  return m;
}

/**
 * Drywall that gets painted by a scroll-driven "sweep" running around the room.
 * Unpainted: taped/mudded drywall texture. Painted: the per-instance colour (instanceColor).
 */
export function makePaintMaterial(map) {
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
  mat.userData.uPaint = { value: -0.1 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = mat.userData.uPaint;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFenixWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fwp = instanceMatrix * fwp;
        #endif
        vFenixWP = (modelMatrix * fwp).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFenixWP;\nuniform float uPaint;')
      .replace('#include <color_fragment>', `
        float s;
        if (vFenixWP.x < -4.6) s = (3.5 - vFenixWP.z) / 6.86 * 0.33;
        else if (vFenixWP.x > 4.6) s = 0.67 + (vFenixWP.z + 3.36) / 6.86 * 0.33;
        else s = 0.33 + (vFenixWP.x + 4.86) / 9.72 * 0.34;
        s += (1.0 - vFenixWP.y / 3.0) * 0.02;
        float m = 1.0 - smoothstep(uPaint - 0.03, uPaint, s);
        #if defined( USE_COLOR )
          vec3 painted = vColor.rgb * (0.96 + 0.04 * diffuseColor.r);
          // a thin wet "roller edge"
          float edge = smoothstep(uPaint - 0.03, uPaint - 0.012, s) * m;
          diffuseColor.rgb = mix(diffuseColor.rgb, painted * (1.0 + edge * 0.25), m);
        #endif
      `);
  };
  mat.customProgramCacheKey = () => 'fenix-paint';
  return mat;
}

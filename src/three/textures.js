// Procedural canvas textures: no image downloads are needed for the prototype.
// Each can be swapped for photo-scanned PBR textures later (see README → External assets).
import * as THREE from 'three';

// ---------- noise ----------
const perm = new Uint8Array(512);
(function seed(s = 1337) {
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
})();
const fade = (t) => t * t * (3 - 2 * t);
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const h = (i, j) => perm[(perm[(xi + i) & 255] + yi + j) & 255] / 255;
  const u = fade(xf), v = fade(yf);
  const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; }
  return s;
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function toTexture(c, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
function pixels(w, h, fn) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b] = fn(x / w, y / h, x, y);
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// ---------- wood (grain runs along U) ----------
export function woodCanvas({ size = 512, base = [214, 180, 128], dark = [160, 112, 62], lines = 9, knots = true, seed = 0 } = {}) {
  return pixels(size, size, (u, v) => {
    const warp = fbm(u * 3 + seed, v * 14 + seed, 4) * 2.2;
    const ring = Math.abs(Math.sin((v * lines + warp) * Math.PI));
    let t = Math.pow(ring, 0.35);
    t = mix(t, fbm(u * 60 + seed, v * 4, 2), 0.25);
    let k = 0;
    if (knots) {
      const dx = (u - 0.68) * 5, dy = (v - 0.4) * 14;
      k = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) * 0.8;
    }
    const s = clamp01(t - k);
    const n = fbm(u * 120, v * 8, 2) * 0.12;
    return [0, 1, 2].map((c) => mix(dark[c], base[c], s) * (0.94 + n));
  });
}

// ---------- oak flooring ----------
export function oakCanvas(size = 512) {
  return woodCanvas({ size, base: [176, 128, 84], dark: [104, 66, 38], lines: 6, knots: false, seed: 7 });
}

// ---------- marble / quartz ----------
export function marbleCanvas(size = 1024) {
  return pixels(size, size, (u, v) => {
    const n = fbm(u * 4, v * 4, 5);
    const vein = Math.abs(Math.sin((u * 3 + v * 1.4 + n * 3.2) * Math.PI));
    const fine = Math.abs(Math.sin((u * 9 - v * 5 + fbm(u * 9, v * 9, 4) * 4) * Math.PI));
    const vv = Math.pow(1 - vein, 14) * 0.55 + Math.pow(1 - fine, 30) * 0.25;
    const base = 236 + fbm(u * 20, v * 20, 3) * 14;
    const gold = Math.pow(1 - vein, 40) * 0.25; // subtle warm vein
    return [base - vv * 120 + gold * 30, base - vv * 118 + gold * 10, base - vv * 110 - gold * 20];
  });
}

// ---------- drywall: paper + taped seams + screws ----------
export function drywallCanvas(size = 512) {
  const c = pixels(size, size, (u, v) => {
    const n = fbm(u * 80, v * 80, 3) * 10;
    // joint compound along the panel edges
    const e = Math.min(u, 1 - u, v, 1 - v);
    const mud = 1 - clamp01(e / 0.07);
    const blot = fbm(u * 6, v * 6, 3);
    const g = 206 + n - mud * (14 - blot * 10);
    return [g + 4 + mud * 10, g + 2 + mud * 10, g - 2 + mud * 12];
  });
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(150,150,150,0.9)';
  for (let y = 0.08; y < 1; y += 0.14) {
    for (const x of [0.04, 0.5, 0.96]) {
      ctx.beginPath(); ctx.arc(x * size, y * size, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  return c;
}

// ---------- fabric (bouclé-like) ----------
export function fabricCanvas(size = 256, color = [196, 186, 170]) {
  return pixels(size, size, (u, v, x, y) => {
    const weave = ((x % 4 < 2) ^ (y % 4 < 2)) ? 1 : 0.94;
    const n = 0.86 + fbm(u * 50, v * 50, 3) * 0.24;
    return color.map((c) => c * n * weave);
  });
}

// ---------- rug ----------
export function rugCanvas(size = 512) {
  const c = pixels(size, size, (u, v) => {
    const n = 0.9 + fbm(u * 140, v * 140, 2) * 0.2;
    const edge = Math.min(u, 1 - u, v, 1 - v);
    let col = [52, 58, 74];
    if (edge < 0.06) col = [168, 150, 120];
    else if (edge < 0.075) col = [36, 40, 52];
    else {
      const m = Math.abs(Math.sin((u + fbm(u * 3, v * 3) * 0.3) * 22)) > 0.97 ? 1 : 0;
      if (m) col = [120, 110, 92];
    }
    return col.map((x) => x * n);
  });
  return c;
}

// ---------- abstract artwork ----------
export function artCanvas(w = 512, h = 640) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1b2238'); g.addColorStop(1, '#0b0f1a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#d9cbb0';
  ctx.beginPath(); ctx.arc(w * 0.58, h * 0.4, w * 0.26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffbd0d';
  ctx.beginPath(); ctx.arc(w * 0.42, h * 0.62, w * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#eef1f7'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(w * 0.12, h * 0.86); ctx.bezierCurveTo(w * 0.4, h * 0.7, w * 0.6, h * 0.95, w * 0.9, h * 0.76); ctx.stroke();
  return c;
}

// ---------- blueprint ----------
export function blueprintCanvas(size = 2048) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const S = size;
  const bg = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.7);
  bg.addColorStop(0, '#123063'); bg.addColorStop(1, '#081a3a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
  // grid
  for (let i = 0; i <= 64; i++) {
    const p = (i / 64) * S;
    ctx.strokeStyle = i % 8 === 0 ? 'rgba(160,200,255,0.22)' : 'rgba(160,200,255,0.08)';
    ctx.lineWidth = i % 8 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
  }
  // plan: 10m x 7m room mapped into the canvas (1m = 160px)
  const m = 160, ox = S / 2 - 5 * m, oy = S / 2 - 3.5 * m;
  const X = (x) => ox + (x + 5) * m, Y = (z) => oy + (z + 3.5) * m;
  ctx.strokeStyle = '#e8f1ff'; ctx.lineWidth = 10; ctx.lineCap = 'square';
  const wall = (a, b, c2, d) => { ctx.beginPath(); ctx.moveTo(X(a), Y(b)); ctx.lineTo(X(c2), Y(d)); ctx.stroke(); };
  wall(-5, -3.5, -0.9, -3.5); wall(0.9, -3.5, 5, -3.5);           // back wall w/ window
  wall(-5, -3.5, -5, -1.6); wall(-5, 1.6, -5, 3.5);               // left wall w/ window
  wall(5, -3.5, 5, 0.4); wall(5, 1.4, 5, 3.5);                    // right wall w/ door
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 12]); wall(-5, 3.5, 5, 3.5); ctx.setLineDash([]); // glazing line
  // window glazing ticks
  ctx.strokeStyle = '#9fd0ff'; ctx.lineWidth = 4;
  wall(-0.9, -3.45, 0.9, -3.45); wall(-0.9, -3.55, 0.9, -3.55);
  wall(-4.95, -1.6, -4.95, 1.6); wall(-5.05, -1.6, -5.05, 1.6);
  // door swing
  ctx.strokeStyle = '#ffbd0d'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(X(5), Y(1.4), 1.0 * m, Math.PI, Math.PI * 1.5); ctx.stroke();
  wall(5, 1.4, 4.0, 1.4);
  // kitchen run, island, furniture outlines (gold)
  ctx.lineWidth = 3;
  const rect = (x, z, w, d) => ctx.strokeRect(X(x), Y(z), w * m, d * m);
  rect(-3.6, -3.5, 7.2, 0.62); rect(3.6, -3.5, 1.4, 0.65); rect(-1.6, -1.6, 3.2, 1.0);
  rect(-4.3, 1.0, 2.8, 0.95); rect(-4.3, 1.0, 0.95, 2.2); rect(-2.6, 1.6, 1.0, 1.0);
  ctx.beginPath(); ctx.arc(X(2.7), Y(1.9), 0.65 * m, 0, Math.PI * 2); ctx.stroke();
  // dimensions
  ctx.strokeStyle = 'rgba(232,241,255,0.7)'; ctx.fillStyle = 'rgba(232,241,255,0.85)'; ctx.lineWidth = 2;
  ctx.font = `${Math.round(S * 0.018)}px monospace`; ctx.textAlign = 'center';
  wall(-5, -4.1, 5, -4.1); ctx.fillText('10 000', X(0), Y(-4.2));
  wall(-5.6, -3.5, -5.6, 3.5);
  ctx.save(); ctx.translate(X(-5.75), Y(0)); ctx.rotate(-Math.PI / 2); ctx.fillText('7 000', 0, 0); ctx.restore();
  ctx.fillText('KITCHEN', X(0), Y(-2.4)); ctx.fillText('LIVING', X(-2.9), Y(2.6)); ctx.fillText('DINING', X(2.7), Y(3.0));
  // title block
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(232,241,255,0.6)'; ctx.strokeRect(S * 0.62, S * 0.86, S * 0.33, S * 0.1);
  ctx.fillStyle = '#ffbd0d'; ctx.font = `bold ${Math.round(S * 0.022)}px sans-serif`;
  ctx.fillText('FENIX CONTRACTING', S * 0.635, S * 0.9);
  ctx.fillStyle = 'rgba(232,241,255,0.8)'; ctx.font = `${Math.round(S * 0.014)}px monospace`;
  ctx.fillText('RESIDENCE A-01 · MAIN FLOOR PLAN', S * 0.635, S * 0.925);
  ctx.fillText('SCALE 1:50 · SHEET A-101', S * 0.635, S * 0.945);
  return c;
}

export const tex = { toTexture };

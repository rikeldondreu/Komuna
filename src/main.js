import '@fontsource-variable/inter';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './styles.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createOverlay } from './ui/overlay.js';

gsap.registerPlugin(ScrollTrigger);

// ---------------------------------------------------------------- capabilities
const params = new URLSearchParams(location.search);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('reduced');

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch { return false; }
}

function pickQuality() {
  const forced = params.get('quality');
  const mobile = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  let tier = forced || (mobile ? (cores >= 6 && mem >= 4 ? 'medium' : 'low') : cores >= 4 ? 'high' : 'medium');
  const presets = {
    high: { tier: 'high', maxDPR: 2, shadows: true, shadowMap: 2048, bloom: true, particles: 700, texSize: 512, aniso: 8 },
    medium: { tier: 'medium', maxDPR: 1.5, shadows: true, shadowMap: 1024, bloom: true, particles: 350, texSize: 512, aniso: 4 },
    low: { tier: 'low', maxDPR: 1.25, shadows: false, shadowMap: 512, bloom: false, particles: 150, texSize: 256, aniso: 2 },
  };
  return { ...(presets[tier] || presets.medium), reducedMotion, mobile };
}

// ---------------------------------------------------------------- UI bits
document.getElementById('year').textContent = new Date().getFullYear();
const loader = document.getElementById('loader');
const loaderBar = document.getElementById('loaderBar');
const loaderPct = document.getElementById('loaderPct');
const setLoad = (v) => { loaderBar.style.width = `${Math.round(v * 100)}%`; loaderPct.textContent = `${Math.round(v * 100)}%`; };
const finishLoading = () => { loader.classList.add('is-done'); document.body.classList.remove('is-loading'); };

// quote form → quote.php (Hostinger). Falls back to a helpful message on static previews.
const form = document.getElementById('quoteForm');
const status = document.getElementById('quoteStatus');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!form.reportValidity()) return;
  status.textContent = 'Sending…';
  try {
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'failed');
    form.reset();
    status.textContent = "Thank you! We'll be in touch within one business day.";
  } catch {
    // Static hosting (e.g. GitHub Pages) has no PHP: hand the request to the visitor's email app instead.
    const to = (document.querySelector('.quote__contact a[href^="mailto:"]')?.getAttribute('href') || 'mailto:').replace('mailto:', '');
    const f = Object.fromEntries(new FormData(form));
    const subject = `Quote request: ${f.type} – ${f.name}`;
    const body = `Name: ${f.name}\nEmail: ${f.email}\nPhone: ${f.phone || '-'}\nProject: ${f.type}\n\n${f.message || ''}`;
    window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    status.textContent = 'Opening your email app with your request. Just press send.';
  }
});

// ---------------------------------------------------------------- smooth scroll
let lenis = null;
if (!reducedMotion) {
  lenis = new Lenis({ duration: 1.15, smoothWheel: true, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    const el = id === '#top' ? document.body : document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(id === '#top' ? 0 : el, { duration: 1.6 });
    else (id === '#top' ? window.scrollTo(0, 0) : el.scrollIntoView());
  });
});

// ---------------------------------------------------------------- boot
const overlay = createOverlay({ reducedMotion });
const SCROLL_LENGTH = () => window.innerHeight * (reducedMotion ? 6 : 8); // how long the build takes to scroll

async function boot() {
  if (!hasWebGL()) {
    document.documentElement.classList.add('no-webgl');
    finishLoading();
    return;
  }
  const quality = pickQuality();
  document.documentElement.dataset.quality = quality.tier;
  const { Experience } = await import('./three/experience.js');
  setLoad(0.05);
  const exp = new Experience(document.getElementById('webgl'), quality);
  try {
    await exp.init(setLoad);
  } catch (err) {
    console.error(err);
    document.documentElement.classList.add('no-webgl');
    finishLoading();
    return;
  }
  window.__fenix = exp; // handy for debugging in the console
  let ready = false;

  ScrollTrigger.create({
    trigger: '.experience',
    start: 'top top',
    end: () => `+=${SCROLL_LENGTH()}`,
    pin: true,
    pinSpacing: true,
    scrub: reducedMotion ? true : 0.6,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onUpdate: (self) => { exp.setProgress(self.progress); if (ready) overlay.update(self.progress); },
  });
  // stop rendering WebGL once the experience has scrolled fully out of view
  ScrollTrigger.create({
    trigger: '#services',
    start: 'top top',
    onEnter: () => { exp.inView = false; },
    onLeaveBack: () => { exp.inView = true; },
  });

  exp.start();
  ScrollTrigger.refresh();
  setTimeout(() => { finishLoading(); ready = true; overlay.update(exp.target); }, 300);
}

boot();

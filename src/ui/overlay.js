// Stage copy + HUD, synchronised with scroll progress.
import gsap from 'gsap';
import { T } from '../three/timeline.js';

const BOUNDS = [T.blueprint, T.framing, T.drywall, T.finishes, T.kitchen, T.atmosphere, T.reveal];

/** Wrap each word of the title (keeping <em>) as .w > span for a masked rise. */
function splitWords(el) {
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const inner = document.createElement('span'); inner.textContent = part;
          w.appendChild(inner); frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) walk(child);
    });
  };
  walk(el);
}

export function createOverlay({ reducedMotion }) {
  const stages = [...document.querySelectorAll('.stage')];
  const steps = [...document.querySelectorAll('#hudSteps li')];
  const bar = document.getElementById('hudBar');
  const num = document.getElementById('hudNum');
  const hint = document.getElementById('scrollHint');
  const mobile = () => window.matchMedia('(max-width: 720px)').matches;
  stages.forEach((s) => splitWords(s.querySelector('.stage__title')));
  let current = -1;

  function show(i, dir) {
    stages.forEach((el, k) => {
      if (k === i) return;
      if (el.classList.contains('is-active')) {
        el.classList.remove('is-active');
        gsap.killTweensOf(el);
        gsap.to(el, { autoAlpha: 0, y: reducedMotion ? 0 : -24 * dir, duration: 0.45, ease: 'power2.in' });
      }
    });
    const el = stages[i];
    el.classList.add('is-active');
    gsap.killTweensOf(el);
    const words = el.querySelectorAll('.w > span');
    const fades = el.querySelectorAll('.stage__kicker, .stage__body, .stage__cta, .final-logo');
    if (reducedMotion) {
      gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, y: 0, duration: 0.4 });
      return;
    }
    const tl = gsap.timeline();
    tl.set(el, { autoAlpha: 1, y: 0 })
      .fromTo(words, { yPercent: 115, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: 0.045 }, 0.05)
      .fromTo(fades, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08 }, 0.15);
    const logo = el.querySelector('.final-logo svg');
    if (logo) tl.fromTo(logo, { scale: 0.4, rotate: -20 }, { scale: 1, rotate: 0, duration: 1.4, ease: 'expo.out' }, 0);
  }

  return {
    update(p) {
      let i = BOUNDS.findIndex(([a, b]) => p >= a && p < b);
      if (i < 0) i = p >= 1 ? 6 : 0;
      if (i !== current) {
        const dir = i > current ? 1 : -1;
        current = i;
        show(i, dir);
        steps.forEach((li, k) => { li.classList.toggle('is-active', k === i); li.classList.toggle('is-done', k < i); });
        num.textContent = String(i + 1).padStart(2, '0');
      }
      if (mobile()) { bar.style.width = `${p * 100}%`; bar.style.height = ''; }
      else { bar.style.height = `${p * 100}%`; bar.style.width = ''; }
      hint.classList.toggle('is-hidden', p > 0.01);
    },
  };
}

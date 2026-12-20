# Fenix Contracting: *The Anatomy of a Home Renovation*

A cinematic, scroll-driven 3D website. As the visitor scrolls, a house builds itself in real time. It starts as a floating blueprint, then the framing, drywall, paint, floors, kitchen and furniture assemble, the lights come on, and the camera glides inside the finished interior to a **Get a Free Quote** call to action.

Everything is rendered live with **Three.js**: no videos and no image sequences. Every board, panel and plank is a real 3D object with its own fly-in animation, driven by **GSAP ScrollTrigger**, so it plays forward and backward with the scroll.

---

## Quick start

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production files in dist/
npm run preview   # serve dist/ locally
```

Debug URL flags: `?quality=high|medium|low` forces a quality tier. `?reduced` simulates reduced motion.

---

## The sequence

| Scroll | Stage | What moves in 3D |
|---|---|---|
| 0–15 % | **Blueprint** | A glowing floor plan floats in a dark navy void. Gold holographic wall outlines extrude out of it, and a scan line sweeps the sheet. |
| 15–30 % | **Structure** | The plan swings down onto a rising concrete slab. Bottom plates land first. About 100 studs, king/jack studs, headers and sills fly in around the room. Then come the top plates, an LVL beam and the ceiling joists. |
| 30–45 % | **Drywall** | Panels (with window and door cut-outs) fly in wall by wall. They show taped and mudded seams and screw patterns. |
| 45–60 % | **Paint & flooring** | A paint "roller edge" sweeps around the room: warm white, greige, and a deep navy feature wall. Over 200 oak planks drop in row by row, then baseboards, crown and casings. |
| 60–75 % | **Kitchen & finishes** | Cabinet carcasses slide in and their doors swing on. Then the marble countertops, backsplash, waterfall island, brass hood, faucet, uppers, pantry column, steel windows and the walnut entry door. |
| 75–90 % | **Atmosphere** | The ceiling drops in. Furniture arrives: sofa, armchair, coffee table, rug, dining set, stools, plant and art. Each light flickers on in turn: globe pendants, dining dome, arc lamp, LED under-cabinet strip and recessed cans. Golden-hour sun shafts and dust fill the room while the camera moves inside. |
| 90–100 % | **Reveal** | The finished interior, with the Fenix logo and the **Get a Free Quote** button. |

Below the pinned experience are normal, crawlable sections: Services, Process and the Quote form.

---

## Project structure

```
index.html                 SEO content, stage copy, HUD, sections, JSON-LD
src/main.js                capability/quality detection, loader, Lenis + ScrollTrigger, form
src/styles.css             all styling (responsive, reduced-motion, no-WebGL fallback)
src/ui/overlay.js          stage text animations + progress HUD
src/three/timeline.js      stage windows (edit to change pacing)
src/three/experience.js    renderer, environment, bloom, render loop, adaptive quality
src/three/house.js         the procedural house: every component + its timing
src/three/assembly.js      exploded-view engine (instanced + object assemblies)
src/three/blueprint.js     floating blueprint + hologram
src/three/atmosphere.js    lights, sun/sky keyframes, volumetric shafts, dust, ground
src/three/camera.js        camera rail (Catmull-Rom keyframes per scroll position)
src/three/materials.js     PBR materials + the scroll-driven paint shader
src/three/textures.js      procedural textures (wood, oak, marble, drywall, fabric, blueprint…)
public/quote.php           form handler for Hostinger (PHP mail)
wordpress/fenix-3d-experience/   WordPress plugin (page template + shortcode)
```

### How the animation works
The whole scene is a **pure function of scroll progress `p` (0–1)**. Every piece stores its final position and a seeded "exploded" start (offset and rotation), plus a time window. Each frame, `p` is damped for a weighty feel, and each piece computes its pose: an exponential ease-out, a slight arc, and a slerped rotation. Because nothing depends on previous frames, scrolling back up un-builds the house exactly. Studs, drywall, planks, trim and ceiling are `InstancedMesh`es (one draw call each); unique objects use `ObjectAssembly`.

### Customising
- **Pacing**: `src/three/timeline.js` sets the stage windows, and `SCROLL_LENGTH` in `main.js` sets the total scroll (8 screen heights).
- **Camera moves**: `KEYS` in `src/three/camera.js` lists progress, camera position and look-at target.
- **Colours and materials**: `src/three/materials.js`. Wall paint colours are `dwWall` in `house.js`. Brand gold is `--gold` in `styles.css`.
- **Copy**: edit the `<article class="stage">` blocks in `index.html`.

---

## Performance, accessibility and fallbacks
- **Quality tiers** (auto-detected): high (desktop), medium, and low (most phones). The low tier drops shadows and bloom, and uses fewer lights, fewer particles and smaller textures. Pixel ratio is capped per tier, and it is lowered automatically if the first two seconds render below about 38 fps.
- Rendering **pauses** when the tab is hidden or the 3D section is scrolled away. Shaders are pre-compiled during the loader so stages don't stutter.
- **3D bundle is lazy-loaded** (`experience.js`, about 160 KB gzipped). The page shell is about 55 KB gzipped. There are no model, texture or video downloads: everything is generated on the device.
- **Reduced motion** (`prefers-reduced-motion`): no smooth-scroll hijack, pieces barely travel, no camera drift or parallax, and text fades instead of animating.
- **No WebGL**: the stage copy becomes a static, readable story page.
- **SEO**: real headings and text in the HTML, plus meta and Open Graph tags, JSON-LD `GeneralContractor`, `<noscript>` styles and self-hosted fonts.

---

## Deploying

### GitHub Pages (free; this repo is set up for it)
`.github/workflows/deploy-pages.yml` builds the site and publishes `dist/` on every push to `main` or `claude/festive-clarke-a568hk`.
1. **One-time:** go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. Push, or run the workflow manually from the **Actions** tab. The site goes live at **https://rikeldondreu.github.io/Komuna/**.
3. Optional custom domain: Settings → Pages → Custom domain. Then add the DNS records GitHub shows you.

GitHub Pages is static, so `quote.php` can't run there. The form falls back to opening the visitor's email app with the request prefilled. For true in-page submissions on Pages, point the form's `action` at a form service such as Formspree or Basin.

### A) Hostinger: plain upload (simplest, fastest)
1. `npm run build`
2. Upload the **contents** of `dist/` to `public_html/`, or to a sub-folder such as `public_html/experience/`. All paths are relative, so either works.
3. Edit `$TO` / `$FROM` in `quote.php` to a real mailbox on your domain.

### B) WordPress + Elementor (plugin included)
1. `npm run build`, then copy `dist/` into `wordpress/fenix-3d-experience/`. The result is `fenix-3d-experience/dist/index.html`.
2. Zip the `fenix-3d-experience` folder and upload it in **WP Admin → Plugins → Add New → Upload**. Activate it.
3. Then use one of these:
   - **Full-screen page (recommended):** create a page, set *Template → "Fenix 3D Experience (full screen)"*, publish it, and set it as the home page if you like. This page bypasses the theme for maximum performance.
   - **Inside an Elementor layout:** add a *Shortcode* widget with `[fenix_experience height="100vh"]`. It embeds in an iframe so theme CSS/JS can't break it. A scroll-pinned experience is best as its own page, though.
4. The quote form posts to the plugin's `quote.php`. To use an Elementor Form instead, replace the `<form>` in `index.html`.

---

## External assets: what to supply for production polish

The prototype is **fully functional with zero external assets**. These items are placeholders or optional upgrades:

| Item | Status | Where |
|---|---|---|
| **Official Fenix logo (SVG)** | **Required.** A placeholder flame mark is used now. | the three `.logo-mark` SVGs in `index.html` |
| **Phone, email, service area, address** | **Required.** Currently placeholders marked `TODO`. | `index.html` (quote section and JSON-LD), `public/quote.php` |
| **Services list** | Confirm. The current list is generic renovation services. | `#services` in `index.html` |
| **Open Graph share image** (1200×630) | Recommended | `<meta property="og:image">` |
| HDRI environment (e.g. a Poly Haven interior HDR, CC0) | Optional, richer reflections | `RGBELoader` in `experience.js` in place of `RoomEnvironment` |
| Photo-scanned PBR textures (oak, marble, plaster, fabric; Poly Haven / ambientCG, CC0) | Optional, more realism | swap the canvas maps in `materials.js` |
| Artist-made GLB furniture and fixtures (Draco-compressed) | Optional, for hyper-real close-ups | load with `GLTFLoader` and register through `ObjectAssembly.add()` |
| Project photos and testimonials | Recommended for conversion | new sections after `#process` |

> Note: the reference video mentioned in the brief was not received. This build follows the written brief. Share the video and the camera language, pacing and lighting can be matched to it.

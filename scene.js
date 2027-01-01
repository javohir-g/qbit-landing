// The live station of the first two screens, staged like oryzo.ai: the camera looks straight down at the station on the
// desk, then moves in and tilts to three quarters while the desk dissolves into the page.
// The desk itself (mat, tablet, loose modules, shadows, depth of field) is a picture, assets/hero_*.webp, rendered from this
// very scene by tools/bake_hero.js. The visitor sees the finished first screen at once; this file comes later and lays the
// live station exactly over the one in the picture. Where and how big it is comes from style.css: the two .slot boxes.
// three.js 0.160 (vendor/), units mm, Y up, screen-up = -Z. Models are baked by tools/bake.js.
//   QB.second / QB.drift / QB.away   which screen, the way through the second one 0..1, both left (main.js)
//   QB.poke   main.js calls it when one of them changed       QB.ready / QB.fail   the station is on / cannot be shown
//   ?p=0.4 holds the camera on its way from screen one (0) to two (1), ?sp=0.3 the drift (screenshots); ?bake hands the scene to the tool
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const QB = (window.QB = window.QB || {}), Q = new URLSearchParams(location.search);
const intro = document.querySelector('.intro'), stage = intro.querySelector('.stage-in'), hint = intro.querySelector('.hero-hint');
const pic = intro.querySelector('img.stage-hero'), glow = intro.querySelector('.stage-glow'), slots = intro.querySelectorAll('.slot');
const rad = THREE.MathUtils.degToRad, lerp = THREE.MathUtils.lerp;
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const canvas = document.createElement('canvas'); canvas.className = 'stage-gl';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;

// ---------------------------------------------------------------- light
const scene = new THREE.Scene(), ENV = 0.5;
// The reflections are a studio room, blurred for every roughness. three's PMREM generator holds the page up for half a second to work
// them out, so they come ready made (tools/bake_hero.js --env): its own 336 x 256 layout, R G B planes, 8 bits on a log scale, gzip
async function room() {
  const zip = (await fetch('assets/3d/env.bin')).body.pipeThrough(new DecompressionStream('gzip')), b = new Uint8Array(await new Response(zip).arrayBuffer());
  const w = 336, h = 256, n = w * h, d = new Uint16Array(n * 4).fill(THREE.DataUtils.toHalfFloat(1)), lin = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat(i ? 2 ** (i / 255 * 13 - 6) : 0));
  if (b.length !== n * 3) throw new Error('env.bin');
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) d[i * 4 + c] = lin[b[c * n + i]];
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.CubeUVReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const sun = new THREE.DirectionalLight(0xfff1e0, 2.05);                          // a window on the upper left
sun.position.set(-550, 560, -280); sun.castShadow = true; sun.shadow.mapSize.set(512, 512);
Object.assign(sun.shadow.camera, { left: -105, right: 105, top: 105, bottom: -105, near: 400, far: 1300 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.25;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0xcfc6bc, 0.28));

// ---------------------------------------------------------------- models
// Every part shares one shader: no maps, both sides in one pass, and "no blending" instead of "opaque" (three compiles opaque parts separately)
function part(mt) {
  mt.side = THREE.DoubleSide; mt.forceSinglePass = true; if (!mt.transparent) mt.blending = THREE.NoBlending;
  return mt;
}
const std = (o) => part(new THREE.MeshStandardMaterial({ envMapIntensity: ENV, ...o }));
const BLACK = std({ color: new THREE.Color(0.018, 0.019, 0.022), roughness: 0.42 });                                 // premium matte black: case and trays
const MAGNET = std({ color: new THREE.Color(0.62, 0.63, 0.65), metalness: 0.9, roughness: 0.28 });
const loader = new GLTFLoader(), cache = {};
function prep(root) {
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const mt = m.material;
    if (mt.name === 'case') { m.material = BLACK; return; }
    mt.envMapIntensity = ENV; part(mt);
    if (mt.name === 'gold') { mt.color.setRGB(0.4, 0.19, 0.01); mt.metalness = 0.35; mt.envMapIntensity = 0.3; }      // on the white board a shinier gold washes out to lemon
    if (mt.name === 'silk') { mt.polygonOffset = true; mt.polygonOffsetFactor = -1; mt.polygonOffsetUnits = -2; }   // the print is a sheet 25 um above the mask
  });
  return root;
}
const model = (name) => (cache[name] = cache[name] || loader.loadAsync(`assets/3d/${name}.glb`).then((g) => prep(g.scene)));

function rr(w, h, r) {                                  // rounded rectangle, centred
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
const PORT = (i, j) => [45 + 35 * i - 97.5, 45 + 35 * j - 62.5];
function plate() {                                      // clear resin plate: 157.4 x 87.4 R15.2, 2.8 mm base + 1.2 mm layer with 8 pockets
  const g = new THREE.Group(), PW = 157.4, PH = 87.4, PR = 15.2;
  // plain alpha glass, not transmission: seen from straight above the transmission pass washes out the board print
  const glass = std({ color: 0xf2f8ff, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false, envMapIntensity: 1.2 });
  const edge = std({ color: 0xc8ecff, transparent: true, opacity: 0.6, roughness: 0.12, emissive: new THREE.Color(0.10, 0.20, 0.26), envMapIntensity: 1.4 });
  const ports = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) ports.push(PORT(i, j));
  const slot = (x, y) => { const h = new THREE.Path(), L = 22.48, r = 2.2;
    h.absarc(x - L / 2 + r, y, r, Math.PI / 2, Math.PI * 1.5, false); h.absarc(x + L / 2 - r, y, r, -Math.PI / 2, Math.PI / 2, false); return h; };
  const pocket = (x, y) => { const h = new THREE.Path(); rr(32.6, 32.6, 0.8).getPoints(8).forEach((q, k) => (k ? h.lineTo(q.x + x, q.y + y) : h.moveTo(q.x + x, q.y + y))); return h; };
  const layer = (hole, depth, y0) => {
    const sh = rr(PW, PH, PR); ports.forEach(([x, z]) => sh.holes.push(hole(x, -z)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 24 }); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, [glass, edge]); m.position.y = y0; m.receiveShadow = true; return m;
  };
  g.add(layer(slot, 2.8, 0), layer(pocket, 1.2, 2.8));
  // window glare across the polished top, drawn by the processor: a gradient program of the graphics card for this alone costs half a second
  const c = document.createElement('canvas'), k = 4; c.width = PW * k; c.height = PH * k; const x2 = c.getContext('2d', { willReadFrequently: true });
  x2.beginPath(); x2.roundRect(0, 0, c.width, c.height, PR * k); x2.clip();
  x2.setTransform(k / 10, 0, -0.055 * k, k / 10, 0, 0);
  [[380, 360, 0.5], [820, 120, 0.3], [1060, 60, 0.22]].forEach(([x0, w, a]) => { const gr = x2.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); x2.fillStyle = gr; x2.fillRect(x0, -50, w, 974); });
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
  gl.rotation.x = -Math.PI / 2; gl.position.y = 4.02; gl.renderOrder = 3; g.add(gl);
  return g;
}
const mods = {}, disc = new THREE.CylinderGeometry(2, 2, 1.5, 24);
async function module(name) {                          // baked board (centred, PCB bottom on y = 0) in its tray, with its magnets
  const g = new THREE.Group(), o = (await model(name)).clone(); g.add(o);
  const bb = new THREE.Box3().setFromObject(o), wide = bb.max.x - bb.min.x > 40;
  g.add((await model(wide ? 'tray65' : 'tray30')).clone());
  for (const px of (wide ? [-17.5, 17.5] : [0])) for (const sx of [-1, 1]) {
    const mg = new THREE.Mesh(disc, MAGNET); mg.position.set(px + sx * 10.04, 0.75, 0); mg.castShadow = true; g.add(mg);
  }
  g.userData.board = o; mods[name] = g; return g;
}
async function station() {
  const g = new THREE.Group(), on = [['button', 0, 0, 1], ['rgb', 1, 0, 1], ['oled', 2, 0, 2], ['pot', 0, 1, 1], ['ultrasonic', 2, 1, 2]];
  g.add(await model('station'));                        // baked: board centre on the origin, case bottom on y = 0
  const pl = plate(); pl.position.y = 10.0; g.add(pl);
  await Promise.all(on.map(async ([name, i, j, n]) => {
    const m = await module(name), p = PORT(i, j), q = PORT(i + n - 1, j);
    m.position.set((p[0] + q[0]) / 2, 14.0, (p[1] + q[1]) / 2); g.add(m);
  }));
  return g;
}
const TOP = 2.2, RIM = TOP + 15.15;                     // mat surface, top of the station's bezel

// ---------------------------------------------------------------- camera: straight down -> closer -> three quarters between the texts.
// It tilts only when the desk is nearly gone: the station in the picture would show beside the live one
const FOV = 24, cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 20, 5000);
cam.up.set(0, 0, -1);                                   // screen up = far side of the desk, also when the camera tilts
let W = 1, H = 1, P = null;
const distFor = (px, h) => 161.2 * h / (px * 2 * Math.tan(rad(FOV / 2)));       // the station (161.2 mm) is px wide in a frame h high
function layout() {
  const b = stage.getBoundingClientRect(); W = b.width; H = b.height;
  const [a, s] = Array.from(slots, (el) => { const r = el.getBoundingClientRect(), p = el.parentNode.getBoundingClientRect(); return { w: r.width, dy: r.top - p.top + (r.height - H) / 2 }; });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75)); renderer.setSize(W, H, false); cam.aspect = W / H;
  P = { px: a.w / 161.2,
    hero: { tx: 0, ty: RIM, tz: 0, el: 90, az: 0, d: distFor(a.w, H), dy: a.dy },
    near: { tx: 0, ty: RIM, tz: 0, el: 90, az: 0, d: distFor(a.w * 1.14, H), dy: a.dy },
    say: { tx: 0, ty: TOP + 7, tz: 2, el: 54, az: -22, d: distFor(s.w, H), dy: s.dy } };
}
const mix = (a, b, k) => { const o = {}; for (const key in a) o[key] = lerp(a[key], b[key], k); return o; };
function place(p, ox, oy) {
  const el = rad(p.el), az = rad(p.az);
  cam.position.set(p.tx + p.d * Math.cos(el) * Math.sin(az) + ox * 16, p.ty + p.d * Math.sin(el), p.tz + p.d * Math.cos(el) * Math.cos(az) + oy * 11);
  cam.lookAt(p.tx + ox * 4, p.ty, p.tz + oy * 3);
  cam.setViewOffset(W, H, 0, -p.dy, W, H);              // the slot is not always in the middle of the screen
}

// ---------------------------------------------------------------- the lit RGB module (click the button on the station)
let lit = 0, litTo = 0, pressT = -1, led = null, cap = null, hitBox = null;
function wireDemo() {
  const rgb = mods.rgb, btn = mods.button;
  const face = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.25, 4.6), new THREE.MeshBasicMaterial({ color: 0x22ff6a, toneMapped: false, transparent: true, opacity: 0 }));
  face.position.set(0, 3.3, -1.5); rgb.add(face);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: 0x22ff6a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  halo.scale.set(34, 34, 1); halo.position.set(0, 5, -1.5); halo.renderOrder = 10; rgb.add(halo);
  const lamp = new THREE.PointLight(0x22ff6a, 0, 45, 2); lamp.position.set(0, 9, -1.5); rgb.add(lamp);
  led = { face, halo, lamp };
  btn.userData.board.traverse((m) => { if (m.isMesh && m.material.name.startsWith('c44_27_1')) cap = m; });     // the yellow plunger of the tact switch
  if (cap) cap.userData.y0 = cap.position.y;
  hitBox = new THREE.Mesh(new THREE.BoxGeometry(32, 12, 32), new THREE.MeshBasicMaterial({ visible: false })); hitBox.position.y = 4; btn.add(hitBox);
}
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
function overButton(e) {
  const b = canvas.getBoundingClientRect(); if (x > 0.1) return false;
  ptr.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
  ray.setFromCamera(ptr, cam); return ray.intersectObject(hitBox).length > 0;
}
function press() { pressT = performance.now(); litTo = litTo ? 0 : 1; hint.classList.add('done'); wake(); }

// ---------------------------------------------------------------- frames: only while something moves
// x: the camera's way from the first screen (0) to the second (1), a damped spring: soft start, soft stop, can be turned round at any point
let x = 0, v = 0, drift = 0, mx = 0, my = 0, tmx = 0, tmy = 0, last = 0, live = false, going = false;
const anchor = new THREE.Vector3(), SPRING = 4.6;
const near = (a, b, k, eps) => (Math.abs(b - a) < eps ? b : a + (b - a) * k);
function draw() {
  const desk = 1 - ease((x - 0.02) / 0.4), k1 = ease(x / 0.6), k2 = ease((x - 0.3) / 0.7), par = (1 - k1 * 0.6) * (1 - k2);
  const p = mix(mix(P.hero, P.near, k1), P.say, k2); p.az += drift * 9 * k2; p.d *= 1 - 0.05 * drift * k2;
  place(p, mx * par, my * par);
  renderer.render(scene, cam);
  const s = P.hero.d / lerp(P.hero.d, P.near.d, k1);                                     // the picture follows the camera
  pic.style.transform = `translate(-50%, -50%) translate(${(-mx * par * 4 * P.px * s).toFixed(2)}px, ${(-my * par * 3 * P.px * s).toFixed(2)}px) scale(${s.toFixed(4)})`;
  pic.style.opacity = desk.toFixed(3); pic.style.visibility = desk > 0 ? '' : 'hidden'; glow.style.opacity = (1 - desk).toFixed(3);
  mods.button.getWorldPosition(anchor); anchor.y += 10; anchor.project(cam);                 // "press the button" follows the module
  hint.style.transform = `translate(${((anchor.x + 1) / 2 * W).toFixed(1)}px, ${((1 - anchor.y) / 2 * H).toFixed(1)}px)`;
}
function frame(now) {
  const dt = Math.min(0.15, Math.max(0.001, (now - last) / 1000)), n = Math.ceil(dt / 0.012); last = now;       // real time, also on a slow graphics card
  const to = Q.has('p') ? +Q.get('p') : QB.second ? 1 : 0, d = Q.has('sp') ? +Q.get('sp') : QB.drift || 0;
  if (QB.still || (Math.abs(to - x) < 0.0006 && Math.abs(v) < 0.002)) { x = to; v = 0; }
  else for (let i = 0; i < n; i++) { v += (SPRING * SPRING * (to - x) - 2 * SPRING * v) * dt / n; x += v * dt / n; }
  drift = QB.still ? d : near(drift, d, 1 - Math.exp(-dt * 6), 0.0006);
  mx = near(mx, tmx, 1 - Math.exp(-dt * 3.5), 0.001); my = near(my, tmy, 1 - Math.exp(-dt * 3.5), 0.001);
  let demo = Math.abs(litTo - lit) > 0.002 || pressT >= 0;
  if (demo) {
    lit += (litTo - lit) * (1 - Math.exp(-dt * 10)); const k = (now - pressT) / 260; if (k >= 1) pressT = -1;
    led.face.material.opacity = lit; led.halo.material.opacity = 0.9 * lit; led.lamp.intensity = 220 * lit;
    if (cap) cap.position.y = cap.userData.y0 - (k > 0 && k < 1 ? Math.sin(k * Math.PI) * 0.5 : 0);
  }
  if (!QB.away) draw();
  if (!QB.away && (demo || x !== to || v || drift !== d || mx !== tmx || my !== tmy)) requestAnimationFrame(frame); else going = false;
}
function wake() { if (live && !going) { going = true; last = performance.now(); requestAnimationFrame(frame); } }

// ---------------------------------------------------------------- build
const pause = () => new Promise((r) => setTimeout(r));
(async () => {
  const [env, st] = await Promise.all([room().catch((e) => { if (Q.has('bake')) return null; throw e; }), station()]);
  scene.environment = env; st.position.y = TOP; scene.add(st); wireDemo();
  if (Q.has('bake')) { QB.rig = { THREE, renderer, scene, sun, st, station, module, std, part, rr, distFor, place, cam, ENV, TOP, RIM, FOV, ease, mods }; return; }
  await pause(); layout(); x = QB.second ? 1 : 0; drift = QB.drift || 0;
  place(P.hero, 0, 0); await renderer.compileAsync(scene, cam);                          // shaders, without holding up the page
  stage.append(canvas); draw(); renderer.shadowMap.autoUpdate = false;                   // nothing that casts a shadow moves
  await pause();
  addEventListener('resize', () => { const b = stage.getBoundingClientRect(); if (b.width === W && b.height === H && renderer.getPixelRatio() === Math.min(devicePixelRatio || 1, 1.75)) return; if (b.width) { layout(); wake(); } });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => {
    tmx = e.clientX / W * 2 - 1; tmy = e.clientY / H * 2 - 1; if (!QB.away) { canvas.style.cursor = overButton(e) ? 'pointer' : ''; wake(); }
  }, { passive: true });
  canvas.addEventListener('click', (e) => { if (overButton(e)) press(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); live = false; [pic, glow].forEach((n) => n.removeAttribute('style')); QB.fail(); });
  hint.addEventListener('click', press);
  QB.poke = wake; live = true; wake(); QB.ready();
})().catch((e) => { console.warn('3D station', e); canvas.remove(); if (QB.fail) QB.fail(); });

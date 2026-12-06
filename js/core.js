// CityBoy — core: settings, constants, helpers, renderer, scene, camera, lights, scheduler, toasts.
// All game scripts are classic scripts that share one global scope; they load in order from index.html.
'use strict';

// ---------------------------------------------------------------------------
//  Settings (location / city type) — chosen in the New City menu, kept in localStorage
// ---------------------------------------------------------------------------
const LOCATIONS = {
  earth: { name: 'Earth', icon: '🌍', g: 1.0, sky: 0x9fc4e0, fog: 0xa9c8de, hemiSky: 0xe4f0ff, hemiGround: 0x6a604c, hemi: 1.5, sunCol: 0xfff0dc, sun: 2.6, water: true, domes: false },
  moon:  { name: 'Moon',  icon: '🌕', g: 0.32, sky: 0x05070c, fog: 0x0a0c12, hemiSky: 0xc8d0e0, hemiGround: 0x2a2a2e, hemi: 0.75, sunCol: 0xffffff, sun: 3.4, water: false, domes: true },
  mars:  { name: 'Mars',  icon: '🔴', g: 0.55, sky: 0xd8a47c, fog: 0xc98e66, hemiSky: 0xffd9b8, hemiGround: 0x6b3a22, hemi: 1.25, sunCol: 0xffe2c4, sun: 2.2, water: false, domes: true },
};
const CITY_TYPES = {
  plains:   { name: 'Plains',   icon: '🏙️', alt: { moon: 'Mare flats', mars: 'Plains' },     desc: 'Classic flat grid city' },
  coastal:  { name: 'Coastal',  icon: '🏖️', alt: { moon: 'Crater rim', mars: 'Basin rim' },  desc: 'Beaches, harbor and hills inland' },
  river:    { name: 'River',    icon: '🌉', alt: { moon: 'Rille canyon', mars: 'Canyon' },  desc: 'A river through town, with bridges' },
  mountain: { name: 'Mountain', icon: '⛰️', alt: { moon: 'Highlands', mars: 'Highlands' },  desc: 'Valley town ringed by peaks' },
  island:   { name: 'Island',   icon: '🏝️', alt: { moon: 'Mesa', mars: 'Mesa' },           desc: 'Surrounded by sea on all sides' },
  fleet:    { name: 'Battle fleet',  icon: '⚓', navy: true, alt: {}, desc: 'Battleships at sea, sailors on deck' },
  carrier:  { name: 'Carrier group', icon: '🛩️', navy: true, alt: {}, desc: 'Aircraft carrier, cruisers, destroyers, a sub' },
  sail:     { name: 'Age of sail',   icon: '🏴‍☠️', navy: true, alt: {}, desc: 'Navy galleons vs. pirate ships' },
  // World War II: Pearl Harbor is its own map; the others add a scenario on top of a base terrain
  harbor:   { name: 'Pearl Harbor',  icon: '🌺', navy: true, ww2: true, alt: {}, desc: 'Battleship Row, Ford Island, the naval base', title: '🌺 Pearl Harbor, 1941' },
  dday:     { name: 'D-Day',         icon: '🪖', ww2: true, base: 'coastal', alt: {}, desc: 'Normandy beach: bunkers, landing craft, battleships', title: '🪖 D-Day · Normandy, 1944' },
  midway:   { name: 'Midway',        icon: '✈️', ww2: true, navy: true, base: 'fleet', alt: {}, desc: 'Two carrier fleets trade air strikes', title: '✈️ Battle of Midway, 1942' },
  blitz:    { name: 'The Blitz',     icon: '🌙', ww2: true, base: 'river', alt: {}, desc: 'London at night: air raids, searchlights, balloons', title: '🌙 The Blitz · London, 1940' },
};
const CITY_SIZES = {
  farm:    { name: 'Farm',      icon: '🚜', desc: 'Fields, barns, silos and cows',     alt: 'Greenhouse farm' },
  village: { name: 'Village',   icon: '🏡', desc: 'Small houses, a church, fields',    alt: 'Small outpost' },
  town:    { name: 'City',      icon: '🏙️', desc: 'Downtown towers and suburbs',       alt: 'Colony' },
  mega:    { name: 'Mega city', icon: '🌆', desc: 'Everything bigger. Much bigger.',   alt: 'Mega colony' },
};
const FESTS = {
  none:      { name: 'None',      icon: '🚫', desc: 'An ordinary day' },
  christmas: { name: 'Christmas', icon: '🎄', desc: 'Snow, lights, a giant tree, Santa' },
  halloween: { name: 'Halloween', icon: '🎃', desc: 'Pumpkins, spooky lights, bats' },
  newyear:   { name: 'New Year',  icon: '🎆', desc: 'Fireworks all night long' },
};
// default celebration follows the calendar
function seasonFest() {
  const d = new Date(), m = d.getMonth(), day = d.getDate();
  if ((m === 11 && day === 31) || (m === 0 && day <= 2)) return 'newyear';
  if (m === 11) return 'christmas';
  if (m === 9 && day >= 15) return 'halloween';
  return 'none';
}
const SETTINGS = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('cityboy.settings') || '{}'); } catch (e) { }
  const q = new URLSearchParams(location.search);
  let loc = q.get('loc') || s.loc || 'earth', type = q.get('type') || s.type || 'coastal';
  let size = q.get('size') || s.size || 'town', fest = q.get('fest') || s.fest || seasonFest();
  if (!LOCATIONS[loc]) loc = 'earth';
  if (!CITY_TYPES[type]) type = 'coastal';
  if (CITY_TYPES[type].navy || CITY_TYPES[type].ww2) loc = 'earth';   // navy and WW2 maps are on Earth
  if (!CITY_SIZES[size]) size = 'town';
  if (!FESTS[fest]) fest = 'none';
  return { loc, type, size, fest };
})();
function saveSettings(loc, type, size, fest) {
  try { localStorage.setItem('cityboy.settings', JSON.stringify({ loc, type, size, fest })); } catch (e) { }
}
// MAPT is the map picked in the menu; TYPE is the terrain it's built on (a WW2 map reuses a base terrain)
const LOC = SETTINGS.loc, MAPT = SETTINGS.type, TYPE = CITY_TYPES[MAPT].base || MAPT, SIZE = SETTINGS.size, FEST = SETTINGS.fest, PLANET = LOCATIONS[LOC];
const WW2 = !!CITY_TYPES[MAPT].ww2;
const typeName = () => (PLANET.water || !CITY_TYPES[MAPT].alt[LOC] ? CITY_TYPES[MAPT].name : CITY_TYPES[MAPT].alt[LOC]);
const sizeName = () => (PLANET.domes ? CITY_SIZES[SIZE].alt : CITY_SIZES[SIZE].name);
// per-size knobs: building height multiplier, how much of the grid is built up, traffic & pedestrians
const SZ = {
  farm:    { hK: 0.3,  build: 0.0,  cars: 0.35, peds: 0.25, edgeDrop: 0.4 },
  village: { hK: 0.35, build: 0.42, cars: 0.5,  peds: 0.55, edgeDrop: 0.15 },
  town:    { hK: 1,    build: 1,    cars: 1,    peds: 1,    edgeDrop: 0 },
  mega:    { hK: 1.75, build: 1,    cars: 1.3,  peds: 1.25, edgeDrop: 0 },
}[SIZE];

// ---------------------------------------------------------------------------
//  Constants & helpers
// ---------------------------------------------------------------------------
const BLOCKS = 7, BLOCK = 12, ROAD = 4;
const CITY = BLOCKS * (BLOCK + ROAD) + ROAD;       // 116 cells across the street grid
const MAP = 160, HALF = MAP / 2;                   // simulation grid (city + surrounding terrain)
const COFF = (MAP - CITY) / 2;                     // grid offset of the street grid
const MAXH = SIZE === 'mega' ? 150 : 100;           // occupancy grid height
const G = 24 * PLANET.g;                           // gravity (game units)
const HAS_WATER = PLANET.water;
const WL = HAS_WATER ? 0 : -1e9;                   // still-water level (sea, rivers, lakes)
const LAND = 0.9;                                  // terrain at or above this is dry, buildable land
const IS_TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /[?&]touch\b/.test(location.search);

// ---------------------------------------------------------------------------
//  Graphics quality: detect the device (or use the player's choice) and scale effects to suit.
//  Low = budget tablets such as Amazon Fire; medium = phones/tablets; high = desktops.
// ---------------------------------------------------------------------------
const QUALITY_TIERS = {
  low:    { name: 'Low',    pr: 1,   prMin: 0.6, aa: false, shadow: 0,    soft: false, people: 0.45, cars: 0.55, pMax: 1600, dMax: 2500, fire: 900,  smoke: 1300, fireMax: 45,  gtex: 1024, dynSeg: 64,  dynT: 0.1,  rain: 300,  snow: 400,  fw: 24, lights: 700,  groundUp: 0.5,  flashes: 1, stars: 400, pools: false },
  medium: { name: 'Medium', pr: 1.5, prMin: 0.8, aa: false, shadow: 2048, soft: true,  people: 1,    cars: 1,    pMax: 3200, dMax: 6000, fire: 2200, smoke: 3200, fireMax: 90,  gtex: 2048, dynSeg: 110, dynT: 0.06, rain: 700,  snow: 900,  fw: 45, lights: 2600, groundUp: 0.3,  flashes: 4, stars: 900, pools: true },
  high:   { name: 'High',   pr: 2,   prMin: 1,   aa: true,  shadow: 4096, soft: true,  people: 1,    cars: 1,    pMax: 4200, dMax: 9000, fire: 3200, smoke: 5000, fireMax: 150, gtex: 3072, dynSeg: 150, dynT: 0.03, rain: 1400, snow: 1800, fw: 80, lights: 5200, groundUp: 0.15, flashes: 4, stars: 900, pools: true },
};
let detectedTier = null;
function detectTier() { return detectedTier || (detectedTier = detectTierNow()); }
function detectTierNow() {
  const ua = navigator.userAgent || '';
  // Amazon Fire tablets (Silk browser / KF.. model codes) and other budget hardware
  if (/Silk|\bKF[A-Z]{2,6}\b|Kindle/i.test(ua)) return 'low';
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (cores <= 4 || mem <= 3) return 'low';
  let gpu = '';
  try {
    const c = document.createElement('canvas').getContext('webgl');
    const ext = c && c.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(c.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = c && c.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  } catch (e) { }
  if (/Mali-(4|T|G3|G5[0-7]|G7[0-6])|Adreno \(TM\) [3-5]\d\d|Adreno \(TM\) 6[0-2]\d|PowerVR|SwiftShader|llvmpipe/i.test(gpu)) return 'low';
  return IS_TOUCH ? 'medium' : 'high';
}
const QUALITY = (() => {
  let pick = new URLSearchParams(location.search).get('q');
  if (!pick) try { pick = localStorage.getItem('cityboy.quality'); } catch (e) { }
  if (!QUALITY_TIERS[pick]) pick = 'auto';
  const tier = pick === 'auto' ? detectTier() : pick;
  return Object.assign({ pick, tier }, QUALITY_TIERS[tier]);
})();
const LOWQ = QUALITY.tier === 'low';

const rand = Math.random;
const rr = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const pickOne = arr => arr[(Math.random() * arr.length) | 0];
const OI = (x, y, z) => (y * MAP + z) * MAP + x;
const UP = new THREE.Vector3(0, 1, 0);
const ZAXIS = new THREE.Vector3(0, 0, 1);
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
const dummy = new THREE.Object3D();
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();

// value noise + fbm
const NOISE_P = new Uint8Array(512);
{
  const p = []; for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) NOISE_P[i] = p[i & 255];
}
const hash2 = (x, z) => NOISE_P[(NOISE_P[x & 255] + (z & 255)) & 511] / 255;
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += vnoise(x * f, z * f) * a; f *= 2.03; a *= 0.5; }
  return s;
}

const stats = { dead: 0, cellsLost: 0, bDown: 0, cars: 0, boats: 0 };
let time = 0;

// ---------------------------------------------------------------------------
//  Renderer / scene / camera
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: QUALITY.aa, powerPreference: 'high-performance' });
const PR_CAP = Math.min(devicePixelRatio || 1, QUALITY.pr);
let pixelRatio = PR_CAP;
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = QUALITY.shadow > 0;
renderer.shadowMap.type = QUALITY.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.domElement.id = 'game';
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PLANET.fog);
scene.fog = new THREE.Fog(PLANET.fog, 520, 760);

let viewSize = IS_TOUCH ? 52 : 64;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1400);
const camTarget = new THREE.Vector3(0, 0, 0);
let camAngle = Math.PI / 4, camAngleTarget = camAngle;
const EL = Math.atan(1 / Math.SQRT2); // true isometric elevation
const CAM_D = 500;
const shake = { amt: 0 };
function resizeCam() {
  const a = innerWidth / innerHeight;
  camera.left = -viewSize * a; camera.right = viewSize * a; camera.top = viewSize; camera.bottom = -viewSize;
  camera.updateProjectionMatrix();
}
function placeCam() {
  const s = shake.amt * 0.45;
  const ox = (rand() - .5) * s, oy = (rand() - .5) * s, oz = (rand() - .5) * s;
  camera.position.set(
    camTarget.x + Math.cos(EL) * Math.cos(camAngle) * CAM_D + ox,
    camTarget.y + Math.sin(EL) * CAM_D + oy,
    camTarget.z + Math.cos(EL) * Math.sin(camAngle) * CAM_D + oz);
  camera.lookAt(camTarget.x + ox, camTarget.y + oy, camTarget.z + oz);
}
resizeCam(); placeCam();

const hemiLight = new THREE.HemisphereLight(PLANET.hemiSky, PLANET.hemiGround, PLANET.hemi);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(PLANET.sunCol, PLANET.sun);
sun.position.set(70, 120, 30);
sun.castShadow = QUALITY.shadow > 0;
sun.shadow.mapSize.set(QUALITY.shadow || 512, QUALITY.shadow || 512);
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 10, far: 500 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const BASE_LIGHT = { hemi: PLANET.hemi, sun: PLANET.sun };

const flashLights = [];
for (let i = 0; i < QUALITY.flashes; i++) {
  const l = new THREE.PointLight(0xff9a4a, 0, 50, 1.2);
  scene.add(l); flashLights.push({ l, t: 0, peak: 0 });
}
let flashIdx = 0;
function flash(x, y, z, power, color = 0xff9a4a) {
  const f = flashLights[flashIdx++ % flashLights.length];
  f.l.position.set(x, y + 2, z); f.l.color.setHex(color); f.peak = power; f.t = 0;
}

function lam(c) { return new THREE.MeshLambertMaterial({ color: c, flatShading: true }); }
function shadowAll(g) { g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
function disposeGroup(g) { scene.remove(g); }

// ---------------------------------------------------------------------------
//  Scheduler & toasts
// ---------------------------------------------------------------------------
const timers = [];
function after(t, fn) { timers.push({ t, fn }); }
function updateTimers(dt) {
  for (let k = timers.length - 1; k >= 0; k--) {
    timers[k].t -= dt;
    if (timers[k].t <= 0) { const f = timers[k].fn; timers.splice(k, 1); f(); }
  }
}
const toastEl = document.getElementById('toasts'); const lastToast = {};
function toast(msg, key = msg, cool = 3) {
  const now = performance.now() / 1000; if (lastToast[key] && now - lastToast[key] < cool) return; lastToast[key] = now;
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; toastEl.appendChild(d);
  setTimeout(() => d.remove(), 2600);
  while (toastEl.children.length > 4) toastEl.firstChild.remove();
}

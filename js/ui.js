// CityBoy — UI: tool bar, HUD, new-city menu, picking, mouse / keyboard / touch input, Apache cockpit controls.
'use strict';

const $ = id => document.getElementById(id);
const TOOLS = [
  { id: 'missile', name: 'Missiles', icon: '🚀', key: '1', r: 4.6, hint: '<b>Missiles</b> — tap to strike. Hold for a barrage.' },
  { id: 'bomber', name: 'Bomber', icon: '🛩️', key: '2', r: 28, hint: '<b>Bomber</b> — sends a bomber circling that spot; it drops a stick of bombs every 5 seconds. Up to 12.' },
  { id: 'tank', name: 'Tank', icon: '🪖', key: '3', r: 1.8, hint: '<b>Tank</b> — drops a tank on the nearest road. It shells buildings, cars and people — even on balconies. Up to 20.' },
  { id: 'apache', name: 'Apache', icon: '🚁', key: '4', r: 3.8, hint: '<b>Apache</b> — fly it yourself! Tap/click to fire Hellfires at the target.' },
  { id: 'plane', name: 'Plane Crash', icon: '✈️', key: '5', r: 7, hint: '<b>Plane Crash</b> — an airliner comes in low and slams into the target.' },
  { id: 'quake', name: 'Earthquake', icon: '🫨', key: '6', r: 30, hint: '<b>Earthquake</b> — pick the epicenter. Tall and weak buildings fail first.' },
  { id: 'tornado', name: 'Tornado', icon: '🌪️', key: '7', r: 5, hint: '<b>Tornado</b> — touches down and wanders, sucking up rubble, cars, trees and people.' },
  { id: 'tsunami', name: 'Tsunami', icon: '🌊', key: '8', r: 0, water: true, hint: '' },
  { id: 'flood', name: 'Flood', icon: '🌧️', key: '9', r: 0, water: true, hint: '<b>Flood</b> — torrential rain and rising water. Cars float off, boats sail the streets, people climb to high ground. Tap again to raise it more.' },
  { id: 'fire', name: 'Fire', icon: '🔥', key: '0', r: 2, hint: '<b>Fire</b> — set a building alight. Fire chars walls, climbs floors and jumps across streets.' },
  { id: 'lightning', name: 'Lightning', icon: '⚡', key: '-', r: 28, hint: '<b>Lightning storm</b> — a thunderhead parks overhead; bolts hit the tallest things around.' },
  { id: 'meteor', name: 'Meteors', icon: '☄️', key: '=', r: 26, hint: '<b>Meteor shower</b> — a rain of rocks around the target, then a big one.' },
  { id: 'nuke', name: 'Nuke', icon: '☢️', key: '[', r: 60, hint: '<b>Nuke</b> — airburst over the target. Fireball, shockwave and a mushroom cloud.' },
  { id: 'worm', name: 'Infinity Worm', icon: '🪱', key: ']', r: 3.4, hint: '<b>Infinity Worm</b> — summon it from below; tap again to steer. <b>Shift-click</b> summons another.' },
  { id: 'laser', name: 'Orbital Laser', icon: '🔴', key: 'l', r: 1.7, hint: '<b>Orbital Laser</b> — hold down and sweep: it burns through anything under the cursor, planes included.' },
  { id: 'pet', name: 'Giant Pet', icon: '🐱', key: 'g', r: 10, hint: '<b>Giant Pet</b> — a skyscraper-sized kitten, puppy or bunny. Tap to lead it around; tap far away for another (up to 3). Explosions make it cross.' },
  { id: 'jumbo', name: 'Boeing 747', icon: '🛫', key: 'j', r: 9, hint: '<b>Boeing 747</b> — a jumbo jet comes in low and ploughs into the target.' },
  { id: 'ufo', name: 'UFO', icon: '🛸', key: 'u', r: 5, hint: '<b>UFO</b> — beams up people, cars and cows, and zaps buildings. Tap to move it. Shoot it down with missiles or the laser.' },
  { id: 'blackhole', name: 'Black Hole', icon: '🕳️', key: 'b', r: 30, hint: '<b>Black Hole</b> — swallows everything nearby, then evaporates in a flash.' },
  { id: 'volcano', name: 'Volcano', icon: '🌋', key: 'k', r: 17, hint: '<b>Volcano</b> — the ground swells into a cone, then lava bombs and lava flows.' },
  { id: 'sinkhole', name: 'Sinkhole', icon: '🕳', key: 'h', r: 8, hint: '<b>Sinkhole</b> — the ground opens up and swallows whatever stands on it.' },
  { id: 'wave', name: 'Rogue Wave', icon: '🌀', key: 'v', r: 3, water: true, hint: '<b>Rogue Wave</b> — tap open water: a ring-shaped wave capsizes small boats and batters ships.' },
  { id: 'iceberg', name: 'Iceberg', icon: '🧊', key: 'i', r: 5, water: true, hint: '<b>Iceberg</b> — tap open water: it drifts toward the nearest ship and sinks it.' },
  { id: 'torpedo', name: 'Torpedo', icon: '🎯', key: 'r', r: 3.4, water: true, hint: '<b>Torpedo</b> — tap a ship or the water: a torpedo races in under the surface and blows a hole in the waterline. <b>Shift-click</b> fires a spread of three.' },
  { id: 'sub', name: 'Submarine', icon: '🫧', key: 'y', r: 4, water: true, hint: '<b>Submarine</b> — tap open water: it hunts the nearest warship (or any boat) and fires torpedoes until it goes down. Up to 4. Missiles and bombs can sink it.' },
  { id: 'destroyer', name: 'Destroyer', icon: '🚢', key: 'z', r: 5, water: true, hint: '<b>Destroyer</b> — tap water to send out a sub hunter. It chases submarines and drops depth charges on them. Up to 3. Subs will try to torpedo it!' },
  { id: 'warplanes', name: 'Warplanes', icon: '🛩️', key: 'f', r: 6, hint: '<b>Warplanes</b> — tap anywhere: an Allied fighter and a German fighter fly in from opposite sides and dogfight over the spot. Shoot them down with missiles or the laser. Up to 12.' },
  { id: 'divebomber', name: 'Dive Bomber', icon: '🦅', key: ',', r: 5.6, hint: '<b>Dive Bomber</b> — tap a target: a dive bomber rolls over, screams straight down at it, lets go of its bomb and pulls out. Sinks ships too.' },
  { id: 'kamikaze', name: 'Kamikaze', icon: '💥', key: '.', r: 6, hint: '<b>Kamikaze</b> — tap a target: a fighter dives straight into it and blows up. Great against ships.' },
  { id: 'paratroopers', name: 'Paratroopers', icon: '🪂', key: '/', r: 8, hint: '<b>Paratroopers</b> — tap a spot: a transport plane flies over and a stick of paratroopers jumps onto it.' },
  { id: 'carpet', name: 'Carpet Bombing', icon: '💣', key: ';', r: 10, hint: '<b>Carpet Bombing</b> — tap a spot: a formation of heavy bombers flies over and lays a strip of bombs through it.' },
  { id: 'ptboat', name: 'PT Boat', icon: '🚤', key: "'", r: 3.4, water: true, hint: '<b>PT Boat</b> — tap open water: a fast torpedo boat races at the nearest ship, fires torpedoes, breaks away and comes round again.' },
  { id: 'landing', name: 'Landing Craft', icon: '🪖', key: '\\', r: 4, water: true, hint: '<b>Landing Craft</b> — tap near a beach: three landing craft run onto the shore, drop their ramps and put troops ashore.' },
  { id: 'pirate', name: 'Pirate Ship', icon: '🏴‍☠️', key: '`', r: 6, water: true, hint: '<b>Pirate Ship</b> — tap open water: a pirate galleon sails close in, turns broadside and fires cannon at the town and any ships.' },
  { id: 'battleship', name: 'Battleship', icon: '⚓', key: 'x', r: 6, water: true, hint: '<b>Battleship</b> — tap deep water to launch a battleship with its crew on deck. Each tap brings a different class; every fifth is an aircraft carrier. Then send in submarines!' },
].filter(t => !t.water || HAS_WATER);
let tool = 'missile';
const toolsEl = $('tools');
for (const t of TOOLS) {
  const b = document.createElement('button'); b.className = 'tool'; b.dataset.id = t.id; b.title = `${t.name} (${t.key})`;
  b.innerHTML = `<span class="ic">${t.icon}</span><span class="nm">${t.name}</span><span class="k">${t.key}</span>`;
  b.addEventListener('click', () => { initAudio(); selectTool(t.id); });
  toolsEl.appendChild(b);
}
const hintEl = $('hint');
const CONTROLS_DESK = '<span class="ctl">Left-click: use tool · Right-drag / WASD: pan · Wheel: zoom · Q / E: rotate · Keys 1–0, -, =, [, ], L G J U B K H V I R Y X Z F , . / ; \' \\ `: tools · O: time of day</span>';
const CONTROLS_TOUCH = '<span class="ctl">Tap: use tool · Drag: pan · Pinch: zoom · ⟲ ⟳: rotate</span>';
let hintHideT = 0;
function setHint(html) {
  hintEl.innerHTML = html + (IS_TOUCH ? CONTROLS_TOUCH : CONTROLS_DESK);
  hintEl.classList.remove('gone'); hintHideT = IS_TOUCH ? 4 : 0;
}
function selectTool(id) {
  if (tool === 'apache' && id !== 'apache' && piloting) leaveHeli();
  tool = id;
  for (const b of toolsEl.children) b.classList.toggle('on', b.dataset.id === id);
  if (id === 'apache' && heli && heli.alive && !heli.leaving) { piloting = true; updatePilotUi(); }
  updateHint();
}
function updateHint() {
  const t = TOOLS.find(t => t.id === tool);
  if (tool === 'tsunami') {
    const [dx, dz] = tsunamiDir(mouseW.x, mouseW.z);
    setHint(TYPE === 'coastal'
      ? '<b>Tsunami</b> — tap anywhere: the wave rolls in from the sea. Citizens run for the hills.'
      : `<b>Tsunami</b> — tap toward a map edge; the wave rises from that side. Aiming: <b>${screenSide(dx, dz)}</b> edge.`);
  } else if (tool === 'apache' && piloting) {
    setHint(IS_TOUCH ? '<b>Apache</b> — left stick flies · ▲▼ climb / descend · tap to fire a Hellfire · hold GUN for the cannon'
      : '<b>Apache</b> — WASD fly · R / F climb & descend · click: Hellfire · hold Space: 30 mm cannon · Esc: hand back');
  } else setHint(t.hint);
}
function screenSide(dx, dz) {
  const ex = -dx, ez = -dz;
  const rx = Math.sin(camAngle), rz = -Math.cos(camAngle);
  const fx = -Math.cos(camAngle), fz = -Math.sin(camAngle);
  const r = ex * rx + ez * rz, f = ex * fx + ez * fz;
  const v = f > 0.3 ? 'top' : f < -0.3 ? 'bottom' : '', h = r > 0.3 ? 'right' : r < -0.3 ? 'left' : '';
  return [v, h].filter(Boolean).join('-');
}

// ---------------------------------------------------------------------------
//  Cursor & picking (ray-march through the voxel grid and the terrain)
// ---------------------------------------------------------------------------
const cursor = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.85, depthTest: false }));
cursor.rotation.x = -Math.PI / 2; cursor.renderOrder = 10; scene.add(cursor);
const arrow = new THREE.Mesh(new THREE.ConeGeometry(4, 9, 3), new THREE.MeshBasicMaterial({ color: 0x4ab0ff, transparent: true, opacity: 0.7, depthTest: false }));
arrow.renderOrder = 10; arrow.visible = false; scene.add(arrow);
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
const mouseW = new THREE.Vector3();
let lastPointer = { x: innerWidth / 2, y: innerHeight / 2 };
function pickAt(cx, cy, out = mouseW) {
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const top = Math.max(TOPY + 2, 40);
  let t = (top - o.y) / d.y;
  const step = 0.3;
  let px = 0, py = 0, pz = 0;
  for (let k = 0; k < 1600; k++) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    if (y <= groundAt(x, z)) {
      // refine between the last step and this one
      let a = t - step, b = t;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2, mx = o.x + d.x * m, my = o.y + d.y * m, mz = o.z + d.z * m; if (my <= groundAt(mx, mz)) b = m; else a = m; }
      return out.set(o.x + d.x * b, groundAt(o.x + d.x * b, o.z + d.z * b), o.z + d.z * b);
    }
    if (cellAt(x, y, z) >= 0) return out.set(k ? px : x, k ? py : y, k ? pz : z);
    px = x; py = y; pz = z;
    t += step;
    if (y < -60) break;
  }
  t = (0 - o.y) / d.y; return out.set(o.x + d.x * t, 0, o.z + d.z * t);
}

// ---------------------------------------------------------------------------
//  Using tools
// ---------------------------------------------------------------------------
let mouseDown = false, holdT = 0, paused = false, slow = false;
function useTool(x, y, z, shift) {
  initAudio();
  switch (tool) {
    case 'missile': { const a = pickAircraft(lastPointer.x, lastPointer.y); if (a) launchMissile(a.pos.x, a.pos.y, a.pos.z, a); else launchMissile(x + rr(-0.5, 0.5), y, z + rr(-0.5, 0.5)); break; }
    case 'bomber': spawnBomber(x, z); break;
    case 'tank': spawnTank(x, z); break;
    case 'apache':
      if (!heli || !heli.alive || heli.leaving) spawnHeli(x, z);
      else { const a = pickAircraft(lastPointer.x, lastPointer.y); if (a) { x = a.pos.x; y = a.pos.y; z = a.pos.z; } piloting = true; heliIn.aim.set(x, y, z); heliIn.aimSet = true; fireHellfire(x, y, z); }
      updateHint(); break;
    case 'plane': spawnPlane(x, y, z); break;
    case 'jumbo': spawnPlane(x, y, z, true); break;
    case 'laser': startLaser(); break;
    case 'pet': if (shift) spawnPet(x, z); else steerPet(x, z); break;
    case 'ufo': spawnUfo(x, z); break;
    case 'blackhole': spawnBlackHole(x, z); break;
    case 'volcano': spawnVolcano(x, z); break;
    case 'sinkhole': spawnSinkhole(x, z); break;
    case 'wave': spawnRogueWave(x, z); break;
    case 'iceberg': spawnIceberg(x, z); break;
    case 'torpedo': spawnTorpedo(x, z, shift); break;
    case 'sub': spawnSub(x, z); break;
    case 'destroyer': spawnDestroyer(x, z); break;
    case 'battleship': spawnBattleship(x, z); break;
    case 'warplanes': spawnWarplanes(x, z); break;
    case 'ptboat': spawnPTBoat(x, z); break;
    case 'landing': spawnLandingCraft(x, z); break;
    case 'pirate': spawnPirateShip(x, z); break;
    case 'divebomber': spawnStriker('dive', x, z); break;
    case 'kamikaze': spawnStriker('kamikaze', x, z); break;
    case 'paratroopers': spawnParatroopers(x, z); break;
    case 'carpet': spawnCarpetBombers(x, z); break;
    case 'quake': startQuake(x, z); break;
    case 'tornado': spawnTornado(x, z); break;
    case 'tsunami': startTsunami(x, z); break;
    case 'flood': startFlood(x, z); break;
    case 'fire': ignite(x, y, z); break;
    case 'lightning': startLightning(x, z); break;
    case 'meteor': startMeteors(x, z); break;
    case 'nuke': startNuke(x, z); break;
    case 'worm':
      if (!worms.length || shift) spawnWorm(x, z);
      else { steerWorms(x, z); toast('🪱 → ', 'steer', 0.3); }
      break;
  }
}

// ---------------------------------------------------------------------------
//  Input: mouse, keyboard, touch
// ---------------------------------------------------------------------------
const cvs = renderer.domElement;
cvs.addEventListener('contextmenu', e => e.preventDefault());
function panBy(dx, dy) {
  if (piloting) return;
  const upp = 2 * viewSize / innerHeight;
  const rx = Math.sin(camAngle), rz = -Math.cos(camAngle), fx = -Math.cos(camAngle), fz = -Math.sin(camAngle);
  camTarget.x += (-rx * dx + fx * dy / Math.sin(EL)) * upp;
  camTarget.z += (-rz * dx + fz * dy / Math.sin(EL)) * upp;
}
function zoomBy(f) { viewSize = clamp(viewSize * f, 10, 130); resizeCam(); }
const touches = new Map();
let gesture = null; // { kind: 'tap'|'pan'|'pinch', ... }
let dragging = false, lastX = 0, lastY = 0;
cvs.addEventListener('pointerdown', e => {
  initAudio();
  if (e.pointerType === 'touch') {
    e.preventDefault();
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
    if (touches.size === 1) {
      gesture = { kind: 'tap' };
      lastPointer = { x: e.clientX, y: e.clientY }; pickAt(e.clientX, e.clientY);
      holdT = 0.35; // a held finger fires missile barrages / steers
    } else {
      gesture = { kind: 'pinch', d0: pinchDist(), v0: viewSize };
      mouseDown = false;
    }
    return;
  }
  if (e.button === 2 || e.button === 1) { dragging = true; lastX = e.clientX; lastY = e.clientY; return; }
  if (e.button !== 0) return;
  pickAt(e.clientX, e.clientY); lastPointer = { x: e.clientX, y: e.clientY };
  mouseDown = true; holdT = 0.25;
  useTool(mouseW.x, mouseW.y, mouseW.z, e.shiftKey);
}, { passive: false });
function pinchDist() { const p = [...touches.values()]; return p.length < 2 ? 1 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
function pinchMid() { const p = [...touches.values()]; return p.length < 2 ? p[0] : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }; }
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') {
    const t = touches.get(e.pointerId); if (!t) return;
    const m0 = pinchMid();
    const px = t.x, py = t.y; t.x = e.clientX; t.y = e.clientY;
    if (!gesture) return;
    if (gesture.kind === 'pinch' && touches.size >= 2) {
      const m1 = pinchMid();
      panBy(m1.x - m0.x, m1.y - m0.y);
      viewSize = clamp(gesture.v0 * gesture.d0 / Math.max(20, pinchDist()), 10, 130); resizeCam();
    } else if (touches.size === 1) {
      if (gesture.kind === 'tap' && Math.hypot(t.x - t.x0, t.y - t.y0) > 12) { gesture.kind = mouseDown ? 'hold' : 'pan'; }
      if (gesture.kind === 'pan') panBy(t.x - px, t.y - py);
      if (gesture.kind === 'hold') { lastPointer = { x: t.x, y: t.y }; pickAt(t.x, t.y); }
    }
    return;
  }
  if (dragging) { panBy(e.clientX - lastX, e.clientY - lastY); lastX = e.clientX; lastY = e.clientY; }
  if (e.target === cvs) {
    lastPointer = { x: e.clientX, y: e.clientY }; pickAt(e.clientX, e.clientY);
    if (tool === 'tsunami') updateHint();
    if (piloting) { heliIn.aim.copy(mouseW); heliIn.aimSet = true; }
  }
});
function endTouch(e) {
  const t = touches.get(e.pointerId); if (!t) return;
  touches.delete(e.pointerId);
  if (gesture && gesture.kind === 'tap' && touches.size === 0 && performance.now() - t.t0 < 450) {
    pickAt(t.x, t.y);
    if (piloting) { heliIn.aim.copy(mouseW); heliIn.aimSet = true; }
    useTool(mouseW.x, mouseW.y, mouseW.z, false);
  }
  if (touches.size === 0) { gesture = null; mouseDown = false; }
  else if (touches.size === 1) gesture = { kind: 'pan' };
}
addEventListener('pointerup', e => { if (e.pointerType === 'touch') endTouch(e); else { mouseDown = false; dragging = false; } });
addEventListener('pointercancel', e => { if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (!touches.size) { gesture = null; mouseDown = false; } } });
cvs.addEventListener('wheel', e => { zoomBy(e.deltaY > 0 ? 1.1 : 1 / 1.1); e.preventDefault(); }, { passive: false });
// touch: a held finger acts like a held mouse button (missile barrage / worm steering)
function updateHold(dt) {
  if (gesture && gesture.kind === 'tap' && touches.size === 1) {
    holdT -= dt;
    if (holdT <= 0 && (tool === 'missile' || tool === 'worm' || tool === 'fire' || tool === 'laser')) {
      gesture.kind = 'hold'; mouseDown = true; holdT = 0;
      useTool(mouseW.x, mouseW.y, mouseW.z, false);
    }
  }
}
const keys = {};
const KEY_TOOLS = {}; for (const t of TOOLS) KEY_TOOLS[t.key] = t.id;
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (menuOpen) { if (k === 'escape') closeMenu(); return; }
  if (KEY_TOOLS[e.key] && !(piloting && 'wasdrf'.includes(k))) selectTool(KEY_TOOLS[e.key]);   // the Apache's flying keys don't switch tools
  if (k === 'q') camAngleTarget += Math.PI / 2;
  if (k === 'e') camAngleTarget -= Math.PI / 2;
  if (k === 't') toggleSlow(); if (k === 'p') togglePause(); if (k === 'm') toggleSound();
  if (k === 'c') clearHazards(); if (k === 'n') openMenu(); if (k === 'o') cycleTimeMode();
  if (k === 'escape' && piloting) { leaveHeli(); updateHint(); }
  if (k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); resizeCam(); layoutCompact(); });
function layoutCompact() { document.body.classList.toggle('compact', IS_TOUCH || innerWidth < 900 || innerHeight < 560); }
layoutCompact();
if (IS_TOUCH) document.body.classList.add('touch');

const bSlow = $('bSlow'), bPause = $('bPause'), bSound = $('bSound');
function toggleSlow() { slow = !slow; bSlow.classList.toggle('on', slow); }
function togglePause() { paused = !paused; bPause.classList.toggle('on', paused); $('paused').style.display = paused ? 'flex' : 'none'; }
function toggleSound() { soundOn = !soundOn; initAudio(); if (master) master.gain.value = soundOn ? 0.5 : 0; bSound.querySelector('.ic').textContent = soundOn ? '🔊' : '🔇'; bSound.classList.toggle('on', !soundOn); }
bSlow.onclick = toggleSlow; bPause.onclick = togglePause; bSound.onclick = toggleSound;
$('bClear').onclick = clearHazards;
$('bTime').onclick = () => { initAudio(); cycleTimeMode(); };
$('bNew').onclick = () => openMenu();
$('bRotL').onclick = () => { camAngleTarget += Math.PI / 2; };
$('bRotR').onclick = () => { camAngleTarget -= Math.PI / 2; };
$('bFull').onclick = () => {
  const d = document;
  if (!d.fullscreenElement) (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen || (() => { })).call(d.documentElement);
  else (d.exitFullscreen || d.webkitExitFullscreen).call(d);
};
if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) $('bFull').style.display = 'none';

// ---------------------------------------------------------------------------
//  Apache cockpit (touch joystick & buttons; desktop shows status only)
// ---------------------------------------------------------------------------
const pilotEl = $('pilot'), pilotHp = $('pilotHp'), pilotAmmo = $('pilotAmmo');
function updatePilotUi() {
  const on = !!(piloting && heli && heli.alive);
  pilotEl.classList.toggle('on', on); document.body.classList.toggle('piloting', on);
  if (heli) pilotAmmo.textContent = heli.reload > 0 ? 'RELOADING' : '▮'.repeat(heli.ammo) + '▯'.repeat(HF_MAX - heli.ammo);
}
{
  const stick = $('stick'), knob = stick.querySelector('i');
  let sid = null, sx = 0, sy = 0;
  const setStick = (dx, dy) => { heliIn.fwd = -dy; heliIn.strafe = dx; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); sid = e.pointerId; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; stick.setPointerCapture(e.pointerId); });
  stick.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; let dx = (e.clientX - sx) / 48, dy = (e.clientY - sy) / 48; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } setStick(dx, dy); });
  const end = e => { if (e.pointerId !== sid) return; sid = null; setStick(0, 0); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  const hold = (id, on, off) => {
    const el = $(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); el.classList.add('on'); on(); });
    const up = () => { el.classList.remove('on'); off && off(); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  hold('pUp', () => heliIn.lift = 1, () => heliIn.lift = 0);
  hold('pDown', () => heliIn.lift = -1, () => heliIn.lift = 0);
  hold('pGun', () => heliIn.gun = true, () => heliIn.gun = false);
  hold('pFire', () => { const t = heliIn.aimSet ? heliIn.aim : pickAt(innerWidth / 2, innerHeight / 2, tmpV2); fireHellfire(t.x, t.y, t.z); });
  $('pExit').addEventListener('click', () => { leaveHeli(); updateHint(); });
}

// ---------------------------------------------------------------------------
//  New city menu
// ---------------------------------------------------------------------------
let menuOpen = false, firstMenu = true;
const menuEl = $('menu');
const pick = { loc: LOC, type: MAPT, size: SIZE, fest: FEST, q: QUALITY.pick };
const FLEET_SIZES = { farm: ['🚤', 'Patrol', 'A few ships'], village: ['⚓', 'Squadron', 'A handful of ships'], town: ['🚢', 'Fleet', 'A full fleet'], mega: ['🌊', 'Armada', 'Ships as far as you can see'] };
function renderMenu() {
  const locs = $('mLocs'), types = $('mTypes');
  locs.innerHTML = ''; types.innerHTML = '';
  for (const [id, L] of Object.entries(LOCATIONS)) {
    const b = document.createElement('button'); b.className = 'card' + (pick.loc === id ? ' on' : '');
    b.innerHTML = `<span class="big">${L.icon}</span><b>${L.name}</b><small>${id === 'earth' ? 'Oceans, rivers, open air' : id === 'moon' ? 'Low gravity · glass biodomes' : 'Red dust · glass biodomes'}</small>`;
    b.onclick = () => { pick.loc = id; if (id !== 'earth' && (CITY_TYPES[pick.type].navy || CITY_TYPES[pick.type].ww2)) pick.type = 'coastal'; renderMenu(); };
    locs.appendChild(b);
  }
  const navyEl = $('mNavy'), ww2El = $('mWW2'); navyEl.innerHTML = ww2El.innerHTML = '';
  $('mNavyH').style.display = navyEl.style.display = $('mWW2H').style.display = ww2El.style.display = LOCATIONS[pick.loc].water ? '' : 'none';
  for (const [id, T] of Object.entries(CITY_TYPES)) {
    if (T.navy || T.ww2) {
      const b = document.createElement('button'); b.className = 'card' + (pick.type === id ? ' on' : '');
      b.innerHTML = `<span class="big">${T.icon}</span><b>${T.name}</b><small>${T.desc}</small>`;
      b.onclick = () => { pick.type = id; renderMenu(); };
      (T.ww2 ? ww2El : navyEl).appendChild(b); continue;
    }
    const nm = LOCATIONS[pick.loc].water ? T.name : T.alt[pick.loc];
    const b = document.createElement('button'); b.className = 'card' + (pick.type === id ? ' on' : '');
    b.innerHTML = `<span class="big">${T.icon}</span><b>${nm}</b><small>${LOCATIONS[pick.loc].water ? T.desc : 'Domed colony'}</small>`;
    b.onclick = () => { pick.type = id; renderMenu(); };
    types.appendChild(b);
  }
  const sizes = $('mSizes'), fests = $('mFests');
  sizes.innerHTML = ''; fests.innerHTML = '';
  for (const [id, S] of Object.entries(CITY_SIZES)) {
    const space = LOCATIONS[pick.loc].domes;
    const b = document.createElement('button'); b.className = 'card' + (pick.size === id ? ' on' : '');
    const F = CITY_TYPES[pick.type].navy && pick.type !== 'harbor' ? FLEET_SIZES[id] : null;
    b.innerHTML = F ? `<span class="big">${F[0]}</span><b>${F[1]}</b><small>${F[2]}</small>` : `<span class="big">${S.icon}</span><b>${space ? S.alt : S.name}</b><small>${S.desc}</small>`;
    b.onclick = () => { pick.size = id; renderMenu(); };
    sizes.appendChild(b);
  }
  for (const [id, F] of Object.entries(FESTS)) {
    const b = document.createElement('button'); b.className = 'card' + (pick.fest === id ? ' on' : '');
    b.innerHTML = `<span class="big">${F.icon}</span><b>${F.name}</b><small>${F.desc}</small>`;
    b.onclick = () => { pick.fest = id; renderMenu(); };
    fests.appendChild(b);
  }
  const qEl = $('mQuality'); qEl.innerHTML = '';
  for (const id of ['auto', 'low', 'medium', 'high']) {
    const b = document.createElement('button'); b.className = 'card' + (pick.q === id ? ' on' : '');
    const nm = id === 'auto' ? `Auto (${QUALITY_TIERS[QUALITY.pick === 'auto' ? QUALITY.tier : detectTier()].name})` : QUALITY_TIERS[id].name;
    const ds = { auto: 'Picks for this device and adapts', low: 'Fire tablets & older phones', medium: 'Most phones & tablets', high: 'Desktops: shadows, max detail' }[id];
    b.innerHTML = `<span class="big">${{ auto: '✨', low: '🐢', medium: '⚖️', high: '🚀' }[id]}</span><b>${nm}</b><small>${ds}</small>`;
    b.onclick = () => { pick.q = id; renderMenu(); };
    qEl.appendChild(b);
  }
  const same = pick.loc === LOC && pick.type === MAPT && pick.size === SIZE && pick.fest === FEST && pick.q === QUALITY.pick;
  $('mGo').textContent = firstMenu && same ? 'Start destroying' : 'Build this city';
  $('mResume').style.display = firstMenu ? 'none' : '';
}
function openMenu() { menuOpen = true; renderMenu(); menuEl.classList.add('on'); }
function closeMenu() { menuOpen = false; firstMenu = false; menuEl.classList.remove('on'); }
$('mGo').onclick = () => {
  initAudio();
  const same = pick.loc === LOC && pick.type === MAPT && pick.size === SIZE && pick.fest === FEST && pick.q === QUALITY.pick;
  try { localStorage.setItem('cityboy.quality', pick.q); } catch (e) { }
  if (firstMenu && same) { closeMenu(); updateHint(); return; }
  saveSettings(pick.loc, pick.type, pick.size, pick.fest);
  $('loading').classList.add('on');
  setTimeout(() => location.replace(location.pathname), 30);
};
$('mResume').onclick = closeMenu;
$('cityName').textContent = WW2 ? `${CITY_TYPES[MAPT].title}${FEST !== 'none' ? ' ' + FESTS[FEST].icon : ''}` : NAVY ? `🌊 ${typeName()} · ${FLEET_SIZES[SIZE][1].toLowerCase()}${FEST !== 'none' ? ' ' + FESTS[FEST].icon : ''}` : `${PLANET.icon} ${typeName()} ${sizeName().toLowerCase()} · ${PLANET.name}${FEST !== 'none' ? ' ' + FESTS[FEST].icon : ''}`;

// ---------------------------------------------------------------------------
//  HUD
// ---------------------------------------------------------------------------
const sPop = $('sPop'), sDead = $('sDead'), sBld = $('sBld'), sDmg = $('sDmg'), sBar = $('sBar');
let realBuildings = buildings.filter(b => b.kind !== 'bridge' && b.kind !== 'obstacle').length;
function fmtMoney(v) { return v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + Math.round(v / 1e3) + 'K'; }
function updateHud() {
  let occTotal = 0; for (const b of buildings) occTotal += b.occ;
  sPop.textContent = (occTotal + livePeople).toLocaleString();
  sDead.textContent = stats.dead.toLocaleString();
  sBld.textContent = `${stats.bDown} / ${realBuildings}`;
  const dmg = stats.cellsLost * 185000 + stats.cars * 35000 + stats.boats * 450000;
  sDmg.textContent = dmg ? fmtMoney(dmg) : '$0';
  sBar.style.width = ((1 - stats.cellsLost / NC) * 100).toFixed(1) + '%';
  if (heli) updatePilotUi();
}

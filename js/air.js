// CityBoy — air: everything that flies (or parks at the airport) and can be shot down —
// airliners and 747s landing, taking off and crossing overhead, planes parked at the gates,
// plus a generic "falling wreck" helper used by Santa's sleigh and the UFO.
'use strict';

// ---------------------------------------------------------------------------
//  Registry: explosions, projectiles and the laser hit anything listed here
// ---------------------------------------------------------------------------
const AIRCRAFT = [];
const _av = new THREE.Vector3();
function registerAircraft(o) { AIRCRAFT.push(o); return o; }
function unregisterAircraft(o) { const k = AIRCRAFT.indexOf(o); if (k >= 0) AIRCRAFT.splice(k, 1); }
function aircraftAt(x, y, z, pad = 0) {
  for (const a of AIRCRAFT) { const r = a.rad + pad; if (a.pos.distanceToSquared(_av.set(x, y, z)) < r * r) return a; }
  return null;
}
function hitAircraft(x, y, z, r, power) {
  for (const a of AIRCRAFT.slice()) {
    const d = a.pos.distanceTo(_av.set(x, y, z));
    if (d < r + a.rad) a.hit(power * (1 - Math.max(0, d - a.rad) / (r + a.rad)) * 3 + 2);
  }
}
// the aircraft under a screen point (nearest along the view ray), or null
function pickAircraft(cx, cy) {
  if (!AIRCRAFT.length) return null;
  ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  let best = null, bd = 1e9;
  for (const a of AIRCRAFT) {
    const d = raycaster.ray.distanceSqToPoint(a.pos);
    if (d < (a.rad + 1.5) * (a.rad + 1.5)) { const t = raycaster.ray.origin.distanceTo(a.pos); if (t < bd) { bd = t; best = a; } }
  }
  return best;
}

// falling wrecks: spin down trailing smoke, blow up where they land
const fallers = [];
function addFaller(g, pos, vel, r, power, onImpact) { fallers.push({ g, pos, vel, r, power, onImpact, spin: rr(-2, 2), roll: rr(1.5, 3) * (rand() < 0.5 ? 1 : -1) }); }
function updateFallers(dt) {
  for (let k = fallers.length - 1; k >= 0; k--) {
    const f = fallers[k];
    f.vel.y -= G * 0.8 * dt; f.pos.addScaledVector(f.vel, dt);
    f.g.position.copy(f.pos); f.g.rotation.y += f.spin * dt; f.g.rotation.z += f.roll * dt; f.g.rotation.x += dt * 0.6;
    fire(f.pos.x, f.pos.y, f.pos.z, rr(-1, 1), rr(0, 2), rr(-1, 1), 0.4, 0.6, 1.2);
    smoke(f.pos.x, f.pos.y + 0.5, f.pos.z, rr(-.5, .5), rr(0, 1), rr(-.5, .5), rr(2, 3.5), 0.7, 2.4, 0x222222, 0x666666, 0.6);
    if (f.pos.y < groundAt(f.pos.x, f.pos.z) + 0.8 || cellAt(f.pos.x, f.pos.y, f.pos.z) >= 0 || (HAS_WATER && f.pos.y < waterSurf(f.pos.x, f.pos.z))) {
      scene.remove(f.g); fallers.splice(k, 1);
      explode(f.pos.x, Math.max(f.pos.y, groundAt(f.pos.x, f.pos.z) + 0.5), f.pos.z, f.r, f.power * 7, { fire: true });
      if (f.onImpact) f.onImpact(f.pos.x, f.pos.y, f.pos.z);
    }
  }
}

// ---------------------------------------------------------------------------
//  Boeing 747-style jumbo jet (generic livery)
// ---------------------------------------------------------------------------
function make747() {
  const g = new THREE.Group(), white = lam(0xf4f4f4), grey = lam(0xb9c0c8), red = lam(0xc1121f), blue = lam(0x16325c), dark = lam(0x2b2d42);
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 19, 14), white); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 10), white); nose.scale.z = 1.7; nose.position.z = 9.5; g.add(nose);
  const hump = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 7, 12), white); hump.rotation.x = Math.PI / 2; hump.position.set(0, 1.0, 5); g.add(hump);
  const humpNose = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), white); humpNose.scale.z = 1.8; humpNose.position.set(0, 1.0, 8.5); g.add(humpNose);
  const cock = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.5), dark); cock.position.set(0, 1.75, 9.6); cock.rotation.x = -0.5; g.add(cock);
  const tailc = new THREE.Mesh(new THREE.ConeGeometry(1.35, 4, 14), white); tailc.rotation.x = -Math.PI / 2; tailc.position.z = -11.5; g.add(tailc);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.28, 18), red); stripe.position.y = 0.2; g.add(stripe);
  const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.18, 18), blue); stripe2.position.y = -0.12; g.add(stripe2);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 15), dark); win.position.set(0, 0.55, 0); g.add(win);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.32, 4.4), grey);
    wing.position.set(sx * 6.6, -0.5, -0.4); wing.rotation.y = sx * 0.42; g.add(wing);
    for (const ex of [4.6, 8.6]) {
      const e = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 2.4, 10), grey); e.rotation.x = Math.PI / 2;
      e.position.set(sx * ex, -1.25, 1.5 - ex * 0.42); g.add(e);
      const inlet = new THREE.Mesh(new THREE.CircleGeometry(0.45, 10), dark); inlet.position.set(sx * ex, -1.25, 2.72 - ex * 0.42); g.add(inlet);
    }
    const stab = new THREE.Mesh(new THREE.BoxGeometry(5, 0.22, 2), grey); stab.position.set(sx * 2.8, 0.4, -11); stab.rotation.y = sx * 0.4; g.add(stab);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 3.2), blue); fin.position.set(0, 2.6, -11.2); fin.rotation.x = -0.28; g.add(fin);
  const finStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 3.0), red); finStripe.position.set(0, 3.4, -11.4); finStripe.rotation.x = -0.28; g.add(finStripe);
  return shadowAll(g);
}

// ---------------------------------------------------------------------------
//  Airport: planes at the gates, one flight landing / backtracking / taking off at a time
// ---------------------------------------------------------------------------
const parked = [];
function planeModel(jumbo, s) { const g = jumbo ? make747() : makeAirliner(); g.scale.setScalar(s); g.rotation.order = 'YXZ'; return g; }
// shot down while flying → hand it to the crash simulation (weapons.js); on the ground → it blows up where it stands
function downAircraft(g, pos, vel, scale, big) {
  if (pos.y > groundAt(pos.x, pos.z) + 3) {
    vel.y = Math.min(vel.y, -Math.max(6, vel.length() * 0.3));
    planes.push({ g, pos, vel, k: scale * (big ? 1.35 : 1) });
    toast(big ? '✈️ 747 HIT — GOING DOWN!' : '✈️ AIRLINER HIT — GOING DOWN!', 'shotdown', 1);
  } else {
    scene.remove(g);
    crashPlane({ pos: pos.clone().setY(groundAt(pos.x, pos.z) + 1.5), vel: vel.lengthSq() > 1 ? vel.clone() : tmpV2.set(Math.sin(g.rotation.y), -0.2, Math.cos(g.rotation.y)), k: scale * (big ? 1.2 : 0.9) });
  }
}
if (AIRPORT) {
  [-18, -6, 6, 18].forEach((along, k) => {
    const jumbo = k === 1 || (k === 3 && rand() < 0.5), s = jumbo ? 0.42 : 0.5;
    const g = planeModel(jumbo, s);
    const [x, z] = apW(along, 21.5), [hx, hz] = AIRPORT.horiz ? [0, AIRPORT.dir] : [AIRPORT.dir, 0];
    g.position.set(x, AIRPORT.L + 1.6 * s / 0.5, z); g.rotation.y = Math.atan2(hx, hz); scene.add(g);
    const P = { g, pos: g.position, rad: 5, hp: 20, alive: true };
    P.hit = p => { P.hp -= p; if (P.hp <= 0 && P.alive) { P.alive = false; unregisterAircraft(P); downAircraft(g, g.position.clone(), new THREE.Vector3(hx, 0, hz), s, jumbo); toast(jumbo ? '🔥 747 DESTROYED AT THE GATE' : '🔥 Airliner destroyed at the gate', 'gate', 1); } };
    registerAircraft(P); parked.push(P);
  });
}
let flight = null, flightT = 8, overT = 25;
const runwayAxis = () => AIRPORT.horiz ? [1, 0] : [0, 1];
function startFlight() {
  const jumbo = rand() < 0.35, s = jumbo ? 0.5 : 0.58, dir = rand() < 0.5 ? 1 : -1;
  const g = planeModel(jumbo, s); scene.add(g);
  const [ax, az] = runwayAxis(), [cx, cz] = apW(0, 8);
  const F = { g, jumbo, s, dir, phase: 'approach', u: -dir * 230, speed: 30, y: 0, yaw: 0, t: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rad: jumbo ? 6 : 5, hp: 18, cx, cz, ax, az };
  F.hit = p => { F.hp -= p; if (F.hp <= 0 && flight === F) { unregisterAircraft(F); flight = null; downAircraft(g, F.pos.clone(), F.vel.clone(), s, jumbo); } };
  registerAircraft(F); flight = F;
}
function updateFlight(dt) {
  const F = flight, L = AIRPORT.L, td = -F.dir * 42; // touchdown point along the runway
  let alt = 0;
  switch (F.phase) {
    case 'approach': {
      F.u += F.dir * F.speed * dt;
      const dist = (td - F.u) * F.dir;
      alt = Math.max(0, dist) * 0.2; if (dist <= 0) { F.phase = 'roll'; F.u = td; dust(F); }
      break;
    }
    case 'roll':
      F.speed = Math.max(4, F.speed - 9 * dt); F.u += F.dir * F.speed * dt;
      if (F.u * F.dir > 44) { F.phase = 'turn'; F.t = 0; }
      break;
    case 'turn':
      F.t += dt;
      if (F.t > 6) { F.phase = 'takeoff'; F.dir = -F.dir; F.speed = 0; }
      break;
    case 'takeoff':
      F.speed += 7 * dt; F.u += F.dir * F.speed * dt;
      if (F.speed > 26) { F.phase = 'climb'; F.t = 0; }
      break;
    case 'climb':
      F.speed = Math.min(36, F.speed + 4 * dt); F.u += F.dir * F.speed * dt; F.t += dt;
      alt = Math.min(90, F.t * F.speed * 0.22);
      if (Math.abs(F.u) > 300) { unregisterAircraft(F); scene.remove(F.g); flight = null; return; }
      break;
  }
  const ox = F.pos.x, oy = F.pos.y, oz = F.pos.z;
  F.pos.set(F.cx + F.ax * F.u, L + 1.6 * F.s / 0.5 + alt, F.cz + F.az * F.u);
  if (dt > 0) F.vel.set((F.pos.x - ox) / dt, (F.pos.y - oy) / dt, (F.pos.z - oz) / dt);
  F.g.position.copy(F.pos);
  const pitch = F.phase === 'approach' ? 0.05 : F.phase === 'climb' ? -0.18 : 0;
  const baseYaw = Math.atan2(F.ax * F.dir, F.az * F.dir);
  F.g.rotation.set(pitch, F.phase === 'turn' ? baseYaw + Math.min(1, F.t / 4) * Math.PI : baseYaw, 0);
}
function dust(F) { for (let i = 0; i < 10; i++) smoke(F.pos.x + rr(-2, 2), AIRPORT.L + 0.4, F.pos.z + rr(-2, 2), rr(-1, 1), rr(0.5, 1.5), rr(-1, 1), rr(1, 2), 0.6, 1.6, 0xdddddd, 0xeeeeee, 0.4); }

// overflights: an airliner or 747 crossing high above town
const overflights = [];
function startOverflight() {
  const jumbo = rand() < 0.55, s = jumbo ? 0.85 : 0.8;
  const g = planeModel(jumbo, s); scene.add(g);
  const a = rand() * 6.28, R = 260, alt = Math.max(TOPY + 26, 72) + rr(0, 15);
  const pos = new THREE.Vector3(Math.cos(a) * R, alt, Math.sin(a) * R);
  const vel = new THREE.Vector3(-Math.cos(a) + rr(-0.3, 0.3), 0, -Math.sin(a) + rr(-0.3, 0.3)).normalize().multiplyScalar(34);
  const O = { g, pos, vel, rad: jumbo ? 9 : 7, hp: 20, jumbo, s };
  O.hit = p => { O.hp -= p; if (O.hp <= 0 && overflights.includes(O)) { overflights.splice(overflights.indexOf(O), 1); unregisterAircraft(O); downAircraft(g, pos, vel.clone(), s, jumbo); } };
  registerAircraft(O); overflights.push(O);
}
function updateOverflights(dt) {
  for (let k = overflights.length - 1; k >= 0; k--) {
    const O = overflights[k];
    O.pos.addScaledVector(O.vel, dt); O.g.position.copy(O.pos); O.g.rotation.set(0, Math.atan2(O.vel.x, O.vel.z), 0);
    if (O.pos.length() > 320) { scene.remove(O.g); unregisterAircraft(O); overflights.splice(k, 1); }
  }
}

function updateAir(dt) {
  if (LOC === 'earth') {
    if (AIRPORT) { if (flight) updateFlight(dt); else { flightT -= dt; if (flightT <= 0) { flightT = rr(12, 24); startFlight(); } } }
    overT -= dt; if (overT <= 0) { overT = rr(35, 60); startOverflight(); }
  }
  updateOverflights(dt);
  updateFallers(dt);
}
function clearAir() {
  for (const f of fallers) scene.remove(f.g); fallers.length = 0;
}

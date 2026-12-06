// CityBoy — extra destruction: the laser, giant pets, black hole, volcano, UFO, sinkhole,
// and two ways to wreck shipping: rogue waves and icebergs.
'use strict';

// small synth helper for chirps, meows, woofs and boings
function tone(f0, f1, dur, type = 'sine', vol = 0.15, delay = 0) {
  if (!actx || !soundOn) return;
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
// melt / burn whatever is at a point (laser, UFO death ray)
function burnAt(x, y, z, r, heat = 1) {
  const r2 = r * r;
  for (let gy = Math.max(0, Math.floor(y - r)); gy <= Math.min(MAXH - 1, Math.floor(y + r)); gy++)
    for (let gz = Math.max(0, Math.floor(z + HALF - r)); gz <= Math.min(MAP - 1, Math.floor(z + HALF + r)); gz++)
      for (let gx = Math.max(0, Math.floor(x + HALF - r)); gx <= Math.min(MAP - 1, Math.floor(x + HALF + r)); gx++) {
        const c = occ[OI(gx, gy, gz)] - 1; if (c < 0) continue;
        const dx = gx + 0.5 - HALF - x, dy = gy + 0.5 - y, dz = gz + 0.5 - HALF - z;
        if (dx * dx + dy * dy + dz * dz > r2 || rand() > heat) continue;
        if (charred[c] < 2) charCell(c);
        else breakCell(c, dx * 2 + rr(-1, 1), rr(1, 3), dz * 2 + rr(-1, 1), rand() < 0.35);
      }
  for (let n = 0; n < 2; n++) {
    const pi = personNear3(x, y, z, r + 0.6); if (pi < 0) break;
    removePerson(pi); smoke(pX[pi], pY[pi] + 0.4, pZ[pi], 0, 2, 0, 1, 0.3, 0.9, 0x333333, 0x777777, 1);
  }
  for (const c of cars) if (c.st !== 4 && Math.abs(c.x - x) < r + 1 && Math.abs(c.z - z) < r + 1 && Math.abs(c.y - y) < r + 1.5) { if (c.st === 0 || c.st === 3) wreckCar(c, 0, 2, 0); c.burn = Math.max(c.burn, 8); }
  for (const b of boats) if (b.st !== 2 && Math.hypot(b.x - x, b.z - z) < b.len * 0.5 + r && Math.abs(b.y - y) < 4) { b.hp -= heat * 6; if (b.hp <= 0) sinkBoat(b); }
  for (const t of tanks) if (!t.dead && Math.hypot(t.x - x, t.z - z) < r + 1.5) { t.hp -= heat * 5; if (t.hp <= 0) destroyTank(t); }
  if (heli && heli.alive && heli.pos.distanceTo(tmpV.set(x, y, z)) < r + 2.5) heli.hp -= heat * 4;
  propsNear(x, z, r + 0.8, i => knockProp(i, true));
  hitDomes(x, y, z, r * 0.5, heat * 1.5);
  for (const p of pets) if (Math.hypot(p.x - x, p.z - z) < 9) annoyPet(p, x, z);
}

// ---------------------------------------------------------------------------
//  Laser: hold the button down and it melts through anything under the cursor
// ---------------------------------------------------------------------------
const laser = { minT: 0, acc: 0, fxT: 0, hit: new THREE.Vector3(), from: new THREE.Vector3(), osc: null, gain: null, on: false };
const laserGroup = new THREE.Group();
{
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 10, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 8).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xfff0f0, toneMapped: false }));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff6040, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  laserGroup.add(outer, core); laserGroup.userData.glow = glow;
  laserGroup.visible = glow.visible = false; scene.add(laserGroup, glow);
}
function startLaser() { laser.minT = 0.45; }
function laserSound(on) {
  if (!actx) return;
  if (on && !laser.osc) {
    const o = actx.createOscillator(), o2 = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 92; o2.type = 'square'; o2.frequency.value = 185.5; f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.value = soundOn ? 0.07 : 0; o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start();
    laser.osc = [o, o2]; laser.gain = g;
  } else if (!on && laser.osc) { for (const o of laser.osc) o.stop(); laser.osc = null; laser.gain = null; }
}
function updateLaser(dt) {
  laser.minT -= dt;
  const active = (mouseDown && tool === 'laser') || laser.minT > 0;
  const glow = laserGroup.userData.glow;
  if (!active) { if (laser.on) { laser.on = false; laserGroup.visible = glow.visible = false; laserSound(false); } return; }
  if (!laser.on) { laser.on = true; laserSound(true); }
  // aim: an aircraft under the cursor, else the first solid thing
  const air = pickAircraft(lastPointer.x, lastPointer.y);
  if (air) { laser.hit.copy(air.pos); air.hit(dt * 26); }
  else pickAt(lastPointer.x, lastPointer.y, laser.hit);
  // the beam comes down from orbit, off to one side so it reads as a slanted line
  const rx = Math.sin(camAngle), rz = -Math.cos(camAngle);
  laser.from.set(laser.hit.x + rx * 70 - Math.cos(camAngle) * 20, laser.hit.y + 170, laser.hit.z + rz * 70 - Math.sin(camAngle) * 20);
  tmpV.subVectors(laser.hit, laser.from); const len = tmpV.length();
  laserGroup.position.copy(laser.from); laserGroup.quaternion.setFromUnitVectors(UP, tmpV.normalize()); laserGroup.scale.set(1 + Math.sin(time * 60) * 0.15, len, 1 + Math.sin(time * 60) * 0.15);
  laserGroup.visible = true; glow.visible = true; glow.position.copy(laser.hit); glow.scale.setScalar(0.8 + rand() * 0.5);
  if (laser.gain) laser.gain.gain.value = soundOn ? 0.07 : 0;
  laser.acc += dt;
  const { x, y, z } = laser.hit;
  while (laser.acc > 0.05) {
    laser.acc -= 0.05;
    burnAt(x, y, z, 1.7, 1);
    if (rand() < 0.5) scorch(x, z, 1.1, 'rgba(25,8,4,0.35)');
    if (rand() < 0.12 && y - terrainH(x, z) < 1.5) crater(x, z, 1.3, 0.25);
    if (rand() < 0.05) addFire(x + rr(-1, 1), y, z + rr(-1, 1), rr(5, 10));
  }
  for (let n = 0; n < 3; n++) spawnFx(firePool, x, y + 0.2, z, rr(-6, 6), rr(2, 9), rr(-6, 6), rr(0.3, 0.7), 0.25, 0.05, 0xffffff, 0xff3a1a, 1, -G);
  if (rand() < dt * 12) smoke(x, y + 0.5, z, rr(-.5, .5), rr(2, 4), rr(-.5, .5), rr(1.5, 3), 0.5, 1.8, 0x2a2a2a, 0x777777);
  laser.fxT -= dt; if (laser.fxT <= 0) { laser.fxT = 0.12; flash(x, y, z, 2.2, 0xff4030); }
  shake.amt = Math.max(shake.amt, 0.25);
}

// ---------------------------------------------------------------------------
//  Giant pets: a kitten, a puppy or a bunny the size of a skyscraper
// ---------------------------------------------------------------------------
const pets = [];
let petBlast = false; // explosions the pets cause themselves don't annoy them
function petExplode(...a) { petBlast = true; explode(...a); petBlast = false; }
const PET_MAX = 3;
const PET_KINDS = ['kitten', 'puppy', 'bunny'];
let petNext = 0;
function makePet(kind) {
  const g = new THREE.Group();
  const C = kind === 'kitten' ? { fur: pickOne([0xf4a259, 0x9aa0a6, 0x3b3b3b]), belly: 0xfff4e6 } : kind === 'puppy' ? { fur: pickOne([0xd9a066, 0x8b5a2b, 0xf1e3c8]), belly: 0xfff4e6 } : { fur: pickOne([0xf7f3ee, 0xc8b8a6, 0x8a8a8a]), belly: 0xffffff };
  const fur = lam(C.fur), belly = lam(C.belly), black = lam(0x141414), white = new THREE.MeshBasicMaterial({ color: 0xffffff }), pink = lam(0xff9eb5), blush = new THREE.MeshBasicMaterial({ color: 0xff9eb5, transparent: true, opacity: 0.75 });
  const sph = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  const bunny = kind === 'bunny';
  const body = sph(1, fur, 0, bunny ? 9 : 11, 0, bunny ? 7.5 : 6.2, bunny ? 7.5 : 6.2, bunny ? 8.5 : 10.5);
  sph(1, belly, 0, bunny ? 7.5 : 9.5, 2.5, bunny ? 5.8 : 4.6, bunny ? 5 : 4.2, bunny ? 6.5 : 7.5);
  const head = new THREE.Group(); head.position.set(0, bunny ? 17 : 18.5, bunny ? 6 : 9); g.add(head);
  const hs = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); head.add(o); return o; };
  hs(1, fur, 0, 0, 0, 6.2, 5.6, 5.6);
  if (kind === 'puppy') hs(1, belly, 0, -1.4, 4.6, 2.8, 2.2, 2.4);           // snout
  for (const sx of [-1, 1]) {
    hs(1.45, black, sx * 2.3, 0.8, 4.9);                                     // big eyes
    hs(0.5, white, sx * 2.0, 1.4, 6.2);                                      // highlights
    const b = hs(1, blush, sx * 3.9, -1.2, 4.3, 1.1, 0.6, 0.3);               // blush
    b.rotation.y = sx * 0.6;
    if (kind === 'kitten') { const ear = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 4), fur); ear.position.set(sx * 3.4, 5.2, 0); ear.rotation.z = -sx * 0.35; head.add(ear); const inner = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.6, 4), pink); inner.position.set(sx * 3.3, 4.9, 0.6); inner.rotation.z = -sx * 0.35; head.add(inner); }
    if (kind === 'puppy') { const ear = hs(1, lam(new THREE.Color(C.fur).multiplyScalar(0.7).getHex()), sx * 5.4, -0.5, 0, 1.2, 3.6, 2.2); ear.rotation.z = sx * 0.3; }
    if (bunny) { const ear = hs(1, fur, sx * 2.1, 7.5, -0.5, 1.4, 5.2, 0.9); ear.rotation.z = -sx * 0.15; const inner = hs(1, pink, sx * 2.1, 7.5, 0.25, 0.8, 4.2, 0.4); inner.rotation.z = -sx * 0.15; }
    if (kind === 'kitten') for (const k of [-1, 1]) { const wh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), black); wh.position.set(sx * 4.6, -1.0 + k * 0.5, 4.6); wh.rotation.z = k * sx * 0.15; head.add(wh); }
  }
  hs(0.65, kind === 'puppy' ? black : pink, 0, kind === 'puppy' ? -0.6 : -0.9, kind === 'puppy' ? 6.9 : 5.5);   // nose
  // legs (pivot at the hip)
  const legs = [];
  for (const [x, z] of [[-3.4, 5.5], [3.4, 5.5], [-3.4, -5.5], [3.4, -5.5]]) {
    const hip = new THREE.Group(); hip.position.set(x, bunny ? 6 : 8.5, z * (bunny ? 0.8 : 1)); g.add(hip);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, bunny ? 6 : 8.5, 10), fur); leg.position.y = -(bunny ? 3 : 4.25); hip.add(leg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 8), belly); paw.scale.set(1, 0.6, 1.25); paw.position.set(0, -(bunny ? 6 : 8.4), 0.6); hip.add(paw);
    legs.push(hip);
  }
  // tail
  const tail = new THREE.Group(); tail.position.set(0, bunny ? 9 : 13, bunny ? -8 : -10); g.add(tail);
  if (bunny) { const puff = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), belly); tail.add(puff); }
  else for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(kind === 'kitten' ? 1.3 : 1.5, 10, 8), fur); s.position.set(0, k * (kind === 'kitten' ? 1.6 : 0.9), -k * (kind === 'kitten' ? 0.6 : 1.1)); tail.add(s); }
  shadowAll(g);
  return { g, legs, head, tail, body };
}
function spawnPet(x, z) {
  if (pets.length >= PET_MAX) { const o = pets.shift(); scene.remove(o.m.g); }
  const kind = PET_KINDS[petNext++ % PET_KINDS.length];
  const m = makePet(kind); scene.add(m.g);
  const p = { m, kind, x, z, y: 140, vy: -20, yaw: rand() * 6.28, state: 'drop', tx: x, tz: z, phase: 0, t: 0, act: 0, actT: 3, hopV: 0, sweepT: 0, stepped: [0, 0, 0, 0], annoyed: 0, idleT: 0 };
  pets.push(p);
  toast(kind === 'kitten' ? '🐱 A GIANT KITTEN APPEARS!' : kind === 'puppy' ? '🐶 A GIANT PUPPY APPEARS!' : '🐰 A GIANT BUNNY APPEARS!', 'pet', 1);
  fleeFrom(x, z, 80); carsPanic(x, z, 80);
}
function steerPet(x, z) {
  let best = null, bd = 1e9;
  for (const p of pets) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
  if (!best || (bd > 38 && pets.length < PET_MAX)) { spawnPet(x, z); return; }
  best.tx = x; best.tz = z; if (best.state === 'idle') best.state = 'walk';
  petVoice(best);
}
function annoyPet(p, x, z) {
  if (p.annoyed > 0) return;
  p.annoyed = 4; p.tx = x; p.tz = z; if (p.state !== 'drop') p.state = 'walk';
  toast(p.kind === 'kitten' ? '😾 HISSSS!' : p.kind === 'puppy' ? '🐶 GRRR… WOOF!' : '🐰 *angry thump*', 'petangry', 2);
  petVoice(p);
}
function petVoice(p) {
  if (p.kind === 'kitten') { tone(700, 1100, 0.25, 'triangle', 0.18); tone(1100, 520, 0.45, 'triangle', 0.16, 0.24); }
  else if (p.kind === 'puppy') { tone(240, 160, 0.12, 'square', 0.16); tone(260, 150, 0.14, 'square', 0.16, 0.2); }
  else tone(300, 900, 0.3, 'sine', 0.16);
}
// break whatever the pet's body occupies (an ellipsoid around body + head)
function petSweep(p) {
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
  const R = 13, base = p.y;
  for (let gz = Math.max(0, Math.floor(p.z + HALF - R)); gz <= Math.min(MAP - 1, Math.floor(p.z + HALF + R)); gz++)
    for (let gx = Math.max(0, Math.floor(p.x + HALF - R)); gx <= Math.min(MAP - 1, Math.floor(p.x + HALF + R)); gx++) {
      const wx = gx + 0.5 - HALF - p.x, wz = gz + 0.5 - HALF - p.z;
      const lz = wx * sy + wz * cy, lx = wx * cy - wz * sy;   // local: z forward
      if (Math.abs(lx) > 8 || lz < -13 || lz > 15) continue;
      for (let gy = Math.max(0, Math.floor(base + 3)); gy < Math.min(MAXH, base + 26); gy++) {
        const c = occ[OI(gx, gy, gz)] - 1; if (c < 0) continue;
        const ly = gy + 0.5 - base;
        const eb = (lx / 6.6) ** 2 + ((ly - 11) / 6.8) ** 2 + (lz / 10.8) ** 2, eh = (lx / 6.4) ** 2 + ((ly - 18.5) / 6) ** 2 + ((lz - 9) / 6) ** 2;
        if (eb > 1 && eh > 1) continue;
        breakCell(c, wx * 0.6 + sy * 5, rr(0, 3), wz * 0.6 + cy * 5, rand() < 0.5);
      }
    }
}
function petStomp(p, fx, fz, big = 1) {
  const gy = groundAt(fx, fz);
  carve(fx, gy + 1.2, fz, 2.6 * big, false);
  crater(fx, fz, 2.2 * big, 0.35 * big);
  for (let n = 0; n < 4; n++) { const pi = personNear(fx, fz, 2.8 * big); if (pi < 0) break; killPerson(pi, rr(-3, 3), 2, rr(-3, 3)); }
  for (const c of cars) if (c.st !== 4 && Math.hypot(c.x - fx, c.z - fz) < 3 * big) { if (c.st === 0) wreckCar(c, 0, 0, 0); c.st = 2; c.sy = 0.4; }
  propsNear(fx, fz, 2.8 * big, i => knockProp(i));
  for (let n = 0; n < 6; n++) smoke(fx + rr(-2, 2), gy + 0.4, fz + rr(-2, 2), rr(-4, 4), rr(0.5, 2), rr(-4, 4), rr(1, 2), 1, 2.4, DUST[0], DUST[1], 0.5);
  shake.amt = Math.min(3, shake.amt + 0.45 * big); boom(0.6 * big);
}
function updatePets(dt) {
  for (const p of pets) {
    const m = p.m;
    p.t += dt; p.annoyed = Math.max(0, p.annoyed - dt);
    const gy = groundAt(p.x, p.z);
    if (p.state === 'drop') {
      p.vy -= G * dt; p.y += p.vy * dt;
      if (p.y <= gy) {
        p.y = gy; p.state = 'idle'; p.idleT = 1.2;
        petExplode(p.x, gy + 2, p.z, 7, 20, { noScorch: true }); petSweep(p); shockRing(p.x, gy + 0.5, p.z, 30);
        petVoice(p);
      }
    } else {
      const dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      if (p.state === 'walk') {
        const want = Math.atan2(dx, dz);
        p.yaw += angDiff(want, p.yaw) * Math.min(1, dt * 1.6);
        const sp = (p.annoyed > 0 ? 1.6 : 1) * (p.kind === 'puppy' ? 7 : p.kind === 'kitten' ? 6 : 0);
        if (p.kind === 'bunny') { // hop, hop
          if (p.hopV === 0 && p.y <= gy + 0.05) { p.hopV = 16; tone(260, 620, 0.25, 'sine', 0.12); }
          if (p.hopV !== 0) { p.x += Math.sin(p.yaw) * 9 * dt; p.z += Math.cos(p.yaw) * 9 * dt; }
        } else { p.x += Math.sin(p.yaw) * sp * dt; p.z += Math.cos(p.yaw) * sp * dt; p.phase += dt * sp * 0.55; }
        if (dist < 4) { p.state = 'act'; p.act = 0; p.actT = rr(2.5, 4); }
      } else if (p.state === 'act') {
        p.actT -= dt; p.act += dt;
        // kitten: swat with a paw · puppy: dig and bark · bunny: big stomping hops in place
        if (p.kind === 'kitten' && p.act > 0.7) {
          p.act = 0;
          const side = rand() < 0.5 ? -1 : 1;
          const fx = p.x + Math.sin(p.yaw) * 11 + Math.cos(p.yaw) * side * 3, fz = p.z + Math.cos(p.yaw) * 11 - Math.sin(p.yaw) * side * 3;
          petExplode(fx, groundAt(fx, fz) + rr(4, 12), fz, 4.6, 19, { noScorch: true, noCrater: true });
          m.legs[side < 0 ? 0 : 1].rotation.x = -1.2;
          if (rand() < 0.3) toast('🐱 *swat*', 'swat', 2);
        } else if (p.kind === 'puppy' && p.act > 0.35) {
          p.act = 0;
          const fx = p.x + Math.sin(p.yaw) * 10, fz = p.z + Math.cos(p.yaw) * 10;
          carve(fx, groundAt(fx, fz) + 1, fz, 3.2, false); crater(fx, fz, 3, 0.8);
          for (let n = 0; n < 8; n++) dirt(fx, groundAt(fx, fz) + 1, fz, -Math.sin(p.yaw) * rr(4, 10) + rr(-3, 3), rr(5, 10), -Math.cos(p.yaw) * rr(4, 10) + rr(-3, 3), 1.4, 0.7);
          if (rand() < 0.25) { toast('🐶 WOOF!', 'woof', 2); petVoice(p); shockRing(p.x, gy + 8, p.z, 22, 3); fleeFrom(p.x, p.z, 60); }
        } else if (p.kind === 'bunny' && p.hopV === 0 && p.y <= gy + 0.05) { p.hopV = 22; }
        if (p.actT <= 0) { p.state = 'idle'; p.idleT = rr(1, 2.5); }
      } else if (p.state === 'idle') {
        p.idleT -= dt;
        if (p.idleT <= 0) { // find something tall to play with
          let best = null, bs = -1;
          for (let n = 0; n < 14; n++) { const b = pickOne(buildings); if (!b || b.alive < 8 || b.kind === 'bridge') continue; const d = Math.hypot(b.cx - p.x, b.cz - p.z); const sc = b.top - d * 0.3 + rand() * 8; if (sc > bs && d < 70) { bs = sc; best = b; } }
          if (best) { p.tx = best.cx - Math.sin(Math.atan2(best.cx - p.x, best.cz - p.z)) * 8; p.tz = best.cz - Math.cos(Math.atan2(best.cx - p.x, best.cz - p.z)) * 8; }
          else { p.tx = rr(-HALF + 15, HALF - 15); p.tz = rr(-HALF + 15, HALF - 15); }
          p.state = 'walk';
        }
      }
      p.x = clamp(p.x, -HALF + 6, HALF - 6); p.z = clamp(p.z, -HALF + 6, HALF - 6);
      // bunny hop physics
      if (p.hopV !== 0) {
        p.y += p.hopV * dt; p.hopV -= G * 1.1 * dt;
        const g2 = groundAt(p.x, p.z);
        if (p.y <= g2 && p.hopV < 0) { p.y = g2; const big = p.state === 'act' ? 1.6 : 1; p.hopV = 0; petStomp(p, p.x, p.z, big * 1.5); petSweep(p); if (big > 1) petExplode(p.x, g2 + 1, p.z, 6, 16, { noScorch: true }); }
      } else p.y += (gy - p.y) * Math.min(1, dt * 6);
      // footsteps: each paw lands twice per gait cycle
      if (p.kind !== 'bunny' && p.state === 'walk') {
        for (let k = 0; k < 4; k++) {
          const ph = Math.sin(p.phase * 2 + (k === 0 || k === 3 ? 0 : Math.PI));
          m.legs[k].rotation.x = ph * 0.45;
          const down = ph < -0.95;
          if (down && !p.stepped[k]) {
            const lx = k % 2 ? 3.4 : -3.4, lz = k < 2 ? 6.6 : -4.6;
            petStomp(p, p.x + Math.cos(p.yaw) * lx + Math.sin(p.yaw) * lz, p.z - Math.sin(p.yaw) * lx + Math.cos(p.yaw) * lz);
          }
          p.stepped[k] = down;
        }
      } else for (const l of m.legs) l.rotation.x *= 1 - Math.min(1, dt * 4);
      p.sweepT -= dt;
      if (p.sweepT <= 0) { p.sweepT = 0.12; petSweep(p); if (rand() < 0.1) { fleeFrom(p.x, p.z, 50); carsPanic(p.x, p.z, 50); } }
    }
    m.g.position.set(p.x, p.y, p.z); m.g.rotation.y = p.yaw;
    m.head.rotation.z = Math.sin(p.t * 1.3) * 0.12; m.head.rotation.x = p.kind === 'puppy' && p.state === 'act' ? 0.4 : 0;
    m.tail.rotation.y = Math.sin(p.t * (p.kind === 'puppy' ? 14 : 2.5)) * (p.kind === 'puppy' ? 0.7 : 0.4);
    if (p.kind === 'kitten') m.tail.rotation.x = -0.4 + Math.sin(p.t * 1.7) * 0.2;
    if (p.annoyed > 0) m.body.scale.y = 6.2 * (1 + Math.sin(p.t * 20) * 0.03);
  }
}

// ---------------------------------------------------------------------------
//  Black hole: pulls in debris, people, cars and buildings, then evaporates in a flash
// ---------------------------------------------------------------------------
const holes = [];
function spawnBlackHole(x, z) {
  if (holes.length >= 2) return toast('Two black holes is plenty', 'bh2', 1);
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 3.2, 48), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2 + 0.35;
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
  g.add(core, ring, halo); scene.add(g);
  holes.push({ g, ring, halo, x, y: groundAt(x, z) + 14, z, t: 0, dur: 15, acc: 0 });
  toast('🕳️ BLACK HOLE!', 'bh', 1); whoosh();
}
function updateHoles(dt) {
  for (let k = holes.length - 1; k >= 0; k--) {
    const H = holes[k];
    H.t += dt;
    const grow = Math.min(1, H.t / 6), R = 10 + grow * 34, rh = 1.2 + grow * 2.6;
    H.g.position.set(H.x, H.y, H.z); H.g.scale.setScalar(rh);
    H.ring.rotation.z += dt * 3; H.halo.lookAt(camera.position);
    if (H.t >= H.dur) { // evaporate
      holes.splice(k, 1); scene.remove(H.g);
      explode(H.x, H.y, H.z, 7, 30, { fire: true }); shockRing(H.x, H.y, H.z, 50, 3); flash(H.x, H.y, H.z, 6, 0xffffff);
      toast('🕳️ The black hole evaporated', 'bhend', 1); continue;
    }
    // accretion swirl
    for (let n = 0; n < 4; n++) { const a = rand() * 6.28, r = rh * rr(1.4, 3); spawnFx(firePool, H.x + Math.cos(a) * r, H.y + rr(-0.4, 0.4), H.z + Math.sin(a) * r, -Math.sin(a) * 14 - Math.cos(a) * 3, 0, Math.cos(a) * 14 - Math.sin(a) * 3, 0.35, 0.4, 0.1, 0xffe0a0, 0xff5a10, 0.5, 0); }
    H.acc += dt;
    if (H.acc < 0.08) continue;
    const tick = H.acc; H.acc = 0;
    // buildings: tear cells loose toward the hole
    for (const b of buildings) {
      if (b.alive <= 0 || Math.abs(b.cx - H.x) > R + b.w || Math.abs(b.cz - H.z) > R + b.d) continue;
      for (let n = 0; n < 8; n++) {
        const c = b.cells[(rand() * b.cells.length) | 0]; if (!alive[c]) continue;
        const dx = H.x - cwx(c), dy = H.y - cwy(c), dz = H.z - cwz(c), d = Math.hypot(dx, dy, dz);
        if (d > R || rand() > (1 - d / R) * 1.4) continue;
        const sp = 14 * (1 - d / R) + 4;
        breakCell(c, dx / d * sp, dy / d * sp, dz / d * sp, true);
      }
    }
    // debris spirals in and vanishes
    const R2 = R * R;
    for (let i = 0; i < D_MAX; i++) {
      if (!dState[i]) continue;
      const dx = H.x - dPX[i], dy = H.y - dPY[i], dz = H.z - dPZ[i], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R2) continue;
      const d = Math.sqrt(d2);
      if (d < rh * 1.1) { if (dState[i] === 2) unrest(i); dState[i] = 0; debrisMesh.setMatrixAt(i, ZERO_M); continue; }
      if (dState[i] === 2) wake(i);
      const a = 900 / (d2 + 30) * tick;
      dVX[i] += dx / d * a - dz / d * a * 0.5; dVY[i] += dy / d * a + G * tick * 0.9; dVZ[i] += dz / d * a + dx / d * a * 0.5;
    }
    for (let i = 0; i < P_MAX; i++) {
      const s = pSt[i]; if (!s) continue;
      const dx = H.x - pX[i], dy = H.y - pY[i], dz = H.z - pZ[i], d = Math.hypot(dx, dy, dz);
      if (d > R) continue;
      if (d < rh * 1.3) { removePerson(i); continue; }
      if (s !== 3 && rand() < (1 - d / R) * 0.6) launchPerson(i, dx / d * 8, dy / d * 8 + 4, dz / d * 8);
      else if (s === 3) { pVX[i] += dx / d * 30 * tick; pVY[i] += dy / d * 30 * tick + G * tick; pVZ[i] += dz / d * 30 * tick; }
    }
    for (const c of cars) {
      if (c.st === 4) continue;
      const dx = H.x - c.x, dy = H.y - c.y, dz = H.z - c.z, d = Math.hypot(dx, dy, dz);
      if (d > R) continue;
      if (d < rh * 1.5) { removeCar(c); stats.cars++; continue; }
      if (c.st !== 1) wreckCar(c, dx / d * 6, 6, dz / d * 6);
      else { c.vx += dx / d * 25 * tick; c.vy += dy / d * 25 * tick + G * tick; c.vz += dz / d * 25 * tick; }
    }
    propsNear(H.x, H.z, R * 0.7, i => { if (rand() < 0.3) knockProp(i); });
    for (const b of boats) if (b.st !== 2 && Math.hypot(b.x - H.x, b.z - H.z) < R * 0.6) sinkBoat(b);
    hitAircraft(H.x, H.y, H.z, R * 0.5, 3);
    shake.amt = Math.max(shake.amt, 0.8);
    if (rand() < 0.3) boom(0.3);
  }
}

// ---------------------------------------------------------------------------
//  Volcano: the ground swells into a cone, then lava bombs and lava flows
// ---------------------------------------------------------------------------
const volcanos = [], lavaBlobs = [];
const lavaGeo = new THREE.IcosahedronGeometry(0.7, 0), lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a10, toneMapped: false });
function spawnVolcano(x, z) {
  if (volcanos.length >= 2) return toast('Two volcanoes at once is enough', 'vol2', 1);
  volcanos.push({ x, z, t: 0, R: 17, H: 15, grown: 0, bombT: 0, flowT: 0, dur: 28 });
  toast('🌋 THE GROUND IS RISING…', 'vol', 1); fleeFrom(x, z, 90); carsPanic(x, z, 90);
}
function updateVolcanos(dt) {
  for (let k = volcanos.length - 1; k >= 0; k--) {
    const V = volcanos[k];
    V.t += dt;
    if (V.t < 4) { // swell
      const step = Math.min(1, V.t / 4) - V.grown; V.grown += step;
      const { R, H } = V;
      for (let iz = Math.max(1, Math.floor(V.z + HALF - R)); iz <= Math.min(MAP - 1, Math.ceil(V.z + HALF + R)); iz++)
        for (let ix = Math.max(1, Math.floor(V.x + HALF - R)); ix <= Math.min(MAP - 1, Math.ceil(V.x + HALF + R)); ix++) {
          const d = Math.hypot(ix - HALF - V.x, iz - HALF - V.z) / R; if (d >= 1) continue;
          const prof = d < 0.18 ? 0.72 + d : Math.pow(1 - d, 1.4) * 1.1;
          hv[iz * HV + ix] += H * prof * step;
        }
      groundGeoDirty = true;
      shake.amt = Math.max(shake.amt, 1.2);
      if (rumbleGain && soundOn) rumbleGain.gain.value = 1;
      // buildings on the slope break as the ground heaves
      for (let n = 0; n < 60; n++) {
        const a = rand() * 6.28, r = rand() * R, cx = V.x + Math.cos(a) * r, cz = V.z + Math.sin(a) * r, gy = terrainH(cx, cz);
        for (let y = Math.max(0, Math.floor(gy - 4)); y <= gy + 1; y++) { const c = cellAt(cx, y, cz); if (c >= 0) breakCell(c, Math.cos(a) * 3, rr(3, 7), Math.sin(a) * 3); }
      }
      propsNear(V.x, V.z, R, i => { if (rand() < 0.1) knockProp(i); });
      if (V.t + dt >= 4) { // paint the rock
        gctx.save(); const gr = gctx.createRadialGradient(gpt(V.x), gpt(V.z), 0, gpt(V.x), gpt(V.z), R * PX);
        gr.addColorStop(0, '#1a0e0a'); gr.addColorStop(0.2, '#3a2a24'); gr.addColorStop(0.75, 'rgba(70,55,48,0.85)'); gr.addColorStop(1, 'rgba(70,55,48,0)');
        gctx.fillStyle = gr; gctx.beginPath(); gctx.arc(gpt(V.x), gpt(V.z), R * PX, 0, 7); gctx.fill(); gctx.restore(); groundDirty = true;
        toast('🌋 ERUPTION!', 'erupt', 1); boom(4); shockRing(V.x, terrainH(V.x, V.z), V.z, 40, 3);
        for (const b of buildings) if (b.alive > 0 && Math.hypot(b.cx - V.x, b.cz - V.z) < R * 0.8) dirtyB.add(b);
      }
      continue;
    }
    const topY = terrainH(V.x, V.z) + 1;
    if (V.t > V.dur) { volcanos.splice(k, 1); if (rumbleGain && !quake.on && !tsu.on) rumbleGain.gain.value = 0; continue; }
    if (rumbleGain && soundOn) rumbleGain.gain.value = 0.6;
    // ash plume
    for (let n = 0; n < 3; n++) smoke(V.x + rr(-1.5, 1.5), topY + 2, V.z + rr(-1.5, 1.5), rr(-1.5, 1.5), rr(8, 14), rr(-1.5, 1.5), rr(5, 8), 2.5, rr(7, 11), 0x2a2522, 0x6a625c, 3);
    for (let n = 0; n < 4; n++) fire(V.x + rr(-1.5, 1.5), topY, V.z + rr(-1.5, 1.5), rr(-3, 3), rr(8, 16), rr(-3, 3), rr(0.5, 1), 1, 2.2);
    V.bombT -= dt;
    if (V.bombT <= 0) {
      V.bombT = rr(0.25, 0.7);
      const a = rand() * 6.28, sp = rr(6, 20);
      const p = addProjectile('lava', new THREE.Mesh(lavaGeo, lavaMat), V.x, topY + 1, V.z, Math.cos(a) * sp, rr(24, 40), Math.sin(a) * sp, G);
      p.mesh.scale.setScalar(rr(0.8, 1.8));
    }
    V.flowT -= dt;
    if (V.flowT <= 0 && lavaBlobs.length < 60) {
      V.flowT = rr(0.25, 0.6);
      const a = rand() * 6.28;
      lavaBlobs.push({ x: V.x + Math.cos(a) * 2.5, z: V.z + Math.sin(a) * 2.5, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, life: rr(10, 16), acc: 0 });
    }
    shake.amt = Math.max(shake.amt, 0.6);
  }
  // lava flows run downhill, burning everything in their path
  for (let k = lavaBlobs.length - 1; k >= 0; k--) {
    const L = lavaBlobs[k];
    L.life -= dt;
    const e = 1.2, gx = terrainH(L.x + e, L.z) - terrainH(L.x - e, L.z), gz = terrainH(L.x, L.z + e) - terrainH(L.x, L.z - e);
    L.vx += (-gx * 6 - L.vx) * Math.min(1, dt * 1.5); L.vz += (-gz * 6 - L.vz) * Math.min(1, dt * 1.5);
    const sp = Math.hypot(L.vx, L.vz); if (sp > 5) { L.vx *= 5 / sp; L.vz *= 5 / sp; }
    if (sp < 0.6) { L.vx += rr(-1, 1); L.vz += rr(-1, 1); }
    L.x += L.vx * dt; L.z += L.vz * dt;
    const y = groundAt(L.x, L.z);
    if (L.life <= 0 || Math.abs(L.x) > HALF - 1 || Math.abs(L.z) > HALF - 1) { lavaBlobs.splice(k, 1); continue; }
    if (HAS_WATER && waterSurf(L.x, L.z) > y + 0.2) { for (let n = 0; n < 6; n++) smoke(L.x, waterSurf(L.x, L.z) + 0.3, L.z, rr(-1, 1), rr(3, 6), rr(-1, 1), rr(1.5, 3), 1, 2.6, 0xf0f0f0, 0xdddddd, 2); lavaBlobs.splice(k, 1); continue; }
    if (rand() < dt * 14) spawnFx(firePool, L.x + rr(-.6, .6), y + 0.3, L.z + rr(-.6, .6), rr(-.3, .3), rr(0.5, 1.5), rr(-.3, .3), rr(0.5, 1), 0.9, 0.5, 0xffd080, 0xff3a00, 2, 0);
    L.acc += dt;
    if (L.acc > 0.15) {
      L.acc = 0;
      gctx.fillStyle = rand() < 0.5 ? '#2a120a' : '#5a1a08'; gctx.beginPath(); gctx.arc(gpt(L.x), gpt(L.z), 1.3 * PX, 0, 7); gctx.fill(); groundDirty = true;
      for (let yy = Math.floor(y); yy < y + 2.5; yy++) { const c = cellAt(L.x, yy, L.z); if (c >= 0) { if (charred[c] < 2) charCell(c); else breakCell(c, L.vx, 2, L.vz); if (rand() < 0.2) addFire(cwx(c), cwy(c), cwz(c), rr(6, 12)); } }
      const pi = personNear(L.x, L.z, 1.6); if (pi >= 0) { killPerson(pi); smoke(L.x, y + 0.5, L.z, 0, 2, 0, 1, 0.4, 1, 0x333333, 0x777777); }
      for (const c of cars) if (c.st !== 4 && Math.hypot(c.x - L.x, c.z - L.z) < 1.8) { if (c.st === 0) wreckCar(c, 0, 1, 0); c.burn = 12; }
      propsNear(L.x, L.z, 1.8, i => knockProp(i, true));
    }
  }
}

// ---------------------------------------------------------------------------
//  UFO: tractor beam abducts people, cars and cows; a death ray picks off buildings
// ---------------------------------------------------------------------------
let ufo = null;
function makeUfo() {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshPhongMaterial({ color: 0xb8c2cc, shininess: 120, specular: 0xffffff })); hull.scale.set(7, 1.5, 7); g.add(hull);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.45, 8, 40).rotateX(Math.PI / 2), lam(0x7d8790)); g.add(rim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.7, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.55, shininess: 150 })); dome.position.y = 1; g.add(dome);
  const alien = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), lam(0x6ee06e)); alien.position.y = 1.9; g.add(alien);
  for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x000000 })); eye.scale.set(1, 1.4, 0.6); eye.position.set(sx * 0.35, 2.05, 0.75); g.add(eye); }
  const lights = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, l = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); l.position.set(Math.cos(a) * 5.6, -0.8, Math.sin(a) * 5.6); g.add(l); lights.push(l); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 5.5, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0x9dff9d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  g.add(beam);
  return { g: shadowAll(g), lights, beam };
}
function spawnUfo(x, z) {
  if (ufo) { ufo.tx = x; ufo.tz = z; tone(900, 1400, 0.3, 'sine', 0.1); return; }
  const m = makeUfo(); scene.add(m.g);
  ufo = { m, x: x + 120, z: z - 120, y: Math.max(TOPY + 14, 45), tx: x, tz: z, t: 0, rayT: 3, ray: null, hp: 70, pos: new THREE.Vector3(), rad: 7, abducted: 0 };
  ufo.air = registerAircraft({ pos: ufo.pos, rad: 7, hit: p => { if (!ufo) return; ufo.hp -= p; if (ufo.hp <= 0) downUfo(); } });
  toast('🛸 UNIDENTIFIED FLYING OBJECT!', 'ufo', 1);
  tone(400, 1600, 1.2, 'sine', 0.12); tone(1600, 300, 1.2, 'sine', 0.1, 1.2);
}
function downUfo() {
  const u = ufo; ufo = null; unregisterAircraft(u.air);
  u.m.beam.visible = false;
  addFaller(u.m.g, u.pos.clone(), new THREE.Vector3(rr(-6, 6), -2, rr(-6, 6)), 6, 3.5, () => toast(`🛸 UFO DOWN! (${u.abducted} abducted)`, 'ufodown', 1));
}
const ufoRayMat = new THREE.MeshBasicMaterial({ color: 0x6aff6a, toneMapped: false });
function updateUfo(dt) {
  if (!ufo) return;
  const u = ufo; u.t += dt;
  const dx = u.tx - u.x, dz = u.tz - u.z, d = Math.hypot(dx, dz);
  if (d > 1) { const sp = Math.min(22, d * 0.8); u.x += dx / d * sp * dt; u.z += dz / d * sp * dt; }
  else if (u.t % 9 < dt) { u.tx = clamp(u.x + rr(-30, 30), -HALF + 10, HALF - 10); u.tz = clamp(u.z + rr(-30, 30), -HALF + 10, HALF - 10); }
  u.pos.set(u.x, u.y + Math.sin(u.t * 1.6) * 0.8, u.z);
  u.m.g.position.copy(u.pos); u.m.g.rotation.y += dt * 1.2; u.m.g.rotation.z = Math.sin(u.t * 0.9) * 0.06;
  u.m.lights.forEach((l, i) => l.material.color.setHSL(((u.t * 0.5 + i / 12) % 1), 1, 0.6));
  // tractor beam
  const gy = groundAt(u.x, u.z), beamLen = u.pos.y - gy;
  const beaming = d < 6;
  u.m.beam.visible = beaming; u.m.beam.scale.set(1, beamLen, 1); u.m.beam.position.y = -0.6;
  if (beaming) {
    for (let i = 0; i < P_MAX; i++) {
      const s = pSt[i]; if (!s || s === 4) continue;
      const ex = pX[i] - u.x, ez = pZ[i] - u.z; if (ex * ex + ez * ez > 30) continue;
      if (s !== 3) launchPerson(i, -ex * 0.3, 3, -ez * 0.3);
      pVY[i] = Math.max(pVY[i], 4) + G * dt; pVX[i] *= 0.9; pVZ[i] *= 0.9;
      if (pY[i] > u.pos.y - 1.5) { removePerson(i); u.abducted++; if (u.abducted % 10 === 1) toast(`🛸 ${u.abducted} abducted`, 'abd', 2); tone(1200, 2400, 0.15, 'sine', 0.06); }
    }
    for (const c of cars) {
      if (c.st === 4 || Math.hypot(c.x - u.x, c.z - u.z) > 5) continue;
      if (c.st !== 1) wreckCar(c, 0, 3, 0);
      c.vy = Math.max(c.vy, 3) + G * dt; c.vx *= 0.9; c.vz *= 0.9;
      if (c.y > u.pos.y - 2) { removeCar(c); u.abducted++; }
    }
    propsNear(u.x, u.z, 5, i => { if (prK[i] === K_COW && rand() < dt * 2) { knockProp(i); u.abducted++; toast('🐄 Moo?!', 'moo', 3); } });
  }
  // death ray
  u.rayT -= dt;
  if (u.rayT <= 0 && !u.ray) {
    u.rayT = rr(2.5, 4.5);
    const cands = buildings.filter(b => b.alive > 0 && b.kind !== 'bridge' && Math.hypot(b.cx - u.x, b.cz - u.z) < 35);
    if (cands.length) {
      const b = pickOne(cands); const c = pickOne(b.cells);
      if (alive[c]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 6).translate(0, 0.5, 0), ufoRayMat); scene.add(m);
        u.ray = { m, x: cwx(c), y: cwy(c), z: cwz(c), t: 1.4 };
        tone(1500, 300, 1.2, 'sawtooth', 0.06);
      }
    }
  }
  if (u.ray) {
    const r = u.ray; r.t -= dt;
    tmpV.set(r.x - u.pos.x, r.y - u.pos.y, r.z - u.pos.z); const len = tmpV.length();
    r.m.position.copy(u.pos); r.m.quaternion.setFromUnitVectors(UP, tmpV.normalize()); r.m.scale.set(1, len, 1);
    if (rand() < dt * 20) burnAt(r.x, r.y, r.z, 1.6, 0.8);
    for (let n = 0; n < 2; n++) spawnFx(firePool, r.x, r.y, r.z, rr(-4, 4), rr(1, 6), rr(-4, 4), 0.4, 0.3, 0.05, 0xd0ffd0, 0x30ff30, 1, -G);
    if (r.t <= 0) { scene.remove(r.m); u.ray = null; }
  }
}

// ---------------------------------------------------------------------------
//  Sinkhole: the ground gives way and swallows whatever stands on it
// ---------------------------------------------------------------------------
const sinkholes = [];
function spawnSinkhole(x, z) {
  sinkholes.push({ x, z, t: 0, R: rr(7, 10), depth: 16, done: 0 });
  toast('🕳️ SINKHOLE!', 'sink', 1); fleeFrom(x, z, 40);
}
function updateSinkholes(dt) {
  for (let k = sinkholes.length - 1; k >= 0; k--) {
    const S = sinkholes[k];
    S.t += dt;
    const f = Math.min(1, S.t / 2.5), step = f - S.done; S.done = f;
    if (step > 0) {
      const R = S.R;
      for (let iz = Math.max(1, Math.floor(S.z + HALF - R - 2)); iz <= Math.min(MAP - 1, Math.ceil(S.z + HALF + R + 2)); iz++)
        for (let ix = Math.max(1, Math.floor(S.x + HALF - R - 2)); ix <= Math.min(MAP - 1, Math.ceil(S.x + HALF + R + 2)); ix++) {
          const d = Math.hypot(ix - HALF - S.x, iz - HALF - S.z) / R;
          const prof = d < 0.75 ? 1 : d < 1.15 ? 1 - (d - 0.75) / 0.4 : 0;
          hv[iz * HV + ix] -= S.depth * prof * step;
        }
      groundGeoDirty = true;
      // everything standing over the hole loses its footing
      for (const b of buildings) {
        if (b.alive <= 0 || Math.abs(b.cx - S.x) > R + b.w || Math.abs(b.cz - S.z) > R + b.d) continue;
        let hit = false;
        for (const c of b.cells) if (alive[c] && CANCH[c] && Math.hypot(cwx(c) - S.x, cwz(c) - S.z) < R * f) { breakCell(c, (S.x - cwx(c)) * 0.3, -3, (S.z - cwz(c)) * 0.3); hit = true; }
        if (hit) dirtyB.add(b);
      }
      for (let i = 0; i < D_MAX; i++) if (dState[i] === 2 && Math.hypot(dPX[i] - S.x, dPZ[i] - S.z) < R) wake(i);
      for (let i = 0; i < P_MAX; i++) { const s = pSt[i]; if (s && s !== 4 && Math.hypot(pX[i] - S.x, pZ[i] - S.z) < R * f) launchPerson(i, (S.x - pX[i]) * 0.3, 0, (S.z - pZ[i]) * 0.3); }
      for (const c of cars) if (c.st !== 4 && Math.hypot(c.x - S.x, c.z - S.z) < R * f) wreckCar(c, (S.x - c.x) * 0.3, 0, (S.z - c.z) * 0.3);
      propsNear(S.x, S.z, R * f, i => knockProp(i));
      for (let n = 0; n < 6; n++) { const a = rand() * 6.28; smoke(S.x + Math.cos(a) * R, terrainH(S.x, S.z) + 2, S.z + Math.sin(a) * R, -Math.cos(a) * 2, rr(2, 5), -Math.sin(a) * 2, rr(2, 4), 1.5, 4, DUST[0], DUST[1], 0.8); }
      shake.amt = Math.max(shake.amt, 1.5);
      if (rand() < 0.3) boom(1);
    }
    if (S.t > 2.5) {
      gctx.save(); const gr = gctx.createRadialGradient(gpt(S.x), gpt(S.z), 0, gpt(S.x), gpt(S.z), S.R * 1.15 * PX);
      gr.addColorStop(0, '#20160f'); gr.addColorStop(0.7, '#3d2c1f'); gr.addColorStop(1, 'rgba(90,70,50,0)');
      gctx.fillStyle = gr; gctx.beginPath(); gctx.arc(gpt(S.x), gpt(S.z), S.R * 1.15 * PX, 0, 7); gctx.fill(); gctx.restore(); groundDirty = true;
      sinkholes.splice(k, 1);
    }
  }
}

// ---------------------------------------------------------------------------
//  Rogue wave: a ring of water racing out across the sea, capsizing anything afloat
// ---------------------------------------------------------------------------
const rogueWaves = [];
const waveMat = new THREE.MeshPhongMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.75, shininess: 80, flatShading: true });
function spawnRogueWave(x, z) {
  if (depthStill(x, z) < 0.5) return toast('🌊 Tap on open water', 'wavewater', 1);
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.5, 6, 72).rotateX(Math.PI / 2), waveMat); m.scale.set(1, 3, 1); scene.add(m);
  rogueWaves.push({ m, x, z, R: 2, H: 4.5, hit: new Set() });
  toast('🌊 ROGUE WAVE!', 'rogue', 1); whoosh();
}
function updateRogueWaves(dt) {
  for (let k = rogueWaves.length - 1; k >= 0; k--) {
    const W = rogueWaves[k];
    W.R += 15 * dt; W.H = 4.5 * Math.max(0, 1 - W.R / 150);
    W.m.position.set(W.x, WL + W.H * 0.25, W.z); W.m.scale.set(W.R, Math.max(0.2, W.H), W.R);
    W.m.material.opacity = 0.75 * Math.min(1, W.H / 2);
    if (W.H < 0.3) { scene.remove(W.m); rogueWaves.splice(k, 1); continue; }
    for (const b of boats) {
      if (b.st === 2 || W.hit.has(b)) continue;
      const d = Math.hypot(b.x - W.x, b.z - W.z);
      if (Math.abs(d - W.R) > 2 + b.len * 0.3) continue;
      W.hit.add(b);
      const small = b.len < 5;
      b.heel = small ? 1.2 : b.len > 12 ? 0.25 : 0.5; b.hp -= (small ? 999 : 12) * W.H / 4.5 + (b.len < 10 ? 10 : 0);
      splash(b.x, WL + 0.5, b.z, 18, 1.4);
      if (b.hp <= 0) { sinkBoat(b); if (small) toast('🌊 Capsized!', 'capsize', 2); }
    }
    // spray along the crest, and it smashes over the shore
    for (let n = 0; n < 6; n++) {
      const a = rand() * 6.28, sx = W.x + Math.cos(a) * W.R, sz = W.z + Math.sin(a) * W.R, th = terrainH(sx, sz);
      if (th < WL - 0.2) { if (rand() < 0.4) spawnFx(smokePool, sx, WL + W.H * 0.5, sz, Math.cos(a) * 4, rr(2, 5) * W.H / 4, Math.sin(a) * 4, rr(0.6, 1.2), 0.6, 1.2, 0xffffff, 0xdff0ff, 1, -G * 0.5); }
      else if (th < WL + W.H * 0.6) {
        splash(sx, th + 0.2, sz, 3, 0.8);
        const pi = personNear(sx, sz, 2.5); if (pi >= 0) launchPerson(pi, Math.cos(a) * 6, 3, Math.sin(a) * 6);
        for (const c of cars) if (c.st === 0 && Math.hypot(c.x - sx, c.z - sz) < 2.5) wreckCar(c, Math.cos(a) * 5, 2, Math.sin(a) * 5);
      }
    }
  }
}

// ---------------------------------------------------------------------------
//  Icebergs: drift across the water toward shipping. Ships that hit one go down.
// ---------------------------------------------------------------------------
const bergs = [];
const iceMats = [new THREE.MeshLambertMaterial({ color: 0xf4fbff, flatShading: true }), new THREE.MeshLambertMaterial({ color: 0xc9ecfa, flatShading: true })];
function spawnIceberg(x, z) {
  if (depthStill(x, z) < 0.8) return toast('🧊 Icebergs need open water', 'bergwater', 1);
  if (bergs.length >= 4) { const o = bergs.shift(); scene.remove(o.g); }
  const g = new THREE.Group(), R = rr(3.5, 5.5);
  for (let n = 0; n < 5; n++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), iceMats[n % 2]);
    m.position.set(rr(-1, 1) * R * 0.5, rr(-0.5, 1.4) * R * 0.5, rr(-1, 1) * R * 0.5); m.scale.set(R * rr(0.5, 0.9), R * rr(0.6, 1.3), R * rr(0.5, 0.9)); m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    g.add(m);
  }
  const under = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 1.3, 0), new THREE.MeshLambertMaterial({ color: 0x7fc8e6, transparent: true, opacity: 0.5, flatShading: true })); under.position.y = -R * 0.9; g.add(under);
  shadowAll(g); scene.add(g);
  // aim at the nearest ship
  let tgt = null, bd = 1e9; for (const b of boats) if (b.st !== 2) { const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; tgt = b; } }
  const a = tgt ? Math.atan2(tgt.z - z, tgt.x - x) : rand() * 6.28;
  bergs.push({ g, x, z, R, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, tgt, life: 70, bob: rand() * 6 });
  toast('🧊 ICEBERG!', 'berg', 1);
}
function updateIcebergs(dt) {
  for (let k = bergs.length - 1; k >= 0; k--) {
    const B = bergs[k];
    B.life -= dt;
    if (B.tgt && B.tgt.st !== 2) { const a = Math.atan2(B.tgt.z - B.z, B.tgt.x - B.x); B.vx += (Math.cos(a) * 3.2 - B.vx) * dt * 0.4; B.vz += (Math.sin(a) * 3.2 - B.vz) * dt * 0.4; }
    const f = waterFlow(B.x, B.z); B.vx += f.x * dt * 0.3; B.vz += f.z * dt * 0.3;
    const nx = B.x + B.vx * dt, nz = B.z + B.vz * dt;
    if (depthStill(nx, nz) > 0.6 || waterSurf(nx, nz) - groundAt(nx, nz) > 0.8) { B.x = nx; B.z = nz; }
    else { B.vx *= -0.3; B.vz *= -0.3; if (rand() < 0.3) splash(nx, WL + 0.3, nz, 6, 1); const c = cellAt(nx, WL + 1, nz); if (c >= 0) explodeSoft(nx, WL + 1, nz, 2.5, 6); }
    for (const b of boats) {
      if (b.st === 2) continue;
      const d = Math.hypot(b.x - B.x, b.z - B.z);
      if (d < B.R + b.len * 0.4) {
        sinkBoat(b); splash(b.x, WL + 0.5, b.z, 30, 2); boom(1.5);
        toast(b.kind === 'cruise' ? '🧊🛳️ THE CRUISE SHIP STRUCK AN ICEBERG!' : '🧊 Ship struck an iceberg!', 'bergsink', 1.5);
        B.tgt = null; let bd = 1e9; for (const o of boats) if (o.st !== 2 && o !== b) { const dd = Math.hypot(o.x - B.x, o.z - B.z); if (dd < bd) { bd = dd; B.tgt = o; } }
      }
    }
    const melt = B.life < 10 ? Math.max(0.01, B.life / 10) : 1;
    B.g.position.set(B.x, waterSurf(B.x, B.z) + Math.sin(time * 0.8 + B.bob) * 0.2, B.z); B.g.scale.setScalar(melt); B.g.rotation.y += dt * 0.05;
    if (B.life <= 0) { scene.remove(B.g); bergs.splice(k, 1); }
  }
}

// ---------------------------------------------------------------------------
//  Torpedoes: launched from far out at sea, they run just under the surface trailing a white wake
//  and blow a hole in the waterline of whatever they hit. Tap near a ship to home in on it.
// ---------------------------------------------------------------------------
const torps = [];
const TORP_SPEED = 17;
const torpGeo = (() => {
  const g = new THREE.Group(), body = lam(0x3a4148), tip = lam(0xb8860b);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.4, 8), body); c.rotation.x = Math.PI / 2; g.add(c);
  const n = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), tip); n.position.z = 1.2; g.add(n);
  const f = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.3), body); f.position.z = -1.1; g.add(f);
  const f2 = f.clone(); f2.rotation.z = Math.PI / 2; g.add(f2);
  return g;
})();
// fraction of the straight run from (sx,sz) to (x,z) that is deep enough for a torpedo
function torpRunWater(sx, sz, x, z) {
  let ok = 0; const N = 24;
  for (let i = 0; i < N; i++) { const t = i / N; if (waterSurf(sx + (x - sx) * t, sz + (z - sz) * t) - terrainH(sx + (x - sx) * t, sz + (z - sz) * t) > 0.7) ok++; }
  return ok / N;
}
function torpTarget(x, z) {   // a ship or boat close to the tap, if any
  let best = null, bd = 9;
  for (const b of boats) if (b.st !== 2) { const d = Math.hypot(b.x - x, b.z - z) - b.len * 0.4; if (d < bd) { bd = d; best = { boat: b }; } }
  for (const b of buildings) if (b.kind === 'ship' && !b.sunk) { const d = Math.hypot(b.cx - x, b.cz - z) - 4; if (d < bd) { bd = d; best = { ship: b }; } }
  return best;
}
function spawnTorpedo(x, z, spread) {
  const tg = torpTarget(x, z);
  if (tg) { x = tg.boat ? tg.boat.x : tg.ship.cx; z = tg.boat ? tg.boat.z : tg.ship.cz; }
  else if (waterSurf(x, z) - terrainH(x, z) < 0.3 && cellAt(x, WL + 0.5, z) < 0) return toast('🌊 Aim at water or a ship', 'torpwater', 1);
  // find the launch point with the clearest run of water toward the target
  let best = null, bs = -1;
  const a0 = rand() * 6.28;
  for (let i = 0; i < 24; i++) {
    const a = a0 + i / 24 * 6.28;
    for (const R of [55, 40, 28]) {
      const sx = x + Math.cos(a) * R, sz = z + Math.sin(a) * R;
      if (waterSurf(sx, sz) - terrainH(sx, sz) < 1) continue;
      const s = torpRunWater(sx, sz, x, z) + R * 0.002;
      if (s > bs) { bs = s; best = [sx, sz]; }
    }
  }
  if (!best || bs < 0.75) return toast('🌊 No open water to fire a torpedo from', 'torpwater', 1);
  fireTorpedoes(best[0], best[1], x, z, tg, spread ? 3 : 1);
  toast(spread ? '🌊 Torpedo spread away!' : '🌊 Torpedo away!', 'torp', 1);
}
function fireTorpedoes(sx, sz, x, z, tg, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(z - sz, x - sx) + (i - (n - 1) / 2) * 0.09;
    if (torps.length >= 12) { const o = torps.shift(); scene.remove(o.g); }
    const g = torpGeo.clone(); scene.add(g);
    torps.push({ g, x: sx, z: sz, a, t: 0, tg, tx: x, tz: z, wake: 0 });
  }
  splash(sx, waterSurf(sx, sz), sz, 6, 0.6);
}
function detonateTorpedo(T) {
  const ws = waterSurf(T.x, T.z);
  explode(T.x, ws + 0.4, T.z, 3.4, 18, { fire: true, noCrater: true });
  for (const b of boats) if (b.st !== 2 && Math.hypot(b.x - T.x, b.z - T.z) < b.len * 0.5 + 2.5) { b.hp -= 60; if (b.hp <= 0) sinkBoat(b); }
  splash(T.x, ws, T.z, 45, 2.4); splash(T.x, ws, T.z, 25, 1.2);
  boom(1.3);
  if (T.dd) hurtDestroyer(T.dd, 60);   // on top of the blast itself
  // a hit below the waterline floods compartments: small ships go down at once, battleships take two, carriers three
  const S = T.ship;
  if (S && !S.sunk && !S.sinkQueued) {
    S.torpHits = (S.torpHits || 0) + 1;
    const need = Math.max(1, Math.round(Math.max(S.w, S.d) / 22));
    if (S.torpHits >= need) { S.sinkQueued = true; after(rr(1, 2), () => sinkShip(S)); toast(`🌊 ${S.shipName || 'Ship'} is going down!`, 'torpsink', 1.5); }
    else toast(`🎯 Torpedo hit! (${S.torpHits}/${need})`, 'torphit', 0.5);
  }
}
function updateTorpedoes(dt) {
  for (let k = torps.length - 1; k >= 0; k--) {
    const T = torps[k];
    T.t += dt;
    // home on a moving boat; ships stay put
    if (T.tg && T.tg.boat && T.tg.boat.st !== 2) { T.tx = T.tg.boat.x; T.tz = T.tg.boat.z; }
    if (T.tg && T.tg.dd && !T.tg.dd.dead) { T.tx = T.tg.dd.x; T.tz = T.tg.dd.z; }
    let da = Math.atan2(T.tz - T.z, T.tx - T.x) - T.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    const turn = T.tg && (T.tg.boat || T.tg.dd) ? 1.8 : 0.9;   // sharper homing on moving boats
    if (T.t > 0.3) T.a += clamp(da, -dt * turn, dt * turn);
    const steps = Math.ceil(TORP_SPEED * dt / 0.4), h = dt / steps;
    let hit = false;
    for (let s = 0; s < steps && !hit; s++) {
      T.x += Math.cos(T.a) * TORP_SPEED * h; T.z += Math.sin(T.a) * TORP_SPEED * h;
      const ws = waterSurf(T.x, T.z);
      const c = cellAt(T.x, ws + 0.3, T.z) >= 0 ? cellAt(T.x, ws + 0.3, T.z) : cellAt(T.x, ws - 0.6, T.z);
      if (c >= 0) { hit = true; const hb = buildings[CB[c]]; if (hb.kind === 'ship') T.ship = hb; }   // a hull (or a pier)
      else if (ws - terrainH(T.x, T.z) < 0.3 && ws - groundAt(T.x, T.z) < 0.3) hit = true;          // ran aground
      else for (const b of boats) if (b.st !== 2 && Math.hypot(b.x - T.x, b.z - T.z) < Math.max(1, b.len * 0.45)) { hit = true; break; }
      if (!hit && T.t > 0.6) for (const D of dds) if (!D.dead && Math.hypot(D.x - T.x, D.z - T.z) < 3.5) { hit = true; T.dd = D; break; }
      if (!hit && !T.tg && Math.hypot(T.tx - T.x, T.tz - T.z) < 0.6) hit = true;                  // reached the spot
    }
    if (hit) { detonateTorpedo(T); scene.remove(T.g); torps.splice(k, 1); continue; }
    if (T.t > 14 || Math.abs(T.x) > HALF + 30 || Math.abs(T.z) > HALF + 30) { scene.remove(T.g); torps.splice(k, 1); continue; }
    const ws = waterSurf(T.x, T.z);
    T.g.position.set(T.x, ws - 0.35, T.z); T.g.rotation.y = Math.PI / 2 - T.a;
    // bubbly white wake trailing behind
    T.wake -= dt;
    if (T.wake <= 0) {
      T.wake = LOWQ ? 0.09 : 0.04;
      spawnFx(smokePool, T.x - Math.cos(T.a) * 1.4, ws + 0.05, T.z - Math.sin(T.a) * 1.4, rr(-0.4, 0.4), rr(0.3, 0.9), rr(-0.4, 0.4), rr(1.2, 2), 0.35, 0.9, 0xffffff, 0xd8eef8, 0.7, 0);
    }
  }
}

// ---------------------------------------------------------------------------
//  Submarines: tap open water to put one there. It hunts the nearest warship (or any boat),
//  closes to torpedo range at periscope depth and fires pairs of torpedoes until it sinks it.
//  Missiles, bombs and the like can sink the sub itself.
// ---------------------------------------------------------------------------
const subs = [];
const SUB_SPEED = 5, SUB_RANGE = 32, SUB_MIN = 13;
function makeSub() {
  const g = new THREE.Group(), hull = lam(0x56606b), dk = lam(0x343a42);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 8, 10), hull); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), hull); nose.position.z = 4; nose.scale.z = 1.4; g.add(nose);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.4, 10), hull); tail.rotation.x = -Math.PI / 2; tail.position.z = -5.2; g.add(tail);
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 2), dk); sail.position.set(0, 1.2, 1.3); g.add(sail);
  const planes = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.6), dk); planes.position.set(0, 1.4, 1.5); g.add(planes);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6), dk); scope.position.set(0, 2.4, 1.6); g.add(scope);
  const rud = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.7), dk); rud.position.z = -5.6; g.add(rud);
  const fins = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.7), dk); fins.position.z = -5.6; g.add(fins);
  g.scale.setScalar(1.6);
  return shadowAll(g);
}
const subDepth = (x, z) => waterSurf(x, z) - terrainH(x, z);
function subTarget(S) {
  let best = null, bd = 1e9;
  for (const b of buildings) if (b.kind === 'ship' && !b.sunk && !b.sinkQueued) { const d = Math.hypot(b.cx - S.x, b.cz - S.z); if (d < bd) { bd = d; best = { ship: b }; } }
  for (const D of dds) if (!D.dead) { const d = Math.hypot(D.x - S.x, D.z - S.z) + 8; if (d < bd) { bd = d; best = { dd: D }; } }   // a destroyer on its tail is the first worry
  if (!best) for (const b of boats) if (b.st !== 2 && Math.abs(b.x) < HALF - 4 && Math.abs(b.z) < HALF - 4) { const d = Math.hypot(b.x - S.x, b.z - S.z); if (d < bd) { bd = d; best = { boat: b }; } }
  return best;
}
const subTgtAlive = tg => tg && (tg.ship ? !tg.ship.sunk && !tg.ship.sinkQueued : tg.dd ? !tg.dd.dead : tg.boat.st !== 2);
function spawnSub(x, z) {
  if (subDepth(x, z) < 1.5 || cellAt(x, WL + 0.3, z) >= 0) return toast('🌊 Submarines need open water', 'subwater', 1);
  if (subs.length >= 4) { const o = subs.shift(); scene.remove(o.g); }
  const g = makeSub(); scene.add(g);
  const S = { g, x, z, h: rand() * 6.28, hp: 160, reload: 2.5, tg: null, retarget: 0, life: 120, dead: 0, bob: rand() * 6, side: rand() < 0.5 ? 1 : -1 };
  S.tg = subTarget(S); if (S.tg) S.h = Math.atan2(subTZ(S) - z, subTX(S) - x);
  subs.push(S);
  splash(x, WL, z, 14, 1.2);
  toast(S.tg ? '🫧 Submarine on the hunt!' : '🫧 Submarine deployed — nothing to hunt yet', 'subspawn', 1);
}
const subTX = S => S.tg.ship ? S.tg.ship.cx : S.tg.dd ? S.tg.dd.x : S.tg.boat.x, subTZ = S => S.tg.ship ? S.tg.ship.cz : S.tg.dd ? S.tg.dd.z : S.tg.boat.z;
function hitSubs(x, y, z, r, power) {
  for (const S of subs) {
    if (S.dead) continue;
    const d = Math.hypot(S.x - x, S.z - z);
    if (d > r + 4 || y - waterSurf(S.x, S.z) > r + 2) continue;
    S.hp -= power * (0.3 + 1 - d / (r + 4)) * 5;
    if (S.hp <= 0) killSub(S);
  }
}
function updateSubs(dt) {
  for (let k = subs.length - 1; k >= 0; k--) {
    const S = subs[k], ws = waterSurf(S.x, S.z);
    if (S.dead) {   // sinking: nose down, bubbles, gone
      S.dead += dt;
      S.g.position.y -= dt * 1.2; S.g.rotation.x = Math.min(0.7, S.dead * 0.25);
      if (rand() < 0.5) splash(S.x + rr(-2, 2), WL, S.z + rr(-2, 2), 2, 0.4);
      if (rand() < 0.3) smoke(S.x, WL + 0.5, S.z, 0, 1, 0, rr(1.5, 3), 0.6, 2, 0x333333, 0x777777, 0.4);
      if (S.dead > 7) { scene.remove(S.g); subs.splice(k, 1); }
      continue;
    }
    S.life -= dt;
    S.retarget -= dt;
    if (!subTgtAlive(S.tg) || S.retarget <= 0) { S.tg = subTarget(S); S.retarget = 3; }
    let want = S.h, speed = SUB_SPEED * 0.4, fire = false;
    if (S.life <= 0) speed = 0;
    else if (S.tg) {
      const tx = subTX(S), tz = subTZ(S), d = Math.hypot(tx - S.x, tz - S.z), aim = Math.atan2(tz - S.z, tx - S.x);
      const clear = torpRunWater(S.x, S.z, tx, tz) > 0.85;
      if (d > SUB_RANGE || !clear) { want = aim; speed = SUB_SPEED; }
      else if (d < SUB_MIN) { want = aim + Math.PI; speed = SUB_SPEED * 0.8; }
      else { want = aim; speed = SUB_SPEED * 0.25; fire = true; }
      if (!clear && d < SUB_RANGE) want = aim + S.side * 0.9;   // swing around whatever is in the way
    }
    // turn toward the wanted heading
    let da = Math.atan2(Math.sin(want - S.h), Math.cos(want - S.h));
    S.h += clamp(da, -dt * 0.8, dt * 0.8);
    // move, steering clear of shallows and hulls
    if (speed > 0) {
      const nx = S.x + Math.cos(S.h) * speed * dt, nz = S.z + Math.sin(S.h) * speed * dt;
      const ax = S.x + Math.cos(S.h) * 9, az = S.z + Math.sin(S.h) * 9;
      const blocked = subDepth(ax, az) < 1.2 || cellAt(ax, WL + 0.3, az) >= 0 || Math.abs(ax) > HALF - 2 || Math.abs(az) > HALF - 2;
      if (blocked) { S.h += S.side * dt * 1.6; if (rand() < dt * 0.3) S.side = -S.side; }
      else if (subDepth(nx, nz) > 1.2) { S.x = nx; S.z = nz; }
    }
    S.reload -= dt;
    if (fire && S.reload <= 0 && Math.abs(da) < 0.35) {
      const tx = subTX(S), tz = subTZ(S);
      fireTorpedoes(S.x + Math.cos(S.h) * 8, S.z + Math.sin(S.h) * 8, tx, tz, S.tg, S.tg.dd ? 1 : 2);   // a single snap shot at a charging destroyer
      S.reload = rr(5, 7); S.fired = true;
      toast('🫧 Submarine fires torpedoes!', 'subfire', 4);
    }
    // dive away when its patrol is over
    const sink = S.life < 0 ? Math.min(4, -S.life * 0.8) : 0;
    if (S.life < -6) { scene.remove(S.g); subs.splice(k, 1); continue; }
    S.g.position.set(S.x, ws - 0.1 - sink + Math.sin(time * 1.3 + S.bob) * 0.06, S.z);
    S.g.rotation.y = Math.PI / 2 - S.h;
    S.vx = Math.cos(S.h) * speed; S.vz = Math.sin(S.h) * speed;
    if (speed > 1 && rand() < dt * 8) spawnFx(smokePool, S.x + Math.cos(S.h) * 2, ws + 0.05, S.z + Math.sin(S.h) * 2, rr(-0.5, 0.5), rr(0.2, 0.6), rr(-0.5, 0.5), rr(1, 1.8), 0.4, 1.1, 0xffffff, 0xd8eef8, 0.7, 0);
  }
}

// ---------------------------------------------------------------------------
//  Depth charges: barrels that splash in, sink, and blow up underwater with a tall white column.
//  Rolled off a destroyer's stern or thrown from the K-guns of warships a sub creeps up on.
// ---------------------------------------------------------------------------
const charges = [];
const chargeGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.7, 8), chargeMat = lam(0x2f3338);
function dropCharge(x, y, z, vx, vy, vz) {
  if (charges.length >= 40) { const o = charges.shift(); scene.remove(o.m); }
  const m = new THREE.Mesh(chargeGeo, chargeMat); m.position.set(x, y, z); scene.add(m);
  charges.push({ m, x, y, z, vx, vy, vz, wet: false, fuse: rr(0.9, 1.4), spin: rr(-4, 4) });
}
function updateCharges(dt) {
  for (let k = charges.length - 1; k >= 0; k--) {
    const C = charges[k], ws = waterSurf(C.x, C.z);
    if (!C.wet) {
      C.vy -= G * dt; C.x += C.vx * dt; C.y += C.vy * dt; C.z += C.vz * dt;
      if (C.y <= ws) { C.wet = true; splash(C.x, ws, C.z, 5, 0.5); }
    } else {
      C.vx *= 0.9; C.vz *= 0.9; C.x += C.vx * dt; C.z += C.vz * dt; C.y -= 2.4 * dt;
      C.fuse -= dt;
      if (C.fuse <= 0 || C.y < terrainH(C.x, C.z) + 0.3) {
        // underwater blast: a dome of white water, then the column
        splash(C.x, ws, C.z, 40, 1.6); splash(C.x, ws, C.z, 18, 0.7);
        for (let i = 0; i < 10; i++) spawnFx(smokePool, C.x + rr(-1.5, 1.5), ws, C.z + rr(-1.5, 1.5), rr(-1, 1), rr(10, 18), rr(-1, 1), rr(1.2, 2), 0.8, 2.2, 0xffffff, 0xcfe8ff, 0.5, -G * 0.6);
        boom(0.7);
        for (const S of subs) {
          if (S.dead) continue;
          const d = Math.hypot(S.x - C.x, S.z - C.z);
          if (d < 7) { S.hp -= 75 * (1 - d / 7) + 10; S.fired = true; if (S.hp <= 0) killSub(S); }
        }
        scene.remove(C.m); charges.splice(k, 1); continue;
      }
    }
    C.m.position.set(C.x, C.y, C.z); C.m.rotation.x += C.spin * dt; C.m.rotation.z += C.spin * 0.5 * dt;
  }
}
function killSub(S) { if (S.dead) return; S.dead = 0.01; boom(1); splash(S.x, WL, S.z, 30, 1.8); toast('💥 Submarine destroyed!', 'subdead', 1.5); stats.boats++; }

// ---------------------------------------------------------------------------
//  Destroyers: fast sub hunters. Tap water to send one out; it chases any submarine, runs over it
//  rolling depth charges off the stern and throwing more from the side K-guns, then turns for another pass.
// ---------------------------------------------------------------------------
const dds = [];
const DD_SPEED = 9;
function makeDestroyer() {
  const g = new THREE.Group(), hull = lam(0x7d868f), dk = lam(0x4e555c), deck = lam(0x6b5a45);
  const h = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 11), hull); h.position.y = 0.2; g.add(h);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.1, 3.2, 4, 1), hull); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.9); bow.position.set(0, 0.3, 7); g.add(bow);
  const d = new THREE.Mesh(new THREE.BoxGeometry(2, 0.06, 10.6), deck); d.position.y = 0.93; g.add(d);
  const br = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 2.2), hull); br.position.set(0, 1.6, 2.2); g.add(br);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.3, 0.1), dk); win.position.set(0, 2, 3.3); g.add(win);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3, 5), dk); mast.position.set(0, 3.4, 1.8); g.add(mast);
  const fun = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.6, 8), dk); fun.position.set(0, 1.7, -0.6); g.add(fun);
  for (const z of [4.4, -3.2]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1.1), dk); t.position.set(0, 1.2, z); g.add(t);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 5), dk); gun.rotation.x = Math.PI / 2; gun.position.set(0, 1.3, z + Math.sign(z) * 0.9); g.add(gun);
  }
  for (const x of [-0.5, 0.5]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 1.4), dk); r.position.set(x, 1.15, -4.7); g.add(r); }   // depth-charge racks
  g.scale.setScalar(1.3);
  return shadowAll(g);
}
function spawnDestroyer(x, z) {
  if (subDepth(x, z) < 1.5 || cellAt(x, WL + 0.3, z) >= 0) return toast('🌊 Destroyers need open water', 'ddwater', 1);
  if (dds.length >= 3) { const o = dds.shift(); scene.remove(o.g); }
  const g = makeDestroyer(); scene.add(g);
  const D = { g, x, z, h: rand() * 6.28, hp: 280, dead: 0, tg: null, run: 0, dropT: 0, pass: 0, life: 150, side: 1, kgun: 0, cx: x, cz: z };
  dds.push(D);
  splash(x, WL, z, 16, 1.4);
  toast(subs.some(s => !s.dead) ? '⚓ Destroyer hunting the submarine!' : '⚓ Destroyer on patrol', 'ddspawn', 1);
}
function hurtDestroyer(D, dmg) {
  if (D.dead) return;
  D.hp -= dmg;
  if (D.hp <= 0) { D.dead = 0.01; boom(1.2); splash(D.x, WL, D.z, 35, 2); fxExplosion(D.x, WL + 1.5, D.z, 2.5); toast('💥 Destroyer sunk!', 'dddead', 1.5); stats.boats++; }
}
function hitDestroyers(x, y, z, r, power) {
  for (const D of dds) { if (D.dead) continue; const d = Math.hypot(D.x - x, D.z - z); if (d < r + 4 && y - WL < r + 4) hurtDestroyer(D, power * (1.3 - d / (r + 4)) * 4); }
}
function updateDestroyers(dt) {
  for (let k = dds.length - 1; k >= 0; k--) {
    const D = dds[k], ws = waterSurf(D.x, D.z);
    if (D.dead) {   // list, settle, go under
      D.dead += dt;
      D.g.position.y -= dt * 0.7; D.g.rotation.z = Math.min(1.1, D.dead * 0.2);
      if (rand() < 0.4) smoke(D.x, WL + 1.5, D.z, 0, 1.5, 0, rr(2, 3.5), 0.8, 2.6, 0x2b2b2b, 0x666666, 0.4);
      if (D.dead > 9) { scene.remove(D.g); dds.splice(k, 1); }
      continue;
    }
    D.life -= dt;
    // pick the nearest live submarine
    let S = null, bd = 1e9;
    for (const s of subs) if (!s.dead && s.life > -2) { const d = Math.hypot(s.x - D.x, s.z - D.z); if (d < bd) { bd = d; S = s; } }
    let want = D.h, speed = DD_SPEED * 0.5;
    if (D.life <= 0) speed = 0;
    else if (S) {
      speed = DD_SPEED;
      const lx = S.x + (S.vx || 0) * 1.2, lz = S.z + (S.vz || 0) * 1.2, dd = Math.hypot(lx - D.x, lz - D.z);
      if (D.run > 0) { D.run -= dt; }                          // carry on straight through the pattern, then come round
      else want = Math.atan2(lz - D.z, lx - D.x);
      if (dd < 4 && D.run <= 0 && D.dropT <= 0) { D.run = 2.6; D.dropT = 0.01; D.pass = 5; toast('💣 Depth charges!', 'ddcharge', 2); }
      if (D.pass > 0) {
        D.dropT -= dt;
        if (D.dropT <= 0) {
          D.dropT = 0.38; D.pass--;
          const bx = D.x - Math.cos(D.h) * 7.5, bz = D.z - Math.sin(D.h) * 7.5;
          dropCharge(bx, WL + 1.2, bz, -Math.cos(D.h) * 2, 0, -Math.sin(D.h) * 2);
          if (D.pass === 3) for (const s of [-1, 1]) {   // K-guns throw one out to each side
            const px = -Math.sin(D.h) * s, pz = Math.cos(D.h) * s;
            dropCharge(D.x + px * 1.5, WL + 1.8, D.z + pz * 1.5, px * 6 + Math.cos(D.h) * 3, 5, pz * 6 + Math.sin(D.h) * 3);
          }
        }
      }
    } else {   // patrol a loop around where it was sent
      const a = Math.atan2(D.z - D.cz, D.x - D.cx) + 0.9;
      want = Math.atan2(D.cz + Math.sin(a) * 18 - D.z, D.cx + Math.cos(a) * 18 - D.x);
    }
    let da = Math.atan2(Math.sin(want - D.h), Math.cos(want - D.h));
    D.h += clamp(da, -dt * 0.9, dt * 0.9);
    if (speed > 0) {
      const ax = D.x + Math.cos(D.h) * 10, az = D.z + Math.sin(D.h) * 10;
      const blocked = subDepth(ax, az) < 1.2 || cellAt(ax, WL + 0.5, az) >= 0 || Math.abs(ax) > HALF - 2 || Math.abs(az) > HALF - 2;
      if (blocked) { D.h += D.side * dt * 1.8; D.run = 0; if (rand() < dt * 0.3) D.side = -D.side; }
      else { const nx = D.x + Math.cos(D.h) * speed * dt, nz = D.z + Math.sin(D.h) * speed * dt; if (subDepth(nx, nz) > 1.2) { D.x = nx; D.z = nz; } }
    }
    const sink = D.life < 0 ? Math.min(3, -D.life) : 0;
    if (D.life < -4) { scene.remove(D.g); dds.splice(k, 1); continue; }
    D.g.position.set(D.x, ws - 0.25 + Math.sin(time * 1.6 + k) * 0.05 - sink, D.z);
    D.g.rotation.y = Math.PI / 2 - D.h; D.g.rotation.z = -da * 0.15;   // lean into the turn
    if (speed > 2 && rand() < dt * 14) spawnFx(smokePool, D.x - Math.cos(D.h) * 7, ws + 0.05, D.z - Math.sin(D.h) * 7, rr(-0.6, 0.6), rr(0.3, 0.8), rr(-0.6, 0.6), rr(1, 2), 0.5, 1.4, 0xffffff, 0xd8eef8, 0.7, 0);
    if (rand() < dt * 3) smoke(D.x - Math.cos(D.h) * 0.8, ws + 4, D.z - Math.sin(D.h) * 0.8, 0, 1.2, 0, rr(1.5, 2.5), 0.4, 1.4, 0x555555, 0x999999, 0.3);
  }
}

// ---------------------------------------------------------------------------
//  Carrier jets: when a submarine shows itself, carriers catapult fighters off the deck (two each in
//  the air at a time). They make firing passes with missiles, then fly round and land back aboard.
//  They count as aircraft, so your own missiles and laser can knock them down.
// ---------------------------------------------------------------------------
const jets = [];
function makeFighter(side) {
  const g = new THREE.Group(), body = lam({ us: 0x4d6a86, jp: 0xc4c2b0, allied: 0x55603a, axis: 0x6f7a6e }[side] || 0x8d969e), dk = lam(0x3b4249);
  if (side) {   // WW2: a propeller plane
    const prop = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.05, 14), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.35, depthWrite: false }));
    prop.rotation.x = Math.PI / 2; prop.position.z = 3.5; g.add(prop);
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.6, 10), dk); cowl.rotation.x = Math.PI / 2; cowl.position.z = 3.1; g.add(cowl);
  }
  const f = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 4.4), body); g.add(f);
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.3, 6), body); n.rotation.x = Math.PI / 2; n.position.z = 2.8; g.add(n);
  const c = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 1.1), lam(0x2a4a66)); c.position.set(0, 0.42, 1.1); g.add(c);
  const w = new THREE.Mesh(new THREE.BoxGeometry(side ? 5.4 : 4.2, 0.1, 1.6), body); w.position.z = side ? 0.4 : -0.3; g.add(w);
  const t = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.7), body); t.position.z = -1.9; g.add(t);
  for (const x of [-0.35, 0.35]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.8), dk); fin.position.set(x, 0.55, -1.8); fin.rotation.z = x * 0.6; g.add(fin); }
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.3, 8), dk); ex.rotation.x = Math.PI / 2; ex.position.z = -2.3; g.add(ex);
  g.rotation.order = 'YXZ';
  return shadowAll(g);
}
const carrierDir = b => b.axis === 'x' ? [b.sgn, 0] : [0, b.sgn];
const carrierDirOf = carrierDir;   // any ship's bow direction
const DECK_Y = 6.45;
function launchJet(b, mission = 'asw') {
  const [dx, dz] = carrierDir(b), L = SHIP_TYPES.carrier.L;
  const g = makeFighter(b.side); scene.add(g);
  const pos = new THREE.Vector3(b.cx - dx * L * 0.2, DECK_Y, b.cz - dz * L * 0.2);
  const J = { g, pos, h: Math.atan2(dz, dx), spd: 4, st: 'cat', run: 0, home: b, ammo: mission === 'strike' ? 1 : 2, cool: 0, pass: 0, climb: 0, rad: 2, hp: 6, roll: 0, mission, side: b.side, tgt: null, aim: 0 };
  J.hit = p => { J.hp -= p; if (J.hp <= 0 && jets.includes(J)) downJet(J); };
  registerAircraft(J); jets.push(J);
  b.jetsUp = (b.jetsUp || 0) + 1;
  for (let i = 0; i < 6; i++) smoke(pos.x, DECK_Y + 0.3, pos.z, rr(-1, 1), rr(1, 2), rr(-1, 1), rr(1, 2), 0.4, 1.4, 0xffffff, 0xeeeeee, 0.6);   // catapult steam
  if (mission === 'strike') toast(b.side === 'us' ? '✈️ American dive bombers launching!' : '✈️ Japanese dive bombers launching!', 'strike' + b.side, 8);
  else toast('🛩️ Carrier launching jets!', 'jetlaunch', 6);
}
function removeJet(J) { scene.remove(J.g); unregisterAircraft(J); jets.splice(jets.indexOf(J), 1); if (J.home) J.home.jetsUp = Math.max(0, (J.home.jetsUp || 1) - 1); }
function downJet(J) {
  removeJet(J); scene.add(J.g);
  addFaller(J.g, J.pos.clone(), new THREE.Vector3(Math.cos(J.h) * J.spd * 0.7, -4, Math.sin(J.h) * J.spd * 0.7), 2, 3, null);
  toast('💥 Jet shot down!', 'jetdown', 1.5);
}
function updateCarrierJets(dt) {
  // carriers scramble fighters while a submarine is about
  for (const b of ships) {
    if (b.ship !== 'carrier' || b.sunk || b.sinkQueued) continue;
    b.jetT = (b.jetT || 0) - dt;
    if (b.jetT > 0 || (b.jetsUp || 0) >= 2) continue;
    if (subs.some(s => !s.dead && s.life > 0 && (s.fired || Math.hypot(s.x - b.cx, s.z - b.cz) < 40))) { launchJet(b); b.jetT = 3.5; continue; }
    // Midway: keep sending strikes against the enemy fleet
    if (b.side && (b.jetsUp || 0) < 3 && ships.some(o => o.side && o.side !== b.side && !o.sunk && !o.sinkQueued)) { launchJet(b, 'strike'); b.jetT = rr(5, 8); }
  }
  for (let k = jets.length - 1; k >= 0; k--) {
    const J = jets[k], H = J.home && !J.home.sunk && !J.home.sinkQueued ? J.home : null;
    let want = J.h, alt = 22;
    if (J.st === 'cat') {   // catapult run along the deck, then off the bow
      J.spd = Math.min(32, J.spd + 30 * dt); J.run += J.spd * dt; J.pos.y = DECK_Y;
      if (J.run > SHIP_TYPES.carrier.L * 0.62) J.st = 'fly';
    } else if (J.st === 'fly' && J.mission === 'strike') {   // dive-bomb an enemy ship
      const ok = t => t && !t.sunk && !t.sinkQueued;
      if (!ok(J.tgt) && J.ammo > 0) {
        let bd2 = 1e9; J.tgt = null;
        for (const o of ships) if (o.side && o.side !== J.side && ok(o)) { const d = Math.hypot(o.cx - J.pos.x, o.cz - J.pos.z) * (o.ship === 'carrier' ? 0.6 : 1); if (d < bd2) { bd2 = d; J.tgt = o; } }
        if (J.tgt) J.aim = rr(-0.3, 0.3) * Math.max(J.tgt.w, J.tgt.d);
      }
      J.cool -= dt;
      if (!J.tgt || J.ammo <= 0) { if (J.pass > 0) J.pass -= dt; else J.st = H ? 'home' : 'leave'; }
      else if (J.pass > 0) J.pass -= dt;
      else {
        const T0 = J.tgt, [ax, az] = carrierDirOf(T0), tx = T0.cx + ax * J.aim, tz = T0.cz + az * J.aim, ty = 5;
        const bd = Math.hypot(tx - J.pos.x, tz - J.pos.z);
        want = Math.atan2(tz - J.pos.z, tx - J.pos.x);
        alt = bd < 45 ? 16 : 24;
        const da = Math.abs(Math.atan2(Math.sin(want - J.h), Math.cos(want - J.h)));
        if (bd < 26 && bd > 9 && da < 0.25 && J.cool <= 0) {
          const sx = J.pos.x, sy = J.pos.y - 2.6, sz = J.pos.z, T = 0.8 + bd / 45;
          const ex = tx + rr(-2.5, 2.5), ez = tz + rr(-2.5, 2.5);
          addProjectile('bomb', bombMesh(0.55), sx, sy, sz, (ex - sx) / T, (ty - sy) / T + 0.5 * G * T, (ez - sz) / T, G, null, { dive: true });
          J.ammo--; J.pass = 2.4;
        }
        if (bd < 8) J.pass = 1.5;
      }
    } else if (J.st === 'fly') {
      let S = null, bd = 1e9;
      for (const s of subs) if (!s.dead && s.life > 0) { const d = Math.hypot(s.x - J.pos.x, s.z - J.pos.z); if (d < bd) { bd = d; S = s; } }
      J.cool -= dt;
      if (!S || J.ammo <= 0) J.st = H ? 'home' : 'leave';
      else if (J.pass > 0) J.pass -= dt;   // carry on through, then come round for another run
      else {
        const lx = S.x + (S.vx || 0) * 1, lz = S.z + (S.vz || 0) * 1;
        want = Math.atan2(lz - J.pos.z, lx - J.pos.x);
        const da = Math.abs(Math.atan2(Math.sin(want - J.h), Math.cos(want - J.h)));
        if (bd < 34 && bd > 10 && da < 0.25 && J.cool <= 0) {
          const sx = J.pos.x + Math.cos(J.h) * 3, sy = J.pos.y - 1.6, sz = J.pos.z + Math.sin(J.h) * 3;
          const tx = lx + rr(-2.5, 2.5), tz = lz + rr(-2.5, 2.5);
          tmpV.set(tx - sx, WL - sy, tz - sz).normalize().multiplyScalar(55);
          addProjectile('hellfire', missileMesh(0.45), sx, sy, sz, tmpV.x, tmpV.y, tmpV.z, 0, null, { tx, ty: WL, tz });
          J.ammo--; J.cool = 0.6;
          if (J.ammo <= 0 || rand() < 0.5) J.pass = 2.2;
        }
        if (bd < 9) J.pass = 1.6;
      }
    } else if (J.st === 'home') {   // line up astern of the carrier and come in to land
      if (!H) J.st = 'leave';
      else {
        const [dx, dz] = carrierDir(H), L = SHIP_TYPES.carrier.L;
        const ax = H.cx - dx * (L * 0.5 + 32), az = H.cz - dz * (L * 0.5 + 32);
        want = Math.atan2(az - J.pos.z, ax - J.pos.x);
        if (Math.hypot(ax - J.pos.x, az - J.pos.z) < 6) J.st = 'land';
      }
    } else if (J.st === 'land') {
      if (!H) J.st = 'leave';
      else {
        const [dx, dz] = carrierDir(H);
        want = Math.atan2(dz, dx);
        // glide down onto the deck along its axis, nudging onto the centreline
        const along = (J.pos.x - H.cx) * dx + (J.pos.z - H.cz) * dz, off = (J.pos.x - H.cx) * -dz + (J.pos.z - H.cz) * dx;
        want -= clamp(off * 0.08, -0.5, 0.5);
        alt = DECK_Y + Math.max(0, -along - 8) * 0.45;
        J.spd = Math.max(16, J.spd - 8 * dt);
        if (along > -2 && J.pos.y < DECK_Y + 1) { J.spd = 0; removeJet(J); continue; }   // caught the wire: parked below
      }
    } else {   // carrier lost: head off the map
      alt = 30;
      if (Math.abs(J.pos.x) > HALF + 60 || Math.abs(J.pos.z) > HALF + 60) { removeJet(J); continue; }
    }
    if (J.st !== 'cat') {
      J.spd += ((J.st === 'land' ? J.spd : 30) - J.spd) * dt;
      const da = Math.atan2(Math.sin(want - J.h), Math.cos(want - J.h)), turn = clamp(da, -dt * 1.5, dt * 1.5);
      J.h += turn; J.roll += (-turn / dt * 0.45 - J.roll) * Math.min(1, dt * 4);
      J.pos.y += clamp(alt - J.pos.y, -dt * 8, dt * 6);
    }
    J.pos.x += Math.cos(J.h) * J.spd * dt; J.pos.z += Math.sin(J.h) * J.spd * dt;
    if (J.st !== 'cat' && J.st !== 'land' && J.pos.y < waterSurf(J.pos.x, J.pos.z) + 3) J.pos.y = waterSurf(J.pos.x, J.pos.z) + 3;
    J.g.position.copy(J.pos);
    J.g.rotation.set(J.st === 'land' ? 0.06 : clamp((J.pos.y - alt) * 0.03, -0.3, 0.3), Math.PI / 2 - J.h, clamp(J.roll, -1, 1));
    if (J.st !== 'cat' && rand() < dt * 10) smoke(J.pos.x - Math.cos(J.h) * 2.6, J.pos.y, J.pos.z - Math.sin(J.h) * 2.6, 0, 0, 0, 0.5, 0.25, 0.8, 0xaaaaaa, 0xdddddd, 0.3);
  }
}

// warships shoot back: once a sub gives itself away by firing, every ship in range shells it. The first salvos
// land wide; the gunners find the range as they go.
const SHIP_GUN_RANGE = 48;
function updateShipGuns(dt) {
  if (!subs.length) return;
  for (const b of ships) {
    if (b.sunk || b.sinkQueued) continue;
    b.gunT = (b.gunT === undefined ? rr(1, 3) : b.gunT) - dt;
    if (b.gunT > 0) continue;
    let S = null, bd = SHIP_GUN_RANGE;
    for (const s of subs) {
      if (s.dead || s.life < 0) continue;
      const d = Math.hypot(s.x - b.cx, s.z - b.cz);
      if (d < bd && s.fired) { bd = d; S = s; }
    }
    if (!S) { b.gunT = 0.5; continue; }
    if ((b.ship === 'destroyer' || b.ship === 'frigate') && bd < 16) {   // close in: K-guns lob depth charges at it
      b.gunT = rr(2.5, 3.5);
      for (let n = 0; n < 3; n++) {
        const k0 = pickOne(b.deckCols), sx = k0 % MAP + 0.5 - HALF, sz = ((k0 / MAP) | 0) + 0.5 - HALF, sy = DECK[k0] + 1;
        const tx = S.x + rr(-3, 3), tz = S.z + rr(-3, 3), T = 1.2;
        dropCharge(sx, sy, sz, (tx - sx) / T, (WL - sy) / T + 0.5 * G * T, (tz - sz) / T);
      }
      toast('💣 Depth charges!', 'ddcharge', 2);
      continue;
    }
    b.gunT = rr(3.5, 5.5);
    shipSalvo(b, S.x, WL, S.z, Math.max(1.5, 7 - 1.1 * (S.ranged = (S.ranged || 0) + 1)), S.vx || 0, S.vz || 0);
    toast('💥 The fleet is firing on the submarine!', 'shipguns', 8);
  }
}
// two shells from the deck guns nearest the target, lobbed to land around (tx, ty, tz), leading a moving target
function shipSalvo(b, tx0, ty, tz0, spread, vx = 0, vz = 0, power) {
  let k0 = b.deckCols[0], kd = 1e9;
  for (let n = 0; n < 12; n++) { const k = pickOne(b.deckCols), d = Math.hypot(k % MAP + 0.5 - HALF - tx0, ((k / MAP) | 0) + 0.5 - HALF - tz0); if (d < kd) { kd = d; k0 = k; } }
  for (let n = 0; n < 2; n++) {
    const sx = k0 % MAP + 0.5 - HALF + rr(-1, 1), sz = ((k0 / MAP) | 0) + 0.5 - HALF + rr(-1, 1), sy = DECK[k0] + 1.5;
    const T = 0.9 + Math.hypot(tx0 - sx, tz0 - sz) / 36, g = 20;
    const tx = tx0 + vx * T + rr(-spread, spread), tz = tz0 + vz * T + rr(-spread, spread);
    const p = addProjectile('nshell', new THREE.Mesh(shellGeo, PMATS.dark), sx, sy, sz, (tx - sx) / T, (ty - sy) / T + 0.5 * g * T, (tz - sz) / T, g);
    p.own = b; if (power) p.power = power;
    for (let i = 0; i < 6; i++) fire(sx, sy, sz, rr(-2, 2), rr(1, 3), rr(-2, 2), 0.2, 0.5, 0.9);
    smoke(sx, sy, sz, 0, 1, 0, 1.4, 0.6, 1.8, 0x888888, 0xcccccc, 0.5);
  }
  boom(0.35);
}
// a dive bomber's hit wrecks a ship from the inside: enough of them and it goes down
const BOMB_HITS = { carrier: 4, dread: 4, fast: 4, super: 5, bcruiser: 4, cruiser: 3, destroyer: 2, frigate: 2, sub: 1 };
function diveBombHit(x, z) {
  const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
  for (const b of ships) {
    if (b.sunk || b.sinkQueued || gx < b.x0 - 1 || gx > b.x0 + b.w || gz < b.z0 - 1 || gz > b.z0 + b.d) continue;
    b.bombHits = (b.bombHits || 0) + 1;
    const need = BOMB_HITS[b.ship] || 3;
    if (b.bombHits >= need) { b.sinkQueued = true; after(rr(1, 2), () => sinkShip(b)); toast(`🔥 ${b.side === 'us' ? 'American' : b.side === 'jp' ? 'Japanese' : ''} ${b.shipName.toLowerCase()} sinking!`, 'bombsink', 1.5); }
    else toast(`💥 Bomb hit! (${b.bombHits}/${need})`, 'bombhit', 0.6);
    return;
  }
}
// Midway: ships put up anti-aircraft fire at enemy planes in range
function updateFlak(dt) {
  if (MAPT !== 'midway' || !jets.length) return;
  for (const b of ships) {
    if (b.sunk || b.sinkQueued || !b.side) continue;
    b.flakT = (b.flakT || rr(0, 1)) - dt;
    if (b.flakT > 0) continue;
    b.flakT = rr(0.9, 1.5);
    let J = null, bd = 30;
    for (const j of jets) if (j.side && j.side !== b.side && j.st !== 'cat') { const d = Math.hypot(j.pos.x - b.cx, j.pos.z - b.cz); if (d < bd) { bd = d; J = j; } }
    if (!J) continue;
    for (let i = 0; i < 2; i++) smoke(J.pos.x + rr(-4, 4), J.pos.y + rr(-2, 3), J.pos.z + rr(-4, 4), 0, 0.3, 0, rr(1, 1.6), 0.5, 1.6, 0x1c1c1c, 0x444444, 0.4);
    if (rand() < 0.04) J.hit(7);
  }
}

function updateExtras(dt) {
  updateFlak(dt);
  updateCarrierJets(dt);
  updateCharges(dt);
  updateDestroyers(dt);
  updateShipGuns(dt);
  updateTorpedoes(dt);
  updateSubs(dt);
  updateLaser(dt);
  updatePets(dt);
  updateHoles(dt);
  updateVolcanos(dt);
  updateUfo(dt);
  updateSinkholes(dt);
  updateRogueWaves(dt);
  updateIcebergs(dt);
}
function clearExtras() {
  for (const p of pets) scene.remove(p.m.g); pets.length = 0;
  for (const H of holes) scene.remove(H.g); holes.length = 0;
  volcanos.length = 0; lavaBlobs.length = 0; sinkholes.length = 0;
  if (ufo) { scene.remove(ufo.m.g); if (ufo.ray) scene.remove(ufo.ray.m); unregisterAircraft(ufo.air); ufo = null; }
  for (const W of rogueWaves) scene.remove(W.m); rogueWaves.length = 0;
  for (const B of bergs) scene.remove(B.g); bergs.length = 0;
  for (const T of torps) scene.remove(T.g); torps.length = 0;
  for (const S of subs) scene.remove(S.g); subs.length = 0;
  for (const D of dds) scene.remove(D.g); dds.length = 0;
  for (const J of jets.slice()) removeJet(J);
  for (const C of charges) scene.remove(C.m); charges.length = 0;
}

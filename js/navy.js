// CityBoy — ship tools that sail around during play:
// PT boats: fast torpedo boats that make torpedo runs on the nearest ship, then turn away and come round again.
// Landing craft: a wave of three runs onto the nearest beach, drops its ramps and puts troops ashore.
// Pirate ships: a pirate galleon sails in close to shore, turns broadside and fires cannon at the buildings.
// Explosions (missiles, bombs, shells, torpedoes) damage and sink all of them.
'use strict';

const vessels = [];   // every ship from these tools; V.type is 'pt', 'lc' or 'pirate'
const isOpenWater = (x, z, depth = 1.2) => waterSurf(x, z) - terrainH(x, z) > depth && cellAt(x, WL + 0.5, z) < 0 && cellAt(x, WL - 0.3, z) < 0 && Math.abs(x) < HALF - 2 && Math.abs(z) < HALF - 2;
const countType = t => vessels.filter(V => V.type === t && !V.dead).length;

function wakeFx(V, back, k = 1) {
  const ws = waterSurf(V.x, V.z);
  spawnFx(smokePool, V.x - Math.cos(V.h) * back, ws + 0.05, V.z - Math.sin(V.h) * back, rr(-0.6, 0.6), rr(0.3, 0.8), rr(-0.6, 0.6), rr(1, 2) * k, 0.5, 1.4 * k, 0xffffff, 0xd8eef8, 0.7, 0);
}
// turn toward a heading and move, steering clear of shallows, hulls and the map edge
function sailVessel(V, want, speed, dt, rate, look) {
  if (V.escape > 0) { V.escape -= dt; want = V.h + V.side; speed = Math.max(speed, 3); }   // boxed in: swing one way until clear
  const da = Math.atan2(Math.sin(want - V.h), Math.cos(want - V.h));
  V.h += clamp(da, -dt * rate, dt * rate);
  if (speed > 0) {
    const ax = V.x + Math.cos(V.h) * look, az = V.z + Math.sin(V.h) * look;
    if (!isOpenWater(ax, az)) {
      V.h += V.side * dt * 1.8;
      V.blockT = (V.blockT || 0) + dt;
      if (V.blockT > 1) { V.blockT = 0; V.escape = 2.5; if (rand() < 0.3) V.side = -V.side; }
    } else {
      V.blockT = 0; const nx = V.x + Math.cos(V.h) * speed * dt, nz = V.z + Math.sin(V.h) * speed * dt; if (isOpenWater(nx, nz)) { V.x = nx; V.z = nz; } }
  }
  return da;
}
function sinkVessel(V, msg) {
  if (V.dead) return;
  V.dead = 0.01; boom(1); splash(V.x, WL, V.z, 30, 1.8); fxExplosion(V.x, WL + 1.2, V.z, 2);
  stats.boats++;
  toast(msg, 'vsunk' + V.type, 1.5);
}
// called from explosions (traffic.js)
function hitVessels(x, y, z, r, power) {
  for (const V of vessels) {
    if (V.dead) continue;
    const d = Math.hypot(V.x - x, V.z - z);
    if (d > r + V.rad || y - WL > r + 3) continue;
    V.hp -= power * (1.3 - d / (r + V.rad)) * 4;
    if (V.hp <= 0) sinkVessel(V, V.type === 'pt' ? '💥 PT boat sunk!' : V.type === 'lc' ? '💥 Landing craft hit!' : '🏴‍☠️ Pirate ship sunk!');
  }
}

// ---------------------------------------------------------------------------
//  PT boats
// ---------------------------------------------------------------------------
function makePTBoat() {
  const g = new THREE.Group(), hull = lam(0x4f5a4a), dk = lam(0x2f3530), deck = lam(0x6b5a45);
  const h = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 7), hull); h.position.y = 0.1; g.add(h);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.9, 2.4, 4, 1), hull); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.6); bow.position.set(0, 0.2, 4.6); g.add(bow);
  const d = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 6.8), deck); d.position.y = 0.58; g.add(d);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.6), hull); cab.position.set(0, 0.95, 1.2); g.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 0.1), dk); win.position.set(0, 1.15, 2); g.add(win);
  for (const x of [-0.65, 0.65]) for (const z of [-0.2, -2.4]) {   // four torpedo tubes along the sides
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2, 8), dk); t.rotation.x = Math.PI / 2; t.position.set(x, 0.8, z); g.add(t);
  }
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5), dk); gun.rotation.x = Math.PI / 2; gun.position.set(0, 1.4, 0.3); g.add(gun);
  g.scale.setScalar(1.25);
  return shadowAll(g);
}
function ptTarget(V) {
  let best = null, bd = 1e9;
  for (const b of ships) if (!b.sunk && !b.sinkQueued) { const d = Math.hypot(b.cx - V.x, b.cz - V.z); if (d < bd) { bd = d; best = { ship: b }; } }
  for (const D of dds) if (!D.dead) { const d = Math.hypot(D.x - V.x, D.z - V.z); if (d < bd) { bd = d; best = { dd: D }; } }
  for (const P of vessels) if (P.type === 'pirate' && !P.dead) { const d = Math.hypot(P.x - V.x, P.z - V.z); if (d < bd) { bd = d; best = { pirate: P }; } }
  if (!best) for (const b of boats) if (b.st !== 2 && Math.abs(b.x) < HALF - 4 && Math.abs(b.z) < HALF - 4) { const d = Math.hypot(b.x - V.x, b.z - V.z); if (d < bd) { bd = d; best = { boat: b }; } }
  return best;
}
const ptAlive = tg => tg && (tg.ship ? !tg.ship.sunk && !tg.ship.sinkQueued : tg.dd ? !tg.dd.dead : tg.pirate ? !tg.pirate.dead : tg.boat.st !== 2);
const ptTX = tg => tg.ship ? tg.ship.cx : tg.dd ? tg.dd.x : tg.pirate ? tg.pirate.x : tg.boat.x;
const ptTZ = tg => tg.ship ? tg.ship.cz : tg.dd ? tg.dd.z : tg.pirate ? tg.pirate.z : tg.boat.z;
function spawnPTBoat(x, z) {
  if (!isOpenWater(x, z)) return toast('🌊 PT boats need open water', 'ptwater', 1);
  if (countType('pt') >= (LOWQ ? 3 : 5)) return toast('Max PT boats on the water', 'ptmax', 1);
  const g = makePTBoat(); scene.add(g);
  const V = { type: 'pt', g, x, z, h: rand() * 6.28, hp: 90, rad: 4, dead: 0, tg: null, retarget: 0, torps: 4, reload: 1.5, turnAway: 0, life: 110, side: rand() < 0.5 ? 1 : -1, gunT: 0 };
  V.tg = ptTarget(V); if (V.tg) V.h = Math.atan2(ptTZ(V.tg) - z, ptTX(V.tg) - x);
  vessels.push(V);
  splash(x, WL, z, 12, 1);
  toast(V.tg ? '🚤 PT boat making a torpedo run!' : '🚤 PT boat on patrol', 'ptspawn', 1);
}
function updatePT(V, dt) {
  V.retarget -= dt;
  if (!ptAlive(V.tg) || V.retarget <= 0) { V.tg = ptTarget(V); V.retarget = 3; }
  let want = V.h, speed = 9;
  if (V.life <= 0 || !V.torps) { speed = 14; if (V.life > 0) V.life = Math.min(V.life, 6); }   // out of torpedoes: race off
  else if (V.turnAway > 0) { V.turnAway -= dt; speed = 15; want = V.h + V.side * 0.8; }
  else if (V.tg) {
    const tx = ptTX(V.tg), tz = ptTZ(V.tg), d = Math.hypot(tx - V.x, tz - V.z), aim = Math.atan2(tz - V.z, tx - V.x);
    want = aim; speed = 15;
    const clear = torpRunWater(V.x, V.z, tx, tz) > 0.85;
    if (!clear && d < 40) want = aim + V.side * 0.9;
    if (d < 16) { V.turnAway = 2.5; V.side = rand() < 0.5 ? 1 : -1; }   // too close: break off and come round again
    V.reload -= dt;
    if (clear && d < 38 && d > 14 && V.reload <= 0 && Math.abs(angDiff(aim, V.h)) < 0.35) {
      // two fish over the bow, then break away hard
      const tg = V.tg.pirate ? null : V.tg;
      fireTorpedoes(V.x + Math.cos(V.h) * 6, V.z + Math.sin(V.h) * 6, tx, tz, tg, 2);
      V.torps -= 2; V.reload = 5; V.turnAway = 3.2; V.side = rand() < 0.5 ? 1 : -1;
      toast('🚤 PT boat fires torpedoes!', 'ptfire', 3);
    }
    // twin machine guns rake the target on the way in
    V.gunT -= dt;
    if (d < 30 && V.gunT <= 0) {
      V.gunT = 0.12;
      const sy = WL + 2, v = new THREE.Vector3(tx + rr(-2, 2) - V.x, WL + 2 + rr(0, 2) - sy, tz + rr(-2, 2) - V.z).normalize().multiplyScalar(70);
      addProjectile('bullet', new THREE.Mesh(bulletGeo, PMATS.tracer), V.x, sy, V.z, v.x, v.y, v.z, 0, V);
    }
  } else { speed = 7; want = V.h + Math.sin(time * 0.4 + V.side) * 0.5; }
  const da = sailVessel(V, want, speed, dt, 1.4, 8);
  V.g.rotation.z = -da * 0.2;
  if (speed > 2 && rand() < dt * 18) wakeFx(V, 4.5);
  if (rand() < dt * 10) wakeFx(V, -4.5, 0.6);   // bow spray
  return V.life < -6;
}

// ---------------------------------------------------------------------------
//  Landing craft
// ---------------------------------------------------------------------------
// the nearest dry ground to (x, z) that has water beside it
function findBeach(x, z) {
  for (let r = 0; r <= 90; r += 3) for (let n = 0; n < (r ? Math.max(8, r) : 1); n++) {
    const a = n / Math.max(8, r) * 6.28, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (Math.abs(px) > HALF - 6 || Math.abs(pz) > HALF - 6) continue;
    if (waterSurf(px, pz) - terrainH(px, pz) > 0.1 || cellAt(px, groundAt(px, pz) + 0.5, pz) >= 0) continue;
    // which way is the sea from here?
    for (let k = 0; k < 16; k++) {
      const b = k / 16 * 6.28, wx = px + Math.cos(b) * 12, wz = pz + Math.sin(b) * 12;
      if (isOpenWater(wx, wz, 1.5)) return { x: px, z: pz, h: b + Math.PI };
    }
  }
  return null;
}
function spawnLandingCraft(x, z) {
  if (countType('lc') >= (LOWQ ? 6 : 12)) return toast('Max landing craft on the water', 'lcmax', 1);
  const B = findBeach(x, z);
  if (!B) return toast('🌊 No beach near there to land on', 'lcbeach', 1);
  const c = Math.cos(B.h), s = Math.sin(B.h);
  let n = 0;
  for (const off of [0, -8, 8]) {
    // back out to sea from the beach to find a start point
    const bx = B.x - s * off, bz = B.z + c * off;
    let sx = null, sz = null;
    for (let d = 50; d >= 14; d -= 4) { const px = bx - c * d, pz = bz - s * d; if (isOpenWater(px, pz, 1.5)) { sx = px; sz = pz; break; } }
    if (sx === null) continue;
    const g = makeLandingCraft(); scene.add(g);
    vessels.push({ type: 'lc', g, x: sx, z: sz, h: B.h, st: 'in', t: 0, n: LOWQ ? 5 : 8, hp: 50, rad: 3.5, dead: 0, side: 1 });
    n++;
  }
  if (!n) return toast('🌊 No open water to land from', 'lcbeach', 1);
  toast('🪖 Landing craft heading for the beach!', 'lcspawn', 1);
}
function updateLC(V, dt) {
  V.t += dt;
  const c = Math.cos(V.h), s = Math.sin(V.h);
  if (V.st === 'in') {
    const ax = V.x + c * 3.8, az = V.z + s * 3.8;
    if (waterSurf(ax, az) - terrainH(ax, az) < 0.5 || cellAt(ax, WL + 0.5, az) >= 0 || V.t > 30) { V.st = 'land'; V.t = 0; }
    else { V.x += c * 7 * dt; V.z += s * 7 * dt; if (rand() < dt * 6) wakeFx(V, 3.5, 0.8); }
  } else if (V.st === 'land') {
    V.g.userData.ramp.rotation.x = Math.min(1.45, V.t * 2.2);
    if (V.t > 0.7 && V.n > 0 && rand() < dt * 6) {
      const L = paraLanding(V.x + c * 5, V.z + s * 5);
      if (L) soldierUp(spawnPerson(L[0], L[1], 1, Math.PI / 2 - V.h + rr(-0.5, 0.5)));
      V.n--;
      if (V.n === 0) toast('🪖 Troops ashore!', 'lcashore', 3);
    }
    if (V.n <= 0 && V.t > 3) { V.st = 'out'; V.t = 0; }
  } else {
    V.g.userData.ramp.rotation.x = Math.max(0, 1.45 - V.t * 2);
    V.x -= c * 5 * dt; V.z -= s * 5 * dt;
    if (V.t > 9) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
//  Pirate ships
// ---------------------------------------------------------------------------
function makePirateShip() {
  const g = new THREE.Group(), wood = lam(WOOD), dark = lam(WOOD_D), plank = lam(PLANK), sail = lam(0x2a2a2a), bk = lam(0x111111);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 10), wood); hull.position.y = 0.3; g.add(hull);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.6, 3.4, 4, 1), wood); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.65); bow.position.set(0, 0.5, 6.6); g.add(bow);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3, 0.06, 9.8), plank); deck.position.y = 1.22; g.add(deck);
  const castle = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 2.6), dark); castle.position.set(0, 1.9, -3.9); g.add(castle);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.25, 10.02), lam(GOLD)); stripe.position.y = 0.9; g.add(stripe);
  for (const [z, h] of [[3, 7], [0, 8.5], [-2.6, 6]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, h, 6), dark); m.position.set(0, 1.2 + h / 2, z); g.add(m);
    for (const [y, w] of [[0.45, 3.4], [0.75, 2.6]]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.26, 0.06), sail); sl.position.set(0, 1.2 + h * y, z + 0.15); g.add(sl); }
    if (h > 8) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.9), bk); f.position.set(0, 1.2 + h + 0.2, z - 0.45); g.add(f);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), lam(0xf2f2f2)); skull.position.set(0.03, 1.2 + h + 0.25, z - 0.45); g.add(skull); }
  }
  for (const x of [-1.62, 1.62]) for (let i = 0; i < 4; i++) {   // gun ports along both sides
    const cn = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.6, 6), bk); cn.rotation.z = Math.PI / 2; cn.position.set(x, 0.55, 2.4 - i * 1.7); g.add(cn);
  }
  g.scale.setScalar(1.3);
  return shadowAll(g);
}
function pirateTarget(V) {
  let best = null, bd = 85;
  for (const b of buildings) {
    if (b.destroyed || b.sunk || b.alive < 6 || b.alive < b.total * 0.3) continue;
    if (b.kind === 'ship' && b.pirate) continue;
    const d = Math.hypot(b.cx - V.x, b.cz - V.z) + (b.kind === 'ship' ? 0 : 10);   // treasure fleets first, then the town
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
const ballGeo = new THREE.SphereGeometry(0.22, 6, 5);
function spawnPirateShip(x, z) {
  if (!isOpenWater(x, z, 1.8)) return toast('🌊 Pirate ships need deep, open water', 'piratewater', 1);
  if (countType('pirate') >= (LOWQ ? 2 : 3)) return toast('Max pirate ships on the water', 'piratemax', 1);
  const g = makePirateShip(); scene.add(g);
  const V = { type: 'pirate', g, x, z, h: rand() * 6.28, hp: 220, rad: 6, dead: 0, tg: null, retarget: 0, volleyT: 3, shots: 0, shotT: 0, life: 120, side: rand() < 0.5 ? 1 : -1 };
  vessels.push(V);
  splash(x, WL, z, 20, 1.5);
  toast('🏴‍☠️ Pirates! Run out the guns!', 'piratespawn', 1);
}
function updatePirate(V, dt) {
  V.retarget -= dt;
  if (!V.tg || V.tg.destroyed || V.tg.sunk || V.tg.alive < V.tg.total * 0.3 || V.retarget <= 0) { V.tg = pirateTarget(V); V.retarget = 6; }
  let want = V.h, speed = 3.5, broadside = 0;
  if (V.life <= 0) speed = 4;
  else if (V.tg) {
    const T = V.tg, d = Math.hypot(T.cx - V.x, T.cz - V.z), aim = Math.atan2(T.cz - V.z, T.cx - V.x);
    if (d > 45) want = aim;
    else {
      // swing beam-on to the target, port or starboard, whichever is nearer
      const port = aim - Math.PI / 2, stbd = aim + Math.PI / 2;
      want = Math.abs(angDiff(port, V.h)) < Math.abs(angDiff(stbd, V.h)) ? port : stbd;
      speed = 1.2;
      if (Math.abs(angDiff(want, V.h)) < 0.35) broadside = want === port ? 1 : -1;
    }
  } else want = V.h + Math.sin(time * 0.2) * 0.4;
  sailVessel(V, want, speed, dt, 0.45, 12);
  V.volleyT -= dt;
  if (broadside && V.volleyT <= 0 && V.shots <= 0) { V.shots = 4; V.shotT = 0; V.volleyT = rr(4, 5.5); V.bs = broadside; toast('💥 Broadside!', 'broadside', 4); }
  if (V.shots > 0 && V.tg) {
    V.shotT -= dt;
    if (V.shotT <= 0) {
      V.shotT = 0.18; V.shots--;
      const T = V.tg, c = Math.cos(V.h), s = Math.sin(V.h), side = V.bs;
      // fire from the gun port on the side facing the target
      const along = (1.5 - V.shots) * 2.2, sx = V.x + c * along - s * side * 2.4, sz = V.z + s * along + c * side * 2.4, sy = WL + 1.4;
      const ty = (T.base || 0) + rr(0.5, Math.max(1.5, (T.h || T.top || 4) - (T.base || 0)) * 0.7);
      const tx = T.cx + rr(-3, 3), tz = T.cz + rr(-3, 3), FT = 0.9 + Math.hypot(tx - sx, tz - sz) / 36, gr = 20;
      const p = addProjectile('nshell', new THREE.Mesh(ballGeo, PMATS.dark), sx, sy, sz, (tx - sx) / FT, (ty - sy) / FT + 0.5 * gr * FT, (tz - sz) / FT, gr);
      p.power = 7;
      smoke(sx, sy, sz, -s * side * 2, 0.6, c * side * 2, rr(1.6, 2.4), 0.6, 2, 0xb8b8b8, 0xe8e8e8, 0.6);
      for (let i = 0; i < 4; i++) fire(sx, sy, sz, -s * side * rr(2, 4), rr(0, 1), c * side * rr(2, 4), 0.2, 0.4, 0.8);
      boom(0.4);
    }
  }
  V.g.rotation.z = Math.sin(time * 0.9 + V.side) * 0.05;   // rolling on the swell
  if (speed > 2 && rand() < dt * 6) wakeFx(V, 7, 1.2);
  return V.life < -8;
}

// ---------------------------------------------------------------------------
function updateNavyTools(dt) {
  for (let k = vessels.length - 1; k >= 0; k--) {
    const V = vessels[k], ws = waterSurf(V.x, V.z);
    if (V.dead) {   // list over and go under
      V.dead += dt;
      V.g.position.y -= dt * 0.7; V.g.rotation.z = Math.min(1.1, V.dead * 0.2);
      if (rand() < 0.4) smoke(V.x, WL + 1.5, V.z, 0, 1.5, 0, rr(2, 3.5), 0.8, 2.6, 0x2b2b2b, 0x666666, 0.4);
      if (V.dead > 9) { scene.remove(V.g); vessels.splice(k, 1); }
      continue;
    }
    V.life = (V.life === undefined ? 1e9 : V.life) - dt;
    const gone = V.type === 'pt' ? updatePT(V, dt) : V.type === 'lc' ? updateLC(V, dt) : updatePirate(V, dt);
    if (gone) { scene.remove(V.g); vessels.splice(k, 1); continue; }
    // ships whose time is up sail off and fade below the horizon
    const sink = V.life < 0 ? Math.min(3, -V.life * 0.5) : 0;
    V.g.position.set(V.x, ws - 0.25 + Math.sin(time * 1.4 + k) * 0.05 - sink, V.z);
    V.g.rotation.y = Math.PI / 2 - V.h;
  }
}
function clearNavyTools() { for (const V of vessels) scene.remove(V.g); vessels.length = 0; }

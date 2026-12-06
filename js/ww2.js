// CityBoy — World War II scenarios that run during play.
// D-Day: waves of landing craft bring troops ashore under bunker fire while battleships shell the bunkers.
// Paratroopers jump from transport planes and float down behind the bunker line.
// Gliders are towed in behind the transports, cast off, land on a clear strip inland and unload a squad.
// Mortar crews on both sides trade fire across the beach. Minefields on the sand catch troops and tanks.
// Artillery further back shells the beach and the landing craft; the fleet fires back once it's spotted.
// Flak guns behind the bunkers shoot at Allied planes; the warships fire flak at German fighters.
// Fighters: Allied ones strafe the bunkers, German ones go after the transports and troops, and they dogfight.
// Plane tools (any map): dive bombers, kamikazes, paratroopers and carpet bombing.
// The Blitz: London at night — bomber raids, searchlights, barrage balloons and flak.
// (Midway's air strikes live with the carrier jets in extras.js; the WW2 maps themselves are built in fleet.js.)
'use strict';

const OLIVE = [0x4b5320, 0x5d6b3a, 0x3f4a26, 0x6b6b3a];

// ---------------------------------------------------------------------------
//  D-Day
// ---------------------------------------------------------------------------
const craft = [];
const soldiers = [];
let craftT = 1, craftN = 0, ddayToast = false;
function makeLandingCraft() {
  const g = new THREE.Group(), hull = lam(0x6b7466), dk = lam(0x4d554a);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 6.5), hull); floor.position.y = 0.1; g.add(floor);
  for (const x of [-1.4, 1.4]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 6.5), hull); s.position.set(x, 0.8, 0); g.add(s); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, 1.2), dk); back.position.set(0, 1, -2.8); g.add(back);
  const ramp = new THREE.Group(); ramp.position.set(0, 0.3, 3.25); g.add(ramp);
  const rp = new THREE.Mesh(new THREE.BoxGeometry(3, 1.5, 0.2), dk); rp.position.y = 0.75; ramp.add(rp);
  g.userData.ramp = ramp;
  return shadowAll(g);
}
function spawnCraft(withTank) {
  // pick a stretch of beach clear of hedgehogs
  for (let tries = 0; tries < 20; tries++) {
    const z = rr(-58, 58), sx = coastX(z) - 34;
    let clear = true;
    for (let x = coastX(z) - 6; x < coastX(z) + 4; x += 1) if (cellAt(x, 0.5, z) >= 0 || cellAt(x, 1.5, z) >= 0) { clear = false; break; }
    if (!clear) continue;
    const g = makeLandingCraft(); scene.add(g);
    const C = { g, x: sx, z, st: 'in', t: 0, n: LOWQ ? 4 : 7 };
    if (withTank) {
      // a bigger tank landing craft: one tank and a couple of crewmen
      g.scale.set(1.35, 1.2, 1.3); C.n = 2;
      const m = makeTank(); scene.add(m.g);
      C.tank = { ...m, beach: true, ride: C, x: sx, z, y: 0, yaw: Math.PI / 2, aim: Math.PI / 2, hp: 100, speed: 3.6,
        mode: 'none', target: -1, tcell: -1, tcar: null, retarget: 0, fireT: 1, mgT: 0, burst: 0, recoil: 0, dead: false, head: Math.PI / 2 };
      tanks.push(C.tank);
    }
    craft.push(C);
    return;
  }
}
// tanks fresh off the landing craft: cross the sand toward the bunkers, steering round the hedgehogs,
// then join the road network once the bunker line is broken
function liveBunkers() { return BUNKERS.filter(B => B.alive > B.total * 0.25); }
function driveBeachTank(t, dt) {
  if (t.ride) {   // still aboard
    const C = t.ride;
    t.x = C.x + 0.3; t.z = C.z; t.y = waterSurf(C.x, C.z) + 0.15;
    t.g.position.set(t.x, t.y, t.z); t.g.rotation.y = t.yaw; t.turret.rotation.y = 0;
    if (C.st === 'land' && C.t > 0.8) { t.ride = null; toast('🪖 Tanks are rolling off the landing craft!', 'ddaytank', 3); }
    return true;
  }
  // where to go: just short of the nearest working bunker, or the nearest road once they're all knocked out
  const live = liveBunkers();
  let gx, gz, stop = 0;
  if (live.length) {
    let B = live[0], bd = 1e9;
    for (const b of live) { const d = Math.hypot(b.cx - t.x, b.cz - t.z); if (d < bd) { bd = d; B = b; } }
    gx = B.cx - 7; gz = B.cz + (t.z > B.cz ? 3 : -3); stop = 1.5;
  } else {
    let best = null, bd = 1e9, bs = 0;
    for (const e of EDGES) {
      if (!edgeOpen(e)) continue;
      const A = NODES[e.a], N = NODES[e.b];
      const s = clamp(((t.x - A.x) * (N.x - A.x) + (t.z - A.z) * (N.z - A.z)) / (e.len * e.len), 0, 1);
      const px = lerp(A.x, N.x, s), pz = lerp(A.z, N.z, s), d = Math.hypot(px - t.x, pz - t.z);
      if (d < bd) { bd = d; best = e; bs = s * e.len; gx = px; gz = pz; }
    }
    if (!best) return false;
    if (bd < 1.2) {   // on the road: from here it drives like any other tank
      t.beach = false; t.e = best; t.from = rand() < 0.5 ? best.a : best.b; t.s = t.from === best.a ? bs : best.len - bs;
      return false;
    }
  }
  const dx = gx - t.x, dz = gz - t.z, dist = Math.hypot(dx, dz);
  if (dist > stop) {
    // try straight ahead first, then swing wider either side until the way is clear
    const want = Math.atan2(dx, dz);
    let head = null;
    for (const o of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2]) {
      const a = want + o, px = t.x + Math.sin(a) * 2.6, pz = t.z + Math.cos(a) * 2.6, gy = groundAt(px, pz);
      if (cellAt(px, gy + 0.5, pz) < 0 && cellAt(px, gy + 1.5, pz) < 0 && gy - t.y < 1.6) { head = a; break; }
    }
    if (head !== null) {
      t.head += angDiff(head, t.head) * Math.min(1, dt * 4);
      const v = Math.min(t.speed, dist * 2) * dt;
      t.x += Math.sin(t.head) * v; t.z += Math.cos(t.head) * v;
      t.yaw = t.head;
    }
  }
  t.y = lerp(t.y, Math.max(groundAt(t.x, t.z), waterSurf(t.x, t.z) - 0.7), Math.min(1, dt * 8));
  t.g.position.set(t.x, t.y, t.z); t.g.rotation.y = t.yaw;
  if (rand() < dt * 3) smoke(t.x - Math.sin(t.yaw) * 1.8, t.y + 0.3, t.z - Math.cos(t.yaw) * 1.8, 0, 0.6, 0, 0.8, 0.5, 1.4, DUST[0], DUST[1], 0.35);
  return false;
}
// beach tanks go for the bunkers first
function beachTankTarget(t) {
  let best = null, bd = 38;
  for (const B of liveBunkers()) { const d = Math.hypot(B.cx - t.x, B.cz - t.z); if (d < bd) { bd = d; best = B; } }
  if (!best) { t.mode = 'none'; return true; }   // nothing in range yet: hold fire rather than shoot up the infantry
  for (let n = 0; n < 20; n++) { const c = pickOne(best.cells); if (alive[c]) { t.tcell = c; t.mode = 'shell'; t.burst = 0; return true; } }
  return false;
}
// Paratroopers: waves of twin-engine transports come in off the sea and drop sticks of
// paratroopers behind the bunker line; they float down and join the push on foot.
const transports = [], chutes = [];
let paraT = 8, paraToast = false;
function makeTransport() {
  const g = new THREE.Group(), od = lam(0x4f5634), dk = lam(0x2b2e22), wh = lam(0xe8e8e0), bk = lam(0x1a1a1a);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.55, 11, 10), od); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), od); nose.scale.z = 1.4; nose.position.z = 5.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(17, 0.22, 2.2), od); wing.position.set(0, -0.4, 1.2); g.add(wing);
  // black-and-white invasion stripes on each wing
  for (const s of [-1, 1]) for (let n = 0; n < 5; n++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 2.22), n % 2 ? bk : wh); st.position.set(s * (3.2 + n * 0.55), -0.4, 1.2); g.add(st);
  }
  for (const x of [-3, 3]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 2.4, 10), dk); e.rotation.x = Math.PI / 2; e.position.set(x, -0.3, 2.2); g.add(e); }
  const stab = new THREE.Mesh(new THREE.BoxGeometry(6, 0.18, 1.4), od); stab.position.set(0, 0.2, -5.2); g.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.4, 1.8), od); fin.position.set(0, 1.3, -5.2); g.add(fin);
  return shadowAll(g);
}
let chuteGeo = null, chuteMats = null;
function makeChute() {
  if (!chuteGeo) {
    chuteGeo = { canopy: new THREE.SphereGeometry(1.3, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), body: new THREE.BoxGeometry(0.32, 0.85, 0.24),
      line: new THREE.BufferGeometry().setFromPoints([-1, 1].flatMap(s => [new THREE.Vector3(s * 1.2, 1.9, 0), new THREE.Vector3(0, 0.45, 0)])) };
    chuteMats = { canopy: [lam(0xdcd8c8), lam(0x8d9470)], body: lam(0x4b5320), line: new THREE.LineBasicMaterial({ color: 0x555555 }) };
  }
  const g = new THREE.Group();
  const c = new THREE.Mesh(chuteGeo.canopy, pickOne(chuteMats.canopy)); c.position.y = 2; c.scale.set(1, 0.8, 1); c.visible = false; g.add(c);
  g.add(new THREE.Mesh(chuteGeo.body, chuteMats.body));
  const l = new THREE.LineSegments(chuteGeo.line, chuteMats.line); l.visible = false; g.add(l);
  g.userData.canopy = c; g.userData.lines = l;
  return g;
}
function addTransport(x, y, z, jumpers) {
  const g = makeTransport(); scene.add(g);
  const T = { g, pos: new THREE.Vector3(x, y, z), rad: 6, hp: 18, jumpers, jumpT: 0, dropX: rr(-8, 20), glider: null, dir: 0, drop: null };
  T.hit = p => {
    T.hp -= p;
    if (T.hp <= 0 && transports.includes(T)) {
      transports.splice(transports.indexOf(T), 1); unregisterAircraft(T);
      if (T.glider) releaseGlider(T.glider);
      addFaller(g, T.pos.clone(), new THREE.Vector3(18, -4, 0), 5, 6, null);
      toast('🔥 Transport plane shot down!', 'transdown', 2);
    }
  };
  registerAircraft(T); transports.push(T);
  return T;
}
let waveN = 0;
function startParaWave() {
  // every other wave tows gliders instead of dropping paratroopers
  if (++waveN % 2 === 0 && startGliderWave()) return;
  const n = LOWQ ? 2 : 3, z0 = rr(-35, 35), alt = Math.max(TOPY + 10, 44);
  for (let k = 0; k < n; k++) addTransport(-175 - Math.abs(k - (n - 1) / 2) * 12, alt + rr(-2, 2), z0 + (k - (n - 1) / 2) * 16, LOWQ ? 4 : 6);
  toast('🪂 Paratroopers inbound!', 'para', 4);
}

// Gliders: towed in behind the transports, cast off, glide down onto an open field
// inland, skid to a stop and unload a squad.
const gliders = [];
const GLIDE_SKID = 14;   // length of clear ground a glider needs to stop
function makeGlider() {
  const g = new THREE.Group(), od = lam(0x5a5f3c), dk = lam(0x34372a), wh = lam(0xe8e8e0), bk = lam(0x1a1a1a);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 10), od); g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 6), od); nose.scale.set(0.95, 0.95, 1.3); nose.position.z = 5; g.add(nose);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.8), dk); win.position.set(0, 0.45, 5.1); g.add(win);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 2.2), od); wing.position.set(0, 0.85, 1.2); g.add(wing);
  // invasion stripes round the tail boom and across each wing
  for (let n = 0; n < 5; n++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.62, 0.5), n % 2 ? bk : wh); band.position.z = -2 - n * 0.5; g.add(band);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 2.22), n % 2 ? bk : wh); st.position.set(s * (3 + n * 0.55), 0.85, 1.2); g.add(st); }
  }
  const stab = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.16, 1.3), od); stab.position.set(0, 0.5, -4.6); g.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 1.6), od); fin.position.set(0, 1.6, -4.6); g.add(fin);
  return shadowAll(g);
}
// a clear landing strip running inland (+x): no buildings, no water, fairly level
function glidePathY(rx, ry, x0, gy, x) { const f = clamp((x - rx) / Math.max(1, x0 - rx), 0, 1); return lerp(ry, gy + 0.9, (1 - Math.cos(f * Math.PI)) / 2); }
function gliderStrip(usedZ, alt) {
  for (let tries = 0; tries < 60; tries++) {
    const z = rr(-HALF + 10, HALF - 10), x0 = rr(coastX(z) + 18, HALF - GLIDE_SKID - 6);
    if (usedZ.some(u => Math.abs(u - z) < 10)) continue;
    const g0 = groundAt(x0, z);
    let ok = true;
    for (let x = x0 - 6; x <= x0 + GLIDE_SKID + 2 && ok; x += 1) for (const dz of [-1.2, 0, 1.2]) {
      const gy = groundAt(x, z + dz);
      if (Math.abs(gy - g0) > 1.2 || cellAt(x, gy + 0.5, z + dz) >= 0 || cellAt(x, gy + 1.5, z + dz) >= 0 || waterSurf(x, z + dz) > gy + 0.2) { ok = false; break; }
    }
    // and nothing in the way on the glide in (bunkers, ships, houses), with a little margin
    const rx = x0 - (alt - g0) * 2.6;
    for (let x = rx; x < x0 && ok; x += 1) {
      const y = glidePathY(rx, alt, x0, g0, x);
      for (const dy of [0.5, -0.8, -2]) if (cellAt(x + 5.5, y + dy, z) >= 0 || cellAt(x + 5.5, y + dy, z + 2) >= 0 || cellAt(x + 5.5, y + dy, z - 2) >= 0) { ok = false; break; }
    }
    if (ok) return { x0, z, gy: g0 };
  }
  return null;
}
function startGliderWave() {
  const n = LOWQ ? 1 : 2, alt = Math.max(TOPY + 10, 44), used = gliders.map(G => G.spot.z), spots = [];   // keep clear of gliders already down
  for (let k = 0; k < n; k++) { const s = gliderStrip(used, alt); if (s) { spots.push(s); used.push(s.z); } }
  if (!spots.length) return false;
  spots.forEach((s, k) => {
    const T = addTransport(-185 - k * 14, alt, s.z, 0);
    const g = makeGlider(); scene.add(g);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x222222 }));
    line.frustumCulled = false; scene.add(line);
    const G = { g, line, tug: T, spot: s, st: 'tow', pos: T.pos.clone(), rad: 5, v: 22, t: 0 };
    // cast off a few hundred metres short of the field
    G.relX = s.x0 - (alt - s.gy) * 2.6;   // matches the path gliderStrip checked
    G.hit = () => crashGlider(G);
    T.glider = G; registerAircraft(G); gliders.push(G);
  });
  toast('🛩️ Gliders inbound!', 'gliders', 4);
  return true;
}
function releaseGlider(G) {
  if (G.st !== 'tow') return;
  G.st = 'glide'; G.tug.glider = null; G.tug = null;
  scene.remove(G.line);
  G.rx = G.pos.x; G.ry = G.pos.y;
  // a glider let go early (its tug shot down) steepens its approach to make the same field
  G.v = 18;
}
function crashGlider(G) {
  if (G.st === 'crash' || G.st === 'down') return;
  if (G.tug) { G.tug.glider = null; scene.remove(G.line); }
  G.st = 'crash'; unregisterAircraft(G);
  const k = gliders.indexOf(G); if (k >= 0) gliders.splice(k, 1);
  addFaller(G.g, G.pos.clone(), new THREE.Vector3(G.v * 0.8, -3, 0), 4, 5, null);
  toast('💥 A glider went down!', 'glidercrash', 2);
}
function updateGliders(dt) {
  for (let k = gliders.length - 1; k >= 0; k--) {
    const G = gliders[k], S = G.spot;
    G.t += dt;
    if (G.st === 'tow') {
      G.pos.set(G.tug.pos.x - 16, G.tug.pos.y - 1.5, G.tug.pos.z);
      const p = G.line.geometry.attributes.position;
      p.setXYZ(0, G.tug.pos.x - 5.5, G.tug.pos.y - 0.2, G.tug.pos.z); p.setXYZ(1, G.pos.x + 5.5, G.pos.y, G.pos.z); p.needsUpdate = true;
      if (G.pos.x >= G.relX) { releaseGlider(G); toast('🛩️ The gliders have cast off!', 'glidrel', 3); }
    } else if (G.st === 'glide') {
      G.pos.x += G.v * dt;
      const f = clamp((G.pos.x - G.rx) / Math.max(1, S.x0 - G.rx), 0, 1);
      // hold height over the sea and the ships, then sink steadily onto the field
      G.pos.y = glidePathY(G.rx, G.ry, S.x0, S.gy, G.pos.x);
      // anything in the way on the approach (the town has grown, a building fell across the strip)
      if (cellAt(G.pos.x + 5.5, G.pos.y, G.pos.z) >= 0 || cellAt(G.pos.x + 5.5, G.pos.y - 0.8, G.pos.z) >= 0) {
        explode(G.pos.x + 4, G.pos.y, G.pos.z, 2.5, 8, { fire: true }); crashGlider(G); continue;
      }
      if (f >= 1) { G.st = 'skid'; unregisterAircraft(G); }
    } else if (G.st === 'skid') {
      G.v = Math.max(0, G.v - dt * 13);
      G.pos.x += G.v * dt; G.pos.y = lerp(G.pos.y, groundAt(G.pos.x, G.pos.z) + 0.9, Math.min(1, dt * 8));
      if (rand() < dt * 18) smoke(G.pos.x - 3 + rr(-1, 1), G.pos.y - 0.6, G.pos.z + rr(-1.5, 1.5), rr(-1, 0), rr(0.5, 1.5), rr(-1, 1), rr(1, 1.8), 0.6, 1.8, DUST[0], DUST[1], 0.45);
      const pi = personNear(G.pos.x + 4, G.pos.z, 1.5); if (pi >= 0) killPerson(pi, 3, 2, 0);
      if (G.v <= 0) {
        G.st = 'down'; G.t = 0; G.n = LOWQ ? 4 : 7;
        toast('🛩️ Glider down — troops deploying!', 'gliderdown', 3);
      }
    } else if (G.st === 'down') {
      // the squad piles out of the side door
      if (G.n > 0 && G.t > 0.8 && rand() < dt * 5) {
        const L = paraLanding(G.pos.x - 1, G.pos.z + (rand() < 0.5 ? 2 : -2));
        if (L) soldierUp(spawnPerson(L[0], L[1], 1, rr(0, 6.28)));
        G.n--;
      }
      if (G.t > 60) { scene.remove(G.g); gliders.splice(k, 1); continue; }
    }
    const pitch = G.st === 'glide' ? 0.08 : 0;
    G.g.position.copy(G.pos); G.g.rotation.set(pitch, Math.PI / 2, 0, 'YXZ');
  }
}
function paraLanding(x, z) {
  // come down in the street rather than inside a building
  for (let r = 0; r <= 6; r += 1.5) for (let n = 0; n < (r ? 8 : 1); n++) {
    const a = n / 8 * 6.28, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, gy = groundAt(px, pz);
    if (Math.abs(px) < HALF - 2 && Math.abs(pz) < HALF - 2 && cellAt(px, gy + 0.5, pz) < 0 && waterSurf(px, pz) < gy + 0.3) return [px, pz];
  }
  return null;
}
function updateParatroopers(dt) {
  paraT -= dt;
  if (paraT <= 0 && !transports.some(T => !T.drop)) { startParaWave(); paraT = rr(30, 45); }
  updateTransports(dt);
  updateGliders(dt);
}
// transport planes and their parachutes (D-Day waves and the Paratroopers tool)
function updateTransports(dt) {
  for (let k = transports.length - 1; k >= 0; k--) {
    const T = transports[k], c = Math.cos(T.dir), s = Math.sin(T.dir);
    T.pos.x += c * 22 * dt; T.pos.z += s * 22 * dt;
    T.g.position.copy(T.pos); T.g.rotation.set(0, Math.PI / 2 - T.dir, 0);
    // jump once over the drop zone, one man every third of a second (the tool's planes start a little early,
    // because the men drift forward before their chutes open)
    T.jumpT -= dt;
    const along = T.drop ? (T.pos.x - T.drop.x) * c + (T.pos.z - T.drop.z) * s + 26 : T.pos.x - T.dropX;
    if (T.jumpers > 0 && along > 0 && T.jumpT <= 0) {
      T.jumpT = 0.35; T.jumpers--;
      const g = makeChute(); g.position.set(T.pos.x - c * 3, T.pos.y - 1, T.pos.z - s * 3); scene.add(g);
      const side = rr(-1, 1);
      chutes.push({ g, vx: c * 14 - s * side, vy: -2, vz: s * 14 + c * side, t: 0, sway: rand() * 6 });
      if (!paraToast) { paraToast = true; toast('🪂 The paratroopers are jumping!', 'parajump', 3); }
    }
    if (T.pos.x * c + T.pos.z * s > HALF + 90) { scene.remove(T.g); unregisterAircraft(T); transports.splice(k, 1); }
  }
  for (let k = chutes.length - 1; k >= 0; k--) {
    const C = chutes[k], g = C.g;
    C.t += dt;
    const open = C.t > 0.8;
    if (open && !g.userData.canopy.visible) { g.userData.canopy.visible = g.userData.lines.visible = true; }
    if (open) { C.vy += (-3.2 - C.vy) * Math.min(1, dt * 3); C.vx *= Math.exp(-dt * 1.5); C.vz *= Math.exp(-dt * 1.5); }
    else C.vy -= 14 * dt;
    g.position.x += C.vx * dt; g.position.y += C.vy * dt; g.position.z += C.vz * dt;
    g.rotation.z = open ? Math.sin(time * 1.6 + C.sway) * 0.12 : 0;
    const gy = groundAt(g.position.x, g.position.z);
    const onRoof = cellAt(g.position.x, g.position.y - 0.4, g.position.z) >= 0;
    if (g.position.y - 0.45 <= gy || onRoof || g.position.y < WL) {
      scene.remove(g); chutes.splice(k, 1);
      const L = paraLanding(g.position.x, g.position.z);
      if (L) soldierUp(spawnPerson(L[0], L[1], 1, rr(0, 6.28)));
    }
  }
}
// Fighters: Allied fighters with invasion stripes come in off the sea to strafe and bomb the bunkers;
// German fighters come from inland after the transports, gliders and troops, and the two sides dogfight.
const fighters = [], tracers = [];
let allyT = 5, axisT = 30;
function makeWW2Fighter(side) {
  const g = makeFighter(side);
  if (side === 'allied') {
    const wh = lam(0xe8e8e0), bk = lam(0x1a1a1a);
    for (const s of [-1, 1]) for (let n = 0; n < 5; n++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 1.62), n % 2 ? bk : wh); st.position.set(s * (1.1 + n * 0.3), 0, 0.4); g.add(st); }
  } else {
    const ye = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.47, 0.62, 10), lam(0xd8b020)); ye.rotation.x = Math.PI / 2; ye.position.z = 3.1; g.add(ye);
  }
  return g;
}
function spawnFighter(side, z, k) {
  const g = makeWW2Fighter(side); scene.add(g);
  const sx = side === 'allied' ? -1 : 1;
  const F = { g, side, pos: new THREE.Vector3(sx * (HALF + 110 + k * 10), 30 + rr(-3, 3), z + k * 8), h: sx > 0 ? Math.PI : 0, spd: 26, rad: 2, hp: 6,
    st: 'hunt', life: rr(50, 70), gunT: 0, bomb: side === 'allied' ? 1 : 0, pass: 0, tgt: null, roll: 0, runT: 0 };
  F.hit = p => { F.hp -= p; if (F.hp <= 0) downFighter(F); };
  registerAircraft(F); fighters.push(F);
}
function downFighter(F) {
  const k = fighters.indexOf(F); if (k < 0) return;
  fighters.splice(k, 1); unregisterAircraft(F);
  addFaller(F.g, F.pos.clone(), new THREE.Vector3(Math.cos(F.h) * F.spd * 0.7, -5, Math.sin(F.h) * F.spd * 0.7), 2, 3, null);
  toast(F.side === 'allied' ? '💥 Allied fighter shot down!' : '💥 German fighter shot down!', 'ftrdown' + F.side, 1.5);
}
// fly toward a point: turn at a fighter's rate, climb or dive toward its height
function steerFighter(F, tx, ty, tz, dt, rate = 1.5) {
  const want = Math.atan2(tz - F.pos.z, tx - F.pos.x), d = angDiff(want, F.h), turn = clamp(d, -rate * dt, rate * dt);
  F.h += turn; F.roll += (clamp(-d * 1.2, -1.1, 1.1) - F.roll) * Math.min(1, dt * 4);
  F.pos.y += clamp(ty - F.pos.y, -14 * dt, 10 * dt);
  return d;
}
function fireTracer(F, aim) {
  const o = new THREE.Vector3(Math.cos(F.h) * 3, 0, Math.sin(F.h) * 3).add(F.pos);
  const v = aim.clone().sub(o).normalize().multiplyScalar(90);
  const m = new THREE.Mesh(bulletGeo, PMATS.tracer); m.position.copy(o); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()); scene.add(m);
  tracers.push({ m, v, t: 0.35 });
}
function airTargets(side) {
  if (side === 'allied') return [...fighters.filter(f => f.side === 'axis'), ...strikers];
  return [...fighters.filter(f => f.side === 'allied'), ...transports, ...gliders.filter(G => G.st === 'tow' || G.st === 'glide')];
}
// the Warplanes tool: one Allied and one German fighter come in from opposite sides and fight it out
// over the spot you tapped (any map)
const FIGHTER_MAX = LOWQ ? 6 : 12;
const fAlt = () => 30;   // D-Day patrol height
// the roof height at (x, z): fighters climb over tall buildings in their way instead of hitting them
function roofAt(x, z) {
  for (let y = Math.min(MAXH - 1, TOPY + 1); y >= 0; y--) if (cellAt(x, y + 0.5, z) >= 0) return y + 1;
  return 0;
}
function spawnWarplanes(x, z) {
  if (fighters.length >= FIGHTER_MAX) return toast(`Max ${FIGHTER_MAX} warplanes`, 'maxftr', 1);
  const a = rand() * 6.28;
  for (const [side, s] of [['allied', 1], ['axis', -1]]) {
    const g = makeWW2Fighter(side); scene.add(g);
    const F = { g, side, pos: new THREE.Vector3(x + Math.cos(a) * 70 * s, Math.max(40, roofAt(x + Math.cos(a) * 70 * s, z + Math.sin(a) * 70 * s) + 6) + rr(0, 3), z + Math.sin(a) * 70 * s), h: a + (s > 0 ? Math.PI : 0), spd: 26, rad: 2, hp: 6,
      st: 'hunt', life: rr(80, 100), gunT: 0, bomb: 0, pass: 0, tgt: null, roll: 0, runT: 0, home: { x, z }, cruise: 40 };
    F.hit = p => { F.hp -= p; if (F.hp <= 0) downFighter(F); };
    registerAircraft(F); fighters.push(F);
  }
  toast('✈️ Allied and German fighters — dogfight!', 'warplanes', 2);
}
function updateFighters(dt) {
  allyT -= dt; axisT -= dt;
  const nAlly = fighters.filter(f => f.side === 'allied').length, nAxis = fighters.length - nAlly;
  if (MAPT === 'dday' && allyT <= 0 && nAlly < (LOWQ ? 2 : 4)) {
    const z = rr(-40, 40); for (let k = 0; k < (LOWQ ? 1 : 2); k++) spawnFighter('allied', z, k);
    allyT = rr(25, 35); toast('✈️ Allied fighters over the beach!', 'allyftr', 10);
  }
  if (MAPT === 'dday' && axisT <= 0 && nAxis < (LOWQ ? 1 : 2)) {
    const z = rr(-40, 40); for (let k = 0; k < (LOWQ ? 1 : 2); k++) spawnFighter('axis', z, k);
    axisT = rr(40, 60); toast('⚠️ German fighters inbound!', 'axisftr', 10);
  }
  for (let k = fighters.length - 1; k >= 0; k--) {
    const F = fighters[k];
    F.life -= dt; F.gunT -= dt;
    // out of fuel: head home and climb away
    if (F.life <= 0 && F.st !== 'leave') F.st = 'leave';
    if (F.st === 'leave') {
      const hx = F.side === 'allied' ? -400 : 400;
      steerFighter(F, hx, 45, F.pos.z, dt);
      if (Math.abs(F.pos.x) > HALF + 140) { scene.remove(F.g); unregisterAircraft(F); fighters.splice(k, 1); continue; }
    } else {
      // enemy aircraft come first: dogfight
      const air = airTargets(F.side);
      if (F.tgt && !air.includes(F.tgt)) F.tgt = null;
      if (!F.tgt && air.length) { let bd = 140; for (const a of air) { const d = a.pos.distanceTo(F.pos); if (d < bd) { bd = d; F.tgt = a; } } }
      if (F.tgt) {
        const T = F.tgt, d = T.pos.distanceTo(F.pos);
        // pilots differ, so circling pairs don't chase each other's tails forever
        const off = steerFighter(F, T.pos.x, T.pos.y, T.pos.z, dt, F.skill || (F.skill = rr(1.6, 2.5)));
        if (Math.abs(off) < 0.4 && d < 45 && F.gunT <= 0) {
          F.gunT = 0.09; fireTracer(F, T.pos.clone().add(new THREE.Vector3(rr(-1, 1), rr(-0.5, 0.5), rr(-1, 1))));
          if (rand() < 0.3) T.hit(1);
          if (rand() < 0.05) tick();
        }
      } else {
        // ground attack: Allied fighters go for the bunkers, German ones for the troops on the beach
        let gx, gy, gz;
        if (F.side === 'allied') {
          const live = [...liveBunkers(), ...liveFlak(), ...liveGuns(), ...liveMortars()];
          if (live.length) { if (!F.gnd || !live.includes(F.gnd)) F.gnd = pickOne(live); gx = F.gnd.cx; gy = F.gnd.base + 2; gz = F.gnd.cz; }
        } else if (soldiers.length) {
          if (F.gnd === undefined || !isWalker(pSt[F.gnd]) || !soldiers.includes(F.gnd)) F.gnd = pickOne(soldiers);
          gx = pX[F.gnd]; gy = pY[F.gnd] + 0.5; gz = pZ[F.gnd];
        }
        if (gx === undefined) { const H = F.home || { x: 0, z: 0 }, R = F.home ? 30 : 40; steerFighter(F, H.x + Math.cos(time * 0.3 + k) * R, F.cruise || fAlt(), H.z + Math.sin(time * 0.3 + k) * R, dt); }
        else {
          const hd = Math.hypot(gx - F.pos.x, gz - F.pos.z);
          if (F.st === 'pull') {   // climb out and come round for another pass
            F.runT -= dt; steerFighter(F, F.pos.x + Math.cos(F.h) * 50, F.cruise || fAlt(), F.pos.z + Math.sin(F.h) * 50, dt);
            if (F.runT <= 0) F.st = 'hunt';
          } else {
            const off = steerFighter(F, gx, hd > 45 ? 26 : Math.max(gy + 6, groundAt(F.pos.x, F.pos.z) + 7), gz, dt, 1.3);
            if (Math.abs(off) < 0.25 && hd < 38 && hd > 6 && F.gunT <= 0) {
              F.gunT = 0.08;
              const o = new THREE.Vector3(Math.cos(F.h) * 3, 0, Math.sin(F.h) * 3).add(F.pos);
              const v = new THREE.Vector3(gx + rr(-1.2, 1.2) - o.x, gy - o.y, gz + rr(-1.2, 1.2) - o.z).normalize().multiplyScalar(90);
              addProjectile('bullet', new THREE.Mesh(bulletGeo, PMATS.tracer), o.x, o.y, o.z, v.x, v.y, v.z, 0, F);
            }
            if (hd < 9 || Math.abs(off) > 2.2 && hd < 20) {
              if (F.bomb > 0 && hd < 9) { F.bomb--; addProjectile('bomb', bombMesh(0.6), F.pos.x, F.pos.y - 0.8, F.pos.z, Math.cos(F.h) * 10, -2, Math.sin(F.h) * 10, 20, F); }
              F.st = 'pull'; F.runT = rr(3, 4.5); F.pass++;
              if (F.side === 'allied' && F.pass === 1) toast('✈️ Fighters strafing the bunkers!', 'strafe', 12);
            }
          }
        }
      }
    }
    F.pos.x += Math.cos(F.h) * F.spd * dt; F.pos.z += Math.sin(F.h) * F.spd * dt;
    // climb over buildings ahead (and the one below), and don't fly into the ground
    const c = Math.cos(F.h), s = Math.sin(F.h);
    let want = roofAt(F.pos.x, F.pos.z) + 3;
    for (const d of [6, 12, 18]) want = Math.max(want, roofAt(F.pos.x + c * d, F.pos.z + s * d) + 4);
    if (F.pos.y < want) F.pos.y += Math.min(want - F.pos.y, 50 * dt);
    const floor = Math.max(groundAt(F.pos.x, F.pos.z) + 4, roofAt(F.pos.x, F.pos.z) + 2);
    if (F.pos.y < floor) F.pos.y = floor;
    if (cellAt(F.pos.x, F.pos.y, F.pos.z) >= 0) { explode(F.pos.x, F.pos.y, F.pos.z, 2.5, 8, { fire: true }); downFighter(F); continue; }
    F.g.position.copy(F.pos); F.g.rotation.set(0, Math.PI / 2 - F.h, F.roll);
  }
  for (let k = tracers.length - 1; k >= 0; k--) {
    const T = tracers[k]; T.t -= dt; T.m.position.addScaledVector(T.v, dt);
    if (T.t <= 0) { scene.remove(T.m); tracers.splice(k, 1); }
  }
}
// Anti-aircraft: German flak guns in sandbagged pits behind the bunkers fire on the Allied planes,
// and the warships offshore put up flak against the German fighters.
const flakGuns = [];
function liveFlak() { return flakGuns.filter(G => !G.dead).map(G => G.b); }
function initFlak() {
  const steel = lam(0x4a4f3a), dk = lam(0x2a2c24);
  for (const b of FLAKS) {
    const g = new THREE.Group(); g.position.set(b.cx, b.base + 1, b.cz);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.12), steel); plate.position.set(0, 0.7, 0.55);
    const yaw = new THREE.Group(); g.add(yaw); yaw.add(plate);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.5, 8), dk); ped.position.y = 0.25; yaw.add(ped);
    const pitch = new THREE.Group(); pitch.position.y = 0.7; yaw.add(pitch);
    for (const x of [-0.22, 0.22]) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 6), dk); br.rotation.x = Math.PI / 2; br.position.set(x, 0, 1.1); pitch.add(br); }
    scene.add(shadowAll(g));
    flakGuns.push({ b, g, yaw, pitch, t: rr(0.5, 2), dead: false, aimY: rand() * 6.28, aimP: 0.6 });
  }
}
function flakTargets() { return [...transports, ...gliders.filter(G => G.st === 'tow' || G.st === 'glide'), ...fighters.filter(f => f.side === 'allied')]; }
function updateFlakGuns(dt) {
  const air = flakTargets();
  for (const G of flakGuns) {
    if (G.dead) continue;
    if (G.b.alive < G.b.total * 0.5) {   // the pit has been blown apart: the gun goes with it
      G.dead = true; scene.remove(G.g);
      explode(G.b.cx, G.b.base + 1.2, G.b.cz, 2, 6, { fire: true, noCrater: true });
      toast('💥 Flak gun knocked out!', 'flakdead', 2);
      continue;
    }
    // track the nearest Allied plane in range
    let T = null, bd = 85;
    for (const a of air) { const d = Math.hypot(a.pos.x - G.b.cx, a.pos.z - G.b.cz); if (d < bd && a.pos.y > G.b.base + 8) { bd = d; T = a; } }
    if (!T) { G.aimY += dt * 0.2; }
    else {
      G.aimY += angDiff(Math.atan2(T.pos.x - G.b.cx, T.pos.z - G.b.cz), G.aimY) * Math.min(1, dt * 3);
      G.aimP += (Math.atan2(T.pos.y - G.b.base - 1.7, bd) - G.aimP) * Math.min(1, dt * 3);
    }
    G.yaw.rotation.y = G.aimY; G.pitch.rotation.x = -G.aimP;
    G.t -= dt;
    if (!T || G.t > 0) continue;
    G.t = rr(1.3, 2.1);
    // muzzle flash, then the shell bursts near the target a moment later
    const mx = G.b.cx + Math.sin(G.aimY) * Math.cos(G.aimP) * 2.4, my = G.b.base + 1.7 + Math.sin(G.aimP) * 2.4, mz = G.b.cz + Math.cos(G.aimY) * Math.cos(G.aimP) * 2.4;
    fire(mx, my, mz, 0, 1, 0, 0.15, 0.4, 0.8); smoke(mx, my, mz, 0, 1, 0, 0.8, 0.4, 1.2, 0x888888, 0xbbbbbb, 0.4);
    if (rand() < 0.3) tick();
    const d3 = T.pos.distanceTo(new THREE.Vector3(G.b.cx, G.b.base, G.b.cz));
    after(d3 / 140, () => {
      if (!flakTargets().includes(T)) return;
      smoke(T.pos.x + rr(-5, 5), T.pos.y + rr(-2, 4), T.pos.z + rr(-5, 5), 0, 0.3, 0, rr(1.3, 2), 0.6, 2, 0x1a1a1a, 0x3a3a3a, 0.4);
      const glider = gliders.includes(T);
      if (rand() < (glider ? 0.035 : 0.08)) { T.hit(glider ? 1 : 5); if (!flakTargets().includes(T)) toast('🎯 Flak brings down an Allied plane!', 'flakkill', 3); }
    });
  }
  // the warships offshore fire flak at German fighters that come near the fleet
  for (const b of ships) {
    if (b.sunk || b.sinkQueued) continue;
    b.aaT = (b.aaT || rr(0, 1)) - dt;
    if (b.aaT > 0) continue;
    b.aaT = rr(0.9, 1.5);
    let F = null, bd = 50;
    for (const f of fighters) if (f.side === 'axis') { const d = Math.hypot(f.pos.x - b.cx, f.pos.z - b.cz); if (d < bd) { bd = d; F = f; } }
    if (!F) continue;
    for (let i = 0; i < 2; i++) smoke(F.pos.x + rr(-4, 4), F.pos.y + rr(-2, 3), F.pos.z + rr(-4, 4), 0, 0.3, 0, rr(1, 1.6), 0.5, 1.6, 0x1c1c1c, 0x444444, 0.4);
    if (rand() < 0.06) F.hit(3);
  }
}
// Artillery: German field guns dug in well behind the beach lob shells onto the landing craft,
// the tanks and the troops; once a battery gives itself away the warships shell it back.
const batteries = [];
function liveGuns() { return batteries.filter(G => !G.dead).map(G => G.b); }
function initArtillery() {
  const steel = lam(0x55583f), dk = lam(0x2a2c24), wood = lam(0x4a3c2a);
  for (const b of GUNS) {
    const g = new THREE.Group(); g.position.set(b.cx, b.base + 1, b.cz);
    const yaw = new THREE.Group(); g.add(yaw);
    for (const x of [-0.75, 0.75]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.22, 12), wood); w.rotation.z = Math.PI / 2; w.position.set(x, 0.55, 0); yaw.add(w); }
    const axle = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.18), dk); axle.position.y = 0.55; yaw.add(axle);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1, 0.1), steel); shield.position.set(0, 1, 0.35); yaw.add(shield);
    for (const x of [-0.3, 0.3]) { const trail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.2), steel); trail.position.set(x, 0.3, -1.1); trail.rotation.x = -0.2; yaw.add(trail); }
    const pitch = new THREE.Group(); pitch.position.y = 0.9; yaw.add(pitch);
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.9), steel); pitch.add(breech);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 3.4, 8), steel); barrel.rotation.x = Math.PI / 2; barrel.position.z = 1.9; pitch.add(barrel);
    scene.add(shadowAll(g));
    // face the sea to begin with
    batteries.push({ b, g, yaw, pitch, barrel, t: rr(6, 14), dead: false, aimY: -Math.PI / 2, revealed: false, recoil: 0 });
  }
}
function artilleryTarget(G) {
  // landing craft on the run in first, then tanks and troops on the sand, else the waterline
  const inbound = craft.filter(C => C.st === 'in' && C.x > coastX(C.z) - 40);
  if (inbound.length && rand() < 0.5) { const C = pickOne(inbound); return { x: C.x, y: WL, z: C.z, vx: 8, vz: 0, craft: true }; }
  const bt = tanks.filter(t => t.beach && !t.ride && !t.dead);
  if (bt.length && rand() < 0.4) { const t = pickOne(bt); return { x: t.x, y: t.y, z: t.z, vx: 0, vz: 0 }; }
  const beach = soldiers.filter(i => pX[i] < coastX(pZ[i]) + 14);
  if (beach.length) { const i = pickOne(beach); return { x: pX[i], y: pY[i], z: pZ[i], vx: 0, vz: 0 }; }
  if (inbound.length) { const C = pickOne(inbound); return { x: C.x, y: WL, z: C.z, vx: 8, vz: 0, craft: true }; }
  const z = G.b.cz + rr(-20, 20), x = coastX(z) + rr(-3, 6);
  return { x, y: groundAt(x, z), z, vx: 0, vz: 0 };
}
function sinkCraft(C) {
  if (C.st === 'sink') return;
  C.st = 'sink'; C.t = 0;
  if (C.tank && C.tank.ride) destroyTank(C.tank);
  explode(C.x, WL + 0.5, C.z, 2.5, 8, { noCrater: true });
  splash(C.x, WL, C.z, 14, 1.4);
  toast('💥 A landing craft has been hit!', 'crafthit', 3);
}
function updateArtillery(dt) {
  for (const G of batteries) {
    if (G.dead) continue;
    if (G.b.alive < G.b.total * 0.5) {
      G.dead = true; scene.remove(G.g);
      explode(G.b.cx, G.b.base + 1.2, G.b.cz, 2.5, 8, { fire: true, noCrater: true });
      toast('💥 German artillery knocked out!', 'gundead', 2);
      continue;
    }
    G.recoil = Math.max(0, G.recoil - dt * 2); G.barrel.position.z = 1.9 - G.recoil * 0.7;
    G.t -= dt;
    if (G.tgt) {   // lay the gun before firing
      G.aimY += angDiff(Math.atan2(G.tgt.x - G.b.cx, G.tgt.z - G.b.cz), G.aimY) * Math.min(1, dt * 2);
      G.pitch.rotation.x = -0.55;
    }
    G.yaw.rotation.y = G.aimY;
    if (G.t > 1.2 || G.tgt) { if (G.t > 0) continue; }
    if (!G.tgt) { G.tgt = artilleryTarget(G); continue; }
    // fire: a high lobbing shot, leading a moving landing craft
    const T = G.tgt; G.tgt = null; G.t = rr(7, 11); G.recoil = 1; G.revealed = true;
    const sx = G.b.cx + Math.sin(G.aimY) * 3, sy = G.b.base + 3, sz = G.b.cz + Math.cos(G.aimY) * 3, gv = 20;
    const fl = 2.2 + Math.hypot(T.x - sx, T.z - sz) / 40;
    const tx = T.x + T.vx * fl + rr(-3, 3), tz = T.z + T.vz * fl + rr(-3, 3);
    const p = addProjectile('nshell', new THREE.Mesh(shellGeo, PMATS.dark), sx, sy, sz, (tx - sx) / fl, (T.y - sy) / fl + 0.5 * gv * fl, (tz - sz) / fl, gv);
    p.power = 8;
    for (let i = 0; i < 8; i++) fire(sx, sy, sz, rr(-2, 2), rr(1, 3), rr(-2, 2), 0.2, 0.6, 1.1);
    smoke(sx, sy, sz, 0, 1.5, 0, 2, 0.8, 2.4, 0x888888, 0xcccccc, 0.5);
    boom(0.3);
    toast('💥 German artillery is shelling the beach!', 'artillery', 12);
    // a direct hit on a landing craft sinks it
    after(fl, () => { for (const C of craft) if (C.st !== 'sink' && C.st !== 'out' && Math.hypot(C.x - tx, C.z - tz) < 3.5) sinkCraft(C); });
  }
}
// Mortars: German mortar crews in little sandbag pits in the dunes drop bombs on the
// beach; Allied mortar teams set up on the sand and lob them back at the German positions.
const gMortars = [], aMortars = [];
let teamT = 12;
function makeMortar(crew) {
  const g = new THREE.Group(), steel = lam(0x3c3f36), cm = lam(crew), skin = lam(0xd9b38c);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), steel); plate.position.y = 0.04; g.add(plate);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.3, 8), steel); tube.position.set(0, 0.55, 0.2); tube.rotation.x = 0.75; g.add(tube);
  for (const x of [-0.25, 0.25]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), steel); leg.position.set(x, 0.33, 0.55); leg.rotation.x = -0.3; g.add(leg); }
  // the crew: one kneeling at the tube, one passing up bombs
  for (const [x, z, h] of [[0.5, -0.3, 0.6], [-0.55, -0.6, 0.9]]) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.24), cm); body.position.set(x, h / 2, z); g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), skin); head.position.set(x, h + 0.12, z); g.add(head);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), cm); helm.position.set(x, h + 0.16, z); g.add(helm);
  }
  return shadowAll(g);
}
function liveMortars() { return gMortars.filter(M => !M.dead).map(M => M.b); }
function initMortars() {
  for (const b of MORTARS) {
    const g = makeMortar(0x5d6152); g.position.set(b.cx, groundAt(b.cx, b.cz), b.cz); g.rotation.y = -Math.PI / 2; scene.add(g);
    gMortars.push({ b, g, t: rr(3, 8), dead: false });
  }
}
// lob a mortar bomb from (sx,sy,sz) to land near (tx,ty,tz); returns the flight time
function lobMortar(sx, sy, sz, tx, ty, tz, spread, src) {
  const gv = 20, fl = 2.4 + Math.hypot(tx - sx, tz - sz) / 45;
  tx += rr(-spread, spread); tz += rr(-spread, spread);
  addProjectile('shell', new THREE.Mesh(shellGeo, PMATS.dark), sx, sy, sz, (tx - sx) / fl, (ty - sy) / fl + 0.5 * gv * fl, (tz - sz) / fl, gv, src);
  smoke(sx, sy, sz, 0, 1.2, 0, 1, 0.4, 1.3, 0x8a8a8a, 0xbbbbbb, 0.5);
  tick(0.12, 220);
  return { fl, tx, tz };
}
function killTeam(T) {
  const k = aMortars.indexOf(T); if (k < 0) return;
  aMortars.splice(k, 1); scene.remove(T.g);
  for (let i = 0; i < 8; i++) spawnDebris(T.x, T.y + 0.5, T.z, rr(-4, 4), rr(3, 7), rr(-4, 4), i % 2 ? 0x4b5320 : 0x3c3f36, rr(0.2, 0.5));
  toast('💥 A mortar team was hit!', 'teamdead', 3);
}
function updateMortars(dt) {
  // German mortar pits: troops on the sand, or an Allied mortar team if one has set up in range
  for (const M of gMortars) {
    if (M.dead) continue;
    if (M.b.alive < M.b.total * 0.5) { M.dead = true; scene.remove(M.g); toast('💥 German mortar knocked out!', 'mortardead', 2); continue; }
    M.t -= dt;
    if (M.t > 0) continue;
    M.t = rr(3.5, 6);
    let tx, ty, tz;
    const teams = aMortars.filter(T => { const d = Math.hypot(T.x - M.b.cx, T.z - M.b.cz); return d > 8 && d < 55; });
    if (teams.length && rand() < 0.35) { const T = pickOne(teams); tx = T.x; ty = T.y; tz = T.z; }
    else {
      const near = soldiers.filter(i => { const d = Math.hypot(pX[i] - M.b.cx, pZ[i] - M.b.cz); return d > 8 && d < 45; });   // mortars can't hit anything too close
      if (!near.length) continue;
      const i = pickOne(near); tx = pX[i]; ty = pY[i]; tz = pZ[i];
    }
    M.g.rotation.y = Math.atan2(tx - M.b.cx, tz - M.b.cz);
    const L = lobMortar(M.b.cx, M.g.position.y + 1.2, M.b.cz, tx, ty, tz, 2.5, M.b);
    toast('💥 German mortars are hitting the beach!', 'gmortar', 15);
    after(L.fl, () => { for (const T of [...aMortars]) if (Math.hypot(T.x - L.tx, T.z - L.tz) < 2.5) killTeam(T); });
  }
  // Allied mortar teams dig in on the sand once troops are ashore
  const targets = () => [...liveMortars(), ...liveBunkers(), ...liveFlak()];
  teamT -= dt;
  if (teamT <= 0 && aMortars.length < (LOWQ ? 2 : 3) && targets().length) {
    teamT = 3;   // nobody suitable yet: look again shortly
    const ashore = soldiers.filter(i => pX[i] > coastX(pZ[i]) + 1 && pX[i] < coastX(pZ[i]) + 12);
    if (ashore.length) {
      const i = pickOne(ashore), x = pX[i], z = pZ[i], y = groundAt(x, z);
      if (cellAt(x, y + 0.5, z) < 0) {
        teamT = rr(15, 25);
        const g = makeMortar(0x4b5320); g.position.set(x, y, z); scene.add(g);
        aMortars.push({ g, x, y, z, t: rr(2, 4), idle: 0 });
        toast('🪖 A mortar team is setting up on the beach!', 'amortar', 8);
      }
    }
  }
  for (const T of [...aMortars]) {
    T.t -= dt;
    let best = null, bd = 60;
    for (const b of targets()) { const d = Math.hypot(b.cx - T.x, b.cz - T.z); if (d < bd && d > 8) { bd = d; best = b; } }
    if (!best) { T.idle += dt; if (T.idle > 20) { scene.remove(T.g); aMortars.splice(aMortars.indexOf(T), 1); } continue; }
    T.idle = 0;
    T.g.rotation.y += angDiff(Math.atan2(best.cx - T.x, best.cz - T.z), T.g.rotation.y) * Math.min(1, dt * 3);
    if (T.t > 0) continue;
    T.t = rr(4, 6.5);
    lobMortar(T.x, T.y + 1, T.z, best.cx, best.base + 1, best.cz, 2, null);
  }
}
// Minefields: patches of buried mines on the sand, marked by skull-and-crossbones signs. Anyone who
// walks onto one, or a tank that drives over one, sets it off; shellfire nearby sets them off too,
// so the bombardment slowly clears the beach.
const mines = [];
let mineMesh = null, mineToast = false;
function makeMineSign() {
  const g = new THREE.Group(), wood = lam(0x5a4632);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), wood); post.position.y = 0.65; g.add(post);
  const tri = new THREE.Shape(); tri.moveTo(-0.45, 0); tri.lineTo(0.45, 0); tri.lineTo(0, -0.6); tri.lineTo(-0.45, 0);
  const board = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshLambertMaterial({ color: 0x1c1c1c, side: THREE.DoubleSide }));
  board.position.set(0, 1.45, 0.06); g.add(board);
  const skull = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), new THREE.MeshBasicMaterial({ color: 0xeeeeee, side: THREE.DoubleSide }));
  skull.position.set(0, 1.27, 0.07); g.add(skull);
  for (const s of [-1, 1]) { const bone = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.04), skull.material); bone.position.set(0, 1.12, 0.07); bone.rotation.z = s * 0.6; g.add(bone); }
  return shadowAll(g);
}
function initMines() {
  const nF = { farm: 3, village: 4, town: 5, mega: 7 }[SIZE], per = LOWQ ? 10 : 16, spots = [];
  for (let f = 0, tries = 0; f < nF && tries < 200; tries++) {
    const z0 = rr(-58, 58), len = rr(8, 14);
    if (spots.some(s => Math.abs(s.z0 - z0) < (s.len + len) / 2 + 3)) continue;
    const field = { z0, len, mines: [] };
    for (let n = 0, t2 = 0; n < per && t2 < per * 6; t2++) {
      const z = z0 + rr(-len / 2, len / 2), x = coastX(z) + rr(0.5, 6.5), gy = groundAt(x, z);
      if (waterSurf(x, z) > gy - 0.05 || cellAt(x, gy + 0.5, z) >= 0 || field.mines.some(m => Math.hypot(m.x - x, m.z - z) < 1.6)) continue;
      field.mines.push({ x, y: gy, z, live: true }); n++;
    }
    if (field.mines.length < per / 2) continue;
    spots.push(field); f++;
    // warning signs at each end of the field, facing the sea
    for (const e of [-1, 1]) {
      const z = z0 + e * (len / 2 + 0.8), x = coastX(z) + 7.5, gy = groundAt(x, z);
      if (cellAt(x, gy + 0.5, z) >= 0) continue;
      const s = makeMineSign(); s.position.set(x, gy, z); s.rotation.y = -Math.PI / 2 + rr(-0.25, 0.25); s.rotation.z = rr(-0.08, 0.08); scene.add(s);
    }
    mines.push(...field.mines);
  }
  // the mines themselves: low dark discs, half buried in the sand
  mineMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 8), lam(0x3d3a30), mines.length);
  const m4 = new THREE.Matrix4();
  mines.forEach((m, k) => { m.k = k; mineMesh.setMatrixAt(k, m4.makeTranslation(m.x, m.y + 0.02, m.z)); });
  scene.add(mineMesh);
}
function detonateMine(m) {
  if (!m.live) return;
  m.live = false;
  mineMesh.setMatrixAt(m.k, new THREE.Matrix4().makeScale(0, 0, 0)); mineMesh.instanceMatrix.needsUpdate = true;
  explode(m.x, m.y + 0.3, m.z, 1.8, 7);
  smoke(m.x, m.y + 0.5, m.z, 0, 3, 0, 1.6, 0.8, 2.4, 0x5a4a32, 0x9a8a6a, 0.4);
  if (!mineToast) { mineToast = true; toast('💥 Mines! The beach is mined!', 'mines', 5); }
}
// a blast nearby sets off any mines it catches, a moment later
function mineBlast(x, z, r) {
  for (const m of mines) if (m.live && !m.cooking && Math.abs(m.x - x) < r + 1 && Math.abs(m.z - z) < r + 1 && Math.hypot(m.x - x, m.z - z) < r + 1) {
    m.cooking = true; after(rr(0.08, 0.35), () => detonateMine(m));
  }
}
function updateMines() {
  // only the landing troops and tanks set them off (townsfolk strolling the sand would clear them before the landings)
  const S = new Set(soldiers);
  for (const m of mines) {
    if (!m.live || m.cooking) continue;
    const i = personNear(m.x, m.z, 0.55);
    if (i >= 0 && S.has(i) && isWalker(pSt[i]) && Math.abs(pY[i] - m.y) < 1) { detonateMine(m); continue; }
    for (const t of tanks) if (!t.dead && !t.ride && Math.abs(t.x - m.x) < 1.4 && Math.abs(t.z - m.z) < 1.4) { detonateMine(m); t.hp -= 30; if (t.hp <= 0) destroyTank(t); break; }
  }
}
function soldierUp(i) {
  if (i < 0) return;
  personMesh.setColorAt(i, tmpC.setHex(pickOne(OLIVE))); personColorDirty = true;
  soldiers.push(i);
}
function updateDDay(dt) {
  // waves of landing craft
  craftT -= dt;
  if (craftT <= 0 && craft.length < (LOWQ ? 3 : 5)) {
    craftN++;
    const beachTanks = tanks.filter(t => t.beach).length;
    spawnCraft(craftN % 3 === 2 && beachTanks < (LOWQ ? 2 : 4));
    craftT = rr(4, 7);
  }
  for (let k = craft.length - 1; k >= 0; k--) {
    const C = craft[k], ws = waterSurf(C.x, C.z);
    C.t += dt;
    if (C.st === 'sink') {   // hit by a shell: settle by the stern and go under
      C.g.position.y -= dt * 0.6; C.g.rotation.z = Math.min(0.35, C.t * 0.15);
      if (rand() < dt * 6) smoke(C.x + rr(-1, 1), WL + 0.5, C.z + rr(-1, 1), 0, 1.5, 0, 1.6, 0.6, 1.8, 0x2a2a2a, 0x666666, 0.6);
      if (C.t > 5) { scene.remove(C.g); craft.splice(k, 1); }
      continue;
    }
    if (C.st === 'in') {
      C.x += 8 * dt;
      if (ws - terrainH(C.x + (C.tank ? 4.5 : 3.5), C.z) < 0.5) { C.st = 'land'; C.t = 0; }
      for (const B of BUNKERS) if (B.alive > B.total * 0.4 && rand() < dt * 0.15 && Math.abs(B.cz - C.z) < 30) splash(C.x + rr(-4, 4), WL, C.z + rr(-4, 4), 8, 0.7);   // near misses
    } else if (C.st === 'land') {
      C.g.userData.ramp.rotation.x = Math.min(1.45, C.t * 2.2);
      if (C.t > 0.7 && C.n > 0 && rand() < dt * 6) {
        const i = spawnPerson(C.x + 3.6 + rr(0, 1), C.z + rr(-1.2, 1.2), 1, Math.PI / 2 + rr(-0.5, 0.5));
        soldierUp(i); C.n--;
        if (!ddayToast) { ddayToast = true; toast('🪖 The landing craft are hitting the beach!', 'dday', 3); }
      }
      if (C.n <= 0 && C.t > 3) { C.st = 'out'; C.t = 0; }
    } else {
      C.g.userData.ramp.rotation.x = Math.max(0, 1.45 - C.t * 2);
      C.x -= 5 * dt;
      if (C.t > 12) { scene.remove(C.g); craft.splice(k, 1); continue; }
    }
    C.g.position.set(C.x, ws - 0.15 + Math.sin(time * 2 + k) * 0.06, C.z);
    C.g.rotation.y = Math.PI / 2;
    if (C.st !== 'land' && rand() < dt * 6) spawnFx(smokePool, C.x - 3.5, ws + 0.05, C.z + rr(-1, 1), rr(-0.5, 0.5), rr(0.2, 0.6), rr(-0.5, 0.5), rr(0.8, 1.4), 0.4, 1, 0xffffff, 0xd8eef8, 0.7, 0);
  }
  updateParatroopers(dt);
  updateFighters(dt);
  updateFlakGuns(dt);
  updateArtillery(dt);
  updateMortars(dt);
  updateMines();
  // soldiers push inland; walkers that strayed back toward the sea turn around
  for (let k = soldiers.length - 1; k >= 0; k--) {
    const i = soldiers[k];
    if (!isWalker(pSt[i])) { soldiers.splice(k, 1); continue; }
    if (pX[i] < coastX(pZ[i]) + 3 && Math.sin(pDir[i]) < 0.3) pDir[i] = Math.PI / 2 + rr(-0.6, 0.6);
  }
  // bunkers: machine-gun bursts at the troops on the beach
  for (const B of BUNKERS) {
    if (B.alive < B.total * 0.4) continue;
    // the bunker's anti-tank gun takes a shot at the nearest tank on the beach now and then
    B.atT = (B.atT === undefined ? rr(2, 5) : B.atT) - dt;
    if (B.atT <= 0) {
      const T = tanks.find(t => t.beach && !t.ride && !t.dead && t.x < B.cx && Math.hypot(t.x - B.cx, t.z - B.cz) < 32);
      if (T) {
        B.atT = rr(8, 13);
        const sx = B.cx - 3.8, sy = B.base + 1.5, sz = B.cz, tx = T.x + rr(-1.6, 1.6), tz = T.z + rr(-1.6, 1.6);
        const d = Math.hypot(tx - sx, tz - sz), v = new THREE.Vector3(tx - sx, T.y + 0.8 - sy, tz - sz).normalize().multiplyScalar(60);
        v.y += 1.5 * d / 60;
        addProjectile('shell', new THREE.Mesh(shellGeo, PMATS.brass), sx, sy, sz, v.x, v.y, v.z, 3, B);
        smoke(sx, sy, sz, -1, 0.5, 0, 1.2, 0.6, 1.5, 0x888888, 0xcccccc, 0.5);
      }
    }
    B.mgT = (B.mgT || rr(0, 2)) - dt;
    if (B.mgT > 0) continue;
    B.mgT = rr(1.2, 2.2);
    let best = -1, bd = 34;
    for (const i of soldiers) { const d = Math.hypot(pX[i] - B.cx, pZ[i] - B.cz); if (d < bd && pX[i] < B.cx) { bd = d; best = i; } }
    if (best < 0) continue;
    const sx = B.cx - 2.8, sy = B.base + 1.5, sz = B.cz;
    for (let n = 0; n < 3; n++) {
      const v = new THREE.Vector3(pX[best] - sx + rr(-0.8, 0.8), pY[best] + 0.6 - sy, pZ[best] - sz + rr(-0.8, 0.8)).normalize().multiplyScalar(60);
      after(n * 0.12, () => addProjectile('bullet', new THREE.Mesh(bulletGeo, PMATS.tracer), sx, sy, sz, v.x, v.y, v.z, 0));
    }
  }
  // the battleships offshore shell the bunker line
  for (const b of ships) {
    if (b.sunk || b.sinkQueued) continue;
    b.bombardT = (b.bombardT === undefined ? rr(3, 8) : b.bombardT) - dt;
    if (b.bombardT > 0) continue;
    b.bombardT = rr(7, 12);
    // counter-battery fire on any artillery that has given its position away, else the bunker line
    const guns = batteries.filter(G => !G.dead && G.revealed);
    const live = BUNKERS.filter(B => B.alive > B.total * 0.25);
    if (guns.length && (rand() < 0.3 || !live.length)) {
      const G = pickOne(guns);
      shipSalvo(b, G.b.cx, G.b.base + 1, G.b.cz, 4, 0, 0, 16);
      toast('🎯 The fleet is firing on the German guns!', 'counterbat', 12);
      continue;
    }
    if (!live.length) continue;
    const B = pickOne(live);
    shipSalvo(b, B.cx + 1, B.base + 1.5, B.cz, 3, 0, 0, 16);
    toast('💥 Naval bombardment!', 'bombard', 10);
  }
}

// ---------------------------------------------------------------------------
//  The Blitz
// ---------------------------------------------------------------------------
const raiders = [], balloons = [], searchlights = [];
let raidT = 6, raidN = 0;
function makeBalloon() {
  const g = new THREE.Group(), skin = lam(0xb9bcc0);
  const env = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skin); env.scale.set(1.3, 1.3, 2.8); g.add(env);
  for (const [rx, rz] of [[0, 0], [0, Math.PI / 2], [0, -Math.PI / 2]]) {
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), skin); fin.scale.set(0.15, 0.9, 0.9);
    fin.position.set(Math.sin(rz) * 0.9, Math.cos(rz) * 0.9 * (rz === 0 ? 1 : 0), -2.6); fin.rotation.z = rz; g.add(fin);
  }
  return shadowAll(g);
}
function initBlitz() {
  setTimeMode('night');
  // barrage balloons tethered over the city
  const nB = LOWQ ? 5 : 8;
  for (let n = 0; n < nB; n++) {
    const x = rr(-55, 55), z = rr(-55, 55), gy = groundAt(x, z), alt = Math.max(TOPY + 10, 42) + rr(0, 10);
    const g = makeBalloon(); g.position.set(x, alt, z); g.rotation.y = rr(0, 6.28); scene.add(g);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, gy, z), new THREE.Vector3(x, alt - 1.2, z)]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x333333 })); scene.add(line);
    const B = { g, line, pos: g.position, rad: 3, x, z, alt, ph: rand() * 6 };
    B.hit = () => { if (!balloons.includes(B)) return; balloons.splice(balloons.indexOf(B), 1); unregisterAircraft(B); scene.remove(line); addFaller(g, B.pos.clone(), new THREE.Vector3(rr(-2, 2), -1, rr(-2, 2)), 1.5, 1, null); toast('🎈 Barrage balloon down!', 'balloon', 2); };
    registerAircraft(B); balloons.push(B);
  }
  // searchlights sweeping the sky
  const mat = new THREE.MeshBasicMaterial({ color: 0xfff4c8, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const beam = new THREE.CylinderGeometry(0.5, 7, 110, 14, 1, true).translate(0, 55, 0);
  for (let n = 0; n < (LOWQ ? 3 : 6); n++) {
    const a = n / 6 * 6.28 + rr(-0.3, 0.3), R = rr(30, 60), x = Math.cos(a) * R, z = Math.sin(a) * R;
    const m = new THREE.Mesh(beam, mat); m.position.set(x, groundAt(x, z) + 0.5, z); scene.add(m);
    searchlights.push({ m, yaw: rand() * 6.28, tilt: rr(0.25, 0.55), ph: rand() * 6, x, z });
  }
}
function startRaid() {
  raidN++;
  const n = LOWQ ? 2 : 3, a = rand() * 6.28, dx = -Math.cos(a), dz = -Math.sin(a), alt = Math.max(TOPY + 12, 52);
  for (let k = 0; k < n; k++) {
    const side = (k - (n - 1) / 2) * 14, back = Math.abs(k - (n - 1) / 2) * 10;
    const pos = new THREE.Vector3(Math.cos(a) * (170 + back) - dz * side, alt + rr(-2, 2), Math.sin(a) * (170 + back) + dx * side);
    const g = makeBomber(); g.scale.setScalar(0.8); scene.add(g);
    const R = { g, pos, vel: new THREE.Vector3(dx * 20, 0, dz * 20), rad: 6, hp: 26, bombs: 10, bombT: 0 };
    R.hit = p => { R.hp -= p; if (R.hp <= 0 && raiders.includes(R)) { raiders.splice(raiders.indexOf(R), 1); unregisterAircraft(R); addFaller(g, R.pos.clone(), R.vel.clone().setY(-3), 4, 6, null); toast('🔥 Bomber shot down!', 'raiderdown', 2); } };
    registerAircraft(R); raiders.push(R);
  }
  toast('🚨 AIR RAID! Bombers over London!', 'raid', 5);
}
// bomber formations: Blitz raids (bomb anywhere over the city) and the Carpet Bombing tool (bomb a strip
// through the spot you tapped, released early so the bombs fall onto it)
function updateRaiders(dt) {
  for (let k = raiders.length - 1; k >= 0; k--) {
    const R = raiders[k];
    R.pos.addScaledVector(R.vel, dt);
    R.g.position.copy(R.pos); R.g.rotation.set(0, Math.atan2(R.vel.x, R.vel.z), 0);
    let over;
    if (R.zone) { const sp = R.vel.length(), along = ((R.pos.x - R.zone.x) * R.vel.x + (R.pos.z - R.zone.z) * R.vel.z) / sp + R.lead; over = Math.abs(along) < 34; }
    else over = Math.abs(R.pos.x) < 70 && Math.abs(R.pos.z) < 70;
    R.bombT -= dt;
    if (over && R.bombs > 0 && R.bombT <= 0) {
      R.bombT = R.zone ? rr(0.3, 0.45) : rr(0.45, 0.8); R.bombs--;
      addProjectile('bomb', bombMesh(0.8), R.pos.x, R.pos.y - 1.5, R.pos.z, R.vel.x * 0.5, -1, R.vel.z * 0.5, 20, R);
    }
    // flak bursting around the formation over London
    if (MAPT === 'blitz' && over && rand() < dt * 2.5) {
      smoke(R.pos.x + rr(-8, 8), R.pos.y + rr(-3, 5), R.pos.z + rr(-8, 8), 0, 0.3, 0, rr(1.2, 2), 0.6, 2, 0x1a1a1a, 0x3a3a3a, 0.4);
      if (rand() < 0.06) R.hit(9);
    }
    const far = R.zone ? Math.hypot(R.pos.x - R.zone.x, R.pos.z - R.zone.z) : R.pos.length();
    if (far > 260) { scene.remove(R.g); unregisterAircraft(R); raiders.splice(k, 1); }
  }
}
function updateBlitz(dt) {
  raidT -= dt;
  if (raidT <= 0 && raiders.length < (LOWQ ? 4 : 6)) { startRaid(); raidT = rr(28, 40); }
  updateRaiders(dt);
  for (const B of balloons) { B.pos.y = B.alt + Math.sin(time * 0.6 + B.ph) * 0.6; B.g.rotation.y += dt * 0.05; }
  // searchlights wander, and lock onto bombers that come near
  for (const L of searchlights) {
    let yaw = L.yaw + Math.sin(time * 0.25 + L.ph) * 1.2, tilt = L.tilt + Math.sin(time * 0.4 + L.ph * 2) * 0.12;
    let near = null, bd = 140;
    for (const R of raiders) { const d = Math.hypot(R.pos.x - L.x, R.pos.z - L.z); if (d < bd) { bd = d; near = R; } }
    if (near) { yaw = Math.atan2(near.pos.x - L.x, near.pos.z - L.z); tilt = Math.atan2(bd, near.pos.y - L.m.position.y); }
    L.cy = L.cy === undefined ? yaw : L.cy + Math.atan2(Math.sin(yaw - L.cy), Math.cos(yaw - L.cy)) * Math.min(1, dt * 2);
    L.ct = L.ct === undefined ? tilt : L.ct + (tilt - L.ct) * Math.min(1, dt * 2);
    L.m.rotation.set(0, 0, 0); L.m.rotateY(L.cy); L.m.rotateX(L.ct);
  }
}

// ---------------------------------------------------------------------------
//  Plane tools (any map): dive bombers, kamikazes, paratroopers and carpet bombing
// ---------------------------------------------------------------------------
// the highest roof along a line, so planes come in above the skyline on the way
function pathRoof(x, z, dx, dz, len) {
  let top = 0;
  for (let t = 0; t <= len; t += 4) top = Math.max(top, roofAt(x + dx * t, z + dz * t));
  return top;
}
const strikers = [];
const STRIKER_MAX = LOWQ ? 6 : 10;
function makeStuka() {
  const g = makeWW2Fighter('axis'), dk = lam(0x2b2e26);
  // fixed landing gear with spats, and a bomb under the belly
  for (const x of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.3), dk); leg.position.set(x, -0.55, 0.9); g.add(leg);
    const spat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.8), dk); spat.position.set(x, -0.95, 0.9); g.add(spat);
  }
  const bomb = bombMesh(0.55); bomb.rotation.x = Math.PI / 2; bomb.position.set(0, -0.6, 0.2); g.add(bomb); g.userData.bomb = bomb;
  g.scale.setScalar(1.15);
  return g;
}
function makeZero() {
  const g = makeFighter('jp'), red = lam(0xc02020);
  for (const x of [-1.8, 1.8]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14), red); d.position.set(x, 0.07, 0.4); g.add(d); }
  return g;
}
function spawnStriker(kind, x, z) {
  if (strikers.length >= STRIKER_MAX) return toast(`Max ${STRIKER_MAX} attack planes`, 'maxstrike', 1);
  const a = rand() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
  const ty = Math.max(groundAt(x, z), roofAt(x, z));
  const cruise = Math.max(50, ty + 30, pathRoof(x, z, ca, sa, 150) + 12);
  const g = kind === 'dive' ? makeStuka() : makeZero(); scene.add(g);
  const S = { g, kind, pos: new THREE.Vector3(x + ca * 150, cruise, z + sa * 150), h: a + Math.PI, spd: 24, st: 'in', tx: x, ty, tz: z,
    rad: 2, hp: 5, roll: 0, pitch: 0, vel: new THREE.Vector3(), cruise, t: 0 };
  S.hit = p => { S.hp -= p; if (S.hp <= 0) downStriker(S); };
  registerAircraft(S); strikers.push(S);
  toast(kind === 'dive' ? '🦅 Dive bomber inbound!' : '💥 Kamikaze inbound!', 'strike' + kind, 1);
}
function removeStriker(S) { const k = strikers.indexOf(S); if (k < 0) return false; strikers.splice(k, 1); unregisterAircraft(S); return true; }
function downStriker(S) {
  if (!removeStriker(S)) return;
  addFaller(S.g, S.pos.clone(), S.st === 'dive' ? S.vel.clone() : new THREE.Vector3(Math.cos(S.h) * S.spd * 0.7, -5, Math.sin(S.h) * S.spd * 0.7), 2.5, 5, null);
  toast(S.kind === 'dive' ? '💥 Dive bomber shot down!' : '💥 Kamikaze shot down!', 'strikedown', 1.5);
}
function updateStrikers(dt) {
  for (let k = strikers.length - 1; k >= 0; k--) {
    const S = strikers[k];
    S.t += dt;
    if (S.st === 'dive') {
      // straight down the line at the target, getting faster
      S.spd = Math.min(46, S.spd + 14 * dt);
      S.vel.set(S.tx - S.pos.x, S.ty + (S.kind === 'dive' ? 2.5 : 0) - S.pos.y, S.tz - S.pos.z);
      const d = S.vel.length(); S.vel.multiplyScalar(S.spd / Math.max(0.01, d));
      S.pos.addScaledVector(S.vel, dt);
      S.h = Math.atan2(S.vel.z, S.vel.x); S.pitch = Math.atan2(-S.vel.y, Math.hypot(S.vel.x, S.vel.z)); S.roll *= Math.exp(-dt * 3);
      if (S.kind === 'dive' && (d < 24 || S.pos.y - S.ty < 16)) {
        // let go of the bomb and pull out
        addProjectile('bomb', bombMesh(1.1), S.pos.x, S.pos.y - 1, S.pos.z, S.vel.x * 0.9, S.vel.y * 0.9, S.vel.z * 0.9, 20, S, { dive: true });
        S.g.userData.bomb.visible = false; S.st = 'pull'; S.t = 0;
      } else if (S.kind === 'kamikaze') {
        const gy = groundAt(S.pos.x, S.pos.z);
        if (d < 1.5 || cellAt(S.pos.x, S.pos.y, S.pos.z) >= 0 || S.pos.y < gy + 0.4 || (HAS_WATER && S.pos.y < waterSurf(S.pos.x, S.pos.z) + 0.3)) {
          removeStriker(S); scene.remove(S.g);
          explode(S.pos.x, Math.max(S.pos.y, gy + 0.5), S.pos.z, 6, 22, { fire: true });
          diveBombHit(S.pos.x, S.pos.z); diveBombHit(S.pos.x, S.pos.z);
          if (HAS_WATER && waterSurf(S.pos.x, S.pos.z) > gy + 0.3) splash(S.pos.x, waterSurf(S.pos.x, S.pos.z), S.pos.z, 30, 1.5);
          continue;
        }
      }
      if (S.st === 'dive' && S.kind === 'dive' && cellAt(S.pos.x + S.vel.x * 0.1, S.pos.y + S.vel.y * 0.1, S.pos.z + S.vel.z * 0.1) >= 0) {
        removeStriker(S); scene.remove(S.g); explode(S.pos.x, S.pos.y, S.pos.z, 4, 14, { fire: true }); continue;
      }
    } else {
      const hd = Math.hypot(S.tx - S.pos.x, S.tz - S.pos.z);
      if (S.st === 'in') {
        const off = steerFighter(S, S.tx, S.cruise, S.tz, dt, 1.2);
        // roll in once the target is far enough below to dive at it steeply
        if (Math.abs(off) < 0.2 && hd < (S.pos.y - S.ty) * 0.8) {
          S.st = 'dive'; S.t = 0;
          if (S.kind === 'dive') { tone(500, 1500, 3.2, 'sawtooth', 0.05); toast('📢 Dive bomber diving!', 'stukadive', 4); }
          else tone(1000, 420, 3, 'square', 0.035);
        }
      } else {   // pull out, then fly away and climb off the map
        S.spd = Math.max(26, S.spd - 8 * dt);
        if (S.st === 'pull') { S.pos.y += 20 * dt * Math.min(1, S.t * 1.5); if (S.t > 3 || S.pos.y > S.cruise) S.st = 'leave'; }
        else steerFighter(S, S.pos.x + Math.cos(S.h) * 50, S.cruise, S.pos.z + Math.sin(S.h) * 50, dt);
        if (hd > 200) { removeStriker(S); scene.remove(S.g); continue; }
      }
      S.pitch += ((S.st === 'pull' ? -0.6 : 0) - S.pitch) * Math.min(1, dt * 3);
      S.pos.x += Math.cos(S.h) * S.spd * dt; S.pos.z += Math.sin(S.h) * S.spd * dt;
      // climb over anything tall in the way
      const c = Math.cos(S.h), s = Math.sin(S.h);
      let want = roofAt(S.pos.x, S.pos.z) + 3;
      for (const dd of [6, 12, 18]) want = Math.max(want, roofAt(S.pos.x + c * dd, S.pos.z + s * dd) + 4);
      if (S.pos.y < want) S.pos.y += Math.min(want - S.pos.y, 50 * dt);
      if (cellAt(S.pos.x, S.pos.y, S.pos.z) >= 0) { removeStriker(S); scene.remove(S.g); explode(S.pos.x, S.pos.y, S.pos.z, 3, 10, { fire: true }); continue; }
    }
    S.g.position.copy(S.pos); S.g.rotation.set(S.pitch, Math.PI / 2 - S.h, S.roll);
  }
}
// Paratroopers tool: a transport flies over the spot and a stick of paratroopers jumps onto it
function spawnParatroopers(x, z) {
  if (transports.filter(T => T.drop).length >= (LOWQ ? 3 : 6)) return toast('Too many transports in the air', 'maxtrans', 1);
  const a = rand() * 6.28, c = Math.cos(a), s = Math.sin(a);
  const alt = Math.max(42, pathRoof(x - c * 60, z - s * 60, c, s, 120) + 10);
  const T = addTransport(x - c * (HALF + 80), alt, z - s * (HALF + 80), LOWQ ? 5 : 8);
  T.dir = a; T.drop = { x, z };
  toast('🪂 Paratroopers inbound!', 'paratool', 1);
}
// Carpet Bombing tool: a formation of heavy bombers lays a strip of bombs through the spot
function spawnCarpetBombers(x, z) {
  if (raiders.filter(R => R.zone).length >= (LOWQ ? 4 : 9)) return toast('Too many bombers in the air', 'maxcarpet', 1);
  const n = LOWQ ? 2 : 3, a = rand() * 6.28, dx = -Math.cos(a), dz = -Math.sin(a);
  const alt = Math.max(46, pathRoof(x - dx * 60, z - dz * 60, dx, dz, 120) + 12);
  const lead = 20 * 0.5 * Math.sqrt(2 * (alt - groundAt(x, z)) / 20);   // how far a bomb carries forward as it falls
  for (let k = 0; k < n; k++) {
    const side = (k - (n - 1) / 2) * 12, back = Math.abs(k - (n - 1) / 2) * 10;
    const pos = new THREE.Vector3(x + Math.cos(a) * (170 + back) - dz * side, alt + rr(-1.5, 1.5), z + Math.sin(a) * (170 + back) + dx * side);
    const g = makeBomber(); g.scale.setScalar(0.8); scene.add(g);
    const R = { g, pos, vel: new THREE.Vector3(dx * 20, 0, dz * 20), rad: 6, hp: 26, bombs: 14, bombT: rr(0, 0.3), zone: { x, z }, lead };
    R.hit = p => { R.hp -= p; if (R.hp <= 0 && raiders.includes(R)) { raiders.splice(raiders.indexOf(R), 1); unregisterAircraft(R); addFaller(g, R.pos.clone(), R.vel.clone().setY(-3), 4, 6, null); toast('🔥 Bomber shot down!', 'raiderdown', 2); } };
    registerAircraft(R); raiders.push(R);
  }
  toast('💣 Bomber formation inbound — carpet bombing!', 'carpet', 1);
}
// Clear hazards: take the tool planes out of the sky
function clearWarPlanes() {
  for (const S of [...strikers]) { removeStriker(S); scene.remove(S.g); }
  for (const F of fighters.filter(f => f.home)) { fighters.splice(fighters.indexOf(F), 1); unregisterAircraft(F); scene.remove(F.g); }
  for (const T of transports.filter(t => t.drop)) { transports.splice(transports.indexOf(T), 1); unregisterAircraft(T); scene.remove(T.g); }
  for (const R of raiders.filter(r => r.zone)) { raiders.splice(raiders.indexOf(R), 1); unregisterAircraft(R); scene.remove(R.g); }
}

// ---------------------------------------------------------------------------
//  Midway: the big-gun ships trade long-range salvos across the gap
// ---------------------------------------------------------------------------
function updateMidway(dt) {
  for (const b of ships) {
    if (b.sunk || b.sinkQueued || !b.side || !/dread|fast|super|bcruiser|cruiser/.test(b.ship)) continue;
    b.duelT = (b.duelT === undefined ? rr(4, 12) : b.duelT) - dt;
    if (b.duelT > 0) continue;
    b.duelT = rr(7, 11);
    const foes = ships.filter(o => o.side && o.side !== b.side && !o.sunk && !o.sinkQueued);
    if (!foes.length) continue;
    const T = pickOne(foes);
    shipSalvo(b, T.cx + rr(-8, 8), 4, T.cz, 4, 0, 0, 11);
    toast('💥 The battleships are exchanging fire!', 'duel', 15);
  }
}

// ---------------------------------------------------------------------------
function initWW2() {
  if (MAPT === 'blitz') initBlitz();
  if (MAPT === 'dday') { initFlak(); initArtillery(); initMortars(); initMines(); }
  if (MAPT === 'dday') toast('🪖 D-Day — the landings are under way', 'ddayintro', 3);
}
function updateWW2(dt) {
  if (MAPT === 'dday') updateDDay(dt);
  else if (MAPT === 'blitz') updateBlitz(dt);
  else if (MAPT === 'midway') updateMidway(dt);
  // planes from the tools
  if (MAPT !== 'dday') {
    if (fighters.length || tracers.length) updateFighters(dt);
    if (transports.length || chutes.length) updateTransports(dt);
    for (let k = soldiers.length - 1; k >= 0; k--) if (!isWalker(pSt[soldiers[k]])) soldiers.splice(k, 1);
  }
  if (MAPT !== 'blitz' && raiders.length) updateRaiders(dt);
  if (strikers.length) updateStrikers(dt);
}

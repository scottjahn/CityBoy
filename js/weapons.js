// CityBoy — weapons: projectiles (missiles, bombs, shells, bullets, Hellfires, cannon rounds), bombers, airliners, tanks.
'use strict';

const projectiles = [];
const PMATS = {
  white: new THREE.MeshLambertMaterial({ color: 0xeeeeee }), red: new THREE.MeshLambertMaterial({ color: 0xd62828 }),
  dark: new THREE.MeshLambertMaterial({ color: 0x2a2d30 }), brass: new THREE.MeshLambertMaterial({ color: 0xc9a227 }),
  olive: new THREE.MeshLambertMaterial({ color: 0x4b5320 }),
  tracer: new THREE.MeshBasicMaterial({ color: 0xffe066, toneMapped: false }),
  rock: new THREE.MeshLambertMaterial({ color: 0x5a4a3c, flatShading: true }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }),
};
function missileMesh(scale = 1, body = PMATS.white, nose = PMATS.red) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.2, 8), body));
  const n = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.7, 8), nose); n.position.y = 1.45; g.add(n);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.06), nose); fin.position.y = -0.9; g.add(fin);
  const fin2 = fin.clone(); fin2.rotation.y = Math.PI / 2; g.add(fin2);
  g.scale.setScalar(scale);
  return g;
}
function bombMesh(scale = 1) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 1.3, 8), PMATS.dark));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), PMATS.dark); nose.position.y = -0.65; g.add(nose);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.05), PMATS.dark); fin.position.y = 0.7; g.add(fin);
  const fin2 = fin.clone(); fin2.rotation.y = Math.PI / 2; g.add(fin2);
  g.scale.setScalar(scale);
  return g;
}
const shellGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.6, 6), bulletGeo = new THREE.BoxGeometry(0.07, 0.9, 0.07), roundGeo = new THREE.BoxGeometry(0.12, 1.3, 0.12);
const meteorGeo = new THREE.IcosahedronGeometry(1, 0);
function addProjectile(kind, mesh, x, y, z, vx, vy, vz, g, src, extra) {
  mesh.position.set(x, y, z); scene.add(mesh);
  const p = Object.assign({ kind, mesh, x, y, z, vx, vy, vz, g, t: 0, src, inDome: null }, extra);
  for (const d of DOMES) if (d.intact && domeRoom(d, x, y, z) < 1) p.inDome = d;
  projectiles.push(p);
  return p;
}
function projectileImpact(p) {
  switch (p.kind) {
    case 'missile': explode(p.x, p.y, p.z, 4.6, 17, { fire: true }); break;
    case 'bomb': explode(p.x, p.y, p.z, 5.6, 19, { fire: true }); if (p.dive) diveBombHit(p.x, p.z); break;
    case 'shell': explode(p.x, p.y, p.z, 2.2, 10, { src: p.src, noCrater: true }); break;
    case 'nshell': explode(p.x, p.y, p.z, p.power ? 3 : 2.4, p.power || 9, { noCrater: !p.power }); if (waterSurf(p.x, p.z) > p.y - 0.6) splash(p.x, waterSurf(p.x, p.z), p.z, 22, 1.3); break;
    case 'hellfire': explode(p.x, p.y, p.z, 3.8, 16, { fire: true, src: 'heli' }); break;
    case 'round': explode(p.x, p.y, p.z, 1.1, 7, { src: 'heli', noCrater: true, noScorch: rand() < 0.6 }); break;
    case 'meteor': meteorImpact(p); break;
    case 'nuke': detonateNuke(p.x, p.y, p.z); break;
    case 'lava': explode(p.x, p.y, p.z, 2.4, 10, { fire: true, noCrater: true }); scorch(p.x, p.z, 1.8, 'rgba(40,14,6,0.7)'); addFire(p.x, p.y + 0.5, p.z, rr(4, 9)); break;
  }
}
function updateProjectiles(dt) {
  for (let k = projectiles.length - 1; k >= 0; k--) {
    const p = projectiles[k];
    p.t += dt; p.vy -= p.g * dt;
    if (p.track) { if (AIRCRAFT.includes(p.track)) { p.tx = p.track.pos.x; p.ty = p.track.pos.y; p.tz = p.track.pos.z; } else p.track = null; }
    if ((p.kind === 'hellfire' && p.t > 0.25) || (p.track && p.t > 0.15)) { // guided
      tmpV.set(p.tx - p.x, p.ty - p.y, p.tz - p.z).normalize().multiplyScalar(78);
      const k2 = Math.min(1, dt * 7);
      p.vx += (tmpV.x - p.vx) * k2; p.vy += (tmpV.y - p.vy) * k2; p.vz += (tmpV.z - p.vz) * k2;
    }
    const sp = Math.hypot(p.vx, p.vy, p.vz), steps = Math.max(1, Math.ceil(sp * dt / 0.4)), h = dt / steps;
    let hit = false;
    for (let s = 0; s < steps && !hit; s++) {
      p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
      const c = cellAt(p.x, p.y, p.z), gh = groundAt(p.x, p.z);
      const grounded = p.y <= terrainH(p.x, p.z) + (gh - terrainH(p.x, p.z)) * 0.7 + 0.05;
      if (p.kind === 'nuke' && (p.y < gh + 16 || c >= 0)) { projectileImpact(p); hit = true; break; } // airburst
      // glass domes stop projectiles at the shell
      for (const d of DOMES) {
        if (!d.intact) continue;
        const inside = domeRoom(d, p.x, p.y, p.z) < 1;
        if (inside !== (p.inDome === d)) {
          if (p.kind === 'bullet' || p.kind === 'round') { hitDomes(p.x, p.y, p.z, 0.5, p.kind === 'round' ? 3 : 0.6); hit = true; }
          else if (p.kind !== 'nuke') { projectileImpact(p); hit = true; }
          p.inDome = inside ? d : null;
          if (hit) break;
        }
      }
      if (hit) break;
      const ac = AIRCRAFT.length && p.kind !== 'nuke' && p.kind !== 'meteor' ? aircraftAt(p.x, p.y, p.z, 0.3) : null;
      if (ac && ac !== p.src) {
        if (p.kind === 'bullet') { ac.hit(0.8); hit = true; break; }
        projectileImpact(p); hit = true; break;
      }
      if (p.kind === 'bullet') {
        const pi = personNear3(p.x, p.y, p.z, 0.5); if (pi >= 0) { killPerson(pi, p.vx * 0.04, 2.5, p.vz * 0.04); hit = true; break; }
        if (c >= 0) {
          const b = buildings[CB[c]];
          if (b.occ > 0 && rand() < 0.35) { b.occ--; stats.dead++; } // someone inside gets hit
          for (let q = 0; q < 3; q++) spawnFx(firePool, p.x, p.y, p.z, rr(-4, 4), rr(0, 4), rr(-4, 4), 0.25, 0.12, 0.05, 0xffffaa, 0xff8800, 1, -G);
          if (rand() < 0.07) breakCell(c, p.vx * 0.04, 1, p.vz * 0.04);
          hit = true;
        } else if (grounded) {
          const ws = waterSurf(p.x, p.z);
          if (ws > gh) splash(p.x, ws, p.z, 2, 0.3); else dirt(p.x, gh + 0.2, p.z, rr(-1, 1), rr(2, 4), rr(-1, 1), 0.5, 0.25, 0x8a7a66);
          hit = true;
        }
        for (const c2 of cars) if (c2.st === 0 && Math.abs(c2.x - p.x) < 0.8 && Math.abs(c2.z - p.z) < 1 && p.y - c2.y < 1.3 && rand() < 0.05) wreckCar(c2, 0, 2, 0);
      } else if ((c >= 0 && !(p.own && CB[c] === p.own.id)) || grounded) { projectileImpact(p); hit = true; }   // ship guns clear their own superstructure
      else if (p.kind !== 'round' && p.kind !== 'shell' && waterSurf(p.x, p.z) > p.y && HAS_WATER) { projectileImpact(p); hit = true; }
    }
    if (hit || p.t > 16 || p.y < -60) { scene.remove(p.mesh); projectiles.splice(k, 1); continue; }
    p.mesh.position.set(p.x, p.y, p.z);
    tmpV.set(p.vx, p.vy, p.vz).normalize(); p.mesh.quaternion.setFromUnitVectors(UP, tmpV);
    if (p.kind === 'missile' || p.kind === 'hellfire') {
      const s = p.kind === 'hellfire' ? 0.6 : 1;
      fire(p.x - tmpV.x * 1.3 * s, p.y - tmpV.y * 1.3 * s, p.z - tmpV.z * 1.3 * s, -tmpV.x * 4, -tmpV.y * 4, -tmpV.z * 4, 0.25, 0.5 * s, 0.8 * s);
      smoke(p.x - tmpV.x * 1.6 * s, p.y - tmpV.y * 1.6 * s, p.z - tmpV.z * 1.6 * s, rr(-.3, .3), rr(-.3, .3), rr(-.3, .3), rr(1.4, 2.2), 0.45 * s, 1.3 * s, 0xcfcfcf, 0xeeeeee, 0.4);
    } else if (p.kind === 'shell' && rand() < 0.5) smoke(p.x, p.y, p.z, 0, 0, 0, 0.6, 0.2, 0.5, 0xbbbbbb, 0xdddddd, 0.3);
    else if (p.kind === 'meteor') {
      p.mesh.rotation.x += dt * 5;
      for (let q = 0; q < 3; q++) fire(p.x + rr(-1, 1) * p.r, p.y + rr(-1, 1) * p.r, p.z + rr(-1, 1) * p.r, -p.vx * 0.15, -p.vy * 0.15, -p.vz * 0.15, rr(0.3, 0.7), p.r * 0.8, p.r * 1.6);
      smoke(p.x - tmpV.x * p.r * 2, p.y - tmpV.y * p.r * 2, p.z - tmpV.z * p.r * 2, rr(-.5, .5), rr(-.5, .5), rr(-.5, .5), rr(2, 3.5), p.r, p.r * 2.6, 0x3a3027, 0x8b8178, 0.3);
    }
  }
}
function launchMissile(tx, ty, tz, track) {
  const a = rand() * 6.28;
  const sx = tx + Math.cos(a) * 55, sy = Math.max(95, TOPY + 20), sz = tz + Math.sin(a) * 55;
  tmpV.set(tx - sx, ty - sy, tz - sz).normalize().multiplyScalar(72);
  const p = addProjectile('missile', missileMesh(), sx, sy, sz, tmpV.x, tmpV.y, tmpV.z, 0);
  if (track) Object.assign(p, { track, tx, ty, tz });
}

// ---------------------------------------------------------------------------
//  Vehicles: bombers, airliners, tanks
// ---------------------------------------------------------------------------
const bombers = [], planes = [], tanks = [];
const BOMBER_MAX = 12, TANK_MAX = 20;
function makeBomber() {
  const g = new THREE.Group(), body = lam(0x4b535c), dk = lam(0x2e3338);
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 11, 10), body); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), lam(0x6b8aa8)); nose.position.z = 5.5; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 0.25, 2.6), body); wing.position.set(0, 0, 0.8); g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 1.4), body); tail.position.set(0, 0.2, -4.8); g.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 1.6), body); fin.position.set(0, 1.2, -4.8); g.add(fin);
  for (const x of [-6, -3, 3, 6]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2, 8), dk); e.rotation.x = Math.PI / 2; e.position.set(x, -0.35, 1.4); g.add(e); }
  g.rotation.order = 'YXZ';
  return shadowAll(g);
}
function makeAirliner() {
  const g = new THREE.Group(), white = lam(0xf2f2f2), grey = lam(0xb9c0c8), blue = lam(0x1d4e89);
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 15, 12), white); fus.rotation.x = Math.PI / 2; g.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), white); nose.scale.z = 1.6; nose.position.z = 7.5; g.add(nose);
  const tailc = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3, 12), white); tailc.rotation.x = -Math.PI / 2; tailc.position.z = -9; g.add(tailc);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.3, 14), blue); stripe.position.y = 0.15; g.add(stripe);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(21, 0.3, 3.4), grey); wing.position.set(0, -0.4, 0.5); g.add(wing);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(7, 0.2, 1.6), grey); stab.position.set(0, 0.3, -8.5); g.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 2.4), blue); fin.position.set(0, 2, -8.6); g.add(fin);
  for (const x of [-4.5, 4.5]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 10), grey); e.rotation.x = Math.PI / 2; e.position.set(x, -1.1, 1.3); g.add(e); }
  return shadowAll(g);
}
function makeTank() {
  const g = new THREE.Group(), hull = lam(LOC === 'earth' ? 0x5d6b3b : 0xb8b2a2), dk = lam(0x2c2f26);
  const h = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 3.4), hull); h.position.y = 0.7; g.add(h);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 3.6), dk); tl.position.set(-1.05, 0.33, 0); g.add(tl);
  const tr = tl.clone(); tr.position.x = 1.05; g.add(tr);
  const turret = new THREE.Group(); turret.position.y = 1.05; g.add(turret);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 1.7), hull); tb.position.y = 0.3; turret.add(tb);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.5, 8), dk); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.35, 1.95); turret.add(barrel);
  const tip = new THREE.Object3D(); tip.position.set(0, 0.35, 3.25); turret.add(tip);
  const mg = new THREE.Object3D(); mg.position.set(0.4, 0.75, 0.6); turret.add(mg);
  return { g: shadowAll(g), turret, tip, mg, barrel };
}

function spawnBomber(x, z) {
  if (bombers.length >= BOMBER_MAX) { const old = bombers.shift(); scene.remove(old.g); }
  const g = makeBomber(); scene.add(g);
  bombers.push({ g, cx: x, cz: z, ang: rand() * 6.28, R: 140, alt: clamp(TOPY + 6, 38, 92) + rand() * 6, speed: 22, bombT: 3 + rand() * 2, stick: 0, stickT: 0 });
  toast(`🛩️ Bomber inbound (${bombers.length}/${BOMBER_MAX})`, 'bomber', 1);
}
function updateBombers(dt) {
  for (const b of bombers) {
    b.R += (28 - b.R) * Math.min(1, dt * 0.45);
    b.ang += b.speed / b.R * dt;
    const x = b.cx + Math.cos(b.ang) * b.R, z = b.cz + Math.sin(b.ang) * b.R;
    const vx = -Math.sin(b.ang) * b.speed, vz = Math.cos(b.ang) * b.speed;
    b.g.position.set(x, b.alt, z); b.g.rotation.set(0, Math.atan2(vx, vz), -0.3);
    if (b.R < 45) {
      b.bombT -= dt;
      if (b.bombT <= 0) { b.bombT = 5; b.stick = 3; b.stickT = 0; }
    }
    if (b.stick > 0) {
      b.stickT -= dt;
      if (b.stickT <= 0) {
        b.stick--; b.stickT = 0.3;
        addProjectile('bomb', bombMesh(), x, b.alt - 1, z, vx * 0.5, -1, vz * 0.5, 20 * Math.max(0.5, PLANET.g));
      }
    }
  }
}

function spawnPlane(tx, ty, tz, jumbo) {
  const g = jumbo ? make747() : makeAirliner(); scene.add(g);
  const k = jumbo ? 1.35 : 1; g.scale.setScalar(jumbo ? 1.1 : 1);
  const a = rand() * 6.28;
  const pos = new THREE.Vector3(tx + Math.sin(a) * 150, Math.max(62, ty + 40), tz + Math.cos(a) * 150);
  const vel = new THREE.Vector3(tx, ty + 1.5, tz).sub(pos).normalize().multiplyScalar(jumbo ? 40 : 44);
  planes.push({ g, pos, vel, k });
  toast(jumbo ? '✈️ JUMBO JET — Mayday! Mayday!' : '✈️ Mayday! Mayday!', 'plane', 1);
}
function updatePlanes(dt) {
  for (let k = planes.length - 1; k >= 0; k--) {
    const p = planes[k];
    const steps = Math.ceil(p.vel.length() * dt / 0.5), h = dt / steps;
    let crashed = false;
    for (let s = 0; s < steps; s++) {
      p.pos.addScaledVector(p.vel, h);
      tmpV.copy(p.vel).normalize();
      const sideX = tmpV.z, sideZ = -tmpV.x;
      const K = p.k || 1, n8 = 8 * Math.min(1, K), s9 = 9 * Math.min(1.2, K);
      if (cellAt(p.pos.x + tmpV.x * n8, p.pos.y + tmpV.y * n8, p.pos.z + tmpV.z * n8) >= 0 ||
          cellAt(p.pos.x + sideX * s9, p.pos.y, p.pos.z + sideZ * s9) >= 0 ||
          cellAt(p.pos.x - sideX * s9, p.pos.y, p.pos.z - sideZ * s9) >= 0 || p.pos.y < groundAt(p.pos.x, p.pos.z) + 1 ||
          (HAS_WATER && p.pos.y < waterSurf(p.pos.x, p.pos.z) + 0.5) ||
          DOMES.some(d => d.intact && domeRoom(d, p.pos.x + tmpV.x * 8, p.pos.y, p.pos.z + tmpV.z * 8) < 1)) { crashed = true; break; }
    }
    p.g.position.copy(p.pos);
    tmpV2.copy(p.pos).add(p.vel); p.g.lookAt(tmpV2);
    tmpV.copy(p.vel).normalize();
    const ex = p.pos.x + tmpV.z * 4.5 - tmpV.x * 1, ez = p.pos.z - tmpV.x * 4.5 - tmpV.z * 1;
    fire(ex, p.pos.y - 1, ez, -tmpV.x * 6, 0, -tmpV.z * 6, 0.35, 0.7, 1.1);
    smoke(ex, p.pos.y - 1, ez, rr(-.4, .4), rr(-.2, .4), rr(-.4, .4), rr(2.5, 4), 0.6, 2.2, 0x2a2a2a, 0x777777, 0.6);
    if (crashed) { crashPlane(p); scene.remove(p.g); planes.splice(k, 1); }
  }
}
function crashPlane(p) {
  const K = p.k || 1;
  const nose = tmpV.copy(p.vel).normalize().clone();
  const hl = Math.hypot(nose.x, nose.z) || 1;
  const fx = nose.x / hl, fz = nose.z / hl;
  const x = p.pos.x + nose.x * 6 * Math.min(1, K), z = p.pos.z + nose.z * 6 * Math.min(1, K), y = Math.max(groundAt(x, z) + 1, p.pos.y + nose.y * 6);
  explode(x, y, z, 7.5 * K, 24 * Math.sqrt(K), { fire: true });
  for (let k = 1; k <= Math.round(4 * K); k++) {
    after(k * 0.11, () => {
      const ex = x + fx * k * 5.5, ez = z + fz * k * 5.5, ey = Math.max(groundAt(ex, ez) + 1, y - k * 1.2 + rr(-1, 1));
      explode(ex, ey, ez, Math.max(3, (6 - k * 0.5) * Math.sqrt(K)), Math.max(10, 20 - k * 2), { fire: true });
    });
  }
  for (let i = 0; i < 60; i++) {
    tmpV.set(rand() - .5, rand() * 0.7, rand() - .5).normalize();
    fire(x + fx * 6, y, z + fz * 6, tmpV.x * 12 + fx * 14, tmpV.y * 10 + 3, tmpV.z * 12 + fz * 14, rr(0.9, 1.8), 2, rr(5, 8));
  }
  for (let i = 0; i < 46; i++) {
    const c = [0xf2f2f2, 0xb9c0c8, 0x1d4e89][i % 3];
    spawnDebris(x + rr(-2, 2), y + rr(0, 2), z + rr(-2, 2), fx * rr(8, 26) + rr(-6, 6), rr(3, 14), fz * rr(8, 26) + rr(-6, 6), c, rr(0.5, 1.4));
  }
  for (let i = 0; i < 7; i++) { const ax = x + fx * i * 3 + rr(-3, 3), az = z + fz * i * 3 + rr(-3, 3); addFire(ax, Math.max(groundAt(ax, az) + 0.3, y - i), az, rr(12, 24)); }
  shake.amt = Math.min(4, shake.amt + 2.5);
  boom(5);
  toast('🔥 PLANE CRASH!', 'pcrash', 1);
}

// tanks drive the road graph
function spawnTank(x, z) {
  if (tanks.length >= TANK_MAX) return toast(`Max ${TANK_MAX} tanks`, 'maxtank', 1);
  let best = null, bd = 1e9, bs = 0;
  for (const e of EDGES) {
    if (!edgeOpen(e)) continue;
    const A = NODES[e.a], B = NODES[e.b];
    const t = clamp(((x - A.x) * (B.x - A.x) + (z - A.z) * (B.z - A.z)) / (e.len * e.len), 0, 1);
    const px = lerp(A.x, B.x, t), pz = lerp(A.z, B.z, t), d = Math.hypot(px - x, pz - z);
    if (d < bd) { bd = d; best = e; bs = t * e.len; }
  }
  if (!best) return toast('No road for a tank here', 'noroad', 1);
  const m = makeTank(); scene.add(m.g);
  const from = rand() < 0.5 ? best.a : best.b;
  const t = { ...m, e: best, from, s: from === best.a ? bs : best.len - bs, x, z, yaw: 0, aim: 0, hp: 100, speed: 4.2,
    mode: 'none', target: -1, tcell: -1, tcar: null, retarget: 0, fireT: 1, mgT: 0, burst: 0, recoil: 0, dead: false, y: 0 };
  edgePos(t.e, t.from, t.s, 0, cp); t.x = cp.x; t.z = cp.z; t.yaw = t.aim = cp.yaw; t.y = groundAt(t.x, t.z);
  tanks.push(t);
  smoke(t.x, t.y + 0.5, t.z, 0, 2, 0, 1.5, 1, 3, DUST[0], DUST[1], 0.5);
  toast(`🪖 Tank deployed (${tanks.length}/${TANK_MAX})`, 'tank', 1);
}
function destroyTank(t) {
  if (t.dead) return; t.dead = true;
  after(0.05, () => {
    scene.remove(t.g); const k = tanks.indexOf(t); if (k >= 0) tanks.splice(k, 1);
    explode(t.x, t.y + 1, t.z, 3.5, 14, { fire: true, src: t });
    for (let i = 0; i < 14; i++) spawnDebris(t.x, t.y + 1.2, t.z, rr(-8, 8), rr(6, 14), rr(-8, 8), i % 2 ? 0x5d6b3b : 0x2c2f26, rr(0.4, 1));
  });
}
function tankPickTarget(t) {
  t.retarget = rr(3, 5);
  if (t.beach && beachTankTarget(t)) return;
  const r = rand();
  if (r < 0.5) { // people on the street or on balconies
    let bestP = -1, bd = 30 * 30;
    for (let n = 0; n < 200; n++) {
      const i = (rand() * P_MAX) | 0; const s = pSt[i]; if (!isWalker(s) && s !== 6) continue;
      const dx = pX[i] - t.x, dz = pZ[i] - t.z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; bestP = i; }
    }
    if (bestP >= 0) { t.mode = 'mg'; t.target = bestP; t.burst = 0; return; }
  } else if (r < 0.62) {
    const c = cars.find(c => c.st === 0 && Math.hypot(c.x - t.x, c.z - t.z) < 30 && Math.hypot(c.x - t.x, c.z - t.z) > 5);
    if (c) { t.mode = 'car'; t.tcar = c; return; }
  }
  const cands = buildings.filter(b => b.alive > 0 && b.kind !== 'bridge' && Math.hypot(b.cx - t.x, b.cz - t.z) < 40);
  if (cands.length) {
    const b = pickOne(cands);
    for (let n = 0; n < 20; n++) {
      const c = pickOne(b.cells);
      if (alive[c] && CY[c] - t.y < 30) { t.tcell = c; t.mode = (b.occ > 0 && rand() < 0.35) ? 'windows' : 'shell'; t.burst = 0; return; }
    }
  }
  t.mode = 'none';
}
function updateTanks(dt) {
  for (const t of tanks) {
    if (t.dead) continue;
    if (t.beach) { if (driveBeachTank(t, dt)) continue; }   // D-Day tanks cross the sand until they reach a road (ww2.js)
    else {
    // drive along the road graph
    t.s += t.speed * dt;
    if (t.s >= t.e.len) {
      const node = t.from === t.e.a ? t.e.b : t.e.a;
      const ne = nextEdge(node, t.e);
      if (ne) { t.e = ne; t.from = node; t.s = 0; } else { t.from = node; t.s = 0; }
    }
    edgePos(t.e, t.from, t.s, 0, cp);
    const ry = roadY(t.e, cp.sa, cp.x, cp.z);
    t.x = cp.x; t.z = cp.z;
    if (ry === null) { toast('🪖 Tank fell off the bridge!', 'tankfall', 2); destroyTank(t); continue; }
    t.y = lerp(t.y, ry, Math.min(1, dt * 10));
    t.yaw += angDiff(cp.yaw, t.yaw) * Math.min(1, dt * 5);
    t.g.position.set(t.x, t.y, t.z); t.g.rotation.y = t.yaw;
    if (waterSurf(t.x, t.z) > t.y + 1.4) { t.hp -= dt * 25; if (t.hp <= 0) { destroyTank(t); continue; } }
    }
    // crush people & cars
    const pi = t.beach ? -1 : personNear(t.x, t.z, 1.4); if (pi >= 0 && Math.abs(pY[pi] - t.y) < 1.5) killPerson(pi);
    for (const c of cars) if ((c.st === 0 || c.st === 2) && Math.abs(c.x - t.x) < 1.7 && Math.abs(c.z - t.z) < 1.7) { if (c.st === 0) wreckCar(c, 0, 0, 0); c.st = 2; c.sy = 0.45; }
    // targeting
    t.retarget -= dt; t.fireT -= dt; t.mgT -= dt;
    let tx, ty, tz, valid = false;
    if (t.mode === 'mg' && (isWalker(pSt[t.target]) || pSt[t.target] === 6)) { tx = pX[t.target]; ty = pY[t.target] + 0.5; tz = pZ[t.target]; valid = true; }
    else if ((t.mode === 'shell' || t.mode === 'windows') && alive[t.tcell]) { tx = cwx(t.tcell); ty = cwy(t.tcell); tz = cwz(t.tcell); valid = true; }
    else if (t.mode === 'car' && t.tcar && t.tcar.st === 0) { tx = t.tcar.x; ty = t.tcar.y + 0.5; tz = t.tcar.z; valid = true; }
    if (!valid || t.retarget <= 0) { tankPickTarget(t); continue; }
    const want = Math.atan2(tx - t.x, tz - t.z);
    t.aim += angDiff(want, t.aim) * Math.min(1, dt * 4);
    t.turret.rotation.y = t.aim - t.yaw;
    t.recoil = Math.max(0, t.recoil - dt * 3);
    t.barrel.position.z = 1.95 - t.recoil * 0.6;
    if (Math.abs(angDiff(want, t.aim)) > 0.07) continue;
    if ((t.mode === 'shell' || t.mode === 'car') && t.fireT <= 0) {
      t.fireT = rr(1.6, 2.6); t.recoil = 1;
      t.tip.getWorldPosition(tmpV);
      tmpV2.set(tx - tmpV.x, ty - tmpV.y, tz - tmpV.z); const d = tmpV2.length();
      tmpV2.normalize().multiplyScalar(65); tmpV2.y += 1.5 * (d / 65);
      addProjectile('shell', new THREE.Mesh(shellGeo, PMATS.brass), tmpV.x, tmpV.y, tmpV.z, tmpV2.x, tmpV2.y, tmpV2.z, 3, t);
      for (let i = 0; i < 8; i++) fire(tmpV.x, tmpV.y, tmpV.z, tmpV2.x * 0.08 + rr(-1, 1), rr(-1, 1), tmpV2.z * 0.08 + rr(-1, 1), 0.2, 0.5, 0.8);
      smoke(tmpV.x, tmpV.y, tmpV.z, tmpV2.x * 0.03, 1, tmpV2.z * 0.03, 1.5, 0.6, 1.6, 0x888888, 0xcccccc, 0.5);
      boom(0.5);
      if (t.mode === 'car') t.retarget = 0.5;
    } else if ((t.mode === 'mg' || t.mode === 'windows') && t.mgT <= 0) {
      t.mgT = 0.09; t.burst++;
      if (t.burst > 14) { t.burst = 0; t.mgT = rr(0.6, 1.2); if (t.mode === 'mg' && rand() < 0.5) t.retarget = 0; }
      t.mg.getWorldPosition(tmpV);
      tmpV2.set(tx - tmpV.x + rr(-.5, .5), ty - tmpV.y + rr(-.3, .3), tz - tmpV.z + rr(-.5, .5)).normalize().multiplyScalar(110);
      addProjectile('bullet', new THREE.Mesh(bulletGeo, PMATS.tracer), tmpV.x, tmpV.y, tmpV.z, tmpV2.x, tmpV2.y, tmpV2.z, 0);
      tick();
    }
  }
}

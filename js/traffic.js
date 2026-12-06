// CityBoy — traffic: cars / buses / rovers on the road graph, boats on the water.
'use strict';

// ---------------------------------------------------------------------------
//  Road helpers (shared with tanks)
// ---------------------------------------------------------------------------
function edgeOpen(e) {
  if (e.kind === 'none') return false;
  if (e.kind === 'bridge') return e.bridge && e.bridge.alive >= e.bridge.total;
  return true;
}
function edgePos(e, fromNode, s, lane, out) {
  const A = NODES[fromNode], B = NODES[fromNode === e.a ? e.b : e.a];
  const dx = (B.x - A.x) / e.len, dz = (B.z - A.z) / e.len;
  out.x = A.x + dx * s - dz * lane; out.z = A.z + dz * s + dx * lane; out.yaw = Math.atan2(dx, dz);
  // distance along the edge measured from node a (bridges are defined from a)
  out.sa = fromNode === e.a ? s : e.len - s;
  return out;
}
function roadY(e, sa, x, z) {
  if (e.kind === 'bridge' && sa > e.g0 - 1 && sa < e.g1 + 1) {
    return cellAt(x, e.deckTop - 0.5, z) >= 0 ? e.deckTop : null;
  }
  return groundAt(x, z);
}
// emergency vehicles: prefer the road that heads toward (tx, tz)
function nextEdgeToward(node, cameFrom, tx, tz) {
  let best = null, bd = 1e9;
  for (const e of NODES[node].edges) {
    if (!edgeOpen(e) || e === cameFrom) continue;
    const o = NODES[e.a === node ? e.b : e.a], d = Math.hypot(o.x - tx, o.z - tz) + rand() * 6;
    if (d < bd) { bd = d; best = e; }
  }
  return best || nextEdge(node, cameFrom);
}
function nextEdge(node, cameFrom) {
  const opts = [];
  for (const e of NODES[node].edges) {
    if (!edgeOpen(e) || e === cameFrom) continue;
    opts.push(e);
  }
  if (!opts.length) return cameFrom && edgeOpen(cameFrom) ? cameFrom : null;
  return pickOne(opts);
}

// ---------------------------------------------------------------------------
//  Vehicles: cars, taxis, vans, buses, trucks, police, ambulances, fire engines, tractors, rovers.
//  One shared body + dark-parts mesh (scaled per kind) plus optional extras (light bar, taxi sign,
//  ladder, tractor wheels) and head / tail lights that glow at night.
// ---------------------------------------------------------------------------
const C_MAX = Math.round((PLANET.domes ? 30 : 100) * SZ.cars * QUALITY.cars) + 18;
const carBodyGeo = mergeGeometries([new THREE.BoxGeometry(1, 0.42, 2).translate(0, 0.38, 0), new THREE.BoxGeometry(0.88, 0.06, 0.92).translate(0, 0.95, -0.12)]);
const carDarkGeo = mergeGeometries([
  new THREE.BoxGeometry(0.84, 0.34, 1.0).translate(0, 0.76, -0.1),
  ...[[-0.46, 0.62], [0.46, 0.62], [-0.46, -0.62], [0.46, -0.62]].map(([x, z]) => new THREE.CylinderGeometry(0.22, 0.22, 0.16, 8).rotateZ(Math.PI / 2).translate(x, 0.22, z)),
]);
const carBody = new THREE.InstancedMesh(carBodyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), C_MAX);
const carDark = new THREE.InstancedMesh(carDarkGeo, new THREE.MeshLambertMaterial({ color: 0x23272e }), C_MAX);
const headMat = new THREE.MeshBasicMaterial({ color: 0x777766, toneMapped: false }), tailMat = new THREE.MeshBasicMaterial({ color: 0x551111, toneMapped: false });
const EXTRA = {
  bar: new THREE.InstancedMesh(new THREE.BoxGeometry(0.72, 0.11, 0.2).translate(0, 1.03, -0.12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), C_MAX),
  sign: new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.17, 0.16).translate(0, 1.06, -0.12), new THREE.MeshLambertMaterial({ color: 0xfff3b0, emissive: 0x332a00 }), C_MAX),
  ladder: new THREE.InstancedMesh(mergeGeometries([new THREE.BoxGeometry(0.08, 0.08, 1.7).translate(-0.17, 1.05, -0.15), new THREE.BoxGeometry(0.08, 0.08, 1.7).translate(0.17, 1.05, -0.15),
    ...[-0.8, -0.4, 0, 0.4, 0.8].map(z => new THREE.BoxGeometry(0.34, 0.05, 0.05).translate(0, 1.05, z - 0.15))]), new THREE.MeshLambertMaterial({ color: 0xc9c9c9 }), C_MAX),
  wheels: new THREE.InstancedMesh(mergeGeometries([-0.52, 0.52].map(x => new THREE.CylinderGeometry(0.46, 0.46, 0.2, 10).rotateZ(Math.PI / 2).translate(x, 0.46, -0.45))), new THREE.MeshLambertMaterial({ color: 0x1b1d21 }), C_MAX),
  head: new THREE.InstancedMesh(mergeGeometries([-0.3, 0.3].map(x => new THREE.BoxGeometry(0.2, 0.1, 0.05).translate(x, 0.46, 1.01))), headMat, C_MAX),
  tail: new THREE.InstancedMesh(mergeGeometries([-0.34, 0.34].map(x => new THREE.BoxGeometry(0.18, 0.1, 0.05).translate(x, 0.46, -1.01))), tailMat, C_MAX),
};
for (const m of [carBody, carDark, ...Object.values(EXTRA)]) { m.castShadow = m !== EXTRA.head && m !== EXTRA.tail; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < C_MAX; i++) m.setMatrixAt(i, ZERO_M); scene.add(m); }
for (let i = 0; i < C_MAX; i++) EXTRA.bar.setColorAt(i, tmpC.setHex(0xff2020));
const CAR_COLS = PLANET.domes ? [0xf2f2f2, 0xe9e9e9, 0xffb703, 0xdfe7ee] : [0xd62828, 0x1d3557, 0xf1faee, 0x2a9d8f, 0xe9c46a, 0x6c757d, 0x111111, 0xffffff, 0x8ecae6, 0xbc4749, 0x588157, 0xf77f00];
const VEH = {
  car:       { s: [1, 1, 1] },
  van:       { s: [1.05, 1.25, 1.2], cols: [0xf1f1f1, 0x6c757d, 0x1d3557, 0xe9c46a] },
  bus:       { s: [1.15, 1.35, 2.5], cols: [0xf4c430, 0x2a9d8f, 0xd62828] },
  truck:     { s: [1.12, 1.55, 2.6], cols: [0xf4f4f4, 0x8d99ae, 0xbc4749, 0x264653] },
  taxi:      { s: [1, 1, 1], cols: [0xf6c90e], extras: ['sign'] },
  police:    { s: [1, 1, 1.05], cols: [0x1d3557, 0xf1f1f1], extras: ['bar'], siren: true, emergency: true },
  ambulance: { s: [1.1, 1.35, 1.4], cols: [0xf4f4f4], extras: ['bar'], siren: true, emergency: true },
  fire:      { s: [1.15, 1.35, 2.3], cols: [0xc1121f], extras: ['bar', 'ladder'], siren: true, emergency: true },
  tractor:   { s: [0.95, 1.15, 0.85], cols: [0x2d6a4f, 0xd62828, 0x3a5a40], extras: ['wheels'], slow: true },
};
const VEH_MIX = PLANET.domes ? { car: 0.85, van: 0.15 }
  : SIZE === 'farm' ? { car: 0.35, tractor: 0.3, truck: 0.2, van: 0.15 }
  : SIZE === 'village' ? { car: 0.6, van: 0.12, tractor: 0.1, bus: 0.06, truck: 0.08, police: 0.04 }
  : SIZE === 'mega' ? { car: 0.45, taxi: 0.22, van: 0.08, bus: 0.1, truck: 0.08, police: 0.05, ambulance: 0.01, fire: 0.01 }
  : { car: 0.58, taxi: 0.1, van: 0.1, bus: 0.07, truck: 0.08, police: 0.04, ambulance: 0.015, fire: 0.015 };
function pickVehicle() { let r = rand(); for (const k in VEH_MIX) { r -= VEH_MIX[k]; if (r <= 0) return k; } return 'car'; }
const cars = [];
const freeCarSlots = [];
const cp = { x: 0, z: 0, yaw: 0, sa: 0 };
function spawnCar(e, from, s, kind = pickVehicle()) {
  let idx;
  if (freeCarSlots.length) idx = freeCarSlots.pop();
  else if (cars.length < C_MAX) idx = cars.length;
  else return null;
  const V = VEH[kind];
  const c = { idx, kind, e, from, s, st: 0, speed: 0, vmax: V.slow ? rr(2.5, 3.5) : rr(5.5, 8) * (V.emergency ? 1.25 : 1), lane: 1.0, x: 0, y: 0, z: 0, yaw: 0,
    vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, wx: 0, wz: 0, t: 0, panic: 0, burn: 0, stuck: 0, spray: 0,
    sx: V.s[0], sy: V.s[1], sz: V.s[2], col: V.cols ? pickOne(V.cols) : pickOne(CAR_COLS), extras: V.extras || [], siren: !!V.siren };
  carBody.setColorAt(idx, tmpC.setHex(c.col)); if (carBody.instanceColor) carBody.instanceColor.needsUpdate = true;
  for (const k in EXTRA) EXTRA[k].setMatrixAt(idx, ZERO_M);
  if (idx === cars.length) cars.push(c); else cars[idx] = c;
  return c;
}
// emergency services head for the latest trouble
const incident = { x: 0, z: 0, t: -99, lost: 0 };
let dispatchT = 4;
function dispatchEmergency(dt) {
  if (PLANET.domes) return;
  dispatchT -= dt; if (dispatchT > 0) return;
  dispatchT = rr(1.5, 3);
  const trouble = stats.cellsLost - incident.lost > 25 || fires.length > 2;
  if (!trouble) return;
  incident.lost = stats.cellsLost;
  let n = 0; for (const c of cars) if (c.st === 0 && VEH[c.kind].emergency) n++;
  if (n >= (SIZE === 'mega' ? 14 : 9)) return;
  const kind = fires.length > 2 && rand() < 0.5 ? 'fire' : rand() < 0.6 ? 'police' : 'ambulance';
  const open = EDGES.filter(e => edgeOpen(e)); if (!open.length) return;
  let best = null, bd = -1; // arrive from the far side of town
  for (let k = 0; k < 8; k++) { const e = pickOne(open), A = NODES[e.a], d = Math.hypot(A.x - incident.x, A.z - incident.z); if (d > bd) { bd = d; best = e; } }
  const c = spawnCar(best, rand() < 0.5 ? best.a : best.b, 3, kind);
  if (c && rand() < 0.4) toast(kind === 'fire' ? '🚒 Fire crews responding' : kind === 'police' ? '🚓 Police on the way' : '🚑 Ambulance dispatched', 'emerg', 6);
}
function wreckCar(c, vx = 0, vy = 0, vz = 0) {
  if (c.st === 4) return;
  if (c.st === 0 || c.st === 3) stats.cars++;
  c.st = 1; c.vx = vx; c.vy = vy; c.vz = vz; c.wx = rr(-3, 3); c.wz = rr(-3, 3);
  c.burn = rand() < 0.5 ? rr(6, 14) : 0;
  carBody.setColorAt(c.idx, tmpC.setHex(c.col).multiplyScalar(0.35)); carBody.instanceColor.needsUpdate = true;
}
function removeCar(c) {
  if (c.dead) return;
  c.st = 4; carBody.setMatrixAt(c.idx, ZERO_M); carDark.setMatrixAt(c.idx, ZERO_M);
  for (const k in EXTRA) EXTRA[k].setMatrixAt(c.idx, ZERO_M);
  c.dead = true; freeCarSlots.push(c.idx);
}
function initTraffic() {
  const open = EDGES.filter(e => edgeOpen(e));
  if (!open.length) return;
  const N = Math.round((PLANET.domes ? 22 : 80) * SZ.cars * QUALITY.cars);
  for (let n = 0; n < N; n++) {
    const e = pickOne(open), from = rand() < 0.5 ? e.a : e.b;
    spawnCar(e, from, rr(3, e.len - 3));
  }
}
function updateCars(dt) {
  for (const c of cars) {
    if (c.st === 4) continue;
    if (c.st === 0) {
      // drive
      c.panic = Math.max(0, c.panic - dt);
      let target = c.panic > 0 ? c.vmax * 1.7 : c.vmax;
      if (c.kind === 'fire') { // stop at the nearest blaze and hose it down
        c.spray -= dt;
        if (c.spray <= 0) {
          c.spray = 0.4; c.hose = null; let bd = 11;
          for (const f of fires) { const d = Math.hypot(f.x - c.x, f.z - c.z); if (d < bd) { bd = d; c.hose = f; } }
          if (!c.hose && fires.length) { const f = fires[(rand() * fires.length) | 0]; c.goalX = f.x; c.goalZ = f.z; incident.t = Math.max(incident.t, time - 30); }
        }
        if (c.hose && fires.includes(c.hose)) {
          target = 0;
          const f = c.hose; f.life -= dt * 2.2;
          if (rand() < dt * 30) {
            const dx = f.x - c.x, dz = f.z - c.z, dy = f.y - c.y - 1.2, l = Math.hypot(dx, dz) + 0.01;
            spawnFx(smokePool, c.x, c.y + 1.3, c.z, dx / l * 9 + rr(-.6, .6), dy * 1.1 + 4 + rr(-.5, .5), dz / l * 9 + rr(-.6, .6), 1.0, 0.18, 0.5, 0xcfe8ff, 0xffffff, 0.4, -G * 0.6);
          }
        } else c.hose = null;
      }
      for (const o of cars) { // keep distance from the car ahead in this lane
        if (o === c || o.st !== 0 || o.e !== c.e || o.from !== c.from) continue;
        const gap = o.s - c.s; if (gap > 0 && gap < 3.4 * c.sz) target = Math.min(target, Math.max(0, (gap - 2.4 * c.sz)) * 2.5);
      }
      c.speed += clamp(target - c.speed, -12 * dt, 6 * dt);
      c.s += c.speed * dt;
      if (c.s >= c.e.len - 2) {
        const node = c.from === c.e.a ? c.e.b : c.e.a;
        let ne;
        if (c.siren && time - incident.t < 60) ne = nextEdgeToward(node, c.e, c.goalX !== undefined ? c.goalX : incident.x, c.goalZ !== undefined ? c.goalZ : incident.z);
        else ne = nextEdge(node, c.e);
        if (!ne) { c.s = c.e.len - 2; c.speed = 0; }
        else { c.e = ne; c.from = node; c.s = 2; }
      }
      edgePos(c.e, c.from, c.s, c.lane, cp);
      const y = roadY(c.e, cp.sa, cp.x, cp.z);
      if (y === null) { // the bridge is gone under us
        c.x = cp.x; c.z = cp.z; tmpV.set(Math.sin(cp.yaw), 0, Math.cos(cp.yaw)).multiplyScalar(c.speed);
        wreckCar(c, tmpV.x, 0, tmpV.z); continue;
      }
      // rubble blocks the road: turn around
      const gx = Math.floor(cp.x + HALF), gz = Math.floor(cp.z + HALF);
      if (gx >= 0 && gz >= 0 && gx < MAP && gz < MAP && rubble[gz * MAP + gx] > 0.9) {
        c.stuck += dt; c.speed = 0;
        if (c.stuck > 1.5) { c.stuck = 0; c.from = c.from === c.e.a ? c.e.b : c.e.a; c.s = c.e.len - c.s; }
      }
      c.x = cp.x; c.z = cp.z; c.yaw += angDiff(cp.yaw, c.yaw) * Math.min(1, dt * 8);
      c.y = lerp(c.y || y, y, Math.min(1, dt * 12));
      const depth = waterSurf(c.x, c.z) - groundAt(c.x, c.z);
      if (depth > 0.7) { c.st = 3; c.t = rr(15, 30); c.vx = c.vz = 0; stats.cars++; }
      if (c.speed > 9) { const pi = personNear(c.x, c.z, 0.9); if (pi >= 0 && pY[pi] - c.y < 1) killPerson(pi, Math.sin(c.yaw) * 6, 4, Math.cos(c.yaw) * 6); }
    } else if (c.st === 1) {
      // tumbling wreck
      c.vy -= G * dt;
      const ws = waterSurf(c.x, c.z);
      if (c.y < ws) { const f = waterFlow(c.x, c.z); c.vx += (f.x - c.vx) * dt * 2; c.vz += (f.z - c.vz) * dt * 2; c.vy += G * dt * 0.8; c.vy *= 1 - dt * 2; }
      const ox = c.x, oz = c.z;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      c.rx += c.wx * dt; c.rz += c.wz * dt;
      const cc = cellAt(c.x, c.y + 0.5, c.z);
      if (cc >= 0) {
        if (c.vx * c.vx + c.vz * c.vz + c.vy * c.vy > 200) breakCell(cc, c.vx * 0.4, 2, c.vz * 0.4);
        if (c.y + 0.5 > CY[cc] + 0.8) { c.y = CY[cc] + 1; c.vy = Math.abs(c.vy) * 0.2; }
        else { c.x = ox; c.z = oz; c.vx *= -0.3; c.vz *= -0.3; }
      }
      const sp2 = c.vx * c.vx + c.vz * c.vz;
      if (sp2 > 30) { const pi = personNear3(c.x, c.y, c.z, 1.1); if (pi >= 0) killPerson(pi, c.vx * 0.5, 4, c.vz * 0.5); }
      const fl = groundAt(c.x, c.z);
      if (c.y < fl) {
        c.y = fl;
        if (c.vy < -6) { c.vy = -c.vy * 0.3; c.wx *= 0.5; c.wz *= 0.5; }
        else { c.vy = 0; c.vx *= 0.8; c.vz *= 0.8; c.wx *= 0.8; c.wz *= 0.8; if (sp2 < 1) { c.st = 2; c.rx = Math.round(c.rx / Math.PI) * Math.PI; c.rz = Math.round(c.rz / Math.PI) * Math.PI; } }
      }
      if (c.y < -30 || Math.abs(c.x) > 400 || Math.abs(c.z) > 400) { removeCar(c); continue; }
    } else if (c.st === 2) {
      c.y = groundAt(c.x, c.z);
      const ws = waterSurf(c.x, c.z); if (ws > c.y + 0.8 && waterFlow(c.x, c.z).strong) c.st = 1;
    } else if (c.st === 3) {
      // floating away
      const ws = waterSurf(c.x, c.z), fl = groundAt(c.x, c.z);
      const f = waterFlow(c.x, c.z);
      c.vx += (f.x * 0.9 - c.vx) * dt * 1.5; c.vz += (f.z * 0.9 - c.vz) * dt * 1.5;
      const nx = c.x + c.vx * dt, nz = c.z + c.vz * dt;
      const cc = cellAt(nx, Math.max(fl, ws - 0.3), nz);
      if (cc < 0) { c.x = nx; c.z = nz; } else { if (c.vx * c.vx + c.vz * c.vz > 60) breakCell(cc, c.vx * 0.3, 1, c.vz * 0.3); c.vx *= -0.3; c.vz *= -0.3; }
      c.t -= dt; c.rx = Math.sin(time * 1.3 + c.idx) * 0.15; c.rz = Math.cos(time * 1.1 + c.idx) * 0.15; c.yaw += dt * 0.3;
      c.y = c.t > 0 ? ws - 0.35 : Math.max(fl, c.y - dt * 0.4);
      if (ws - fl < 0.3) { c.st = 2; c.y = fl; }
      if (c.y <= fl + 0.01 && c.t <= 0) c.st = 2;
    }
    if (c.burn > 0) {
      c.burn -= dt;
      if (rand() < dt * 10) fire(c.x + rr(-.4, .4), c.y + 0.9, c.z + rr(-.4, .4), 0, rr(2, 3), 0, rr(0.4, 0.8), 0.5, 1);
      if (rand() < dt * 4) smoke(c.x, c.y + 1.4, c.z, rr(-.3, .3), rr(1.5, 3), rr(-.3, .3), rr(3, 5), 0.6, 2, 0x1e1e1e, 0x5d5d5d);
    }
    dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(c.rx, c.yaw, c.rz); dummy.scale.set(c.sx, c.sy, c.sz); dummy.updateMatrix();
    carBody.setMatrixAt(c.idx, dummy.matrix); carDark.setMatrixAt(c.idx, dummy.matrix);
    for (const k of c.extras) EXTRA[k].setMatrixAt(c.idx, dummy.matrix);
    if (c.st === 0 || c.st === 3) { EXTRA.head.setMatrixAt(c.idx, dummy.matrix); EXTRA.tail.setMatrixAt(c.idx, dummy.matrix); }
    else { EXTRA.head.setMatrixAt(c.idx, ZERO_M); EXTRA.tail.setMatrixAt(c.idx, ZERO_M); }
    if (c.siren) {
      const on = c.st === 0 && Math.floor(time * 6 + c.idx) % 2 === 0;
      EXTRA.bar.setColorAt(c.idx, tmpC.setHex(c.st !== 0 ? 0x333333 : c.kind === 'police' ? (on ? 0xff2020 : 0x2050ff) : c.kind === 'ambulance' ? (on ? 0xff2020 : 0xffffff) : (on ? 0xff2020 : 0xffc400)));
      sirenDirty = true;
    }
  }
  carBody.instanceMatrix.needsUpdate = carDark.instanceMatrix.needsUpdate = true;
  for (const k in EXTRA) EXTRA[k].instanceMatrix.needsUpdate = true;
  if (sirenDirty) { EXTRA.bar.instanceColor.needsUpdate = true; sirenDirty = false; }
  dispatchEmergency(dt);
}
let sirenDirty = false;
function carsPanic(x, z, R) { for (const c of cars) if (c.st === 0 && Math.hypot(c.x - x, c.z - z) < R) c.panic = rr(6, 12); }

// ---------------------------------------------------------------------------
//  Boats
// ---------------------------------------------------------------------------
const boats = [];
const BOAT_KINDS = {
  speed: { len: 2.6, speed: 6.5 }, sail: { len: 3, speed: 2.6 }, ferry: { len: 6.5, speed: 3.2 }, cargo: { len: 11, speed: 2.2 },
  cruise: { len: 16, speed: 1.8 }, laker: { len: 15, speed: 1.6 },
};
function makeBoat(kind) {
  const g = new THREE.Group();
  const white = lam(0xf4f4f4), dark = lam(0x2b2d42);
  if (kind === 'speed') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 2.6), white); hull.position.y = 0.05; g.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.67, 0.9, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), white); nose.scale.y = 0.45; nose.position.set(0, 0.05, 1.7); g.add(nose);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.1, 2.62), lam(pickOne([0xd62828, 0x1d3557, 0xf77f00]))); stripe.position.y = 0.12; g.add(stripe);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.1), dark); ws.position.set(0, 0.4, 0.3); ws.rotation.x = -0.4; g.add(ws);
  } else if (kind === 'sail') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 2.8), white); g.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 5), lam(0xc9b28a)); mast.position.set(0, 1.9, 0.3); g.add(mast);
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0, 3); shape.lineTo(1.8, 0); shape.lineTo(0, 0);
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0xfffdf5, side: THREE.DoubleSide }));
    sail.rotation.y = -Math.PI / 2; sail.position.set(0, 0.35, 0.3); g.add(sail);
  } else if (kind === 'ferry') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 6.5), lam(0x1d4e89)); g.add(hull);
    const d1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.6), white); d1.position.set(0, 0.8, -0.3); g.add(d1);
    const d2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.4), white); d2.position.set(0, 1.42, 0.2); g.add(d2);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 4.4), dark); win.position.set(0, 0.88, -0.3); g.add(win);
    const fun = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.9, 8), lam(0xd62828)); fun.position.set(0, 2.0, -0.6); g.add(fun);
  } else if (kind === 'cruise') {
    // white superstructure stacked deck on deck, rows of cabin windows, a pool and twin funnels
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.5, 16), lam(0x1d3557)); hull.position.y = 0.1; g.add(hull);
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 1.5, 3, 1).rotateY(Math.PI / 6), lam(0x1d3557)); bow.scale.z = 1.4; bow.position.set(0, 0.1, 8.4); g.add(bow);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.25, 16.02), lam(0xd62828)); boot.position.y = -0.5; g.add(boot);
    for (let d = 0; d < 5; d++) {
      const w = 3.4 - d * 0.22, L = 13.6 - d * 1.5, y = 1.2 + d * 0.62;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, L), white); deck.position.set(0, y, -0.4 + d * 0.15); g.add(deck);
      const win = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.16, L - 0.6), d < 3 ? lam(0x5fa8d3) : dark); win.position.set(0, y + 0.06, -0.4 + d * 0.15); g.add(win);
    }
    const pool = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 2.2), lam(0x48cae4)); pool.position.set(0, 4.12, 1.6); g.add(pool);
    for (const z of [-2.6, -4.6]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 1.4), lam(0xf4f4f4)); f.position.set(0, 4.7, z); g.add(f); const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.35, 1.42), lam(0xd62828)); cap.position.set(0, 5.25, z); g.add(cap); }
    const br = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.45, 0.9), white); br.position.set(0, 3.7, 5.3); g.add(br);
  } else if (kind === 'laker') {
    // long, low lake freighter: pilot house at the bow, engine house at the stern, hatches in between
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 15), lam(0x8c2f1f)); g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 15), lam(0x6b6b6b)); deck.position.y = 0.68; g.add(deck);
    for (let k = 0; k < 9; k++) { const h = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.9), lam(0x9a9a9a)); h.position.set(0, 0.82, 4.8 - k * 1.2); g.add(h); }
    const fw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 1.3), white); fw.position.set(0, 1.4, 6.6); g.add(fw);
    const fwin = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.3, 1.32), dark); fwin.position.set(0, 1.85, 6.6); g.add(fwin);
    const aft = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.6, 2.2), white); aft.position.set(0, 1.5, -6.3); g.add(aft);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.7), lam(0x222222)); st.position.set(0, 2.8, -6.6); g.add(st);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 9), lam(0x444444)); boom.position.set(0.9, 1.3, -1); boom.rotation.y = 0.12; g.add(boom);
  } else {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.2, 11), lam(0x7a1f1f)); g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 11), lam(0x3a3a3a)); deck.position.y = 0.62; g.add(deck);
    for (let k = 0; k < 6; k++) for (let l = 0; l < (1 + (rand() * 3 | 0)); l++) {
      const ct = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 1.3), lam(pickOne([0xe63946, 0x457b9d, 0x2a9d8f, 0xe9c46a, 0xf4a261, 0x6c757d]))); ct.position.set(0, 1.05 + l * 0.76, 3.7 - k * 1.4); g.add(ct);
    }
    const br = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 1.4), white); br.position.set(0, 1.5, -4.6); g.add(br);
  }
  g.rotation.order = 'YXZ';
  return shadowAll(g);
}
const depthStill = (x, z) => WL - terrainH(x, z);
function spawnBoat(kind, x, z) {
  const k = BOAT_KINDS[kind];
  const g = makeBoat(kind); scene.add(g);
  const b = { g, kind, len: k.len, vmax: k.speed * rr(0.8, 1.2), x, z, yaw: rand() * 6.28, speed: 0, st: 0, t: 0, hp: k.len * 10, vx: 0, vz: 0, vy: 0, turn: 0, stuck: 0, roll: 0, pitch: 0, y: WL };
  boats.push(b); return b;
}
function initBoats() {
  if (!HAS_WATER) return;
  const big = TYPE === 'coastal' || TYPE === 'island';
  const plan = MAPT === 'dday' ? [] : NAVY ? (TYPE === 'sail' ? ['sail', 'sail', 'sail', 'sail'] : TYPE === 'harbor' ? ['speed', 'speed', 'ferry', 'speed', 'sail'] : ['speed', 'speed', 'speed', 'speed', 'speed', 'speed'])
    : big ? ['cruise', 'laker', 'cargo', 'cargo', 'ferry', 'ferry', 'sail', 'sail', 'sail', 'sail', 'speed', 'speed', 'speed', 'speed', 'speed']
    : TYPE === 'river' ? ['laker', 'speed', 'speed', 'sail', 'sail', 'speed', 'sail', 'speed'] : ['sail', 'speed', 'sail', 'speed'];
  for (const kind of plan) {
    const need = Math.min(4.5, BOAT_KINDS[kind].len * 0.4 + 1.2);
    for (let n = 0; n < 400; n++) {
      let x, z;
      if (TYPE === 'river' && rand() < 0.8) { z = rr(-HALF + 5, HALF - 5); x = riverX(z) + rr(-1.5, 1.5); }
      else { x = rr(-HALF - 50, HALF + 50); z = rr(-HALF - 50, HALF + 50); }
      if (depthStill(x, z) < need || cellAt(x, WL + 0.5, z) >= 0) continue;
      spawnBoat(kind, x, z); break;
    }
  }
}
function sinkBoat(b) {
  if (b.st === 2) return;
  b.st = 2; b.t = 0; stats.boats++;
  if (b.kind === 'cruise') { const lost = 40 + (rand() * 80 | 0); stats.dead += lost; toast(`🛳️ CRUISE SHIP SINKING! ${lost} lost`, 'boat', 1); }
  else toast(b.kind === 'cargo' || b.kind === 'laker' ? '🚢 SHIP SUNK!' : b.kind === 'ferry' ? '⛴️ Ferry sunk!' : '⛵ Boat sunk', 'boat', 1);
}
function updateBoats(dt) {
  for (let k = boats.length - 1; k >= 0; k--) {
    const b = boats[k];
    const ws = waterSurf(b.x, b.z), fl = groundAt(b.x, b.z), f = waterFlow(b.x, b.z);
    if (b.st === 0) {
      if (f.strong && ws - fl > 0.5) { b.st = 1; }
      else {
        const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), look = b.len * 0.6 + 2.5;
        const ax = b.x + hx * look, az = b.z + hz * look;
        const blocked = waterSurf(ax, az) - groundAt(ax, az) < b.len * 0.12 + 0.9 || cellAt(ax, ws + 0.4, az) >= 0 || Math.abs(ax) > HALF + 70 || Math.abs(az) > HALF + 70;
        if (blocked) { b.turn = b.turn || (rand() < 0.5 ? 1 : -1); b.stuck += dt; b.speed *= 1 - dt * 1.5; }
        else { b.stuck = 0; if (rand() < dt * 0.25) b.turn = 0; else if (!b.turn && rand() < dt * 0.15) b.turn = rand() < 0.5 ? 0.3 : -0.3; }
        if (b.stuck > 4) { b.yaw += Math.PI; b.stuck = 0; }
        b.yaw += b.turn * dt * (6 / b.len);
        b.speed += (b.vmax - b.speed) * dt * 0.5;
        const nx = b.x + hx * b.speed * dt, nz = b.z + hz * b.speed * dt;
        if (waterSurf(nx, nz) - groundAt(nx, nz) > 0.6 && cellAt(nx, ws + 0.4, nz) < 0) { b.x = nx; b.z = nz; }
        b.pitch = Math.sin(time * 1.7 + k) * 0.03; b.roll = Math.sin(time * 1.3 + k * 2) * 0.05 - b.turn * 0.06 + (b.heel || 0) * Math.cos(time * 5); if (b.heel) b.heel *= 1 - Math.min(1, dt * 0.8);
        if (b.kind === 'speed' && rand() < dt * 8) spawnFx(smokePool, b.x - hx * 1.4, ws + 0.1, b.z - hz * 1.4, -hx * 2 + rr(-.5, .5), rr(0.5, 1.5), -hz * 2 + rr(-.5, .5), 0.8, 0.25, 0.6, 0xffffff, 0xdcefff, 1, -4);
      }
      b.y = ws;
    } else if (b.st === 1) {
      // carried by the wave
      b.vx += (f.x * 1.1 - b.vx) * dt * 1.4; b.vz += (f.z * 1.1 - b.vz) * dt * 1.4;
      b.yaw += angDiff(Math.atan2(b.vx, b.vz), b.yaw) * dt * 0.6 + rr(-0.5, 0.5) * dt;
      const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
      const hit = cellAt(nx, ws + 0.3, nz);
      if (hit >= 0) {
        const sp = Math.hypot(b.vx, b.vz);
        explodeSoft(nx, ws + 0.5, nz, Math.min(3.2, b.len * 0.3), sp * 0.8);
        b.hp -= sp * 2; b.vx *= -0.2; b.vz *= -0.2;
        if (b.hp <= 0) sinkBoat(b);
      } else { b.x = nx; b.z = nz; }
      const pi = personNear3(b.x, ws, b.z, b.len * 0.4); if (pi >= 0) killPerson(pi, b.vx * 0.5, 3, b.vz * 0.5);
      b.roll = Math.sin(time * 3 + k) * 0.25; b.pitch = Math.sin(time * 2.1 + k) * 0.18;
      b.y = Math.max(ws, fl);
      if (ws - fl < 0.3) { b.st = 3; b.y = fl; b.roll = rr(0.3, 0.6) * (rand() < .5 ? 1 : -1); toast('🚢 Ship stranded!', 'strand', 3); stats.boats++; }
      else if (!f.strong) { b.st = 0; b.speed = 0; }
    } else if (b.st === 2) {
      b.t += dt; b.y -= dt * 0.35; b.pitch += dt * 0.05; b.roll += dt * 0.03;
      if (b.t < 6 && rand() < dt * 6) smoke(b.x + rr(-1, 1), b.y + 1.2, b.z + rr(-1, 1), 0, rr(1, 2), 0, rr(3, 5), 0.8, 2.4, 0x1e1e1e, 0x666666);
      if (b.t < 4 && rand() < dt * 10) fire(b.x + rr(-1, 1), b.y + 0.8, b.z + rr(-1, 1), 0, rr(1, 3), 0, 0.6, 0.6, 1.2);
      if (b.y < fl - 2 - b.len * 0.15 || b.t > 14 + b.len * 0.5) { scene.remove(b.g); boats.splice(k, 1); continue; }
    } else if (b.st === 3) {
      b.y = Math.max(fl, ws > fl + 0.6 ? ws : fl);
      if (ws - fl > 1.2 && f.strong) b.st = 1;
    }
    b.g.position.set(b.x, b.y, b.z); b.g.rotation.set(b.pitch, b.yaw, b.roll);
  }
}
// cheaper explosion used when a ship rams buildings
function explodeSoft(x, y, z, r, power) {
  const r2 = r * r;
  for (let gy = Math.max(0, Math.floor(y - r)); gy <= Math.min(MAXH - 1, Math.floor(y + r)); gy++)
    for (let gz = Math.max(0, Math.floor(z + HALF - r)); gz <= Math.min(MAP - 1, Math.floor(z + HALF + r)); gz++)
      for (let gx = Math.max(0, Math.floor(x + HALF - r)); gx <= Math.min(MAP - 1, Math.floor(x + HALF + r)); gx++) {
        const c = occ[OI(gx, gy, gz)] - 1; if (c < 0) continue;
        const dx = gx + 0.5 - HALF - x, dy = gy + 0.5 - y, dz = gz + 0.5 - HALF - z;
        if (dx * dx + dy * dy + dz * dz > r2 || rand() < 0.4) continue;
        breakCell(c, dx * power * 0.3, 1 + rand() * 2, dz * power * 0.3);
      }
  boom(r / 3); shake.amt = Math.min(3, shake.amt + 0.4);
}

// ---------------------------------------------------------------------------
//  Shared: explosions hit vehicles & boats
// ---------------------------------------------------------------------------
function hitVehicles(x, y, z, r, power, src) {
  const R = r * 1.9;
  for (const c of cars) {
    if (c.st === 4) continue;
    const dx = c.x - x, dy = c.y + 0.5 - y, dz = c.z - z, d = Math.hypot(dx, dy, dz);
    if (d > R) continue;
    const f = 1 - d / R, inv = 1 / (d + 0.3);
    wreckCar(c, dx * inv * power * f * 1.2, power * f * 0.9 + 3, dz * inv * power * f * 1.2);
    if (d < r * 0.7 && rand() < 0.5) { c.burn = rr(10, 18); after(rr(0.2, 0.8), () => { fxExplosion(c.x, c.y + 0.5, c.z, 1.6); boom(0.6); }); }
  }
  carsPanic(x, z, r * 6);
  for (const b of boats) {
    if (b.st === 2) continue;
    const d = Math.hypot(b.x - x, b.z - z) - b.len * 0.4;
    if (d > r || Math.abs(b.y - y) > r + 2) continue;
    b.hp -= power * (1 - Math.max(0, d) / r) * 4;
    if (b.hp <= 0) sinkBoat(b);
  }
  hitSubs(x, y, z, r, power); hitDestroyers(x, y, z, r, power); hitVessels(x, y, z, r, power);
  for (const t of tanks) {
    if (t === src || t.dead) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < r + 1.5) { t.hp -= power * (1 - d / (r + 1.5)) * 5; if (t.hp <= 0) destroyTank(t); }
  }
  if (AIRCRAFT.length) hitAircraft(x, y, z, r, power);
  if (pets.length && !petBlast && power > 8) for (const p of pets) if (p.state !== 'drop' && Math.hypot(p.x - x, p.z - z) < 16 + r && Math.abs(y - p.y - 12) < 18) annoyPet(p, x, z);
  if (heli && heli.alive) {
    const d = heli.pos.distanceTo(tmpV3.set(x, y, z));
    if (d < r + 2 && src !== 'heli') { heli.hp -= power * (1 - d / (r + 2)) * 3; }
  }
}
// explosions crack the glass domes
function hitDomes(x, y, z, r, power) {
  for (const d of DOMES) {
    if (!d.intact) continue;
    const e = Math.sqrt(domeRoom(d, x, y, z));
    const dist = Math.abs(e - 1) * Math.min(d.rx, d.H);
    if (dist > r + 1) continue;
    d.hp -= power * (1 - dist / (r + 1)) * 4;
    if (d.hp <= 0) breachDome(d, x, y, z);
    else if (d.hp < 60 && d.mesh) d.mesh.children[0].material.opacity = 0.16 + (1 - d.hp / 100) * 0.12;
  }
}
function breachDome(d, bx, by, bz) {
  if (!d.intact) return;
  d.intact = false;
  scene.remove(d.mesh);
  toast('🫧 DOME BREACHED — DECOMPRESSION!', 'dome', 1);
  whoosh(); boom(3); shake.amt = Math.min(4, shake.amt + 2);
  for (let n = 0; n < 220; n++) { // glass shards
    const a = rand() * 6.28, el = rand() * 1.4;
    const x = d.cx + Math.cos(a) * Math.cos(el) * d.rx, y = d.by + Math.sin(el) * d.H, z = d.cz + Math.sin(a) * Math.cos(el) * d.rz;
    spawnDebris(x, y, z, Math.cos(a) * rr(1, 6), rr(-2, 3), Math.sin(a) * rr(1, 6), 0xbfe3ff, rr(0.3, 0.8));
  }
  // atmosphere rushes out through the hole
  for (let n = 0; n < 80; n++) smoke(bx + rr(-2, 2), by + rr(-2, 2), bz + rr(-2, 2), (bx - d.cx) * rr(0.2, 0.6), rr(0, 3), (bz - d.cz) * rr(0.2, 0.6), rr(1.5, 3), 1, 4, 0xf2f6fa, 0xdde6ee, 0.2);
  for (let i = 0; i < P_MAX; i++) {
    const s = pSt[i]; if (!s || s === 4) continue;
    if (domeAt(pX[i], pZ[i], 1.02) !== d) continue;
    const dx = bx - pX[i], dz = bz - pZ[i], l = Math.hypot(dx, dz) + 1;
    killPerson(i, dx / l * rr(4, 12), rr(2, 8), dz / l * rr(4, 12));
  }
  propsNear(d.cx, d.cz, Math.max(d.rx, d.rz), i => { if (domeAt(prX[i], prZ[i]) === d && rand() < 0.6) knockProp(i); });
}

// CityBoy — people: pedestrians, shoppers, balcony-sitters, evacuees heading for high ground, swimmers, ragdolls.
'use strict';

const P_MAX = QUALITY.pMax;
const pX = new Float32Array(P_MAX), pY = new Float32Array(P_MAX), pZ = new Float32Array(P_MAX);
const pVX = new Float32Array(P_MAX), pVY = new Float32Array(P_MAX), pVZ = new Float32Array(P_MAX);
const pDir = new Float32Array(P_MAX), pT = new Float32Array(P_MAX), pSpin = new Float32Array(P_MAX);
// state: 0 none, 1 walk, 2 flee, 3 airborne, 4 dead, 5 swimming, 6 on a balcony, 7 heading for safety, 8 sheltering
const pSt = new Uint8Array(P_MAX), pDoom = new Uint8Array(P_MAX);
const pBal = new Int32Array(P_MAX).fill(-1), pGoal = new Int32Array(P_MAX).fill(-1);
const pFree = []; for (let i = P_MAX - 1; i >= 0; i--) pFree.push(i);
const deadQueue = [];
const pHead = new Int32Array(MAP * MAP).fill(-1), pNext = new Int32Array(P_MAX);
const SHIRTS = [0xe63946, 0x457b9d, 0xf4a261, 0x2a9d8f, 0xe9c46a, 0x8338ec, 0xff006e, 0x3a86ff, 0xffffff, 0x222222, 0x06d6a0, 0xfb5607];
const SUITS = [0xf2f2f2, 0xe8e8e8, 0xff8c42, 0xd9d9d9, 0x4cc9f0];
const personGeo = mergeGeometries([
  new THREE.CylinderGeometry(0.13, 0.16, 0.48, 6).translate(0, 0.24, 0),
  new THREE.SphereGeometry(0.12, 6, 4).translate(0, 0.6, 0),
]);
const personMesh = new THREE.InstancedMesh(personGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), P_MAX);
personMesh.frustumCulled = false; personMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
for (let i = 0; i < P_MAX; i++) { personMesh.setMatrixAt(i, ZERO_M); personMesh.setColorAt(i, tmpC.setHex(0xffffff)); }
scene.add(personMesh);
let personColorDirty = false;
const PSCALE = 1.35;
const isWalker = s => s === 1 || s === 2 || s === 7 || s === 8;

function blockedXZ(x, z, ox, oz) {
  if (x < -HALF + 0.3 || x > HALF - 0.3 || z < -HALF + 0.3 || z > HALF - 0.3) return true;
  const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF), dk = DECK[gz * MAP + gx];
  const th = dk ? Math.max(dk, terrainH(x, z)) : terrainH(x, z), gy = Math.floor(th + 0.15);
  if (gy >= 0 && gy < MAXH && occ[OI(gx, gy, gz)] > 0) return true;
  if (waterSurf(x, z) > th + 0.25) return true;
  if (ox !== undefined) {
    const ok = DECK[Math.floor(oz + HALF) * MAP + Math.floor(ox + HALF)];
    const oh = ok ? Math.max(ok, terrainH(ox, oz)) : terrainH(ox, oz);
    if (dk || ok) { if (Math.abs(th - oh) > 1.05) return true; }   // on deck: one step up or down at most
    else { const step = Math.hypot(x - ox, z - oz) + 1e-4; if (Math.abs(th - oh) / step > 2.2) return true; }
  }
  if (PLANET.domes && !domeAt(x, z, 0.93)) return true;
  if (AIRPORT && inAirport(x, z)) return true;
  return false;
}
function spawnPerson(x, z, st, dir) {
  let i = pFree.pop();
  if (i === undefined) {
    while (deadQueue.length) { const j = deadQueue.shift(); if (pSt[j] === 4) { i = j; break; } }
    if (i === undefined) return -1;
  }
  pX[i] = x; pZ[i] = z; pY[i] = groundAt(x, z); pVX[i] = pVY[i] = pVZ[i] = 0; pDir[i] = dir; pT[i] = rr(2, 6); pSt[i] = st; pDoom[i] = 0; pSpin[i] = 0;
  pBal[i] = -1; pGoal[i] = -1;
  const crew = HAS_WATER ? crewColor(x, z) : -1;
  personMesh.setColorAt(i, tmpC.setHex(crew >= 0 ? crew : PLANET.domes && rand() < 0.4 ? pickOne(SUITS) : pickOne(SHIRTS))); personColorDirty = true;
  return i;
}
function freeBalcony(i) { if (pBal[i] >= 0) { if (attPerson[pBal[i]] === i) attPerson[pBal[i]] = -1; pBal[i] = -1; } }
function layDead(i, count) {
  if (count) stats.dead++;
  freeBalcony(i);
  pSt[i] = 4; pDoom[i] = 0;
  pY[i] = groundAt(pX[i], pZ[i]) + 0.12;
  const ws = waterSurf(pX[i], pZ[i]); if (ws > pY[i]) pY[i] = ws - 0.05;
  personMesh.setColorAt(i, tmpC.setHex(0x6e1414)); personColorDirty = true;
  dummy.position.set(pX[i], pY[i], pZ[i]); dummy.rotation.set(Math.PI / 2, 0, pDir[i]); dummy.scale.setScalar(PSCALE); dummy.updateMatrix();
  personMesh.setMatrixAt(i, dummy.matrix);
  deadQueue.push(i);
}
function killPerson(i, vx = 0, vy = 0, vz = 0) {
  const st = pSt[i];
  if (st === 0 || st === 4 || (st === 3 && pDoom[i])) return;
  stats.dead++;
  personMesh.setColorAt(i, tmpC.setHex(0x8a1c1c)); personColorDirty = true;
  if (st === 6 && !(vx || vy || vz)) { vx = Math.sin(pDir[i]) * 1.5; vy = 1; vz = Math.cos(pDir[i]) * 1.5; }
  freeBalcony(i);
  if (vx || vy || vz) { pSt[i] = 3; pDoom[i] = 1; pVX[i] = vx; pVY[i] = vy; pVZ[i] = vz; pY[i] += 0.05; }
  else layDead(i, false);
}
function removePerson(i) { // eaten / vaporised
  if (pSt[i] === 0) return;
  if (pSt[i] !== 4 && !(pSt[i] === 3 && pDoom[i])) stats.dead++;
  despawnPerson(i);
}
function despawnPerson(i) { // went indoors
  freeBalcony(i);
  pSt[i] = 0; personMesh.setMatrixAt(i, ZERO_M); pFree.push(i);
}
function launchPerson(i, vx, vy, vz) {
  const st = pSt[i]; if (st === 0) return;
  if (st === 4) pDoom[i] = 1; // ragdoll the body
  freeBalcony(i);
  pSt[i] = 3; pVX[i] = vx; pVY[i] = vy; pVZ[i] = vz; pY[i] += 0.05;
}
function personNear(x, z, r) {
  const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF), r2 = r * r;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const ax = gx + dx, az = gz + dz; if (ax < 0 || az < 0 || ax >= MAP || az >= MAP) continue;
    for (let j = pHead[az * MAP + ax]; j >= 0; j = pNext[j]) {
      const s = pSt[j]; if (s === 4 || s === 0) continue;
      const ex = pX[j] - x, ez = pZ[j] - z; if (ex * ex + ez * ez < r2) return j;
    }
  }
  return -1;
}
function personNear3(x, y, z, r) {
  const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF), r2 = r * r;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const ax = gx + dx, az = gz + dz; if (ax < 0 || az < 0 || ax >= MAP || az >= MAP) continue;
    for (let j = pHead[az * MAP + ax]; j >= 0; j = pNext[j]) {
      const s = pSt[j]; if (s === 4 || s === 0) continue;
      const ex = pX[j] - x, ez = pZ[j] - z, ey = pY[j] + 0.4 - y;
      if (ex * ex + ez * ez < r2 && Math.abs(ey) < 0.9 + r * 0.5) return j;
    }
  }
  return -1;
}
function fleeFrom(x, z, R) {
  const R2 = R * R;
  for (let i = 0; i < P_MAX; i++) {
    const s = pSt[i];
    if (s === 6) { const dx = pX[i] - x, dz = pZ[i] - z; if (dx * dx + dz * dz < R2 && pT[i] > 0.6) pT[i] = rr(0.2, 0.6); continue; }
    if (s !== 1 && s !== 2) continue;
    const dx = pX[i] - x, dz = pZ[i] - z; if (dx * dx + dz * dz > R2) continue;
    pSt[i] = 2; pGoal[i] = -1; pDir[i] = Math.atan2(dx, dz) + rr(-0.5, 0.5); pT[i] = rr(4, 8);
  }
}

// ---------------------------------------------------------------------------
//  Escape field: the way to high ground (or into a sturdy building) when water comes
// ---------------------------------------------------------------------------
const ESC_SAFE = 7.5;
const escDist = new Int16Array(MAP * MAP), escBld = new Int32Array(MAP * MAP);
function cellWalkable(gx, gz) {
  if (gx < 1 || gz < 1 || gx >= MAP - 1 || gz >= MAP - 1) return false;
  const x = gx - HALF + 0.5, z = gz - HALF + 0.5, th = terrainH(x, z), gy = Math.floor(th + 0.15);
  if (gy >= 0 && gy < MAXH && occ[OI(gx, gy, gz)]) return false;
  if (th < WL + 0.3) return false;
  if (PLANET.domes && !domeAt(x, z, 0.93)) return false;
  return true;
}
function computeEscape() {
  escDist.fill(32767); escBld.fill(0);
  const q = [];
  const walk = new Uint8Array(MAP * MAP);
  for (let gz = 0; gz < MAP; gz++) for (let gx = 0; gx < MAP; gx++) {
    const k = gz * MAP + gx; if (!cellWalkable(gx, gz)) continue; walk[k] = 1;
    if (terrainH(gx - HALF + 0.5, gz - HALF + 0.5) >= WL + ESC_SAFE) { escDist[k] = 0; q.push(k); }
  }
  for (const b of buildings) {
    if (b.kind === 'bridge' || b.destroyed || b.alive < b.total * 0.6 || b.top - b.base < 4) continue;
    for (const [dx, dz] of b.doors) {
      const gx = Math.floor(dx + HALF), gz = Math.floor(dz + HALF), k = gz * MAP + gx;
      if (gx < 0 || gz < 0 || gx >= MAP || gz >= MAP || !walk[k]) continue;
      escDist[k] = 0; escBld[k] = b.id + 1; q.push(k);
    }
  }
  for (let h = 0; h < q.length; h++) {
    const k = q[h], d = escDist[k] + 1, gx = k % MAP, gz = (k / MAP) | 0;
    for (const n of [k - 1, k + 1, k - MAP, k + MAP]) {
      if (n < 0 || n >= MAP * MAP || !walk[n] || escDist[n] <= d) continue;
      if ((n === k - 1 && gx === 0) || (n === k + 1 && gx === MAP - 1)) continue;
      escDist[n] = d; escBld[n] = escBld[k]; q.push(n);
    }
  }
}
let escT = 0, threatWas = false;
function updateThreat(dt) {
  const threat = waterThreat();
  if (threat && !threatWas) { computeEscape(); escT = 3; toast('🏃 Citizens run for high ground!', 'esc', 4); }
  if (threat) {
    escT -= dt;
    if (escT <= 0) { escT = 3; computeEscape(); }
    for (let i = 0; i < P_MAX; i++) if (pSt[i] === 1 || pSt[i] === 2) { pSt[i] = 7; pGoal[i] = -1; }
  } else if (threatWas) {
    for (let i = 0; i < P_MAX; i++) if (pSt[i] === 7 || pSt[i] === 8) { pSt[i] = 1; pT[i] = rr(2, 6); }
  }
  threatWas = threat;
}

// ---------------------------------------------------------------------------
//  Update
// ---------------------------------------------------------------------------
let livePeople = 0, balPeople = 0, balT = 0, shopT = 0, goalT = 0;
const shopBuildings = buildings.filter(b => b.shop && b.doors.length);
function stepWalker(i, x, z, sp, dt) {
  let nx = x + Math.sin(pDir[i]) * sp * dt, nz = z + Math.cos(pDir[i]) * sp * dt;
  if (blockedXZ(nx, nz, x, z)) { pDir[i] += (rand() < .5 ? 1 : -1) * Math.PI / 2 + rr(-.4, .4); return null; }
  return [nx, nz];
}
// low gravity: people bound along in big floaty hops (huge ones when fleeing)
const LOW_G = PLANET.g < 0.6;
function lowGHop(i, fleeing) {
  const moon = PLANET.g < 0.4;
  const h0 = fleeing ? (moon ? 2.4 : 1.1) : i % 3 === 0 ? (moon ? 0.7 : 0.3) : 0;
  if (!h0) return Math.abs(Math.sin(time * 6 + i)) * 0.12;
  const T = 2 * Math.sqrt(2 * h0 / G), c = time / T + i * 0.37, n = Math.floor(c), ph = c - n;
  const r = Math.sin(n * 12.9898 + i * 78.233) * 43758.5453, k = 0.55 + 0.9 * (r - Math.floor(r));
  return 4 * h0 * k * ph * (1 - ph);
}
function updatePeople(dt) {
  pHead.fill(-1);
  let live = 0;
  const wet = waterActive() || HAS_WATER;
  const breached = PLANET.domes && DOMES.some(d => !d.intact);
  for (let i = 0; i < P_MAX; i++) {
    let st = pSt[i]; if (st === 0) continue;
    let x = pX[i], z = pZ[i];
    if (st !== 4) {
      const ws = wet ? waterSurf(x, z) : -1e9;
      const gh = groundAt(x, z);
      const depth = ws - gh;
      if (isWalker(st) && depth > 0.6) { pSt[i] = st = 5; pVX[i] = pVZ[i] = 0; }
      if (breached && st !== 3 && st !== 5 && !domeAt(x, z, 0.98)?.intact && rand() < dt * 1.2) { killPerson(i); st = pSt[i]; }
      if (st === 1 || st === 2) {
        // shoppers head for a store door
        if (st === 1 && pGoal[i] >= 0) {
          const b = buildings[pGoal[i]], dd = b.doors[0];
          const dx = dd[0] - x, dz = dd[1] - z, dist = Math.hypot(dx, dz);
          if (dist < 0.9 && !b.damaged) { b.occ++; despawnPerson(i); continue; }
          if (pT[i] > 1) pDir[i] = Math.atan2(dx, dz) + rr(-0.15, 0.15);
          if (b.damaged) pGoal[i] = -1;
        }
        const sp = st === 2 ? 4.6 : 1.15;
        const n = stepWalker(i, x, z, sp, dt);
        if (n) { x = n[0]; z = n[1]; }
        pT[i] -= dt;
        if (pT[i] <= 0) { if (st === 2) pSt[i] = 1; pGoal[i] = -1; pDir[i] += rr(-1.2, 1.2); pT[i] = rr(2, 6); }
        pY[i] = groundAt(x, z) + (LOW_G ? lowGHop(i, st === 2) : Math.abs(Math.sin(time * (st === 2 ? 17 : 9) + i)) * 0.09);
      } else if (st === 7) {
        const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF), k = gz * MAP + gx;
        const dHere = gx >= 0 && gz >= 0 && gx < MAP && gz < MAP ? escDist[k] : 32767;
        if (dHere === 0) {
          const bid = escBld[k] - 1;
          if (bid >= 0 && !buildings[bid].destroyed) { buildings[bid].occ++; despawnPerson(i); continue; }
          pSt[i] = 8; pT[i] = rr(1, 3);
        } else if (dHere === 32767) {
          pSt[i] = 2; pT[i] = rr(3, 6);
        } else {
          let best = -1, bd = dHere;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dz) continue;
            const ax = gx + dx, az = gz + dz; if (ax < 0 || az < 0 || ax >= MAP || az >= MAP) continue;
            const d = escDist[az * MAP + ax]; if (d < bd) { bd = d; best = az * MAP + ax; }
          }
          if (best >= 0) {
            const tx = (best % MAP) - HALF + 0.5 + rr(-0.3, 0.3), tz = ((best / MAP) | 0) - HALF + 0.5 + rr(-0.3, 0.3);
            pDir[i] = Math.atan2(tx - x, tz - z);
          }
          const sp = 4.8, nx = x + Math.sin(pDir[i]) * sp * dt, nz = z + Math.cos(pDir[i]) * sp * dt;
          if (!blockedXZ(nx, nz)) { x = nx; z = nz; } else pDir[i] += rr(-1, 1);
        }
        pY[i] = groundAt(x, z) + Math.abs(Math.sin(time * 17 + i)) * 0.09;
      } else if (st === 8) {
        pT[i] -= dt;
        if (pT[i] <= 0) { pT[i] = rr(1, 4); pDir[i] += rr(-2, 2); }
        const nx = x + Math.sin(pDir[i]) * 0.4 * dt, nz = z + Math.cos(pDir[i]) * 0.4 * dt;
        if (!blockedXZ(nx, nz) && terrainH(nx, nz) >= WL + ESC_SAFE - 1) { x = nx; z = nz; }
        pY[i] = groundAt(x, z);
      } else if (st === 6) {
        pT[i] -= dt;
        const a = pBal[i];
        if (a < 0 || !attAlive[a]) { launchPerson(i, Math.sin(pDir[i]) * 1.5, 1, Math.cos(pDir[i]) * 1.5); st = 3; }
        else if (pT[i] <= 0) { const b = buildings[CB[ATT.cell[a]]]; if (!b.destroyed) b.occ++; despawnPerson(i); balPeople--; continue; }
        else { pY[i] = ATT.y[a] + 0.1; }
      } else if (st === 3) {
        pVY[i] -= G * dt;
        if (ws > pY[i] && !pDoom[i]) { pSt[i] = st = 5; }
        const ox = x, oz = z;
        x += pVX[i] * dt; z += pVZ[i] * dt; pY[i] += pVY[i] * dt; pSpin[i] += dt * 9;
        const c = cellAt(x, pY[i] + 0.3, z);
        if (c >= 0) {
          const s2 = pVX[i] * pVX[i] + pVZ[i] * pVZ[i];
          x = ox; z = oz; pVX[i] *= -0.25; pVZ[i] *= -0.25;
          if (s2 > 90 && !pDoom[i]) { stats.dead++; pDoom[i] = 1; personMesh.setColorAt(i, tmpC.setHex(0x8a1c1c)); personColorDirty = true; }
          if (pY[i] > CY[c] + 0.6) { pY[i] = CY[c] + 1; pVY[i] = 0; }
        }
        const fl = groundAt(x, z);
        if (pY[i] <= fl) {
          pY[i] = fl; pX[i] = x; pZ[i] = z;
          if (pDoom[i]) { layDead(i, false); st = 4; }
          else if (pVY[i] < -12) { layDead(i, true); st = 4; }
          else { pSt[i] = waterThreat() ? 7 : 2; pT[i] = rr(3, 6); pDir[i] = rand() * 6.28; pVY[i] = 0; }
        }
      } else if (st === 5) {
        if (depth < 0.3) { pSt[i] = waterThreat() ? 7 : 2; pT[i] = 4; }
        else {
          const f = waterFlow(x, z), k = Math.min(1, dt * 1.6);
          let tx = f.x, tz = f.z;
          if (!f.strong) { // calm water: swim for the nearest shore / high ground
            const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
            let best = 1e9, bx = 0, bz = 0;
            for (let n = 0; n < 6; n++) { const a = n / 6 * 6.28 + pSpin[i], sx = x + Math.sin(a) * 6, sz = z + Math.cos(a) * 6; const d = waterSurf(sx, sz) - groundAt(sx, sz); if (d < best) { best = d; bx = Math.sin(a); bz = Math.cos(a); } }
            tx += bx * 1.6; tz += bz * 1.6;
          }
          pVX[i] += (tx - pVX[i]) * k; pVZ[i] += (tz - pVZ[i]) * k;
          const nx = x + pVX[i] * dt, nz = z + pVZ[i] * dt;
          if (cellAt(nx, Math.max(0, ws - 0.4), nz) < 0) { x = nx; z = nz; } else { pVX[i] *= -0.2; pVZ[i] *= -0.2; }
          pY[i] = ws - 0.35; pSpin[i] += dt * 2;
          if (rand() < dt * (f.strong ? 0.15 : 0.03)) { layDead(i, true); st = 4; }
        }
      }
      if (st !== 4 && pSt[i] !== 4) {
        if (x < -HALF - 40 || x > HALF + 40 || z < -HALF - 40 || z > HALF + 40) { removePerson(i); continue; }
        pX[i] = x; pZ[i] = z;
        dummy.position.set(x, pY[i], z);
        if (st === 3) dummy.rotation.set(pSpin[i], pDir[i], pSpin[i] * 0.7);
        else if (st === 5) dummy.rotation.set(0.6, pDir[i] + pSpin[i], 0);
        else dummy.rotation.set(0, pDir[i], 0);
        dummy.scale.setScalar(PSCALE); dummy.updateMatrix(); personMesh.setMatrixAt(i, dummy.matrix);
        if (!(st === 3 && pDoom[i])) live++;
      }
    }
    const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
    if (gx >= 0 && gz >= 0 && gx < MAP && gz < MAP) { const k = gz * MAP + gx; pNext[i] = pHead[k]; pHead[k] = i; }
  }
  livePeople = live;
  personMesh.instanceMatrix.needsUpdate = true;
  if (personColorDirty) { personMesh.instanceColor.needsUpdate = true; personColorDirty = false; }
  updateBalconies(dt);
  updateShops(dt);
}
const BAL_TARGET = Math.min(260, Math.floor(balconies.length * 0.12));
function updateBalconies(dt) {
  balT -= dt; if (balT > 0) return; balT = 0.08;
  if (balPeople >= BAL_TARGET || waterThreat()) return;
  for (let n = 0; n < 4; n++) {
    const a = pickOne(balconies); if (a === undefined) return;
    if (!attAlive[a] || attPerson[a] >= 0) continue;
    const b = buildings[CB[ATT.cell[a]]];
    if (b.damaged || b.occ <= 0 || (b.dome && !b.dome.intact)) continue;
    const i = spawnPerson(ATT.x[a] + rr(-0.25, 0.25), ATT.z[a], 6, ATT.rot[a]);
    if (i < 0) return;
    pY[i] = ATT.y[a] + 0.1; pT[i] = rr(8, 30); pBal[i] = a; attPerson[a] = i; b.occ--; balPeople++;
    return;
  }
}
function updateShops(dt) {
  shopT -= dt; goalT -= dt;
  if (shopT <= 0 && shopBuildings.length) {
    shopT = rr(0.2, 0.5);
    const b = pickOne(shopBuildings);
    if (!b.damaged && b.occ > 0 && !waterThreat()) {
      const [dx, dz] = pickOne(b.doors);
      if (!blockedXZ(dx, dz)) { const i = spawnPerson(dx, dz, 1, rand() * 6.28); if (i >= 0) b.occ--; }
    }
  }
  if (goalT <= 0 && shopBuildings.length) {
    goalT = 0.5;
    for (let n = 0; n < 8; n++) {
      const i = (rand() * P_MAX) | 0; if (pSt[i] !== 1 || pGoal[i] >= 0) continue;
      let best = -1, bd = 22;
      for (let k = 0; k < 10; k++) { const b = pickOne(shopBuildings); const d = Math.hypot(b.doors[0][0] - pX[i], b.doors[0][1] - pZ[i]); if (d < bd && !b.damaged) { bd = d; best = b.id; } }
      if (best >= 0) { pGoal[i] = best; pT[i] = rr(10, 18); }
    }
  }
}
// count of people currently on balconies (recomputed occasionally — cheap safety net)
function recountBalconies() { let n = 0; for (let i = 0; i < P_MAX; i++) if (pSt[i] === 6) n++; balPeople = n; }
function updateEvac(dt) {
  for (let k = evacList.length - 1; k >= 0; k--) {
    const b = evacList[k];
    if (b.evac <= 0 || b.occ <= 0 || b.alive <= 0) { evacList.splice(k, 1); continue; }
    b.evacT -= dt;
    if (b.evacT > 0) continue;
    b.evacT = rr(0.08, 0.25);
    let x, z;
    if (b.doors.length && rand() < 0.7) { [x, z] = pickOne(b.doors); x += rr(-0.6, 0.6); z += rr(-0.6, 0.6); }
    else {
      const side = (rand() * 4) | 0;
      if (side === 0) { x = b.x0 - 0.5; z = b.z0 + rand() * b.d; }
      else if (side === 1) { x = b.x0 + b.w + 0.5; z = b.z0 + rand() * b.d; }
      else if (side === 2) { z = b.z0 - 0.5; x = b.x0 + rand() * b.w; }
      else { z = b.z0 + b.d + 0.5; x = b.x0 + rand() * b.w; }
      x -= HALF; z -= HALF;
    }
    if (blockedXZ(x, z)) continue;
    const pi = spawnPerson(x, z, waterThreat() ? 7 : 2, Math.atan2(x - b.cx, z - b.cz) + rr(-.4, .4));
    if (pi >= 0) { b.occ--; b.evac--; pT[pi] = rr(5, 9); }
  }
}
// initial pedestrians (called from main.js once every system is loaded)
function spawnInitialPeople() {
  if (NAVY || MAPT === 'dday') spawnCrews();
  if (OPEN_SEA) return;
  const N = Math.round((PLANET.domes ? 520 : 1150) * SZ.peds * QUALITY.people);
  for (let n = 0, tries = 0; n < N && tries < N * 20; tries++) {
    const x = rr(-CITY / 2, CITY / 2), z = rr(-CITY / 2, CITY / 2);
    if (blockedXZ(x, z)) continue;
    spawnPerson(x, z, 1, Math.floor(rand() * 4) * Math.PI / 2); n++;
  }
}

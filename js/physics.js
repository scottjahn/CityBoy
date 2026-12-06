// CityBoy — physics: debris, breaking cells, structural support, explosions, fires, props.
'use strict';

// ---------------------------------------------------------------------------
//  Debris
// ---------------------------------------------------------------------------
const D_MAX = QUALITY.dMax;
const dPX = new Float32Array(D_MAX), dPY = new Float32Array(D_MAX), dPZ = new Float32Array(D_MAX);
const dVX = new Float32Array(D_MAX), dVY = new Float32Array(D_MAX), dVZ = new Float32Array(D_MAX);
const dRX = new Float32Array(D_MAX), dRY = new Float32Array(D_MAX), dRZ = new Float32Array(D_MAX);
const dWX = new Float32Array(D_MAX), dWY = new Float32Array(D_MAX), dWZ = new Float32Array(D_MAX);
const dSX = new Float32Array(D_MAX), dSY = new Float32Array(D_MAX), dSZ = new Float32Array(D_MAX);
const dState = new Uint8Array(D_MAX); // 0 none, 1 moving, 2 resting
const dRest = new Int32Array(D_MAX).fill(-1), dRestH = new Float32Array(D_MAX);
let dCur = 0, restScan = 0, debrisColorDirty = false;
const debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), D_MAX);
debrisMesh.frustumCulled = false; debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
debrisMesh.castShadow = true; debrisMesh.receiveShadow = true;
for (let i = 0; i < D_MAX; i++) { debrisMesh.setMatrixAt(i, ZERO_M); debrisMesh.setColorAt(i, tmpC.setHex(0xffffff)); }
scene.add(debrisMesh);
const DEBRIS_BREAK2 = 15 * 15;

function unrest(i) {
  if (dRest[i] >= 0) rubble[dRest[i]] = Math.max(0, rubble[dRest[i]] - dRestH[i]);
  dRest[i] = -1; dRestH[i] = 0;
}
function wake(i) { unrest(i); dState[i] = 1; }
function spawnDebris(x, y, z, vx, vy, vz, color, size) {
  const i = dCur; dCur = (dCur + 1) % D_MAX;
  if (dState[i] === 2) unrest(i);
  dPX[i] = x; dPY[i] = y; dPZ[i] = z; dVX[i] = vx; dVY[i] = vy; dVZ[i] = vz;
  dRX[i] = rand() * 6; dRY[i] = rand() * 6; dRZ[i] = rand() * 6;
  const w = Math.min(12, Math.hypot(vx, vy, vz) * 0.6 + 1);
  dWX[i] = rr(-w, w); dWY[i] = rr(-w, w); dWZ[i] = rr(-w, w);
  dSX[i] = size * rr(.55, 1); dSY[i] = size * rr(.45, .9); dSZ[i] = size * rr(.55, 1);
  dState[i] = 1; dRest[i] = -1;
  tmpC.setHex(color).multiplyScalar(rr(0.75, 0.95));
  debrisMesh.setColorAt(i, tmpC); debrisColorDirty = true;
  return i;
}
function restSupported(i) {
  const hs = dSY[i] * 0.5;
  const gx = Math.floor(dPX[i] + HALF), gz = Math.floor(dPZ[i] + HALF);
  if (dRest[i] === -2) {
    const gy = Math.floor(dPY[i] - hs - 0.3);
    if (gx < 0 || gz < 0 || gx >= MAP || gz >= MAP || gy < 0) return false;
    return occ[OI(gx, gy, gz)] > 0;
  }
  if (dRest[i] >= 0) return (dPY[i] - hs) <= terrainH(dPX[i], dPZ[i]) + rubble[dRest[i]] - dRestH[i] + 0.6;
  return true;
}
function updateDebris(dt) {
  const scanFrom = restScan; restScan = (restScan + 500) % D_MAX;
  const wet = waterActive();
  for (let i = 0; i < D_MAX; i++) {
    const st = dState[i];
    if (st === 0) continue;
    if (st === 2) {
      const inScan = (i - scanFrom + D_MAX) % D_MAX < 500;
      if (!inScan || restSupported(i)) continue;
      wake(i);
    }
    let x = dPX[i], y = dPY[i], z = dPZ[i];
    const ox = x, oy = y, oz = z;
    let vx = dVX[i], vy = dVY[i], vz = dVZ[i];
    vy -= G * dt;
    if (wet || HAS_WATER) {
      const ws = waterSurf(x, z);
      if (y < ws) {
        const f = waterFlow(x, z), k = Math.min(1, dt * 2.2);
        vx += (f.x - vx) * k; vz += (f.z - vz) * k;
        const floatK = ws - y < 1.5 && f.strong ? 0.75 : 0.35;
        vy += G * dt * floatK + (f.strong ? (ws - y) * 5 * dt : 0); vy *= (1 - Math.min(1, dt * 2));
      }
    }
    x += vx * dt; y += vy * dt; z += vz * dt;
    const hs = dSY[i] * 0.5;
    let gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
    const gy = Math.floor(y - hs * 0.5);
    const sp2 = vx * vx + vy * vy + vz * vz;
    if (gx >= 0 && gz >= 0 && gx < MAP && gz < MAP && gy >= 0 && gy < MAXH) {
      const c = occ[OI(gx, gy, gz)] - 1;
      if (c >= 0) {
        if (sp2 > DEBRIS_BREAK2 && rand() < 0.4) {
          breakCell(c, vx * 0.45, vy * 0.45 + 2, vz * 0.45);
          vx *= 0.55; vy *= 0.55; vz *= 0.55;
        } else if (oy - hs > gy + 0.55) {
          y = gy + 1 + hs; if (vy < 0) vy = -vy * 0.2;
          vx *= 0.7; vz *= 0.7; dWX[i] *= 0.6; dWY[i] *= 0.6; dWZ[i] *= 0.6;
          if (vx * vx + vy * vy + vz * vz < 3) { dState[i] = 2; dRest[i] = -2; vx = vy = vz = 0; }
        } else {
          x = ox; z = oz; vx *= -0.3; vz *= -0.3;
          gx = Math.floor(x + HALF); gz = Math.floor(z + HALF);
        }
      }
    }
    if (dState[i] === 1) {
      const inMap = gx >= 0 && gz >= 0 && gx < MAP && gz < MAP;
      const col = inMap ? gz * MAP + gx : -1;
      const th = terrainH(x, z);
      const fl = th + (inMap ? rubble[col] : 0);
      if (y - hs < fl) {
        y = fl + hs; if (vy < 0) vy = -vy * 0.28;
        vx *= 0.75; vz *= 0.75; dWX[i] *= 0.6; dWY[i] *= 0.6; dWZ[i] *= 0.6;
        let slid = false;
        if (inMap && rubble[col] > 0.9) { // slide off steep rubble piles
          const base = th + rubble[col] - 0.9;
          let best = -1, bh = base;
          const nh = (cx, cz) => terrainH(cx - HALF + 0.5, cz - HALF + 0.5) + rubble[cz * MAP + cx];
          if (gx > 0 && nh(gx - 1, gz) < bh) { best = 0; bh = nh(gx - 1, gz); }
          if (gx < MAP - 1 && nh(gx + 1, gz) < bh) { best = 1; bh = nh(gx + 1, gz); }
          if (gz > 0 && nh(gx, gz - 1) < bh) { best = 2; bh = nh(gx, gz - 1); }
          if (gz < MAP - 1 && nh(gx, gz + 1) < bh) { best = 3; bh = nh(gx, gz + 1); }
          if (best >= 0) {
            const s = 3.5; slid = true;
            if (best === 0) vx = -s; else if (best === 1) vx = s; else if (best === 2) vz = -s; else vz = s;
            vy = 1.5;
          }
        }
        if (!slid && vx * vx + vy * vy + vz * vz < 2.5) {
          dState[i] = 2; vx = vy = vz = 0;
          if (col >= 0) { const add = dSY[i] * 0.3; rubble[col] += add; dRest[i] = col; dRestH[i] = add; }
        }
      }
    }
    if (sp2 > 50) { const pi = personNear3(x, y, z, 0.7); if (pi >= 0) killPerson(pi, vx * 0.3, 3, vz * 0.3); }
    if (y < -40 || Math.abs(x) > 420 || Math.abs(z) > 420) { dState[i] = 0; debrisMesh.setMatrixAt(i, ZERO_M); continue; }
    dRX[i] += dWX[i] * dt; dRY[i] += dWY[i] * dt; dRZ[i] += dWZ[i] * dt;
    dPX[i] = x; dPY[i] = y; dPZ[i] = z; dVX[i] = vx; dVY[i] = vy; dVZ[i] = vz;
    dummy.position.set(x, y, z); dummy.rotation.set(dRX[i], dRY[i], dRZ[i]); dummy.scale.set(dSX[i], dSY[i], dSZ[i]);
    dummy.updateMatrix(); debrisMesh.setMatrixAt(i, dummy.matrix);
  }
  debrisMesh.instanceMatrix.needsUpdate = true;
  if (debrisColorDirty) { debrisMesh.instanceColor.needsUpdate = true; debrisColorDirty = false; }
}

// ---------------------------------------------------------------------------
//  Cells: breaking, attachments & structural support
// ---------------------------------------------------------------------------
const dirtyB = new Set();
const evacList = [];
const charred = new Uint8Array(CAP);
const isRealBuilding = b => b.kind !== 'bridge';
function dropAtt(a, vx = 0, vy = 0, vz = 0) {
  if (!attAlive[a]) return;
  attAlive[a] = 0;
  attMeshOf[a].setMatrixAt(attLocal[a], ZERO_M); attDirty.add(attMeshOf[a]);
  const k = ATT.kind[a];
  if (k === A_LIGHT) return;
  const col = k === A_SIGN ? SIGN_BG[ATT.mesh[a] % SIGN_BG.length].replace('#', '0x') * 1 : ATT.col[a];
  spawnDebris(ATT.x[a], ATT.y[a] + 0.25, ATT.z[a], vx * 0.5 + rr(-1, 1), vy * 0.5 + rr(0, 2), vz * 0.5 + rr(-1, 1), col, k === A_SIGN ? 0.9 : 0.55);
  const p = attPerson[a];
  if (p >= 0) {
    attPerson[a] = -1;
    if (pSt[p] === 6) { pBal[p] = -1; launchPerson(p, Math.sin(ATT.rot[a]) * 2 + vx * 0.3, 1 + vy * 0.2, Math.cos(ATT.rot[a]) * 2 + vz * 0.3); }
  }
}
function breakCell(i, vx = 0, vy = 0, vz = 0, debris = true) {
  if (!alive[i]) return false;
  alive[i] = 0; occ[OI(CX[i], CY[i], CZ[i])] = 0;
  hideCell(i);
  for (let a = attHead[i]; a >= 0; a = attNext[a]) dropAtt(a, vx, vy, vz);
  const b = buildings[CB[i]];
  b.alive--; stats.cellsLost++;
  if (b.kind === 'ship') shipCellLost(b, i);
  const x = cwx(i), y = cwy(i), z = cwz(i);
  if (b.occ > 0) {
    b.deathAcc += b.occ / (b.alive + 1) * 0.85;
    const k = Math.floor(b.deathAcc);
    if (k > 0) { b.deathAcc -= k; const kk = Math.min(k, b.occ); b.occ -= kk; stats.dead += kk; }
    if (debris && b.occ > 0 && rand() < 0.1) { // someone gets thrown out
      b.occ--; const pi = spawnPerson(x, z, 3, rand() * 6);
      if (pi >= 0) { pY[pi] = y; pVX[pi] = vx * 0.8 + rr(-2, 2); pVY[pi] = vy * 0.6 + rr(1, 4); pVZ[pi] = vz * 0.8 + rr(-2, 2); }
    }
  }
  if (!b.damaged) {
    b.damaged = true;
    if (isRealBuilding(b) && !(b.dome && !b.dome.intact)) { b.evac = Math.min(b.occ, 4 + ((b.occ * 0.12) | 0)); evacList.push(b); }
  }
  if (!b.destroyed && b.alive < b.total * 0.3) {
    b.destroyed = true;
    if (b.kind === 'bridge') toast('🌉 BRIDGE DOWN!', 'bridge', 2);
    else {
      stats.bDown++;
      if (b.kind === 'rocket') toast('🚀 ROCKET DOWN!', 'rocket', 2);
      else if (b.kind === 'xtree') toast('🎄 THE CHRISTMAS TREE IS DOWN!', 'xtree', 2);
      else if (b.kind === 'xpumpkin') toast('🎃 GIANT PUMPKIN SMASHED!', 'xpump', 2);
      else if (b.kind === 'church') toast('⛪ Church collapsed', 'church', 2);
      else if (b.kind === 'tower') toast('🗼 Control tower down!', 'atc', 2);
      else if (b.kind === 'terminal') toast('🛫 Airport terminal destroyed!', 'term', 2);
      else if (b.kind === 'barn' || b.kind === 'silo') toast(b.kind === 'barn' ? '🐄 Barn flattened' : '🌾 Silo toppled', 'farmb', 2);
      else if (b.h >= 40) toast('🏙️ SKYSCRAPER DOWN!', 'sky', 2);
    }
  }
  dirtyB.add(b);
  if (debris) spawnDebris(x, y, z, vx, vy, vz, CCOL[i], rr(0.75, 1.0));
  return true;
}
function checkSupport(b) {
  if (b.alive <= 0) return;
  stampId++;
  const stack = [];
  let groundAlive = 0;
  for (const c of b.cells) if (alive[c] && CANCH[c]) { stack.push(c); stamp[c] = stampId; groundAlive++; }
  if (b.kind === 'ship') { if (b.sunk) return; if (groundAlive < b.ground * 0.6) { sinkShip(b); return; } }
  const collapseAll = b.kind !== 'bridge' && b.kind !== 'ship' && groundAlive < b.ground * 0.4;
  if (!collapseAll) {
    while (stack.length) {
      const c = stack.pop(); const x = CX[c], y = CY[c], z = CZ[c];
      for (let n = 0; n < 6; n++) {
        const nx = x + (n === 0 ? 1 : n === 1 ? -1 : 0), ny = y + (n === 2 ? 1 : n === 3 ? -1 : 0), nz = z + (n === 4 ? 1 : n === 5 ? -1 : 0);
        if (nx < 0 || nz < 0 || nx >= MAP || nz >= MAP || ny < 0 || ny >= MAXH) continue;
        const j = occ[OI(nx, ny, nz)] - 1;
        if (j >= 0 && CB[j] === b.id && stamp[j] !== stampId) { stamp[j] = stampId; stack.push(j); }
      }
    }
  }
  let fell = 0;
  const lean = rr(-1, 1), lean2 = rr(-1, 1);
  const H = Math.max(4, b.top - b.base);
  for (const c of b.cells) {
    if (!alive[c] || (!collapseAll && stamp[c] === stampId)) continue;
    const hy = (CY[c] - b.base) / H;
    breakCell(c, rr(-0.6, 0.6) + lean * hy * 3, -rr(0, 1.5), rr(-0.6, 0.6) + lean2 * hy * 3, fell < 1600 || rand() < 0.5);
    fell++;
  }
  if (fell > 30) {
    for (let k = 0; k < Math.min(40, fell / 4); k++) {
      const a = rand() * 6.28, r = Math.max(b.w, b.d) * 0.6 + rand() * 2, sx = b.cx + Math.cos(a) * r, sz = b.cz + Math.sin(a) * r;
      smoke(sx, terrainH(sx, sz) + 0.6, sz, Math.cos(a) * 5, rr(0.5, 2), Math.sin(a) * 5, rr(3, 6), 1.5, rr(3, 5), DUST[0], DUST[1], 0.7);
    }
    boom(Math.min(4, fell / 80)); shake.amt = Math.min(3, shake.amt + fell / 300);
    if (fell > 200) toast('💥 COLLAPSE!', 'collapse', 1.5);
  }
}

// ---------------------------------------------------------------------------
//  Props (trees, panels)
// ---------------------------------------------------------------------------
function knockProp(i, burn = false) {
  if (!prAlive[i]) return; prAlive[i] = 0;
  const [a, b] = PROP_MESH[prK[i]];
  a.setMatrixAt(prL[i], ZERO_M); b.setMatrixAt(prL[i], ZERO_M); propsDirty = true;
  const y = prY[i];
  if (prK[i] === K_PANEL) { spawnDebris(prX[i], y + 0.7, prZ[i], rr(-3, 3), rr(3, 7), rr(-3, 3), 0x1d2f5a, 0.7); return; }
  const PD = { [K_LAMP]: [0x3a3f46, 0xfff2c8], [K_PUMPKIN]: [0xf77f00, 0xf48c06], [K_SNOWMAN]: [0xf4f7fb, 0x1a1a1a], [K_COW]: [0xf3efe4, 0x26221f], [K_HAY]: [0xd9b44a, 0xb08a30] }[prK[i]];
  if (PD) {
    spawnDebris(prX[i], y + 0.6, prZ[i], rr(-3, 3), rr(3, 7), rr(-3, 3), PD[0], prK[i] === K_COW ? 0.8 : 0.55);
    spawnDebris(prX[i], y + 0.6, prZ[i], rr(-3, 3), rr(3, 7), rr(-3, 3), PD[1], 0.35);
    if (prK[i] === K_COW && rand() < 0.5) toast('🐄 Moo!', 'moo', 4);
    return;
  }
  spawnDebris(prX[i], y + 1.2, prZ[i], rr(-3, 3), rr(3, 7), rr(-3, 3), burn ? 0x2a2a22 : 0x4f7a32, 0.7);
  spawnDebris(prX[i], y + 0.5, prZ[i], rr(-3, 3), rr(2, 5), rr(-3, 3), 0x6b4a2f, 0.4);
}

// ---------------------------------------------------------------------------
//  Explosions
// ---------------------------------------------------------------------------
function explode(x, y, z, r, power, opt = {}) {
  const r2 = r * r;
  if (Math.abs(x) < HALF && Math.abs(z) < HALF) { incident.x = x; incident.z = z; incident.t = time; }
  if (MAPT === 'dday' && r >= 2.2 && typeof mineBlast === 'function') mineBlast(x, z, r);   // shellfire sets off D-Day mines (ww2.js); one mine doesn't set off the next
  const gx0 = Math.max(0, Math.floor(x + HALF - r)), gx1 = Math.min(MAP - 1, Math.floor(x + HALF + r));
  const gz0 = Math.max(0, Math.floor(z + HALF - r)), gz1 = Math.min(MAP - 1, Math.floor(z + HALF + r));
  const gy0 = Math.max(0, Math.floor(y - r)), gy1 = Math.min(MAXH - 1, Math.floor(y + r));
  const debrisK = opt.debrisK || 1;
  for (let gy = gy0; gy <= gy1; gy++) for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
    const c = occ[OI(gx, gy, gz)] - 1; if (c < 0) continue;
    const dx = gx + 0.5 - HALF - x, dy = gy + 0.5 - y, dz = gz + 0.5 - HALF - z;
    const d2 = dx * dx + dy * dy + dz * dz; if (d2 > r2) continue;
    const d = Math.sqrt(d2), f = 1 - d / r;
    if (rand() < 0.3 + f * 1.3) {
      const inv = 1 / (d + 0.3), sp = power * (0.35 + f) * rr(0.6, 1.2);
      breakCell(c, dx * inv * sp, dy * inv * sp + power * 0.35 * rand(), dz * inv * sp, rand() < debrisK);
    }
  }
  const R = r * 2.2, R2 = R * R;
  for (let i = 0; i < D_MAX; i++) {
    if (!dState[i]) continue;
    const dx = dPX[i] - x, dy = dPY[i] - y, dz = dPZ[i] - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > R2) continue;
    if (dState[i] === 2) wake(i);
    const d = Math.sqrt(d2), f = 1 - d / R, sp = power * f * 1.1;
    dVX[i] += dx / (d + .2) * sp; dVY[i] += dy / (d + .2) * sp + power * f * 0.6; dVZ[i] += dz / (d + .2) * sp;
  }
  const PR = r * 1.7, PRO = r * 3.2, PRO2 = PRO * PRO;
  for (let i = 0; i < P_MAX; i++) {
    const s = pSt[i]; if (!s) continue;
    const dx = pX[i] - x, dy = pY[i] - y, dz = pZ[i] - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > PRO2) continue;
    const d = Math.sqrt(d2), f = Math.max(0.15, 1 - d / PRO);
    const vx = dx / (d + .3) * power * f, vy = power * 0.6 * f + 3, vz = dz / (d + .3) * power * f;
    if (d < PR) { if (s === 4) launchPerson(i, vx, vy, vz); else killPerson(i, vx, vy, vz); }
    else if (s !== 4) launchPerson(i, vx * 0.5, vy * 0.5, vz * 0.5);
  }
  propsNear(x, z, r * 1.2, i => { if (Math.abs(prY[i] + 1 - y) < r + 1) knockProp(i); });
  hitVehicles(x, y, z, r, power, opt.src);
  hitDomes(x, y, z, r, power);
  fxExplosion(x, y, z, r);
  const gh = groundAt(x, z);
  if (y - gh < r * 0.6) {
    if (!opt.noScorch) scorch(x, z, r * 0.9);
    if (!opt.noCrater && r >= 2) crater(x, z, r * 0.55, Math.min(2.5, r * 0.17));
    const ws = HAS_WATER || waterActive() ? waterSurf(x, z) : -1e9;
    if (ws > gh + 0.3) splash(x, ws, z, 24, Math.min(3, r * 0.4));
  }
  shake.amt = Math.min(3.5, shake.amt + r * 0.18);
  boom(r / 2.5);
  fleeFrom(x, z, r * 7);
  if (opt.fire && rand() < 0.7) addFire(x + rr(-1, 1), Math.max(gh + 0.3, y), z + rr(-1, 1), rr(8, 16));
}

// ---------------------------------------------------------------------------
//  Fires: burn on, char walls, spread through buildings and across streets
// ---------------------------------------------------------------------------
const fires = [];
const FIRE_MAX = QUALITY.fireMax;
function addFire(x, y, z, life) {
  if (fires.length >= FIRE_MAX) fires.shift();
  fires.push({ x, y, z, life, acc: 0, next: rr(0.8, 2) });
}
function charCell(c) {
  if (charred[c] >= 2) return;
  charred[c]++;
  tmpC2.setHex(CCOL[c]).multiplyScalar(charred[c] === 1 ? 0.45 : 0.18);
  tintCell(c, tmpC2.getHex());
}
function updateFires(dt) {
  const rateK = Math.min(1, 45 / Math.max(1, fires.length));
  for (let k = fires.length - 1; k >= 0; k--) {
    const f = fires[k];
    f.life -= dt; if (f.life <= 0) { fires.splice(k, 1); continue; }
    if (rand() < dt * 16 * rateK) fire(f.x + rr(-.7, .7), f.y + rr(0, .4), f.z + rr(-.7, .7), rr(-.3, .3), rr(2, 4), rr(-.3, .3), rr(0.5, 0.9), rr(0.6, 1), rr(1, 1.6));
    if (rand() < dt * 5 * rateK) smoke(f.x, f.y + 1.2, f.z, rr(-.4, .4), rr(1.5, 3), rr(-.4, .4), rr(3, 5), 0.8, rr(2, 3.2), 0x1e1e1e, 0x6d6d6d);
    f.acc += dt;
    if (f.acc > f.next) {
      f.acc = 0; f.next = rr(1, 2.4);
      const c = cellAt(f.x + rr(-2, 2), f.y + rr(-1, 2.5), f.z + rr(-2, 2));
      if (c >= 0) {
        charCell(c);
        if (charred[c] >= 2 && rand() < 0.45) breakCell(c, rr(-1, 1), 0, rr(-1, 1));
        else if (rand() < 0.4) addFire(cwx(c), cwy(c), cwz(c), rr(7, 15));
      }
      // embers jump across streets
      if (rand() < 0.08) {
        const a = rand() * 6.28, d = rr(3, 7), ex = f.x + Math.cos(a) * d, ez = f.z + Math.sin(a) * d;
        const ec = cellAt(ex, f.y + rr(-2, 2), ez);
        if (ec >= 0) addFire(cwx(ec), cwy(ec), cwz(ec), rr(6, 12));
      }
      const gh = groundAt(f.x, f.z);
      if (f.y > gh + 1 && cellAt(f.x, f.y - 1, f.z) < 0) f.y = Math.max(gh + 0.3, f.y - 1);
      if (f.y - gh < 2) {
        const pi = personNear3(f.x, f.y, f.z, 1.3); if (pi >= 0) killPerson(pi);
        propsNear(f.x, f.z, 1.6, i => { knockProp(i, true); if (rand() < 0.5) addFire(prX[i], prY[i] + 1, prZ[i], rr(4, 8)); });
      }
      if (waterSurf(f.x, f.z) > f.y) f.life = 0; // doused
    }
  }
}

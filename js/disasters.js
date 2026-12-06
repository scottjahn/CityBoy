// CityBoy — disasters: water (tsunami, flood, rain), earthquake, tornado, Infinity Worm, fire,
// lightning storm, meteor shower and the nuke.
'use strict';

// ---------------------------------------------------------------------------
//  Water: one surface function shared by everything that swims, floats or drowns
// ---------------------------------------------------------------------------
const tsu = { on: false, level: 1, front: 0, dx: 1, dz: 0, H: 7.5, inund: 2.6, t: 0, receding: false };
const flood = { on: false, level: WL, target: WL, phase: 'rise', t: 0 };
const waterActive = () => tsu.on || flood.on;
const waterThreat = () => (tsu.on && !tsu.receding && tsu.front > -HALF - 60) || (flood.on && flood.phase !== 'fall');
function tsuSurf(x, z) {
  const s = x * tsu.dx + z * tsu.dz, d = tsu.front - s;
  if (d < -7) return -1e9;
  const H = tsu.H * (1 - 0.5 * clamp((tsu.front + HALF) / (2 * HALF), 0, 1));
  let h;
  if (d < 0) { const k = (d + 7) / 7; h = H * k * k; }
  else if (d < 4) h = H * (1 - d / 4 * 0.2);
  else h = Math.max(tsu.inund, H * 0.8 * Math.exp(-(d - 4) / 14));
  return WL + h * tsu.level;
}
function waterSurf(x, z) {
  let s = WL;
  if (flood.on && flood.level > s) s = flood.level;
  if (tsu.on) { const t = tsuSurf(x, z); if (t > s) s = t; }
  return s;
}
const flowV = { x: 0, z: 0, strong: false };
function waterFlow(x, z) {
  flowV.x = flowV.z = 0; flowV.strong = false;
  if (tsu.on) {
    const s = x * tsu.dx + z * tsu.dz, d = tsu.front - s;
    if (d > -7 && tsuSurf(x, z) > WL + 0.15) {
      const sp = tsu.receding ? -6 * tsu.level : d < 16 ? 13 : 4;
      flowV.x = tsu.dx * sp; flowV.z = tsu.dz * sp; flowV.strong = tsu.receding || d < 45;
      return flowV;
    }
  }
  if (flood.on && flood.level > WL + 0.3) { flowV.x = Math.sin(time * 0.1 + x * 0.02) * 1.2; flowV.z = Math.cos(time * 0.13 + z * 0.02) * 1.2; return flowV; }
  if (TYPE === 'river' && HAS_WATER) flowV.z = 1.1;
  return flowV;
}
const DYN_SIZE = 300, DYN_SEG = QUALITY.dynSeg;
const dynGeo = new THREE.PlaneGeometry(DYN_SIZE, DYN_SIZE, DYN_SEG, DYN_SEG).rotateX(-Math.PI / 2);
dynGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(dynGeo.attributes.position.count * 3), 3));
const dynGround = new Float32Array(dynGeo.attributes.position.count);
const dynMesh = new THREE.Mesh(dynGeo, new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.86, shininess: 90, flatShading: true }));
dynMesh.visible = false; dynMesh.frustumCulled = false; dynMesh.renderOrder = 1; scene.add(dynMesh);
let dynT = 0;
function updateWaterMesh(dt) {
  if (!waterActive()) { dynMesh.visible = false; return; }
  dynMesh.visible = true;
  dynT -= dt; if (dynT > 0) return; dynT = QUALITY.dynT;
  const pos = dynGeo.attributes.position, col = dynGeo.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), g = groundAt(x, z);
    let s = flood.on ? flood.level : -1e9; let foam = 0;
    if (tsu.on) {
      const t = tsuSurf(x, z);
      if (t > s) { s = t; const d = tsu.front - (x * tsu.dx + z * tsu.dz); foam = d > -6 && d < 3 ? clamp(1 - Math.abs(d + 1.5) / 4.5, 0, 1) : 0; }
    }
    const show = s > g + 0.04 && s > WL + 0.04;
    const y = show ? s + Math.sin(x * 0.37 + time * 2.3) * 0.22 + Math.cos(z * 0.33 - time * 1.9) * 0.22 : Math.min(g, WL) - 1.5;
    pos.setY(i, y);
    const mud = flood.on && !tsu.on ? 0.45 : 0.15;
    col.setXYZ(i, lerp(lerp(0.1, 0.42, mud), 0.93, foam), lerp(lerp(0.38, 0.38, mud), 0.97, foam), lerp(lerp(0.66, 0.3, mud), 1, foam));
  }
  pos.needsUpdate = true; col.needsUpdate = true; dynGeo.computeVertexNormals();
}

// ---------------------------------------------------------------------------
//  Tsunami (toned down: lower wave, loses height inland, then a backwash)
// ---------------------------------------------------------------------------
function tsunamiDir(px, pz) {
  if (TYPE === 'coastal') return [1, 0]; // always from the sea
  if (Math.abs(px) > Math.abs(pz)) return [px > 0 ? -1 : 1, 0];
  return [0, pz > 0 ? -1 : 1];
}
function startTsunami(px, pz) {
  if (!HAS_WATER) return toast('No ocean here!', 'nowater', 1);
  const [dx, dz] = tsunamiDir(px, pz);
  Object.assign(tsu, { on: true, dx, dz, front: -HALF - 60, t: 0, H: 7.5, inund: 2.6, level: 1, receding: false });
  toast('🌊 TSUNAMI INCOMING!', 'tsu', 1);
}
function updateTsunami(dt) {
  if (!tsu.on) return;
  tsu.t += dt;
  if (!tsu.receding) { tsu.front += 11 * dt; if (tsu.front > HALF + 40) tsu.receding = true; }
  else { tsu.level -= dt * 0.055; if (tsu.level <= 0) { tsu.on = false; if (rumbleGain && !quake.on) rumbleGain.gain.value = 0; return; } }
  // spray along the crest
  if (!tsu.receding) for (let n = 0; n < 6; n++) {
    const along = rr(-HALF - 20, HALF + 20);
    const x = tsu.dx ? tsu.front * tsu.dx : along, z = tsu.dz ? tsu.front * tsu.dz : along;
    const h = tsuSurf(x, z);
    if (h > groundAt(x, z) + 1) spawnFx(smokePool, x, h, z, tsu.dx * 10 + rr(-2, 2), rr(3, 8), tsu.dz * 10 + rr(-2, 2), rr(0.8, 1.6), 0.8, 1.6, 0xffffff, 0xcfe8ff, 0.8, -12);
  }
  // destruction: low buildings in the crest's path take damage; towers mostly survive
  const Hk = (tsu.H * (1 - 0.5 * clamp((tsu.front + HALF) / (2 * HALF), 0, 1))) / 7.5;
  for (const b of buildings) {
    if (b.alive <= 0) continue;
    const sc = b.cx * tsu.dx + b.cz * tsu.dz, ext = (tsu.dx ? b.w : b.d) / 2;
    if (!tsu.receding && tsu.front < sc - ext - 7) continue;
    if (tsuSurf(b.cx, b.cz) < b.base + 0.3) continue;
    for (const c of b.cells) {
      if (!alive[c]) continue;
      const y = CY[c]; if (y > b.base + 8) continue;
      const x = cwx(c), z = cwz(c), h = tsuSurf(x, z);
      if (y + 0.4 > h) continue;
      const d = tsu.front - (x * tsu.dx + z * tsu.dz);
      const p = tsu.receding ? 0.004 * dt : d < 5 ? 0.26 * dt * b.weak * Hk * Hk * (1 - (y - b.base) / (h - b.base + 1)) : 0.006 * dt;
      if (rand() < p) breakCell(c, tsu.dx * rr(6, 12) * (tsu.receding ? -0.5 : 1) + rr(-2, 2), rr(1, 4), tsu.dz * rr(6, 12) * (tsu.receding ? -0.5 : 1) + rr(-2, 2));
    }
  }
  if (!tsu.receding) {
    const sx = tsu.front * tsu.dx, sz = tsu.front * tsu.dz;
    propsNear(tsu.dx ? sx : 0, tsu.dz ? sz : 0, 999, i => { if (tsuSurf(prX[i], prZ[i]) > prY[i] + 1.4 && tsu.front - (prX[i] * tsu.dx + prZ[i] * tsu.dz) < 6 && rand() < 0.3) knockProp(i); });
  }
  for (const c of cars) if (c.st === 0 || c.st === 2) { const h = tsuSurf(c.x, c.z); if (h > c.y + 0.8) { if (c.st === 0) stats.cars++; c.st = 1; c.vy = 1; c.burn = 0; } }
  const inMap = !tsu.receding && tsu.front > -HALF - 10 && tsu.front < HALF + 10;
  if (inMap) shake.amt = Math.max(shake.amt, 0.6);
  if (rumbleGain && soundOn && !quake.on) rumbleGain.gain.value = inMap ? 0.9 : 0.4 * tsu.level;
}

// ---------------------------------------------------------------------------
//  Flood: heavy rain and rising water for about a minute and a half
// ---------------------------------------------------------------------------
function startFlood() {
  if (!HAS_WATER) return toast('No water here!', 'nowater', 1);
  if (flood.on && flood.phase !== 'fall') { flood.target += 2; toast('🌧️ The water keeps rising!', 'flood', 1); return; }
  Object.assign(flood, { on: true, level: Math.max(WL, flood.on ? flood.level : WL), target: WL + 5.2, phase: 'rise', t: 0 });
  toast('🌧️ FLASH FLOOD!', 'flood', 1);
}
function updateFlood(dt) {
  if (!flood.on) return;
  flood.t += dt;
  if (flood.phase === 'rise') {
    flood.level += Math.max(0.02, (flood.target - flood.level) * 0.09) * dt;
    storm.want = Math.max(storm.want, 1);
    if (flood.level >= flood.target - 0.05) { flood.phase = 'hold'; flood.t = 0; }
  } else if (flood.phase === 'hold') {
    storm.want = Math.max(storm.want, 0.5);
    if (flood.t > 20) { flood.phase = 'fall'; flood.t = 0; }
  } else {
    flood.level -= dt * 0.2;
    if (flood.level <= WL) { flood.on = false; flood.level = WL; return; }
  }
  // standing water slowly weakens the weakest low buildings
  if (rand() < dt * 3) {
    const b = pickOne(buildings);
    if (b && b.alive > 0 && b.kind !== 'bridge' && b.base + 0.5 < flood.level && b.weak > 1.1 && b.h < 6) {
      const c = pickOne(b.cells); if (alive[c] && CY[c] < flood.level) breakCell(c, rr(-1, 1), 0.5, rr(-1, 1));
    }
  }
  for (const c of cars) if (c.st === 0 && flood.level > groundAt(c.x, c.z) + 0.7) { c.st = 3; c.t = rr(15, 30); c.vx = c.vz = 0; stats.cars++; }
}
// rain + darkened sky, shared by floods and lightning storms
const storm = { want: 0, amt: 0 };
const RAIN_N = QUALITY.rain;
const rainPos = new Float32Array(RAIN_N * 6);
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMesh = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xaecbe6, transparent: true, opacity: 0.55 }));
rainMesh.frustumCulled = false; rainMesh.visible = false; scene.add(rainMesh);
for (let i = 0; i < RAIN_N; i++) { rainPos[i * 6 + 1] = -999; }
function updateStorm(dt) {
  storm.amt += (storm.want - storm.amt) * Math.min(1, dt * 0.8);
  storm.want = 0;
  const k = storm.amt;
  // light levels are applied by updateDayNight (ambience.js)
  if (rainGain) rainGain.gain.value = soundOn ? k * 0.5 : 0;
  rainMesh.visible = k > 0.05;
  if (!rainMesh.visible) return;
  const R = viewSize * 2.2;
  const live = Math.floor(RAIN_N * Math.min(1, k * 1.2));
  for (let i = 0; i < RAIN_N; i++) {
    const o = i * 6;
    if (i >= live) { rainPos[o + 1] = rainPos[o + 4] = -999; continue; }
    let x = rainPos[o], y = rainPos[o + 1], z = rainPos[o + 2];
    y -= 70 * dt; x += 6 * dt;
    if (y < groundAt(x, z) || y < -50 || Math.abs(x - camTarget.x) > R || Math.abs(z - camTarget.z) > R) {
      x = camTarget.x + rr(-R, R); z = camTarget.z + rr(-R, R); y = groundAt(x, z) + rr(5, 90);
    }
    rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
    rainPos[o + 3] = x - 0.6; rainPos[o + 4] = y + 2.2; rainPos[o + 5] = z;
  }
  rainGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------------------
//  Earthquake
// ---------------------------------------------------------------------------
const quake = { on: false };
const cracks = [];
function startQuake(x, z) {
  Object.assign(quake, { on: true, x, z, t: 0, dur: 9 });
  for (let i = 0; i < 9; i++) cracks.push({ x, z, a: i / 9 * 6.28 + rr(-.3, .3), len: 0, max: rr(25, 60), w: rr(0.25, 0.5), gen: 0 });
  toast('🫨 EARTHQUAKE!', 'quake', 1);
  fleeFrom(x, z, 999); carsPanic(x, z, 999);
}
function updateQuake(dt) {
  for (let k = cracks.length - 1; k >= 0; k--) {
    const c = cracks[k];
    const step = dt * 14;
    const nx = c.x + Math.sin(c.a) * step, nz = c.z + Math.cos(c.a) * step;
    gctx.strokeStyle = 'rgba(25,18,12,0.95)'; gctx.lineWidth = c.w * PX * (1 - c.len / c.max * 0.7); gctx.lineCap = 'round';
    gctx.beginPath(); gctx.moveTo(gpt(c.x), gpt(c.z)); gctx.lineTo(gpt(nx), gpt(nz)); gctx.stroke();
    groundDirty = true;
    c.x = nx; c.z = nz; c.len += step; c.a += rr(-0.35, 0.35);
    const gh = terrainH(nx, nz);
    const ci = cellAt(nx, gh + 0.5, nz); if (ci >= 0 && rand() < 0.5) breakCell(ci, rr(-1, 1), 1, rr(-1, 1));
    if (rand() < dt * 6) dirt(nx, gh + 0.2, nz, rr(-1, 1), rr(2, 5), rr(-1, 1), 0.8, 0.35);
    if (c.gen < 2 && rand() < dt * 0.9) cracks.push({ x: nx, z: nz, a: c.a + rr(-1, 1), len: 0, max: c.max * 0.45, w: c.w * 0.6, gen: c.gen + 1 });
    if (c.len >= c.max) cracks.splice(k, 1);
  }
  if (!quake.on) { if (rumbleGain && !tsu.on) rumbleGain.gain.value *= 0.95; return; }
  quake.t += dt;
  const t = quake.t, I = t < 1 ? t : t > quake.dur - 2.5 ? Math.max(0, (quake.dur - t) / 2.5) : 1;
  if (t >= quake.dur) { quake.on = false; return; }
  shake.amt = Math.max(shake.amt, 1.8 * I);
  if (rumbleGain && soundOn) rumbleGain.gain.value = 1.2 * I;
  for (const b of buildings) {
    if (b.alive <= 0) continue;
    const d = Math.hypot(b.cx - quake.x, b.cz - quake.z);
    const f = clamp(1 - d / 80, 0, 1) * I; if (f <= 0) continue;
    b.qAcc += dt * f * f * (0.4 + Math.min(40, b.h) * 0.1) * b.weak * 5;
    while (b.qAcc >= 1) {
      b.qAcc -= 1;
      for (let n = 0; n < 8; n++) {
        const c = pickOne(b.cells);
        if (!alive[c]) continue;
        if (rand() < 0.3 && !CANCH[c]) continue; // bias to lower floors
        breakCell(c, rr(-3, 3), rr(0, 2), rr(-3, 3)); break;
      }
    }
    if (rand() < f * dt * 2) { const sx = b.cx + rr(-b.w / 2, b.w / 2), sz = b.cz + rr(-b.d / 2, b.d / 2); smoke(sx, terrainH(sx, sz) + 0.4, sz, rr(-2, 2), 0.5, rr(-2, 2), rr(2, 4), 1, 3, DUST[0], DUST[1], 0.5); }
  }
  if (rand() < dt * 4) for (let n = 0; n < 30; n++) { const i = (rand() * D_MAX) | 0; if (dState[i] === 2) { wake(i); dVY[i] = rr(1, 3) * I; } }
  for (const d of DOMES) if (d.intact && rand() < dt * 0.3 * I) hitDomes(d.cx + d.rx, d.by + 2, d.cz, 2, 4);
}

// ---------------------------------------------------------------------------
//  Tornado
// ---------------------------------------------------------------------------
const tornados = [];
const TORNADO_MAX = 5;
const puffGeo = new THREE.IcosahedronGeometry(1, 0);
const tornadoMat = new THREE.MeshLambertMaterial({ color: LOC === 'mars' ? 0xb07a55 : LOC === 'moon' ? 0x9a9a9a : 0x8e877c, flatShading: true, transparent: true, opacity: 0.88 });
function spawnTornado(x, z) {
  if (tornados.length >= TORNADO_MAX) { const o = tornados.shift(); scene.remove(o.g); }
  const g = new THREE.Group(), puffs = [];
  for (let i = 0; i < 80; i++) { const m = new THREE.Mesh(puffGeo, tornadoMat); m.castShadow = i % 3 === 0; g.add(m); puffs.push(m); }
  g.position.set(x, groundAt(x, z), z); scene.add(g);
  tornados.push({ g, puffs, x, z, vx: rr(-3, 3), vz: rr(-3, 3), t: 0, dur: 24, fade: 0 });
  toast(LOC === 'earth' ? '🌪️ TORNADO!' : '🌪️ DUST DEVIL!', 'tornado', 1);
}
function vortex(vel, dx, dz, y, d, dt, strength) {
  const inv = 1 / (d + 0.01);
  const tx = -dz * inv, tz = dx * inv, ix = -dx * inv, iz = -dz * inv;
  const lift = y < 34 ? 16 * (1 - d / 18) : -4;
  let wx = tx * 20 + ix * (d > 2.5 ? 7 : -2), wy = lift, wz = tz * 20 + iz * (d > 2.5 ? 7 : -2);
  if (y > 32) { wx = -ix * 26; wz = -iz * 26; wy = 2; }
  const k = Math.min(1, 2.4 * dt) * strength;
  vel[0] += (wx - vel[0]) * k; vel[1] += (wy - vel[1]) * k + G * dt * 0.9 * strength; vel[2] += (wz - vel[2]) * k;
}
const vtmp = [0, 0, 0];
function updateTornados(dt) {
  let windLevel = 0;
  for (let k = tornados.length - 1; k >= 0; k--) {
    const T = tornados[k];
    T.t += dt;
    T.fade = T.t < 1.5 ? T.t / 1.5 : T.t > T.dur - 2 ? Math.max(0, (T.dur - T.t) / 2) : 1;
    if (T.t >= T.dur) { scene.remove(T.g); tornados.splice(k, 1); continue; }
    windLevel = Math.max(windLevel, T.fade);
    T.vx += rr(-1, 1) * 8 * dt; T.vz += rr(-1, 1) * 8 * dt;
    if (Math.abs(T.x) > HALF - 18) T.vx -= Math.sign(T.x) * 6 * dt;
    if (Math.abs(T.z) > HALF - 18) T.vz -= Math.sign(T.z) * 6 * dt;
    const sp = Math.hypot(T.vx, T.vz); if (sp > 6.5) { T.vx *= 6.5 / sp; T.vz *= 6.5 / sp; }
    T.x += T.vx * dt; T.z += T.vz * dt;
    const base = groundAt(T.x, T.z);
    T.y = lerp(T.y === undefined ? base : T.y, base, Math.min(1, dt * 3));
    T.g.position.set(T.x, T.y, T.z);
    const N = T.puffs.length;
    for (let i = 0; i < N; i++) {
      const kk = i / N, h = kk * 44, r = 0.7 + Math.pow(kk, 1.7) * 12;
      const a = i * 2.39996 - T.t * (9 - kk * 6);
      const lean = Math.sin(T.t * 0.7 + kk * 2.5) * kk * 4;
      const m = T.puffs[i];
      m.position.set(Math.cos(a) * r + lean, h, Math.sin(a) * r);
      m.scale.setScalar((0.6 + kk * 4.2 + Math.sin(i * 3.1) * 0.4) * T.fade);
      m.rotation.set(i, T.t * 2 + i, 0);
    }
    if (T.fade < 0.3) continue;
    const S = T.fade;
    for (let n = 0; n < 3; n++) {
      const a = rand() * 6.28, r = rr(1, 5);
      smoke(T.x + Math.cos(a) * r, T.y + 0.4, T.z + Math.sin(a) * r, -Math.sin(a) * 12, rr(2, 6), Math.cos(a) * 12, rr(1, 2), 0.6, 1.6, 0x7c6a52, 0xa8977d, 1);
    }
    for (const b of buildings) {
      if (b.alive <= 0) continue;
      if (Math.abs(b.cx - T.x) > b.w / 2 + 10 || Math.abs(b.cz - T.z) > b.d / 2 + 10) continue;
      for (const c of b.cells) {
        if (!alive[c]) continue;
        const dx = cwx(c) - T.x, dz = cwz(c) - T.z, d = Math.hypot(dx, dz), y = CY[c] - T.y;
        if (y > 44) continue;
        const R = 2 + Math.max(0, y) * 0.2;
        if (d < R && rand() < dt * 3.5 * S * (1.3 - d / R) * b.weak) {
          const inv = 1 / (d + .01);
          breakCell(c, -dz * inv * 14, rr(6, 12), dx * inv * 14);
        }
      }
    }
    for (let i = 0; i < D_MAX; i++) {
      if (!dState[i]) continue;
      const dx = dPX[i] - T.x, dz = dPZ[i] - T.z; if (Math.abs(dx) > 18 || Math.abs(dz) > 18) continue;
      const d = Math.hypot(dx, dz); if (d > 18) continue;
      if (dState[i] === 2) { if (d < 7) wake(i); else continue; }
      vtmp[0] = dVX[i]; vtmp[1] = dVY[i]; vtmp[2] = dVZ[i];
      vortex(vtmp, dx, dz, dPY[i] - T.y, d, dt, S * (1 - d / 18) * 1.6);
      dVX[i] = vtmp[0]; dVY[i] = vtmp[1]; dVZ[i] = vtmp[2];
    }
    for (let i = 0; i < P_MAX; i++) {
      const s = pSt[i]; if (!s) continue;
      const dx = pX[i] - T.x, dz = pZ[i] - T.z; if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
      const d = Math.hypot(dx, dz); if (d > 16) continue;
      if (s !== 3) { if (d < 6) launchPerson(i, 0, 4, 0); else continue; }
      vtmp[0] = pVX[i]; vtmp[1] = pVY[i]; vtmp[2] = pVZ[i];
      vortex(vtmp, dx, dz, pY[i] - T.y, d, dt, S * (1 - d / 16) * 1.6);
      pVX[i] = vtmp[0]; pVY[i] = vtmp[1]; pVZ[i] = vtmp[2];
    }
    for (const c of cars) {
      if (c.st === 4) continue;
      const dx = c.x - T.x, dz = c.z - T.z, d = Math.hypot(dx, dz); if (d > 12) continue;
      if (c.st !== 1) { if (d < 7) wreckCar(c, 0, 6, 0); else continue; }
      vtmp[0] = c.vx; vtmp[1] = c.vy; vtmp[2] = c.vz;
      vortex(vtmp, dx, dz, c.y - T.y, d, dt, S * (1 - d / 12) * 1.2);
      c.vx = vtmp[0]; c.vy = vtmp[1]; c.vz = vtmp[2];
    }
    propsNear(T.x, T.z, 4, knockProp);
    for (const t of tanks) if (Math.hypot(t.x - T.x, t.z - T.z) < 4) { t.hp -= dt * 40; if (t.hp <= 0) destroyTank(t); }
    for (const d of DOMES) if (d.intact && domeRoom(d, T.x, d.by + 5, T.z) < 1.3 && rand() < dt * 2) hitDomes(T.x, d.by + 3, T.z, 3, 5);
    if (rand() < dt) { fleeFrom(T.x, T.z, 30); carsPanic(T.x, T.z, 40); }
    shake.amt = Math.max(shake.amt, 0.35 * S);
  }
  if (windGain) windGain.gain.value = soundOn ? windLevel * 0.9 : 0;
}

// ---------------------------------------------------------------------------
//  Infinity Worm
// ---------------------------------------------------------------------------
const worms = [];
const WORM_N = 38, WORM_MAX = 5;
const wormMats = [lam(0xc9707e), lam(0xa9505f)];
const toothMat = lam(0xf4efe0), mouthMat = new THREE.MeshBasicMaterial({ color: 0x3a0610 });
function spawnWorm(x, z) {
  if (worms.length >= WORM_MAX) { const o = worms.shift(); for (const m of o.meshes) scene.remove(m); }
  const segs = [], meshes = [], radii = [];
  const g0 = terrainH(x, z);
  for (let i = 0; i < WORM_N; i++) {
    const r = 2.5 * (1 - (i / WORM_N) * 0.5);
    radii.push(r);
    segs.push(new THREE.Vector3(x, g0 - 12 - i * 0.5, z));
    let m;
    if (i === 0) {
      m = new THREE.Group();
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), wormMats[0]); head.scale.set(2.9, 2.9, 2.6); m.add(head);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(2.05, 16), mouthMat); mouth.position.z = 2.35; m.add(mouth);
      for (let t = 0; t < 14; t++) {
        const a = t / 14 * 6.28;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 4), toothMat);
        tooth.position.set(Math.cos(a) * 1.75, Math.sin(a) * 1.75, 2.45);
        tooth.rotation.set(0, 0, a + Math.PI / 2); tooth.rotateX(0.6);
        m.add(tooth);
      }
    } else {
      m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), wormMats[i % 2]);
      m.scale.set(r, r, r * 1.15);
    }
    shadowAll(m); scene.add(m); meshes.push(m);
  }
  worms.push({ segs, meshes, radii, dir: new THREE.Vector3(rr(-.3, .3), 1, rr(-.3, .3)).normalize(), target: new THREE.Vector3(x, 0, z), phase: -Math.PI / 2, above: false, speed: 14, furrowT: 0, eatSound: 0 });
  toast('🪱 THE INFINITY WORM AWAKENS', 'worm', 1);
}
function carve(x, y, z, r, eat) {
  const r2 = r * r;
  const gx0 = Math.max(0, Math.floor(x + HALF - r)), gx1 = Math.min(MAP - 1, Math.floor(x + HALF + r));
  const gz0 = Math.max(0, Math.floor(z + HALF - r)), gz1 = Math.min(MAP - 1, Math.floor(z + HALF + r));
  const gy0 = Math.max(0, Math.floor(y - r)), gy1 = Math.min(MAXH - 1, Math.floor(y + r));
  let n = 0;
  for (let gy = gy0; gy <= gy1; gy++) for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
    const c = occ[OI(gx, gy, gz)] - 1; if (c < 0) continue;
    const dx = gx + .5 - HALF - x, dy = gy + .5 - y, dz = gz + .5 - HALF - z;
    if (dx * dx + dy * dy + dz * dz > r2) continue;
    if (eat) { breakCell(c, dx * 3, rr(3, 8), dz * 3, rand() < 0.3); if (rand() < 0.5) dirt(cwx(c), cwy(c), cwz(c), dx * 3, rr(3, 7), dz * 3, 1, 0.5, CCOL[c]); }
    else breakCell(c, dx * 4, rr(3, 7), dz * 4);
    n++;
  }
  return n;
}
function updateWorms(dt) {
  for (const w of worms) {
    const h = w.segs[0];
    let tx = w.target.x - h.x, tz = w.target.z - h.z;
    let hd = Math.hypot(tx, tz);
    if (hd < 7) {
      w.target.set(rr(-CITY / 2 + 6, CITY / 2 - 6), 0, rr(-CITY / 2 + 6, CITY / 2 - 6));
      tx = w.target.x - h.x; tz = w.target.z - h.z; hd = Math.hypot(tx, tz);
    }
    const gh = terrainH(h.x, h.z);
    w.phase += dt * 1.05;
    const targetY = gh + Math.sin(w.phase) * 10 - 1;
    tmpV.set(tx / hd, clamp((targetY - h.y) * 0.14, -1.2, 1.2), tz / hd).normalize();
    w.dir.lerp(tmpV, Math.min(1, dt * 1.9)).normalize();
    h.addScaledVector(w.dir, w.speed * dt);
    h.x = clamp(h.x, -HALF + 4, HALF - 4); h.z = clamp(h.z, -HALF + 4, HALF - 4);
    for (let i = 1; i < WORM_N; i++) {
      const a = w.segs[i - 1], b = w.segs[i];
      const spacing = (w.radii[i - 1] + w.radii[i]) * 0.36;
      tmpV2.subVectors(b, a); const d = tmpV2.length();
      if (d > spacing) b.copy(a).addScaledVector(tmpV2, spacing / d);
    }
    for (let i = 0; i < WORM_N; i++) {
      const m = w.meshes[i]; m.position.copy(w.segs[i]);
      if (i === 0) tmpV2.copy(w.dir); else tmpV2.subVectors(w.segs[i - 1], w.segs[i]).normalize();
      m.quaternion.setFromUnitVectors(ZAXIS, tmpV2);
      if (i === 0) m.rotateZ(time * 3);
    }
    const above = h.y >= gh;
    if (above !== w.above) { // breaching the surface
      w.above = above;
      for (let n = 0; n < 50; n++) { const a = rand() * 6.28, s = rr(3, 12); dirt(h.x, gh + 0.3, h.z, Math.cos(a) * s, rr(8, 20), Math.sin(a) * s, rr(1, 2), rr(0.4, 0.9)); }
      for (let n = 0; n < 12; n++) smoke(h.x + rr(-3, 3), gh + 0.5, h.z + rr(-3, 3), rr(-4, 4), rr(1, 3), rr(-4, 4), rr(2, 4), 1.2, 3.5, 0x6b5238, 0xa08a70, 0.6);
      for (let n = 0; n < 16; n++) spawnDebris(h.x + rr(-2, 2), gh + 0.5, h.z + rr(-2, 2), rr(-8, 8), rr(8, 16), rr(-8, 8), 0x5c4630, rr(0.5, 1));
      scorch(h.x, h.z, 4.2, 'rgba(40,26,14,0.9)');
      crater(h.x, h.z, 3.2, 1.2);
      shockRing(h.x, gh, h.z, 9);
      shake.amt = Math.min(4, shake.amt + 1.4);
      boom(above ? 2.5 : 1.8);
      fleeFrom(h.x, h.z, 30); carsPanic(h.x, h.z, 40);
      for (let i = 0; i < P_MAX; i++) { const s = pSt[i]; if (!s) continue; const dx = pX[i] - h.x, dz = pZ[i] - h.z, d = Math.hypot(dx, dz); if (d < 6) launchPerson(i, dx / (d + .1) * 8, rr(8, 14), dz / (d + .1) * 8); }
    }
    if (h.y < gh && h.y > gh - 7) { // tunnelling furrow & rumble just below the surface
      w.furrowT -= dt;
      if (w.furrowT <= 0) {
        w.furrowT = 0.06;
        scorch(h.x, h.z, 2.6, 'rgba(92,66,40,0.55)');
        dirt(h.x + rr(-1.5, 1.5), gh + 0.2, h.z + rr(-1.5, 1.5), rr(-2, 2), rr(3, 7), rr(-2, 2), 0.9, rr(0.3, 0.6));
        if (rand() < 0.25) crater(h.x, h.z, 2.2, 0.18);
      }
      shake.amt = Math.max(shake.amt, 0.4);
    }
    const eaten = carve(h.x, h.y, h.z, 3.4, true);
    if (eaten) { w.eatSound -= dt; if (w.eatSound <= 0) { boom(1.2); w.eatSound = 0.25; } }
    for (let i = 2; i < WORM_N; i += 2) { const s = w.segs[i]; if (s.y > terrainH(s.x, s.z) - w.radii[i]) carve(s.x, s.y, s.z, w.radii[i] * 0.95, false); }
    for (let i = 0; i < P_MAX; i++) {
      const s = pSt[i]; if (!s) continue;
      const dx = pX[i] - h.x, dy = pY[i] - h.y, dz = pZ[i] - h.z;
      if (dx * dx + dy * dy + dz * dz < 14) { removePerson(i); continue; }
      if (isWalker(s)) for (let k = 2; k < WORM_N; k += 4) {
        const sg = w.segs[k]; if (sg.y < pY[i] - 1) continue;
        const ex = pX[i] - sg.x, ez = pZ[i] - sg.z, e = Math.hypot(ex, ez);
        if (e < w.radii[k] + 0.6) { killPerson(i, ex / (e + .1) * 7, 6, ez / (e + .1) * 7); break; }
      }
    }
    for (const c of cars) { if (c.st === 4) continue; const d = Math.hypot(c.x - h.x, c.y - h.y, c.z - h.z); if (d < 3.6) { removeCar(c); stats.cars++; } }
    for (const b of boats) if (b.st !== 2 && Math.hypot(b.x - h.x, b.z - h.z) < 4 && h.y > b.y - 3) sinkBoat(b);
    if (h.y > gh - 4) propsNear(h.x, h.z, 3.6, knockProp);
    for (const t of tanks) if (Math.hypot(t.x - h.x, t.z - h.z) < 4 && h.y > gh - 5) destroyTank(t);
    for (const d of DOMES) if (d.intact && domeRoom(d, h.x, h.y, h.z) > 0.85 && domeRoom(d, h.x, h.y, h.z) < 1.15) breachDome(d, h.x, h.y, h.z);
    for (let i = 0; i < D_MAX; i++) {
      if (!dState[i]) continue;
      const dx = dPX[i] - h.x, dy = dPY[i] - h.y, dz = dPZ[i] - h.z; const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 16) { if (dState[i] === 2) wake(i); const d = Math.sqrt(d2) + .1; dVX[i] += dx / d * 6; dVY[i] += 6; dVZ[i] += dz / d * 6; }
    }
  }
}
function steerWorms(x, z) { for (const w of worms) w.target.set(x, 0, z); }

// ---------------------------------------------------------------------------
//  Fire (arson): set a building alight; it spreads through floors and across streets
// ---------------------------------------------------------------------------
function ignite(x, y, z) {
  let c = cellAt(x, y, z);
  if (c < 0) for (let n = 0; n < 12 && c < 0; n++) c = cellAt(x + rr(-1.5, 1.5), y + rr(-1.5, 1.5), z + rr(-1.5, 1.5));
  if (c >= 0) {
    const b = buildings[CB[c]];
    for (let n = 0; n < 5; n++) {
      const cc = pickOne(b.cells);
      const k = alive[cc] && Math.abs(CY[cc] - CY[c]) < 4 ? cc : c;
      charCell(k); addFire(cwx(k), cwy(k), cwz(k), rr(14, 24));
    }
    if (!b.damaged) { b.damaged = true; if (isRealBuilding(b)) { b.evac = Math.min(b.occ, 6 + ((b.occ * 0.2) | 0)); evacList.push(b); } }
    toast('🔥 FIRE!', 'fire', 1.5);
  } else {
    const gh = groundAt(x, z);
    for (let n = 0; n < 4; n++) addFire(x + rr(-1.5, 1.5), gh + 0.3, z + rr(-1.5, 1.5), rr(10, 18));
    scorch(x, z, 3, 'rgba(20,16,12,0.7)');
    propsNear(x, z, 5, i => { knockProp(i, true); addFire(prX[i], prY[i] + 1, prZ[i], rr(6, 12)); });
  }
  fleeFrom(x, z, 14);
}

// ---------------------------------------------------------------------------
//  Lightning storm
// ---------------------------------------------------------------------------
const storms = [];
const cloudMat = new THREE.MeshLambertMaterial({ color: 0x3d4148, flatShading: true, transparent: true, opacity: 0.92 });
function startLightning(x, z) {
  if (storms.length >= 3) { const o = storms.shift(); scene.remove(o.g); }
  const g = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(puffGeo, cloudMat);
    const a = rand() * 6.28, r = rr(0, 24);
    m.position.set(Math.cos(a) * r, rr(-2, 3), Math.sin(a) * r); m.scale.set(rr(6, 11), rr(3, 5), rr(6, 11)); m.rotation.y = rand() * 6;
    g.add(m);
  }
  const cy = Math.max(TOPY + 16, groundAt(x, z) + 50);
  g.position.set(x, cy, z); scene.add(g);
  storms.push({ g, x, z, cy, t: 0, dur: 22, next: 1.2 });
  toast('⚡ LIGHTNING STORM!', 'storm', 1);
}
function strikeLightning(S) {
  // lightning prefers the tallest thing nearby
  let best = null, bt = -1e9;
  for (let n = 0; n < 12; n++) {
    const a = rand() * 6.28, r = rr(0, 28), x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r;
    let top = Math.max(groundAt(x, z), WL), cell = -1;
    for (let y = MAXH - 1; y >= Math.max(0, Math.floor(top)); y--) { const c = cellAt(x, y + 0.5, z); if (c >= 0) { top = y + 1; cell = c; break; } }
    const score = top + rand() * 6;
    if (score > bt) { bt = score; best = { x, z, top, cell }; }
  }
  const { x, z, top, cell } = best;
  boltFx(x + rr(-4, 4), S.cy, z + rr(-4, 4), x, top, z);
  flash(x, top + 4, z, 900, 0xcfe0ff);
  thunder(0.05); shake.amt = Math.min(3, shake.amt + 0.4);
  for (let i = 0; i < 18; i++) spawnFx(firePool, x, top, z, rr(-8, 8), rr(2, 10), rr(-8, 8), rr(0.2, 0.5), 0.3, 0.1, 0xf4f8ff, 0x9ab8ff, 1, -G);
  if (cell >= 0) {
    explode(x, top - 0.5, z, 1.6, 8, { noCrater: true, noScorch: true });
    if (rand() < 0.55) addFire(x, top - 0.5, z, rr(10, 18));
  } else {
    scorch(x, z, 1.5, 'rgba(10,10,10,0.8)');
    for (let i = 0; i < P_MAX; i++) { const s = pSt[i]; if (!s || s === 4) continue; if (Math.hypot(pX[i] - x, pZ[i] - z) < 2.4 && pY[i] < top + 2) killPerson(i, rr(-2, 2), 3, rr(-2, 2)); }
    propsNear(x, z, 2, i => { knockProp(i, true); addFire(prX[i], prY[i] + 1, prZ[i], rr(5, 10)); });
    for (const c of cars) if (c.st === 0 && Math.hypot(c.x - x, c.z - z) < 2) wreckCar(c, 0, 4, 0);
  }
  for (const d of DOMES) if (d.intact && domeRoom(d, x, top, z) < 1.05) hitDomes(x, d.by + d.H * 0.9, z, 2, 9);
}
function updateLightning(dt) {
  for (let k = storms.length - 1; k >= 0; k--) {
    const S = storms[k]; S.t += dt;
    S.g.rotation.y += dt * 0.05;
    for (const m of S.g.children) m.material.opacity = 0.92;
    storm.want = Math.max(storm.want, S.t < 2 ? S.t / 2 : S.t > S.dur - 3 ? Math.max(0, (S.dur - S.t) / 3) : 1);
    if (S.t >= S.dur) { scene.remove(S.g); storms.splice(k, 1); continue; }
    S.next -= dt;
    if (S.next <= 0 && S.t > 1.5 && S.t < S.dur - 2) { S.next = rr(0.35, 1.3); strikeLightning(S); }
  }
}

// ---------------------------------------------------------------------------
//  Meteor shower
// ---------------------------------------------------------------------------
const showers = [];
function startMeteors(x, z) {
  showers.push({ x, z, t: 0, next: 0.4, n: 0, a: rand() * 6.28 });
  toast('☄️ METEOR SHOWER!', 'meteor', 1);
}
function updateMeteors(dt) {
  for (let k = showers.length - 1; k >= 0; k--) {
    const M = showers[k]; M.t += dt; M.next -= dt;
    if (M.next <= 0) {
      M.n++;
      const last = M.n >= 14;
      M.next = rr(0.35, 0.8);
      const r = last ? 3 : rr(0.6, 1.5);
      const tx = M.x + (last ? 0 : rr(-26, 26)), tz = M.z + (last ? 0 : rr(-26, 26)), ty = groundAt(tx, tz);
      const dist = 220, el = 0.9;
      const sx = tx - Math.cos(M.a) * Math.cos(el) * dist, sy = ty + Math.sin(el) * dist, sz = tz - Math.sin(M.a) * Math.cos(el) * dist;
      tmpV.set(tx - sx, ty - sy, tz - sz).normalize().multiplyScalar(last ? 70 : 85);
      const mesh = new THREE.Mesh(meteorGeo, PMATS.rock); mesh.scale.setScalar(r);
      const glow = new THREE.Mesh(meteorGeo, PMATS.glow); glow.scale.setScalar(1.15); mesh.add(glow);
      addProjectile('meteor', mesh, sx, sy, sz, tmpV.x, tmpV.y, tmpV.z, 0, null, { r });
      if (last) { showers.splice(k, 1); toast('☄️ BIG ONE INCOMING!', 'bigmeteor', 1); }
    }
  }
}
function meteorImpact(p) {
  const r = p.r;
  explode(p.x, p.y, p.z, 3.4 + r * 2.4, 16 + r * 6, { fire: true, noCrater: true });
  crater(p.x, p.z, 2.5 + r * 2.6, 0.7 + r * 1.1);
  scorch(p.x, p.z, 3 + r * 3, 'rgba(30,20,10,0.85)');
  for (let n = 0; n < 20 + r * 20; n++) { const a = rand() * 6.28, s = rr(4, 14) * (0.6 + r * 0.4); dirt(p.x, groundAt(p.x, p.z) + 0.5, p.z, Math.cos(a) * s, rr(8, 22), Math.sin(a) * s, rr(1, 2.2), rr(0.4, 1.1), LOC === 'mars' ? 0x8a4a2a : LOC === 'moon' ? 0x7a7a7a : 0x6e5236); }
  for (let n = 0; n < r * 6; n++) spawnDebris(p.x + rr(-1, 1), groundAt(p.x, p.z) + 1, p.z + rr(-1, 1), rr(-10, 10), rr(8, 18), rr(-10, 10), 0x4a3c30, rr(0.4, 0.9));
  shake.amt = Math.min(4, shake.amt + r * 0.9);
  if (r > 2) { boom(5); flash(p.x, p.y + 3, p.z, 2500); shockRing(p.x, groundAt(p.x, p.z), p.z, 30, 1.2); }
}

// ---------------------------------------------------------------------------
//  Nuke: airburst, fireball, shockwave, mushroom cloud
// ---------------------------------------------------------------------------
const nukes = [];
const flashEl = document.getElementById('whiteout');
function startNuke(x, z) {
  toast('☢️ NUCLEAR LAUNCH DETECTED', 'nukewarn', 1);
  fleeFrom(x, z, 999); carsPanic(x, z, 999);
  after(1.2, () => {
    const gy = groundAt(x, z);
    const mesh = bombMesh(1.8); mesh.children.forEach(c => c.material = PMATS.olive);
    addProjectile('nuke', mesh, x, gy + 140, z, 0, -70, 0, 0);
  });
}
function detonateNuke(x, y, z) {
  const gy = groundAt(x, z);
  y = Math.min(y, gy + 16);
  const fbm1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ color: 0xfff4d0, toneMapped: false, transparent: true, opacity: 1 }));
  fbm1.position.set(x, y, z); scene.add(fbm1);
  nukes.push({ x, y, z, gy, t: 0, R: 0, Rmax: 78, ball: fbm1, done: new Set() });
  if (flashEl) { flashEl.style.transition = 'none'; flashEl.style.opacity = '1'; requestAnimationFrame(() => { flashEl.style.transition = 'opacity 2.2s ease-out'; flashEl.style.opacity = '0'; }); }
  flash(x, y, z, 20000, 0xfff0d0);
  boom(9); boom(9); thunder(0.3); thunder(1.2);
  shake.amt = 5;
  crater(x, z, 16, 4.5);
  scorch(x, z, 60, 'rgba(25,18,12,0.55)'); scorch(x, z, 26, 'rgba(15,10,8,0.85)');
  toast('☢️ NUCLEAR DETONATION', 'nuke', 1);
}
function updateNukes(dt) {
  for (let k = nukes.length - 1; k >= 0; k--) {
    const N = nukes[k];
    N.t += dt;
    const prevR = N.R;
    N.R = Math.min(N.Rmax, N.t * 48);
    // fireball
    const bs = N.t < 0.6 ? 2 + N.t / 0.6 * 14 : 16 + (N.t - 0.6) * 1.5;
    N.ball.scale.setScalar(bs);
    N.ball.position.y = N.y + Math.max(0, N.t - 0.5) * 7;
    N.ball.material.color.setHSL(0.09 - Math.min(0.08, N.t * 0.03), 1, Math.max(0.35, 0.92 - N.t * 0.15));
    N.ball.material.opacity = clamp(1.6 - N.t * 0.28, 0, 1);
    if (N.t < 8) {
      // mushroom: stem and rolling cap
      const capY = N.y + Math.min(60, 8 + N.t * 9);
      for (let i = 0; i < 6; i++) {
        const a = rand() * 6.28, r = rr(0, 4 + N.t * 0.8);
        smoke(N.x + Math.cos(a) * r, rr(N.gy, capY), N.z + Math.sin(a) * r, 0, rr(4, 9), 0, rr(5, 9), 2, rr(5, 8), 0x5a4a40, 0xa09a92, 0.6);
      }
      for (let i = 0; i < 8; i++) {
        const a = rand() * 6.28, r = rr(4, 14 + N.t * 2);
        const hot = N.t < 3;
        spawnFx(hot ? firePool : smokePool, N.x + Math.cos(a) * r, capY + rr(-4, 4), N.z + Math.sin(a) * r, Math.cos(a) * 4, rr(1, 5), Math.sin(a) * 4, rr(4, 8), 3, rr(7, 12), hot ? 0xffd080 : 0x7a6a60, hot ? 0x803010 : 0xb8b0a8, 0.5, 1.2);
      }
      // dust ring along the ground
      if (N.R < N.Rmax) for (let i = 0; i < 10; i++) { const a = rand() * 6.28, sx = N.x + Math.cos(a) * N.R, sz = N.z + Math.sin(a) * N.R; smoke(sx, groundAt(sx, sz) + 1, sz, Math.cos(a) * 14, rr(1, 4), Math.sin(a) * 14, rr(2, 4), 2, 5, DUST[0], DUST[1], 0.3); }
    }
    if (N.t > 14) { scene.remove(N.ball); nukes.splice(k, 1); continue; }
    if (N.R <= prevR) continue;
    // shockwave sweeps outward
    for (const b of buildings) {
      if (N.done.has(b) || b.alive <= 0) continue;
      const d = Math.hypot(b.cx - N.x, b.cz - N.z);
      if (d > N.R) continue;
      N.done.add(b);
      const f = 1 - d / N.Rmax;
      const p = clamp(f * 1.35 + 0.02, 0, 1);
      const deaths = Math.round(b.occ * clamp(f * 1.4, 0, 1)); b.occ -= deaths; stats.dead += deaths;
      for (const c of b.cells) {
        if (!alive[c]) continue;
        if (rand() > p * (0.6 + 0.4 * (CY[c] - b.base) / Math.max(1, b.top - b.base))) { if (f > 0.15) charCell(c); continue; }
        const dx = cwx(c) - N.x, dz = cwz(c) - N.z, l = Math.hypot(dx, dz) + 1, sp = 8 + 30 * f;
        breakCell(c, dx / l * sp + rr(-2, 2), rr(2, 8) * f + 1, dz / l * sp + rr(-2, 2), rand() < 0.06 + 0.12 * (1 - f));
      }
    }
    const R2a = prevR * prevR, R2b = N.R * N.R;
    for (let i = 0; i < P_MAX; i++) {
      const s = pSt[i]; if (!s) continue;
      const dx = pX[i] - N.x, dz = pZ[i] - N.z, d2 = dx * dx + dz * dz;
      if (d2 < R2a || d2 >= R2b) continue;
      const d = Math.sqrt(d2), f = 1 - d / N.Rmax, l = d + 1;
      if (f > 0.75) removePerson(i);
      else if (f > 0.2) killPerson(i, dx / l * 20 * f, 6 * f + 2, dz / l * 20 * f);
      else launchPerson(i, dx / l * 6, 3, dz / l * 6);
    }
    for (const c of cars) { if (c.st === 4) continue; const d = Math.hypot(c.x - N.x, c.z - N.z); if (d >= prevR && d < N.R) { const f = 1 - d / N.Rmax, l = d + 1; wreckCar(c, (c.x - N.x) / l * 30 * f, 8 * f, (c.z - N.z) / l * 30 * f); if (f > 0.5) c.burn = rr(8, 16); } }
    for (const b of boats) if (b.st !== 2 && Math.hypot(b.x - N.x, b.z - N.z) < N.R) sinkBoat(b);
    for (const t of tanks) if (Math.hypot(t.x - N.x, t.z - N.z) < N.R * 0.8) destroyTank(t);
    for (const d of DOMES) if (d.intact && Math.hypot(d.cx - N.x, d.cz - N.z) - Math.max(d.rx, d.rz) < N.R) breachDome(d, N.x, N.y, N.z);
    for (let i = 0; i < D_MAX; i++) {
      if (!dState[i]) continue;
      const dx = dPX[i] - N.x, dz = dPZ[i] - N.z, d = Math.hypot(dx, dz);
      if (d < prevR || d >= N.R) continue;
      if (dState[i] === 2) wake(i);
      const f = 1 - d / N.Rmax; dVX[i] += dx / (d + 1) * 25 * f; dVY[i] += 6 * f; dVZ[i] += dz / (d + 1) * 25 * f;
    }
    propsNear(N.x, N.z, N.R, i => { const d = Math.hypot(prX[i] - N.x, prZ[i] - N.z); if (d >= prevR && rand() < 1.2 - d / N.Rmax) knockProp(i, true); });
    if (heli && heli.alive && heli.pos.distanceTo(tmpV.set(N.x, N.y, N.z)) < N.R) heli.hp = 0;
    if (N.R > prevR) for (let n = 0; n < 3; n++) { const a = rand() * 6.28, d = rr(prevR, N.R) * 0.8; if (1 - d / N.Rmax > 0.3) { const fx = N.x + Math.cos(a) * d, fz = N.z + Math.sin(a) * d; addFire(fx, groundAt(fx, fz) + 0.5, fz, rr(12, 25)); } }
    shake.amt = Math.max(shake.amt, 3 * (1 - N.R / N.Rmax) + 0.5);
  }
}

// ---------------------------------------------------------------------------
//  Clear everything
// ---------------------------------------------------------------------------
function clearHazards() {
  for (const b of bombers) scene.remove(b.g); bombers.length = 0;
  for (const p of planes) scene.remove(p.g); planes.length = 0;
  for (const t of tanks) scene.remove(t.g); tanks.length = 0;
  for (const T of tornados) scene.remove(T.g); tornados.length = 0;
  for (const w of worms) for (const m of w.meshes) scene.remove(m); worms.length = 0;
  for (const p of projectiles) scene.remove(p.mesh); projectiles.length = 0;
  for (const S of storms) scene.remove(S.g); storms.length = 0;
  for (const N of nukes) scene.remove(N.ball); nukes.length = 0;
  showers.length = 0;
  quake.on = false; cracks.length = 0;
  if (tsu.on) tsu.receding = true;
  if (flood.on) flood.phase = 'fall';
  fires.length = 0;
  clearExtras(); clearAir(); clearWarPlanes(); clearNavyTools();
  toast('🧯 All clear', 'clear', 0.5);
}

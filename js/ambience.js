// CityBoy — ambience: day / night cycle (sun, moon, sky, stars, lit windows, street lamps, headlights)
// and celebrations (snow, blinking light strings, fireworks, Santa's sleigh, Halloween bats).
'use strict';

// ---------------------------------------------------------------------------
//  Day / night
// ---------------------------------------------------------------------------
const DAY_LEN = 300;                       // seconds of game time per full day
const dayNight = { t: 0.3, mode: 'cycle', day: 1, night: 0 }; // t: 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset
const SKY = {
  day: new THREE.Color(PLANET.fog),
  dusk: new THREE.Color(LOC === 'mars' ? 0x9a5c42 : LOC === 'moon' ? PLANET.fog : 0xe3976a),
  night: new THREE.Color(FEST === 'halloween' && LOC === 'earth' ? 0x160a26 : LOC === 'mars' ? 0x1c110e : LOC === 'moon' ? 0x020305 : 0x0a1222),
  storm: new THREE.Color(0x5d646d),
};
const skyCol = new THREE.Color(), sunDayCol = new THREE.Color(PLANET.sunCol), duskSunCol = new THREE.Color(0xffa25e), moonCol = new THREE.Color(0x9fb6ff);
const sunDir = new THREE.Vector3(0.4, 0.9, 0.17).normalize();
const TIME_MODES = ['cycle', 'day', 'night'];
function setTimeMode(m) {
  dayNight.mode = m;
  const b = document.getElementById('bTime');
  if (b) { b.querySelector('.ic').textContent = m === 'cycle' ? '🌗' : m === 'day' ? '☀️' : '🌙'; b.querySelector('.nm').textContent = m === 'cycle' ? 'Day / night' : m === 'day' ? 'Always day' : 'Always night'; }
}
function cycleTimeMode() { setTimeMode(TIME_MODES[(TIME_MODES.indexOf(dayNight.mode) + 1) % 3]); toast(dayNight.mode === 'cycle' ? '🌗 Day / night cycle' : dayNight.mode === 'day' ? '☀️ Always day' : '🌙 Always night', 'time', 0.3); }

// stars (always out on the Moon)
const STAR_N = QUALITY.stars;
const stars = (() => {
  const pos = new Float32Array(STAR_N * 3);
  for (let i = 0; i < STAR_N; i++) {
    const a = rand() * 6.28, el = Math.asin(rr(0.02, 1));
    pos[i * 3] = Math.cos(a) * Math.cos(el) * 640; pos[i * 3 + 1] = Math.sin(el) * 640 - 40; pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * 640;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  p.frustumCulled = false; p.renderOrder = -1; scene.add(p); return p;
})();

// pools of light under the street lamps
const lampPools = (() => {
  const ids = []; for (let i = 0; i < NPROP; i++) if (prK[i] === K_LAMP) ids.push(i);
  if (!ids.length || !QUALITY.pools) return null;
  const tex = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), ids.length);
  ids.forEach((i, k) => { dummy.position.set(prX[i], prY[i] + 0.06, prZ[i]); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); });
  m.renderOrder = 3; scene.add(m);
  return { m, ids };
})();
let poolCheckT = 0;
const lampMat = PROP_MESH[K_LAMP][1].material, pumpkinMat = PROP_MESH[K_PUMPKIN][0].material;
lampMat.emissive = new THREE.Color(0xffd890); pumpkinMat.emissive = new THREE.Color(0xff7a00);

function updateDayNight(dt) {
  if (dayNight.mode === 'cycle') dayNight.t = (dayNight.t + dt / DAY_LEN) % 1;
  else { const want = dayNight.mode === 'day' ? 0.5 : 0.0; let d = want - dayNight.t; d -= Math.round(d); dayNight.t = (dayNight.t + d * Math.min(1, dt * 1.5) + 1) % 1; }
  const a = (dayNight.t - 0.25) * Math.PI * 2, el = Math.sin(a);
  const day = smoothstep(-0.1, 0.25, el), dusk = Math.max(0, 1 - Math.abs(el) / 0.3);
  dayNight.day = day; dayNight.night = 1 - smoothstep(-0.14, 0.1, el);
  const k = storm.amt, isSun = el > -0.06;
  if (isSun) sunDir.set(Math.cos(a) * 0.82, Math.max(0.16, el), 0.38).normalize();
  else sunDir.set(-Math.cos(a) * 0.82, Math.max(0.35, -el), -0.3).normalize();
  sun.intensity = (isSun ? BASE_LIGHT.sun * Math.max(0.05, day) : 0.6) * (1 - 0.7 * k);
  if (isSun) sun.color.copy(sunDayCol).lerp(duskSunCol, dusk * 0.75); else sun.color.copy(moonCol);
  hemiLight.intensity = BASE_LIGHT.hemi * (0.26 + 0.74 * day) * (1 - 0.45 * k);
  skyCol.copy(SKY.night).lerp(SKY.dusk, smoothstep(-0.16, 0.04, el)).lerp(SKY.day, smoothstep(0.04, 0.32, el)).lerp(SKY.storm, k * 0.45 * day);
  scene.background.copy(skyCol); scene.fog.color.copy(skyCol);
  const glow = dayNight.night;
  for (const m of windowMats) m.emissiveIntensity = glow * 1.2;
  lampMat.emissiveIntensity = glow * 1.8; pumpkinMat.emissiveIntensity = glow * 0.9;
  headMat.color.setRGB(0.45 + 0.55 * glow, 0.45 + 0.5 * glow, 0.4 + 0.35 * glow); tailMat.color.setRGB(0.33 + 0.67 * glow, 0.07, 0.07);
  stars.material.opacity = LOC === 'moon' ? 0.9 : glow * 0.9 * (1 - k);
  stars.position.copy(camTarget);
  if (lampPools) {
    lampPools.m.material.opacity = glow * 0.55;
    poolCheckT -= dt;
    if (poolCheckT <= 0) { poolCheckT = 0.5; lampPools.ids.forEach((i, n) => { if (!prAlive[i]) lampPools.m.setMatrixAt(n, ZERO_M); }); lampPools.m.instanceMatrix.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------------------
//  Celebrations
// ---------------------------------------------------------------------------
// blinking light strings
let blinkT = 0, blinkPhase = 0;
function updateLights(dt) {
  if (!LIGHTS.mesh) return;
  blinkT -= dt; if (blinkT > 0) return;
  blinkT = FEST === 'halloween' ? 0.55 : 0.32; blinkPhase++;
  const g = blinkPhase % 4, on = (blinkPhase >> 2) % 2 === 0;
  for (let n = g; n < LIGHTS.ids.length; n += 4) {
    const a = LIGHTS.ids[n]; if (!attAlive[a]) continue;
    LIGHTS.mesh.setColorAt(attLocal[a], tmpC.setHex(ATT.col[a]).multiplyScalar(on ? 1 : 0.12));
  }
  LIGHTS.mesh.instanceColor.needsUpdate = true;
}

// snowfall (Christmas on Earth)
const SNOW_N = FEST === 'christmas' && LOC === 'earth' ? QUALITY.snow : 0;
const snow = SNOW_N ? (() => {
  const pos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) { pos[i * 3] = rr(-90, 90); pos[i * 3 + 1] = rr(0, 90); pos[i * 3 + 2] = rr(-90, 90); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false }));
  p.frustumCulled = false; scene.add(p); return p;
})() : null;
function updateSnow(dt) {
  if (!snow) return;
  const pos = snow.geometry.attributes.position.array, R = viewSize * 2.2;
  for (let i = 0; i < SNOW_N; i++) {
    const o = i * 3;
    let x = pos[o], y = pos[o + 1], z = pos[o + 2];
    y -= (3 + (i % 5) * 0.4) * dt; x += Math.sin(time * 0.7 + i) * 0.8 * dt + 1.2 * dt; z += Math.cos(time * 0.5 + i * 1.7) * 0.8 * dt;
    if (y < groundAt(x, z) || Math.abs(x - camTarget.x) > R || Math.abs(z - camTarget.z) > R) { x = camTarget.x + rr(-R, R); z = camTarget.z + rr(-R, R); y = groundAt(x, z) + rr(10, 90); }
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
  }
  snow.geometry.attributes.position.needsUpdate = true;
}

// fireworks (New Year's Eve; a few on other holidays after dark)
const rockets = [];
const FW_COLS = [[0xff4d4d, 0x8a0000], [0x4dff88, 0x006b2a], [0x5aa9ff, 0x0b2f6e], [0xffe14d, 0x8a5a00], [0xff66e0, 0x6e0b5a], [0xffffff, 0x8888aa]];
let fwT = 3;
function launchFirework(x, z) {
  const y0 = groundAt(x, z) + 0.5;
  rockets.push({ x, y: y0, z, vx: rr(-1.5, 1.5), vy: rr(24, 32), vz: rr(-1.5, 1.5), t: 0, fuse: rr(1.6, 2.3), col: pickOne(FW_COLS), kind: (rand() * 3) | 0 });
}
function burstFirework(r) {
  const [c0, c1] = r.col, n = QUALITY.fw;
  for (let i = 0; i < n; i++) {
    tmpV.set(rand() - .5, rand() - .5, rand() - .5).normalize();
    const sp = r.kind === 1 ? 14 : rr(9, 15);
    spawnFx(firePool, r.x, r.y, r.z, tmpV.x * sp + r.vx, tmpV.y * sp + r.vy * 0.2, tmpV.z * sp + r.vz, rr(1.2, 2.0), 0.42, 0.08, c0, c1, 1.4, -G * 0.22);
  }
  if (r.kind === 2) for (let i = 0; i < 24; i++) spawnFx(firePool, r.x, r.y, r.z, rr(-4, 4), rr(-4, 4), rr(-4, 4), rr(0.4, 0.9), 0.3, 0.05, 0xffffff, 0xffe9a0, 2, 0);
  flash(r.x, r.y, r.z, 1.4, c0);
  boom(0.25); if (rand() < 0.5) after(0.3, () => { tick(0.06, 2400); tick(0.05, 1900); });
}
function updateFireworks(dt) {
  const want = FEST === 'newyear' ? (dayNight.night > 0.3 ? 0.55 : 2.6) : (FEST !== 'none' && dayNight.night > 0.6 ? 6 : 0);
  if (want) {
    fwT -= dt;
    if (fwT <= 0) {
      fwT = rr(want * 0.5, want * 1.5);
      const b = pickOne(buildings);
      if (b && b.alive > 0 && b.kind !== 'bridge') launchFirework(b.cx + rr(-1, 1), b.cz + rr(-1, 1));
      else launchFirework(rr(-40, 40), rr(-40, 40));
    }
  }
  for (let k = rockets.length - 1; k >= 0; k--) {
    const r = rockets[k];
    r.t += dt; r.vy -= G * 0.3 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
    spawnFx(firePool, r.x, r.y, r.z, rr(-.4, .4), -2, rr(-.4, .4), 0.35, 0.22, 0.05, 0xffe9b0, 0xff7a00, 2, 0);
    if (r.t > r.fuse || r.vy < 2) { burstFirework(r); rockets.splice(k, 1); }
  }
}

// Halloween bats circling the tall buildings after dark
const BAT_N = FEST === 'halloween' ? 46 : 0;
const bats = BAT_N ? (() => {
  const geo = mergeGeometries([new THREE.BoxGeometry(0.18, 0.14, 0.3), new THREE.BoxGeometry(0.75, 0.03, 0.28).translate(-0.45, 0, 0), new THREE.BoxGeometry(0.75, 0.03, 0.28).translate(0.45, 0, 0)]);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x111014 }), BAT_N);
  m.frustumCulled = false; scene.add(m);
  const tall = buildings.filter(b => b.kind !== 'bridge').sort((a, b) => b.top - a.top).slice(0, 6);
  const list = [];
  for (let i = 0; i < BAT_N; i++) { const b = tall[i % Math.max(1, tall.length)] || { cx: 0, cz: 0, top: 20 }; list.push({ cx: b.cx, cz: b.cz, y: (b.top || 20) + rr(2, 10), r: rr(4, 12), a: rand() * 6.28, sp: rr(0.8, 1.6) * (rand() < 0.5 ? 1 : -1), alive: true, vy: 0 }); }
  return { m, list };
})() : null;
function updateBats(dt) {
  if (!bats) return;
  const vis = dayNight.night > 0.4;
  bats.m.visible = vis;
  if (!vis) return;
  bats.list.forEach((b, i) => {
    b.a += b.sp * dt;
    const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r, y = b.y + Math.sin(time * 2 + i) * 1.5;
    dummy.position.set(x, y, z); dummy.rotation.set(0, -b.a + (b.sp > 0 ? 0 : Math.PI), 0);
    dummy.scale.set(0.4 + Math.abs(Math.sin(time * 18 + i)) * 0.9, 1, 1); dummy.updateMatrix();
    bats.m.setMatrixAt(i, dummy.matrix);
  });
  bats.m.instanceMatrix.needsUpdate = true;
}

// Santa's sleigh: circles over town dropping presents — and can be shot down
let santa = null, santaRespawn = 0;
function makeSleigh() {
  const g = new THREE.Group(), red = lam(0xc1121f), gold = lam(0xd4af37), brown = lam(0x7a4b2a), white = lam(0xf4f4f4), dark = lam(0x2b1d14);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 2.6), red); body.position.y = 0.7; g.add(body);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.4), red); back.position.set(0, 1.4, -1.1); g.add(back);
  for (const x of [-0.7, 0.7]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.2), gold); r.position.set(x, 0.12, 0.2); g.add(r); }
  const santaB = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.0, 8), red); santaB.position.set(0, 1.55, -0.3); g.add(santaB);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), lam(0xf1c7a5)); head.position.set(0, 2.25, -0.3); g.add(head);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), white); beard.position.set(0, 2.08, -0.08); g.add(beard);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 8), red); hat.position.set(0, 2.68, -0.3); g.add(hat);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), brown); sack.position.set(0, 1.45, -0.9); g.add(sack);
  for (let k = 0; k < 4; k++) {
    const d = new THREE.Group(); d.position.set(k % 2 ? 0.55 : -0.55, 0.9, 3 + (k >> 1) * 2);
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 1.2), brown); d.add(bd);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.45), brown); hd.position.set(0, 0.5, 0.7); d.add(hd);
    for (const x of [-0.12, 0.12]) { const an = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), dark); an.position.set(x, 0.85, 0.6); d.add(an); }
    if (k === 3) { const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false })); nose.position.set(0, 0.5, 0.95); d.add(nose); }
    for (const [x, z] of [[-0.15, 0.4], [0.15, 0.4], [-0.15, -0.4], [0.15, -0.4]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.08), dark); l.position.set(x, -0.45, z); d.add(l); }
    g.add(d);
  }
  g.scale.setScalar(1.5);
  return shadowAll(g);
}
function spawnSanta() {
  const g = makeSleigh(); scene.add(g);
  santa = { g, a: rand() * 6.28, R: 62, alt: Math.max(TOPY + 10, 42), hp: 30, giftT: 3, pos: new THREE.Vector3() };
  santa.air = registerAircraft({ pos: santa.pos, rad: 4, hit: p => { santa.hp -= p; if (santa.hp <= 0) downSanta(); } });
}
function downSanta() {
  if (!santa) return;
  const s = santa; santa = null; unregisterAircraft(s.air);
  tmpV.set(-Math.sin(s.a), 0, Math.cos(s.a)).multiplyScalar(14);
  addFaller(s.g, s.pos.clone(), new THREE.Vector3(tmpV.x, -2, tmpV.z), 3.5, 2.6, (x, y, z) => {
    for (let i = 0; i < 30; i++) spawnDebris(x, y + 1, z, rr(-8, 8), rr(4, 12), rr(-8, 8), pickOne([0xd62828, 0x2a9d8f, 0xffd23f, 0x3a86ff, 0xf4f4f4]), rr(0.5, 0.9));
    toast('🎅 SANTA WENT DOWN! Presents everywhere!', 'santa', 1);
  });
  santaRespawn = 40;
}
function updateSanta(dt) {
  if (FEST !== 'christmas') return;
  if (!santa) { santaRespawn -= dt; if (santaRespawn <= 0 && !santa) { spawnSanta(); if (time > 5) toast('🎅 Ho ho ho! Santa is back', 'santa2', 5); } return; }
  const s = santa;
  s.a += 17 / s.R * dt;
  s.pos.set(Math.cos(s.a) * s.R, s.alt + Math.sin(time * 1.3) * 1.5, Math.sin(s.a) * s.R);
  s.g.position.copy(s.pos); s.g.rotation.set(0, -s.a, Math.sin(time * 2) * 0.05);
  s.giftT -= dt;
  if (s.giftT <= 0) { s.giftT = rr(2.5, 5); spawnDebris(s.pos.x, s.pos.y - 1, s.pos.z, -Math.sin(s.a) * 8, -2, Math.cos(s.a) * 8, pickOne([0xd62828, 0x2a9d8f, 0xffd23f, 0x3a86ff, 0xff7ab6]), 0.7); }
  if (rand() < dt * 20) spawnFx(firePool, s.pos.x, s.pos.y + 1, s.pos.z, rr(-1, 1), rr(-1, 0), rr(-1, 1), 1.2, 0.2, 0.02, 0xfff6c8, 0xffd23f, 1, -1);
}
if (FEST === 'christmas') santaRespawn = 6;

function updateAmbience(dt) {
  updateDayNight(dt);
  updateLights(dt);
  updateSnow(dt);
  updateFireworks(dt);
  updateBats(dt);
  updateSanta(dt);
}

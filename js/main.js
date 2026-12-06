// CityBoy — main loop, start-up and test hooks.
'use strict';

spawnInitialPeople();
initWW2();
initTraffic();
initBoats();
selectTool('missile');
camTarget.y = Math.max(0, terrainH(0, 0));

const clock = new THREE.Clock();
let groundUpT = 0, groundGeoT = 0, balRecountT = 5;
const prof = { sim: 0, render: 0 }; let frameStart = 0;
const perf = { acc: 0, n: 0, fps: 60, el: null };
if (/[?&]fps\b/.test(location.search)) { perf.el = document.createElement('div'); perf.el.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:50;font:12px monospace;color:#fff;background:rgba(0,0,0,.5);padding:2px 6px;border-radius:4px;pointer-events:none'; document.body.appendChild(perf.el); }
function setPixelRatio(pr) { pixelRatio = pr; renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); }
function adaptQuality(raw) {
  if (raw > 0.5 || document.hidden) return;
  perf.acc += raw; perf.n++;
  if (perf.acc < 2) return;
  perf.fps = perf.n / perf.acc; perf.acc = 0; perf.n = 0;
  if (perf.el) perf.el.textContent = `${perf.fps.toFixed(0)} fps · ${QUALITY.name} · ${pixelRatio.toFixed(2)}x${sun.castShadow ? ' · shadows' : ''}`;
  if (QUALITY.pick !== 'auto' || menuOpen) return;
  if (perf.fps < 26) {
    if (pixelRatio > QUALITY.prMin + 0.01) setPixelRatio(Math.max(QUALITY.prMin, pixelRatio - 0.15));
    else if (sun.castShadow) { sun.castShadow = false; renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }
  } else if (perf.fps > 52 && pixelRatio < PR_CAP - 0.01) setPixelRatio(Math.min(PR_CAP, pixelRatio + 0.1));
}
function frame() {
  requestAnimationFrame(frame);
  frameStart = performance.now();
  const raw = clock.getDelta();
  adaptQuality(raw);
  const rdt = Math.min(raw, 0.05);
  // camera input (works while paused)
  if (!piloting && !menuOpen) {
    const ps = viewSize * 1.2 * rdt;
    const rx = Math.sin(camAngle), rz = -Math.cos(camAngle), fx = -Math.cos(camAngle), fz = -Math.sin(camAngle);
    if (keys['w'] || keys['arrowup']) { camTarget.x += fx * ps; camTarget.z += fz * ps; }
    if (keys['s'] || keys['arrowdown']) { camTarget.x -= fx * ps; camTarget.z -= fz * ps; }
    if (keys['d'] || keys['arrowright']) { camTarget.x += rx * ps; camTarget.z += rz * ps; }
    if (keys['a'] || keys['arrowleft']) { camTarget.x -= rx * ps; camTarget.z -= rz * ps; }
  }
  camTarget.x = clamp(camTarget.x, -HALF - 20, HALF + 20); camTarget.z = clamp(camTarget.z, -HALF - 20, HALF + 20);
  // aim at the ground, or mostly at the helicopter while flying it so it stays near the middle of the screen
  const groundY = Math.max(0, terrainH(camTarget.x, camTarget.z));
  const camY = piloting && heli && heli.alive ? groundY + (heli.pos.y - groundY) * 0.8 : groundY;
  camTarget.y += (camY - camTarget.y) * Math.min(1, rdt * 2);
  camAngle += (camAngleTarget - camAngle) * Math.min(1, rdt * 8);
  const dt = paused || menuOpen ? 0 : rdt * (slow ? 0.3 : 1);
  simulate(dt, rdt);
  afterSim(rdt);
}
function simulate(dt, rdt) {
  if (dt <= 0) return;
  time += dt;
  boomBudget = Math.max(0, boomBudget - rdt * 10); tickBudget = Math.max(0, tickBudget - rdt * 40);
  updateHold(dt);
  if (mouseDown && tool === 'missile') { holdT -= dt; if (holdT <= 0) { holdT = 0.22; launchMissile(mouseW.x + rr(-2, 2), mouseW.y, mouseW.z + rr(-2, 2)); } }
  if (mouseDown && tool === 'worm' && worms.length) steerWorms(mouseW.x, mouseW.z);
  updateTimers(dt);
  updateBombers(dt);
  updatePlanes(dt);
  updateTanks(dt);
  updateHeli(dt);
  updateProjectiles(dt);
  updateQuake(dt);
  updateTornados(dt);
  updateTsunami(dt);
  updateFlood(dt);
  updateLightning(dt);
  updateMeteors(dt);
  updateNukes(dt);
  updateWorms(dt);
  updateAir(dt);
  updateExtras(dt);
  updateFleet(dt);
  updateWW2(dt);
  updateNavyTools(dt);
  updateFires(dt);
  if (dirtyB.size) { const list = [...dirtyB]; dirtyB.clear(); for (const b of list) checkSupport(b); }
  updateThreat(dt);
  updateEvac(dt);
  updateDebris(dt);
  updatePeople(dt);
  updateCars(dt);
  updateBoats(dt);
  updatePool(firePool, dt, true);
  updatePool(smokePool, dt, false);
  updateRings(dt);
  updateBolts(dt);
  updateStorm(dt);
  updateAmbience(dt);
  updateWaterMesh(dt);
  for (const f of flashLights) { f.t += dt; f.l.intensity = f.peak * Math.max(0, 1 - f.t * 4); }
  shake.amt *= Math.exp(-dt * 3.5);
  balRecountT -= dt; if (balRecountT <= 0) { balRecountT = 5; recountBalconies(); }
}
function afterSim(rdt) {
  for (let m = 0; m < 4; m++) {
    if (cellsDirty[m]) { cellMeshes[m].instanceMatrix.needsUpdate = true; cellsDirty[m] = false; }
    if (cellColDirty[m]) { cellMeshes[m].instanceColor.needsUpdate = true; cellColDirty[m] = false; }
  }
  if (attDirty.size) { for (const m of attDirty) m.instanceMatrix.needsUpdate = true; attDirty.clear(); }
  if (propsDirty) { for (const [a, b] of PROP_MESH) { a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true; } propsDirty = false; }
  groundUpT -= rdt;
  if (groundDirty && groundUpT <= 0) { groundTex.needsUpdate = true; groundDirty = false; groundUpT = QUALITY.groundUp; }
  groundGeoT -= rdt;
  if (groundGeoDirty && groundGeoT <= 0) { refreshGroundGeo(); groundGeoDirty = false; groundGeoT = 0.25; for (let i = 0; i < NPROP; i++) if (prAlive[i]) { const y = terrainH(prX[i], prZ[i]); if (Math.abs(y - prY[i]) > 0.05) { prY[i] = y; const [a, b] = PROP_MESH[prK[i]]; a.getMatrixAt(prL[i], dummy.matrix); dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale); dummy.position.y = y - 0.05; dummy.updateMatrix(); a.setMatrixAt(prL[i], dummy.matrix); b.setMatrixAt(prL[i], dummy.matrix); propsDirty = true; } } }
  if (hintHideT > 0) { hintHideT -= rdt; if (hintHideT <= 0) hintEl.classList.add('gone'); }
  // cursor
  const T = TOOLS.find(t => t.id === tool);
  cursor.position.set(mouseW.x, mouseW.y + 0.08, mouseW.z);
  cursor.scale.setScalar(Math.max(1.2, T.r));
  cursor.visible = tool !== 'tsunami' && tool !== 'flood' && !(IS_TOUCH && !gesture);
  arrow.visible = tool === 'tsunami';
  if (arrow.visible) {
    const [dx, dz] = tsunamiDir(mouseW.x, mouseW.z);
    const sx = -dx * (HALF - 6), sz = -dz * (HALF - 6);
    const ax = dx ? sx : clamp(mouseW.x, -HALF + 8, HALF - 8), az = dz ? sz : clamp(mouseW.z, -HALF + 8, HALF - 8);
    arrow.position.set(ax, Math.max(WL, terrainH(ax, az)) + 1, az);
    arrow.quaternion.setFromUnitVectors(UP, tmpV.set(dx, 0, dz));
  }
  sun.position.copy(camTarget).addScaledVector(sunDir, 180); sun.target.position.copy(camTarget);
  placeCam();
  hudT -= rdt; if (hudT <= 0) { hudT = 0.25; updateHud(); }
  const r0 = performance.now();
  renderer.render(scene, camera);
  const now = performance.now();
  prof.sim = prof.sim * 0.9 + (r0 - frameStart) * 0.1; prof.render = prof.render * 0.9 + (now - r0) * 0.1;
}
let hudT = 0;
updateHud();
$('loading').classList.remove('on');
openMenu();
frame();

// test hooks (used for automated checks)
window.__prof = prof;
window.__city = { buildings, stats, NC, tanks, worms, tornados, bombers, cars, boats, DOMES, EDGES, get heli() { return heli; }, tsu, flood, fires, nukes };
window.__step = (n = 60) => { const t0 = performance.now(); for (let i = 0; i < n; i++) simulate(1 / 60, 1 / 60); afterSim(1 / 60); return (performance.now() - t0) / n; };
window.__use = (id, x, z, shift) => { const prev = tool; tool = id; const y = groundAt(x, z); useTool(x, y, z, shift); tool = prev; };
window.__pick = (cx, cy) => pickAt(cx, cy).toArray();
window.__closeMenu = () => closeMenu();

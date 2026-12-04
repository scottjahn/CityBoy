// CityBoy — the Apache: a gunship the player flies. WASD / joystick to fly, R/F to climb & descend,
// click / tap to fire Hellfire missiles at the target, hold Space / GUN for the 30 mm cannon.
'use strict';

let heli = null, piloting = false;
const heliIn = { fwd: 0, strafe: 0, lift: 0, gun: false, aim: new THREE.Vector3(), aimSet: false };
const HF_MAX = 8;
function makeApache() {
  const g = new THREE.Group(), body = lam(0x3f4a2a), dk = lam(0x1c1f17), glass = new THREE.MeshPhongMaterial({ color: 0x1a2a3a, shininess: 120, specular: 0x88aacc });
  const fus = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 4.0), body); fus.position.set(0, 0, 0.3); g.add(fus);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.8, 1.2), body); nose.position.set(0, -0.15, 2.8); g.add(nose);
  const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), dk); sensor.position.set(0, -0.35, 3.45); g.add(sensor);
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 1.0), glass); c1.position.set(0, 0.55, 2.0); g.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 1.0), glass); c2.position.set(0, 0.68, 1.0); g.add(c2);
  const eng = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.4), body); eng.position.set(0, 0.55, -0.1); g.add(eng);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 4.4), body); boom.position.set(0, 0.25, -3.6); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.9), body); fin.position.set(0, 0.95, -5.6); fin.rotation.x = -0.25; g.add(fin);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.6), body); stab.position.set(0, 0.2, -5.4); g.add(stab);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.8), body); wing.position.set(0, -0.05, 0.2); g.add(wing);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6).rotateX(Math.PI / 2), lam(0xd9d4c0)); m.position.set(sx * (1.15 + (k % 2) * 0.22), -0.3 - (k >> 1) * 0.2, 0.35); g.add(m); }
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 8).rotateX(Math.PI / 2), dk); pod.position.set(sx * 0.75, -0.32, 0.3); g.add(pod);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 8).rotateZ(Math.PI / 2), dk); wheel.position.set(sx * 0.7, -0.85, 1.6); g.add(wheel);
  }
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 6).rotateX(Math.PI / 2), dk); gun.position.set(0, -0.72, 2.6); g.add(gun);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 8), dk); hub.position.set(0, 1.15, 0); g.add(hub);
  const rotor = new THREE.Group(); rotor.position.set(0, 1.42, 0); g.add(rotor);
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.05, 0.36), dk); b.rotation.y = k * Math.PI / 4 + (k > 1 ? Math.PI / 4 : 0); rotor.add(b); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.7, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.12, depthWrite: false })); rotor.add(disc);
  const trotor = new THREE.Group(); trotor.position.set(0.3, 1.15, -5.7); g.add(trotor);
  for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.4, 0.16), dk); b.rotation.x = k * Math.PI / 2; trotor.add(b); }
  g.rotation.order = 'YXZ';
  g.scale.setScalar(1.25);
  shadowAll(g);
  return { g, rotor, trotor };
}
function spawnHeli(x, z) {
  if (heli && heli.alive && !heli.leaving) { piloting = true; updatePilotUi(); return; }
  if (heli) scene.remove(heli.g);
  const m = makeApache(); scene.add(m.g);
  const y = Math.max(groundAt(x, z) + 16, Math.min(TOPY * 0.6, groundAt(x, z) + 36));
  heli = { ...m, pos: new THREE.Vector3(x, y + 30, z), vel: new THREE.Vector3(0, -12, 0), yaw: camAngle + Math.PI, pitch: 0, roll: 0,
    hp: 100, ammo: HF_MAX, reload: 0, hfT: 0, side: 1, gunT: 0, alive: true, leaving: false, crashT: 0 };
  piloting = true;
  heliIn.aimSet = false;
  toast('🚁 APACHE ON STATION — you have the controls', 'apache', 1);
  updatePilotUi();
}
function leaveHeli() {
  piloting = false;
  if (heli && heli.alive) { heli.leaving = true; toast('🚁 Apache returning to base', 'apache-out', 1); }
  updatePilotUi();
}
function heliForward(out) { return out.set(Math.sin(heli.yaw), 0, Math.cos(heli.yaw)); }
function fireHellfire(tx, ty, tz) {
  if (!heli || !heli.alive || heli.leaving) return;
  if (heli.ammo <= 0 || heli.hfT > 0) { if (heli.ammo <= 0) toast('Reloading Hellfires…', 'reload', 1.5); return; }
  heli.ammo--; heli.hfT = 0.3; heli.side = -heli.side;
  if (heli.ammo === 0) heli.reload = 4.5;
  tmpV.set(heli.side * 1.4, -0.5, 0.6).applyEuler(heli.g.rotation).multiplyScalar(1.25).add(heli.pos);
  heliForward(tmpV2);
  const m = missileMesh(0.55, PMATS.olive, PMATS.dark);
  addProjectile('hellfire', m, tmpV.x, tmpV.y, tmpV.z, tmpV2.x * 30 + heli.vel.x, -4 + heli.vel.y, tmpV2.z * 30 + heli.vel.z, 0, 'heli', { tx, ty, tz });
  smoke(tmpV.x, tmpV.y, tmpV.z, -tmpV2.x * 3, 0, -tmpV2.z * 3, 1.2, 0.5, 1.4, 0xd0d0d0, 0xf0f0f0, 0.3);
  tick(0.25, 400);
  updatePilotUi();
}
function updateHeli(dt) {
  if (!heli) { if (rotorGain) rotorGain.gain.value = 0; return; }
  const h = heli;
  h.rotor.rotation.y += dt * 38; h.trotor.rotation.x += dt * 60;
  if (rotorGain) rotorGain.gain.value = soundOn && h.alive ? 0.45 : 0;
  if (!h.alive) { // going down
    h.crashT += dt; h.vel.y -= G * dt; h.pos.addScaledVector(h.vel, dt); h.yaw += dt * 6; h.roll += dt * 1.5;
    if (rand() < dt * 30) fire(h.pos.x, h.pos.y + 1, h.pos.z, 0, 2, 0, 0.5, 0.8, 1.4);
    if (rand() < dt * 20) smoke(h.pos.x, h.pos.y + 1, h.pos.z, 0, 1, 0, 3, 1, 2.6, 0x1e1e1e, 0x666666);
    if (h.pos.y < groundAt(h.pos.x, h.pos.z) + 0.5 || cellAt(h.pos.x, h.pos.y, h.pos.z) >= 0 || h.crashT > 8) {
      explode(h.pos.x, h.pos.y, h.pos.z, 4.5, 18, { fire: true, src: 'heli' });
      for (let i = 0; i < 18; i++) spawnDebris(h.pos.x, h.pos.y + 1, h.pos.z, rr(-9, 9), rr(5, 14), rr(-9, 9), i % 2 ? 0x3f4a2a : 0x1c1f17, rr(0.4, 1.1));
      scene.remove(h.g); heli = null; return;
    }
    h.g.position.copy(h.pos); h.g.rotation.set(h.pitch, h.yaw, h.roll);
    return;
  }
  if (h.leaving) {
    h.vel.lerp(tmpV.set(Math.sin(h.yaw) * 30, 14, Math.cos(h.yaw) * 30), Math.min(1, dt * 1.5));
    h.pos.addScaledVector(h.vel, dt);
    if (h.pos.y > TOPY + 120 || Math.abs(h.pos.x) > 260 || Math.abs(h.pos.z) > 260) { scene.remove(h.g); heli = null; return; }
    h.g.position.copy(h.pos); h.g.rotation.set(0.25, h.yaw, 0);
    return;
  }
  // controls (camera-relative)
  let fwd = heliIn.fwd, str = heliIn.strafe, lift = heliIn.lift;
  if (piloting) {
    if (keys['w'] || keys['arrowup']) fwd = 1; if (keys['s'] || keys['arrowdown']) fwd = -1;
    if (keys['d'] || keys['arrowright']) str = 1; if (keys['a'] || keys['arrowleft']) str = -1;
    if (keys['r']) lift = 1; if (keys['f']) lift = -1;
  }
  const fx = -Math.cos(camAngle), fz = -Math.sin(camAngle), rx = Math.sin(camAngle), rz = -Math.cos(camAngle);
  const SPD = 24;
  tmpV.set((fx * fwd + rx * str) * SPD, lift * 11, (fz * fwd + rz * str) * SPD);
  h.vel.lerp(tmpV, Math.min(1, dt * 2.2));
  const old = tmpV2.copy(h.pos);
  h.pos.addScaledVector(h.vel, dt);
  const gmin = groundAt(h.pos.x, h.pos.z) + 3;
  if (h.pos.y < gmin) { h.pos.y = gmin; if (h.vel.y < 0) h.vel.y = 0; }
  h.pos.y = Math.min(h.pos.y, Math.max(TOPY + 30, 60));
  h.pos.x = clamp(h.pos.x, -HALF - 40, HALF + 40); h.pos.z = clamp(h.pos.z, -HALF - 40, HALF + 40);
  // collisions with buildings: body and rotor tips
  heliForward(tmpV3);
  const pts = [[0, 0, 0], [0, 1.6, 0], [tmpV3.x * 3, 0, tmpV3.z * 3], [-tmpV3.x * 6, 0.4, -tmpV3.z * 6], [tmpV3.z * 4.5, 1.7, -tmpV3.x * 4.5], [-tmpV3.z * 4.5, 1.7, tmpV3.x * 4.5]];
  for (const [ox, oy, oz] of pts) {
    const c = cellAt(h.pos.x + ox, h.pos.y + oy, h.pos.z + oz);
    if (c < 0) continue;
    const sp = h.vel.length();
    if (sp > 5) { h.hp -= sp * 1.6; breakCell(c, h.vel.x * 0.3, 2, h.vel.z * 0.3); boom(0.6); shake.amt = Math.min(3, shake.amt + 0.6); }
    h.pos.copy(old); h.vel.multiplyScalar(-0.35);
    break;
  }
  for (const d of DOMES) if (d.intact && domeRoom(d, h.pos.x, h.pos.y, h.pos.z) < 1.02 && domeRoom(d, old.x, old.y, old.z) >= 1.02) { hitDomes(h.pos.x, h.pos.y, h.pos.z, 2, 8); h.pos.copy(old); h.vel.multiplyScalar(-0.4); }
  // face the target
  let ax, az;
  if (piloting && heliIn.aimSet) { ax = heliIn.aim.x - h.pos.x; az = heliIn.aim.z - h.pos.z; }
  else { ax = h.vel.x; az = h.vel.z; }
  if (Math.hypot(ax, az) > 1) h.yaw += angDiff(Math.atan2(ax, az), h.yaw) * Math.min(1, dt * 3);
  heliForward(tmpV3);
  const along = h.vel.x * tmpV3.x + h.vel.z * tmpV3.z, side = h.vel.x * tmpV3.z - h.vel.z * tmpV3.x;
  h.pitch += (along * 0.012 - h.pitch) * Math.min(1, dt * 4);
  h.roll += (side * 0.015 - h.roll) * Math.min(1, dt * 4);
  h.g.position.copy(h.pos); h.g.rotation.set(h.pitch, h.yaw, h.roll);
  // rotor wash
  const gh = groundAt(h.pos.x, h.pos.z);
  if (h.pos.y - gh < 14 && rand() < dt * 18) { const a = rand() * 6.28; smoke(h.pos.x + Math.cos(a) * 2, gh + 0.3, h.pos.z + Math.sin(a) * 2, Math.cos(a) * 9, 0.5, Math.sin(a) * 9, 1, 0.6, 1.8, DUST[0], DUST[1], 0.3); }
  // weapons
  h.hfT -= dt;
  if (h.reload > 0) { h.reload -= dt; if (h.reload <= 0) { h.ammo = HF_MAX; updatePilotUi(); } }
  h.gunT -= dt;
  if ((heliIn.gun || (piloting && keys[' '])) && h.gunT <= 0) {
    h.gunT = 0.085;
    tmpV.set(0, -0.9, 3.2).applyEuler(h.g.rotation).multiplyScalar(1.25).add(h.pos);
    let tx, ty, tz;
    if (heliIn.aimSet) { tx = heliIn.aim.x; ty = heliIn.aim.y; tz = heliIn.aim.z; }
    else { tx = h.pos.x + tmpV3.x * 25; tz = h.pos.z + tmpV3.z * 25; ty = groundAt(tx, tz); }
    tmpV2.set(tx - tmpV.x + rr(-0.8, 0.8), ty - tmpV.y + rr(-0.5, 0.5), tz - tmpV.z + rr(-0.8, 0.8)).normalize().multiplyScalar(120);
    addProjectile('round', new THREE.Mesh(roundGeo, PMATS.tracer), tmpV.x, tmpV.y, tmpV.z, tmpV2.x, tmpV2.y, tmpV2.z, 0, 'heli');
    spawnFx(firePool, tmpV.x, tmpV.y, tmpV.z, tmpV2.x * 0.02, tmpV2.y * 0.02, tmpV2.z * 0.02, 0.06, 0.5, 0.2, 0xffffcc, 0xffaa33, 0, 0);
    tick(0.18, 900);
  }
  if (h.hp <= 0) { h.alive = false; piloting = false; toast('🚁 APACHE DOWN!', 'heli-down', 1); updatePilotUi(); }
  if (piloting) { // camera follows
    camTarget.x += (h.pos.x - camTarget.x) * Math.min(1, dt * 3);
    camTarget.z += (h.pos.z - camTarget.z) * Math.min(1, dt * 3);
  }
  if (pilotHp) pilotHp.style.width = Math.max(0, h.hp) + '%';
}

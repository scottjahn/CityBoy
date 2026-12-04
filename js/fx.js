// CityBoy — effects: particle pools, shock rings, scorch marks, explosion visuals, lightning bolts, synthesised audio.
'use strict';

function makePool(n, material) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), material, n);
  mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, ZERO_M); mesh.setColorAt(i, tmpC.setHex(0xffffff)); }
  scene.add(mesh);
  return { mesh, n, cur: 0,
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n),
    vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n),
    age: new Float32Array(n), life: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n),
    c0: new Float32Array(n * 3), c1: new Float32Array(n * 3), drag: new Float32Array(n), buoy: new Float32Array(n), on: new Uint8Array(n) };
}
const firePool = makePool(IS_TOUCH ? 2200 : 3200, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
const smokePool = makePool(IS_TOUCH ? 3200 : 5000, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
function spawnFx(p, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, drag = 1.5, buoy = 0) {
  const i = p.cur; p.cur = (p.cur + 1) % p.n;
  p.x[i] = x; p.y[i] = y; p.z[i] = z; p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz;
  p.age[i] = 0; p.life[i] = life; p.s0[i] = s0; p.s1[i] = s1; p.drag[i] = drag; p.buoy[i] = buoy; p.on[i] = 1;
  tmpC.setHex(c0); p.c0[i * 3] = tmpC.r; p.c0[i * 3 + 1] = tmpC.g; p.c0[i * 3 + 2] = tmpC.b;
  tmpC.setHex(c1); p.c1[i * 3] = tmpC.r; p.c1[i * 3 + 1] = tmpC.g; p.c1[i * 3 + 2] = tmpC.b;
}
const SMOKE_BUOY = 2.2 * Math.max(0.5, PLANET.g);
const fire = (x, y, z, vx, vy, vz, life, s0, s1) => spawnFx(firePool, x, y, z, vx, vy, vz, life, s0, s1, 0xfff1b0, 0xb3200a, 2.2, 3);
const smoke = (x, y, z, vx, vy, vz, life, s0, s1, c0 = 0x3a3a3a, c1 = 0x9a9a9a, buoy = SMOKE_BUOY) => spawnFx(smokePool, x, y, z, vx, vy, vz, life, s0, s1, c0, c1, 1.6, buoy);
const dirt = (x, y, z, vx, vy, vz, life, s, c = 0x6e5236) => spawnFx(smokePool, x, y, z, vx, vy, vz, life, s, s * 0.6, c, 0x8a7356, 0.6, -G * 0.8);
const splash = (x, y, z, n, s = 1) => { for (let i = 0; i < n; i++) spawnFx(smokePool, x + rr(-s, s), y, z + rr(-s, s), rr(-3, 3) * s, rr(5, 12) * s, rr(-3, 3) * s, rr(0.8, 1.5), 0.5 * s, 1.1 * s, 0xffffff, 0xcfe8ff, 0.6, -G * 0.7); };
const DUST = LOC === 'moon' ? [0x9a9a9a, 0xc4c4c4] : LOC === 'mars' ? [0xa0603a, 0xd09a72] : [0x8f8577, 0xc8beb0];
function updatePool(p, dt, fireLike) {
  const m = p.mesh;
  for (let i = 0; i < p.n; i++) {
    if (!p.on[i]) continue;
    p.age[i] += dt;
    const t = p.age[i] / p.life[i];
    if (t >= 1) { p.on[i] = 0; m.setMatrixAt(i, ZERO_M); continue; }
    const k = Math.max(0, 1 - p.drag[i] * dt);
    p.vx[i] *= k; p.vz[i] *= k; p.vy[i] = p.vy[i] * k + p.buoy[i] * dt;
    p.x[i] += p.vx[i] * dt; p.y[i] += p.vy[i] * dt; p.z[i] += p.vz[i] * dt;
    if (p.vy[i] < 0) { const fl = terrainH(p.x[i], p.z[i]) + 0.1; if (p.y[i] < fl) { p.y[i] = fl; p.vy[i] *= -0.2; } }
    let s = p.s0[i] + (p.s1[i] - p.s0[i]) * t;
    if (fireLike) s *= 1 - t * t; else if (t > 0.75) s *= (1 - t) / 0.25;
    dummy.position.set(p.x[i], p.y[i], p.z[i]);
    dummy.rotation.set(i * 1.37, i * 0.71 + p.age[i] * 0.6, 0);
    dummy.scale.setScalar(Math.max(0.001, s)); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    tmpC.setRGB(lerp(p.c0[i * 3], p.c1[i * 3], t), lerp(p.c0[i * 3 + 1], p.c1[i * 3 + 1], t), lerp(p.c0[i * 3 + 2], p.c1[i * 3 + 2], t));
    m.setColorAt(i, tmpC);
  }
  m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
}

const rings = [];
for (let i = 0; i < 10; i++) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: 0xfff2d6, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  r.rotation.x = -Math.PI / 2; r.visible = false; scene.add(r); rings.push({ r, t: 1, max: 1, speed: 2.2 });
}
let ringIdx = 0;
function shockRing(x, y, z, size, speed = 2.2) {
  const R = rings[ringIdx++ % rings.length]; R.r.position.set(x, y + 0.15, z); R.t = 0; R.max = size; R.speed = speed; R.r.visible = true;
}
function updateRings(dt) {
  for (const R of rings) {
    if (!R.r.visible) continue;
    R.t += dt * R.speed; if (R.t >= 1) { R.r.visible = false; continue; }
    R.r.scale.setScalar(1 + R.t * R.max); R.r.material.opacity = 0.7 * (1 - R.t);
  }
}

function scorch(x, z, r, rgba = 'rgba(22,18,14,0.6)') {
  const cx = gpt(x), cz = gpt(z), R = r * PX;
  const grd = gctx.createRadialGradient(cx, cz, 0, cx, cz, R);
  grd.addColorStop(0, rgba); grd.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grd; gctx.beginPath(); gctx.arc(cx, cz, R, 0, 7); gctx.fill();
  groundDirty = true;
}

function fxExplosion(x, y, z, r) {
  const n = Math.min(46, 10 + r * 6) | 0;
  for (let i = 0; i < n; i++) {
    tmpV.set(rand() - .5, rand() * 0.8, rand() - .5).normalize();
    const sp = rr(2, 7) * r * 0.55;
    fire(x, y + 0.5, z, tmpV.x * sp, tmpV.y * sp + 2, tmpV.z * sp, rr(0.35, 0.9), r * 0.35, r * rr(0.6, 1.0));
  }
  for (let i = 0; i < n; i++) {
    tmpV.set(rand() - .5, rand() * 0.6, rand() - .5).normalize();
    const sp = rr(1, 4) * r * 0.4;
    smoke(x, y + 0.6, z, tmpV.x * sp, tmpV.y * sp + 1, tmpV.z * sp, rr(2, 4.5), r * 0.25, r * rr(0.7, 1.2), 0x2b2724, 0x8f8a84);
  }
  for (let i = 0; i < 14; i++) {
    tmpV.set(rand() - .5, rand() * 0.9 + 0.2, rand() - .5).normalize();
    const sp = rr(14, 30);
    spawnFx(firePool, x, y + 0.5, z, tmpV.x * sp, tmpV.y * sp, tmpV.z * sp, rr(0.4, 0.8), 0.25, 0.1, 0xffffcc, 0xff5500, 0.5, -G);
  }
  shockRing(x, y, z, r * 3.2);
  flash(x, y, z, 260 * r);
}

// lightning bolt visual (jagged line that flickers briefly)
const bolts = [];
const boltMat = new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 1, toneMapped: false });
function boltFx(x0, y0, z0, x1, y1, z1) {
  const pts = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const t = i / N, j = i === 0 || i === N ? 0 : 2.2 * Math.sin(t * Math.PI);
    pts.push(new THREE.Vector3(lerp(x0, x1, t) + rr(-j, j), lerp(y0, y1, t), lerp(z0, z1, t) + rr(-j, j)));
  }
  // a branch
  const k = 4 + ((rand() * 6) | 0), bp = pts[k];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(geo, boltMat.clone()); scene.add(line);
  const br = [bp.clone()]; for (let i = 1; i < 6; i++) br.push(br[i - 1].clone().add(new THREE.Vector3(rr(-2.5, 2.5), -rr(2, 4), rr(-2.5, 2.5))));
  const line2 = new THREE.Line(new THREE.BufferGeometry().setFromPoints(br), line.material); scene.add(line2);
  bolts.push({ lines: [line, line2], t: 0 });
}
function updateBolts(dt) {
  for (let k = bolts.length - 1; k >= 0; k--) {
    const b = bolts[k]; b.t += dt;
    b.lines[0].material.opacity = b.t < 0.25 ? (Math.sin(b.t * 80) > -0.3 ? 1 : 0.2) : Math.max(0, 1 - (b.t - 0.25) * 6);
    if (b.t > 0.45) { for (const l of b.lines) { scene.remove(l); l.geometry.dispose(); } bolts.splice(k, 1); }
  }
}

// ---------------------------------------------------------------------------
//  Audio (synthesised)
// ---------------------------------------------------------------------------
let actx = null, master = null, noiseBuf = null, windGain = null, rumbleGain = null, rainGain = null, rotorGain = null, soundOn = true, boomBudget = 0;
function initAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = soundOn ? 0.5 : 0; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (freq, type, q) => {
      const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = actx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return g;
    };
    windGain = loop(500, 'bandpass', 0.7);
    rumbleGain = loop(90, 'lowpass', 1);
    rainGain = loop(3000, 'highpass', 0.5);
    // rotor: low noise chopped by a 13 Hz LFO
    {
      const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      const chop = actx.createGain(); chop.gain.value = 0.5;
      const lfo = actx.createOscillator(); lfo.frequency.value = 13; lfo.type = 'square';
      const lfoAmt = actx.createGain(); lfoAmt.gain.value = 0.5; lfo.connect(lfoAmt).connect(chop.gain); lfo.start();
      rotorGain = actx.createGain(); rotorGain.gain.value = 0;
      s.connect(f).connect(chop).connect(rotorGain).connect(master); s.start();
    }
  } catch (e) { actx = null; }
}
function boom(size = 1) {
  if (!actx || !soundOn || boomBudget > 6) return; boomBudget++;
  const t = actx.currentTime, v = Math.min(0.9, 0.22 + size * 0.16);
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(900 + size * 400, t); f.frequency.exponentialRampToValueAtTime(70, t + 0.5 + size * 0.3);
  const g = actx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7 + size * 0.4);
  s.connect(f).connect(g).connect(master); s.start(t, rand() * 0.5); s.stop(t + 1.5 + size * 0.3);
  const o = actx.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.45);
  const og = actx.createGain(); og.gain.setValueAtTime(v * 0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  o.connect(og).connect(master); o.start(t); o.stop(t + 0.6);
}
function thunder(delay = 0) {
  if (!actx || !soundOn) return;
  const t = actx.currentTime + delay;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(60, t + 2.5);
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.8, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 3);
  s.connect(f).connect(g).connect(master); s.start(t, rand()); s.stop(t + 3.1);
}
let tickBudget = 0;
function tick(vol = 0.08, freq = 1800) {
  if (!actx || !soundOn || tickBudget > 12) return; tickBudget++;
  const t = actx.currentTime;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
  const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  s.connect(f).connect(g).connect(master); s.start(t, rand()); s.stop(t + 0.08);
}
function whoosh() {
  if (!actx || !soundOn) return;
  const t = actx.currentTime;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.2); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
  s.connect(f).connect(g).connect(master); s.start(t, rand()); s.stop(t + 1);
}

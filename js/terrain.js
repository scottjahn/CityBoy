// CityBoy — terrain: height function per city type & location, heightfield lookups, ground painting and meshes.
'use strict';

const RIVER_W = 5.4;
const riverX = z => 4 + Math.sin(z / 24 + 0.6) * 13 + fbm(z / 45, 11.3, 2) * 8;
const coastX = z => -36 + fbm(z / 34, 3.7, 3) * 12;
const ISLAND_HILL = { x: 30, z: -26 };
const CRATERS = [];
if (LOC === 'moon') {
  let n = 0;
  while (CRATERS.length < 46 && n++ < 500) {
    const x = rr(-330, 330), z = rr(-330, 330), r = rr(5, 36);
    if (Math.hypot(x, z) < 74 + r * 1.6) continue;
    CRATERS.push({ x, z, r });
  }
  for (let i = 0; i < 10; i++) { // a few small fresh craters near town (outside the domes)
    const a = rand() * 6.28, d = rr(62, 78);
    CRATERS.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: rr(2.5, 5) });
  }
}
function craterProfile(d, r) {
  const t = d / r, depth = r * 0.24, rim = r * 0.08;
  if (t < 1) return -depth * (1 - t * t) + rim * t * t * t * t;
  return rim * Math.exp(-(t - 1) * 3.2);
}

function terrainRaw(x, z) {
  let h;
  const r = Math.hypot(x, z);
  switch (TYPE) {
    case 'plains': {
      h = 1.6 + fbm(x / 50, z / 50, 3) * 0.7;
      h += smoothstep(66, 150, r) * (6 + fbm(x / 40 + 7, z / 40 - 3, 4) * 12);
      const ld = Math.hypot(x + 104, z - 44);
      if (ld < 26) h -= 7 * Math.pow(1 - ld / 26, 0.8);
      break;
    }
    case 'coastal': {
      const d = x - coastX(z);
      if (d >= 0) h = 1.25 + d * 0.025 + Math.pow(smoothstep(16, 150, d), 1.25) * 22 * (0.75 + 0.25 * fbm(x / 30, z / 30, 3)) + fbm(x / 20, z / 20, 2) * 0.25;
      else h = Math.max(-8, 1.25 + d * 0.42 + fbm(x / 25, z / 25, 2) * 0.6 * smoothstep(0, -8, d));
      break;
    }
    case 'river': {
      const dx = Math.abs(x - riverX(z));
      const land = 1.5 + fbm(x / 40, z / 40, 3) * 0.45 + smoothstep(48, 140, Math.abs(x)) * (8 + fbm(x / 30, z / 30, 3) * 10);
      h = dx < RIVER_W * 1.6 ? Math.min(land, -2.8 + Math.pow(dx / RIVER_W, 2) * 4.3) : land;
      break;
    }
    case 'mountain': {
      const ang = Math.atan2(z, x);
      const rr2 = r * (1 + 0.14 * Math.sin(ang * 3 + 1));
      // slopes rise steeply around the city, then level off so distant peaks never cut into the camera's view
      const s = Math.max(0, rr2 - 24);
      h = 1.4 + fbm(x / 30, z / 30, 3) * 0.7 + Math.pow(Math.min(s, 40), 1.3) * 0.21 + Math.max(0, s - 40) * 0.18;
      const ridge = 1 - Math.abs(fbm(x / 55, z / 55, 4));
      h += smoothstep(66, 150, r) * ridge * ridge * 24;
      const ld = Math.hypot(x + 26, z - 30);
      if (ld < 12) h = Math.min(h, -2.6 + Math.pow(ld / 12, 2) * 4.2);
      break;
    }
    case 'island': {
      const ang = Math.atan2(z, x);
      const R = 64 + fbm(Math.cos(ang) * 2 + 5, Math.sin(ang) * 2, 3) * 14;
      const d = R - r;
      if (d >= 0) {
        h = 1.2 + d * 0.02 + fbm(x / 30, z / 30, 2) * 0.3;
        const hd = Math.hypot(x - ISLAND_HILL.x, z - ISLAND_HILL.z);
        h += 13 * Math.exp(-(hd * hd) / (2 * 12 * 12));
      } else h = Math.max(-9, 1.2 + d * 0.42);
      break;
    }
    case 'fleet': case 'carrier': case 'sail': case 'harbor': h = navyTerrain(x, z); break;
    default: h = 1.5;
  }
  if (LOC === 'moon') {
    for (const c of CRATERS) { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) < c.r * 2.4 && Math.abs(dz) < c.r * 2.4) h += craterProfile(Math.hypot(dx, dz), c.r); }
    h += fbm(x / 9, z / 9, 2) * 0.22;
  } else if (LOC === 'mars') {
    h += fbm(x / 16, z / 16, 3) * 0.45;
    h += smoothstep(0.3, 0.45, fbm(x / 70 + 3, z / 70, 3)) * 16 * smoothstep(72, 120, r);
  }
  if (!HAS_WATER && h < LAND) h = LAND + (h - LAND) * 2.3;   // dry worlds: basins & channels become canyons
  return h;
}

// ---------------------------------------------------------------------------
//  Heightfields: detailed (vertices at cell corners) inside the map, coarse outside
// ---------------------------------------------------------------------------
const HV = MAP + 1;
const hv = new Float32Array(HV * HV);
for (let iz = 0; iz <= MAP; iz++) for (let ix = 0; ix <= MAP; ix++) hv[iz * HV + ix] = terrainRaw(ix - HALF, iz - HALF);
const hvRaw = hv.slice();
const OEXT = 340, OS = 2, ON = (OEXT * 2) / OS, OV = ON + 1;
const oh = new Float32Array(OV * OV);
for (let iz = 0; iz <= ON; iz++) for (let ix = 0; ix <= ON; ix++) oh[iz * OV + ix] = terrainRaw(ix * OS - OEXT, iz * OS - OEXT);
function outerH(x, z) {
  const fx = clamp((x + OEXT) / OS, 0, ON - 0.0001), fz = clamp((z + OEXT) / OS, 0, ON - 0.0001);
  const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, k = iz * OV + ix;
  const a = oh[k], b = oh[k + 1], c = oh[k + OV], d = oh[k + OV + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function terrainH(x, z) {
  const fx = x + HALF, fz = z + HALF;
  if (fx < 0 || fz < 0 || fx >= MAP || fz >= MAP) return outerH(x, z);
  const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, k = iz * HV + ix;
  const a = hv[k], b = hv[k + 1], c = hv[k + HV], d = hv[k + HV + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const rawAt = (x, z) => (Math.abs(x) < HALF && Math.abs(z) < HALF) ? hvRaw[Math.round(z + HALF) * HV + Math.round(x + HALF)] : outerH(x, z);

// ---------------------------------------------------------------------------
//  Ground canvas (terrain colors, roads, parks) — also receives scorch marks, cracks, furrows
// ---------------------------------------------------------------------------
const GTEX = QUALITY.gtex, PX = GTEX / MAP;
const gcan = document.createElement('canvas'); gcan.width = gcan.height = GTEX;
const gctx = gcan.getContext('2d');
const gpt = v => (v + HALF) * PX;
let groundDirty = false;

function terrainColor(h, slope, x, z, shore, out) {
  const n = fbm(x / 14, z / 14, 3), n2 = vnoise(x / 3.1, z / 3.1);
  if (LOC === 'earth') {
    if (h < WL - 0.05) {
      const k = clamp(-h / 7, 0, 1);
      out.setRGB(lerp(0.72, 0.22, k), lerp(0.66, 0.30, k), lerp(0.50, 0.30, k));
    } else if (shore && h < 2.3) {
      out.setRGB(0.86 + n2 * 0.03, 0.79 + n2 * 0.03, 0.58 + n2 * 0.03);
    } else {
      out.setRGB(0.40 + n * 0.06, 0.55 + n * 0.07, 0.27 + n * 0.04);
      if (h > 6) out.lerp(tmpC2.setRGB(0.36, 0.46, 0.26), smoothstep(6, 20, h));
      if (slope > 0.75) out.lerp(tmpC2.setRGB(0.47 + n2 * 0.04, 0.43, 0.38), smoothstep(0.75, 1.4, slope));
      if (h > 26) out.lerp(tmpC2.setRGB(0.93, 0.95, 0.98), smoothstep(26, 34, h + n * 6));
      if (FEST === 'christmas') out.lerp(tmpC2.setRGB(0.93, 0.95, 0.99), 0.78 + n2 * 0.08);
    }
  } else if (LOC === 'moon') {
    const g = 0.52 + n * 0.08 + n2 * 0.025 + clamp(slope * 0.05, 0, 0.08);
    out.setRGB(g, g, g * 1.02);
    if (h < 0.2) out.multiplyScalar(0.86);
  } else {
    out.setRGB(0.70 + n * 0.07, 0.39 + n * 0.05, 0.22 + n * 0.03);
    if (slope > 0.7) out.lerp(tmpC2.setRGB(0.46, 0.26, 0.17), smoothstep(0.7, 1.3, slope));
    if (h < 0.2) out.lerp(tmpC2.setRGB(0.80, 0.52, 0.32), 0.5);
  }
  return out;
}
const slopeAt = (ix, iz) => {
  const a = hv[iz * HV + Math.max(0, ix - 1)], b = hv[iz * HV + Math.min(MAP, ix + 1)];
  const c = hv[Math.max(0, iz - 1) * HV + ix], d = hv[Math.min(MAP, iz + 1) * HV + ix];
  return Math.hypot(b - a, d - c) * 0.5;
};
let shoreMask = null;
function computeShore() {
  shoreMask = new Uint8Array(HV * HV);
  if (!HAS_WATER) return;
  const q = [], dist = new Int16Array(HV * HV).fill(99);
  for (let i = 0; i < HV * HV; i++) if (hv[i] < WL) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], d = dist[i]; if (d >= 4) continue;
    const ix = i % HV, iz = (i / HV) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx, nz = iz + dz; if (nx < 0 || nz < 0 || nx > MAP || nz > MAP) continue;
      const j = nz * HV + nx; if (dist[j] > d + 1) { dist[j] = d + 1; q.push(j); }
    }
  }
  for (let i = 0; i < HV * HV; i++) shoreMask[i] = dist[i] > 0 && dist[i] <= 4 ? 1 : 0;
}
function paintTerrainBase() {
  computeShore();
  const sc = document.createElement('canvas'); sc.width = sc.height = HV;
  const sx = sc.getContext('2d'), img = sx.createImageData(HV, HV);
  for (let iz = 0; iz <= MAP; iz++) for (let ix = 0; ix <= MAP; ix++) {
    const k = iz * HV + ix;
    terrainColor(hv[k], slopeAt(ix, iz), ix - HALF, iz - HALF, shoreMask[k], tmpC);
    const o = k * 4;
    img.data[o] = clamp(tmpC.r * 255, 0, 255); img.data[o + 1] = clamp(tmpC.g * 255, 0, 255); img.data[o + 2] = clamp(tmpC.b * 255, 0, 255); img.data[o + 3] = 255;
  }
  sx.putImageData(img, 0, 0);
  gctx.imageSmoothingEnabled = true;
  // vertices sit on cell corners: shift half a cell so colors line up with the heights
  gctx.drawImage(sc, -PX / 2, -PX / 2, GTEX + PX, GTEX + PX);
  // speckle for texture
  for (let i = 0; i < 9000; i++) {
    const x = rand() * GTEX, y = rand() * GTEX, s = rr(1, 3) * PX / 12;
    gctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)';
    gctx.fillRect(x, y, s, s);
  }
}

// ---------------------------------------------------------------------------
//  Meshes: detailed ground, outer skirt, still water
// ---------------------------------------------------------------------------
let groundTex = null, groundMesh = null, groundVI = null, groundGeoDirty = false;
function buildGroundMeshes() {
  groundTex = new THREE.CanvasTexture(gcan);
  groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(MAP, MAP, MAP, MAP).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  groundVI = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const ix = Math.round(pos.getX(i) + HALF), iz = Math.round(pos.getZ(i) + HALF);
    groundVI[i] = iz * HV + ix; pos.setY(i, hv[groundVI[i]]);
  }
  geo.computeVertexNormals();
  groundMesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: groundTex }));
  groundMesh.receiveShadow = true; scene.add(groundMesh);

  // skirt: the same terrain function continued far out, with vertex colors
  const SK = OEXT * 2 - 40, SN = SK / 4;
  const sg = new THREE.PlaneGeometry(SK, SK, SN, SN).rotateX(-Math.PI / 2);
  const sp = sg.attributes.position, cols = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
    let h = outerH(x, z);
    const e = 2, sl = Math.hypot(outerH(x + e, z) - outerH(x - e, z), outerH(x, z + e) - outerH(x, z - e)) / (2 * e);
    let shore = false;
    if (HAS_WATER && h >= WL && h < 2.3) shore = outerH(x + 4, z) < WL || outerH(x - 4, z) < WL || outerH(x, z + 4) < WL || outerH(x, z - 4) < WL;
    terrainColor(h, sl, x, z, shore, tmpC);
    if (m < HALF - 0.01) h -= m < HALF - 6 ? 40 : 0.6;
    sp.setY(i, h);
    cols[i * 3] = tmpC.r; cols[i * 3 + 1] = tmpC.g; cols[i * 3 + 2] = tmpC.b;
  }
  sg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  sg.computeVertexNormals();
  const skirt = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  skirt.receiveShadow = true; scene.add(skirt);

  if (HAS_WATER) {
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(SK, SK).rotateX(-Math.PI / 2),
      new THREE.MeshPhongMaterial({ color: 0x2b78ae, transparent: true, opacity: 0.8, shininess: 110, specular: 0x9ab8cc }));
    wm.position.y = WL; wm.receiveShadow = true; wm.renderOrder = 1; scene.add(wm);
  }
}
function refreshGroundGeo() {
  const pos = groundMesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, hv[groundVI[i]]);
  pos.needsUpdate = true; groundMesh.geometry.computeVertexNormals();
}
// dig a crater into the heightfield
function crater(x, z, r, depth) {
  const ix0 = Math.max(1, Math.floor(x + HALF - r)), ix1 = Math.min(MAP - 1, Math.ceil(x + HALF + r));
  const iz0 = Math.max(1, Math.floor(z + HALF - r)), iz1 = Math.min(MAP - 1, Math.ceil(z + HALF + r));
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    const d = Math.hypot(ix - HALF - x, iz - HALF - z) / r; if (d >= 1.35) continue;
    const k = iz * HV + ix;
    if (d < 1) hv[k] -= depth * (1 - d * d);
    else hv[k] += depth * 0.25 * (1 - (d - 1) / 0.35);
  }
  groundGeoDirty = true;
}

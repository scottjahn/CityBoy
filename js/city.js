// CityBoy — city generation: road graph & bridges, domes, lots, buildings (towers, homes, stores),
// balconies / awnings / signs, trees & props, and all the instanced meshes that draw them.
'use strict';

// ---------------------------------------------------------------------------
//  Occupancy grid & rubble
// ---------------------------------------------------------------------------
const occ = new Int32Array(MAP * MAP * MAXH);     // cell index + 1
const rubble = new Float32Array(MAP * MAP);       // rubble pile height per column
function groundAt(x, z) {
  const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
  const t = terrainH(x, z);
  if (gx < 0 || gz < 0 || gx >= MAP || gz >= MAP) return t;
  const k = gz * MAP + gx, d = DECK[k];
  return d && d > t ? d : t + rubble[k];
}
function cellAt(x, y, z) {
  const gx = Math.floor(x + HALF), gy = Math.floor(y), gz = Math.floor(z + HALF);
  if (gx < 0 || gz < 0 || gx >= MAP || gz >= MAP || gy < 0 || gy >= MAXH) return -1;
  return occ[OI(gx, gy, gz)] - 1;
}

// ---------------------------------------------------------------------------
//  Road graph: intersections (nodes) and segments (edges); segments over water become bridges
// ---------------------------------------------------------------------------
const RC = [];
for (let k = 0; k <= BLOCKS; k++) RC.push(k * (BLOCK + ROAD) + ROAD / 2 - CITY / 2);
const NODES = [], EDGES = [];
for (let j = 0; j <= BLOCKS; j++) for (let i = 0; i <= BLOCKS; i++) {
  const x = RC[i], z = RC[j];
  let ok = true;
  for (const [ox, oz] of [[0, 0], [-1.8, -1.8], [1.8, 1.8], [-1.8, 1.8], [1.8, -1.8]]) if (rawAt(x + ox, z + oz) < LAND) ok = false;
  NODES.push({ i, j, x, z, ok, edges: [], h: rawAt(x, z) });
}
const nodeAt = (i, j) => j * (BLOCKS + 1) + i;
function classifyEdge(a, b) {
  const A = NODES[a], B = NODES[b], horiz = A.z === B.z;
  const e = { id: EDGES.length, a, b, horiz, kind: 'none', len: Math.hypot(B.x - A.x, B.z - A.z), g0: 0, g1: 0, deckTop: 0, bridge: null };
  if (!A.ok || !B.ok) return e;
  let first = -1, last = -1;
  const n = Math.ceil(e.len / 0.5);
  for (let s = 0; s <= n; s++) {
    const t = s / n, x = lerp(A.x, B.x, t), z = lerp(A.z, B.z, t);
    let wet = false;
    for (const o of [-1.8, 0, 1.8]) if ((horiz ? rawAt(x, z + o) : rawAt(x + o, z)) < LAND) wet = true;
    if (wet) { if (first < 0) first = s; last = s; }
  }
  if (first < 0) e.kind = 'land';
  else if (NAVY) e.kind = 'none';
  else { e.kind = 'bridge'; e.g0 = first * 0.5 - 1.2; e.g1 = last * 0.5 + 1.2; }
  return e;
}
for (let j = 0; j <= BLOCKS; j++) for (let i = 0; i <= BLOCKS; i++) {
  if (i < BLOCKS) EDGES.push(classifyEdge(nodeAt(i, j), nodeAt(i + 1, j)));
  if (j < BLOCKS) EDGES.push(classifyEdge(nodeAt(i, j), nodeAt(i, j + 1)));
}
// ---------------------------------------------------------------------------
//  Airport (Earth cities): a runway, taxiway, apron and terminal along one edge of the grid,
//  taking the two outermost block rows of the flattest dry side
// ---------------------------------------------------------------------------
let AIRPORT = null;
if (LOC === 'earth' && (SIZE === 'town' || SIZE === 'mega') && TYPE !== 'mountain' && TYPE !== 'island' && !OPEN_SEA && !WW2) {
  let best = null;
  for (const horiz of [true, false]) for (const outer of [0, BLOCKS]) {
    const dir = outer === 0 ? 1 : -1, in1 = outer + dir, in2 = outer + 2 * dir;
    const aOut = RC[outer] - dir * 3, aIn = RC[in2] - dir * 2.5;
    const u0 = RC[0] - 2, u1 = RC[BLOCKS] + 2;
    let mn = 1e9, mx = -1e9, wet = 0, n = 0, sum = 0;
    for (let u = u0; u <= u1; u += 2) for (let a = Math.min(aOut, aIn); a <= Math.max(aOut, aIn); a += 2) {
      const h = horiz ? rawAt(u, a) : rawAt(a, u); n++; sum += h;
      if (h < LAND) wet++; mn = Math.min(mn, h); mx = Math.max(mx, h);
    }
    if (wet > n * 0.02 || mx - mn > 9) continue;
    const score = mx - mn + rand() * 2;
    if (!best || score < best.score) best = { score, horiz, outer, in1, in2, dir, aOut, aIn, u0, u1, L: Math.max(1, Math.round(sum / n)) };
  }
  if (best) {
    AIRPORT = best;
    const line = n => best.horiz ? n.j : n.i;
    for (const e of EDGES) { const la = line(NODES[e.a]), lb = line(NODES[e.b]); if (la === best.outer || la === best.in1 || lb === best.outer || lb === best.in1) e.kind = 'none'; }
  }
}
// across = distance from the airport's outer edge toward town, along = position down the runway
const apW = (along, across) => { const a = AIRPORT.aOut + AIRPORT.dir * across; return AIRPORT.horiz ? [along, a] : [a, along]; };
const inAirport = (x, z) => {
  if (!AIRPORT) return false;
  const u = AIRPORT.horiz ? x : z, a = AIRPORT.horiz ? z : x;
  return u >= AIRPORT.u0 - 2 && u <= AIRPORT.u1 + 2 && (a - AIRPORT.aOut) * AIRPORT.dir >= -1 && (a - AIRPORT.aIn) * AIRPORT.dir <= 0.5;
};
// farms and villages: thinner country road network
if (SZ.edgeDrop) for (const e of EDGES) {
  if (e.kind === 'none') continue;
  const A = NODES[e.a], B = NODES[e.b], mid = Math.hypot((A.x + B.x) / 2, (A.z + B.z) / 2);
  if (mid > 22 && rand() < SZ.edgeDrop * (e.kind === 'bridge' ? 0.5 : 1)) e.kind = 'none';
}
for (const e of EDGES) if (e.kind !== 'none') { NODES[e.a].edges.push(e); NODES[e.b].edges.push(e); }
for (const n of NODES) if (!n.edges.length) n.ok = false;

// ---------------------------------------------------------------------------
//  Domes (Moon / Mars): the city lives inside glass habitats
// ---------------------------------------------------------------------------
const DOMES = [];
const blockGX = bx => COFF + ROAD + bx * (BLOCK + ROAD);      // grid index of a block's first cell
if (PLANET.domes) {
  const defs = [[2, 4, 2, 4, 1], [0, 1, 0, 1, 0], [5, 6, 0, 1, 0], [0, 1, 5, 6, 0], [5, 6, 5, 6, 0]];
  for (const [bx0, bx1, bz0, bz1, big] of defs) {
    const x0 = blockGX(bx0) - HALF, x1 = blockGX(bx1) + BLOCK - HALF, z0 = blockGX(bz0) - HALF, z1 = blockGX(bz1) + BLOCK - HALF;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    let hs = 0, n = 0;
    for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) { hs += rawAt(x, z); n++; }
    DOMES.push({ id: DOMES.length, bx0, bx1, bz0, bz1, cx, cz, rx: hx * 1.43 + 1, rz: hz * 1.43 + 1, H: big ? 44 : 26, by: Math.max(LAND, hs / n) - 0.4, intact: true, hp: 100, mesh: null });
  }
}
function domeAt(x, z, margin = 1) {
  for (const d of DOMES) { const ex = (x - d.cx) / d.rx, ez = (z - d.cz) / d.rz; if (ex * ex + ez * ez < margin * margin) return d; }
  return null;
}
function blockDome(bx, bz) { for (const d of DOMES) if (bx >= d.bx0 && bx <= d.bx1 && bz >= d.bz0 && bz <= d.bz1) return d; return null; }
const domeRoom = (d, x, y, z) => { const ex = (x - d.cx) / d.rx, ey = (y - d.by) / d.H, ez = (z - d.cz) / d.rz; return ex * ex + ey * ey + ez * ez; };

// ---------------------------------------------------------------------------
//  Lots & flattening of the heightfield
// ---------------------------------------------------------------------------
const fixedV = new Uint8Array(HV * HV);
const vI = (ix, iz) => iz * HV + ix;
function setV(ix, iz, h) { if (ix < 0 || iz < 0 || ix > MAP || iz > MAP) return; hv[vI(ix, iz)] = h; fixedV[vI(ix, iz)] = 1; }
function smoothRaw(x, z) { let s = 0; for (let k = -3; k <= 3; k++) s += rawAt(x + k * 0.8, z) + rawAt(x, z + k * 0.8); return s / 14; }
// roads
for (const n of NODES) {
  if (!n.ok) continue;
  n.h = Math.max(LAND + 0.15, smoothRaw(n.x, n.z));
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) setV(Math.round(n.x + HALF) + dx, Math.round(n.z + HALF) + dz, n.h);
}
for (const e of EDGES) {
  if (e.kind === 'none') continue;
  const A = NODES[e.a], B = NODES[e.b];
  const along = s => e.horiz ? [A.x + s, A.z] : [A.x, A.z + s];
  if (e.kind === 'bridge') {
    const hA = smoothRaw(...along(e.g0 - 2)), hB = smoothRaw(...along(e.g1 + 2));
    e.deckTop = Math.max(1, Math.round((hA + hB) / 2 + 0.2));
  }
  for (let s = 2; s <= e.len - 2; s += 1) {
    if (e.kind === 'bridge' && s > e.g0 + 0.5 && s < e.g1 - 0.5) continue;
    const [x, z] = along(s);
    let h = Math.max(LAND + 0.15, smoothRaw(x, z));
    const tEnd = s < e.len / 2 ? clamp((s - 2) / 4, 0, 1) : clamp((e.len - 2 - s) / 4, 0, 1);
    h = lerp(s < e.len / 2 ? A.h : B.h, h, tEnd);
    if (e.kind === 'bridge') { const dg = s < e.g0 ? e.g0 - s : s - e.g1; h = lerp(e.deckTop, h, smoothstep(2, 9, dg)); }
    const gx = Math.round(x + HALF), gz = Math.round(z + HALF);
    for (let o = -2; o <= 2; o++) e.horiz ? setV(gx, gz + o, h) : setV(gx + o, gz, h);
  }
}
if (AIRPORT) {
  const { u0, u1, aOut, aIn, horiz, L } = AIRPORT;
  for (let u = Math.floor(u0) - 1; u <= Math.ceil(u1) + 1; u++) for (let a = Math.floor(Math.min(aOut, aIn)) - 1; a <= Math.ceil(Math.max(aOut, aIn)); a++) {
    const [x, z] = horiz ? [u, a] : [a, u];
    if (inAirport(x, z)) setV(Math.round(x + HALF), Math.round(z + HALF), L);
  }
}
const LOT_DEPTH = SIZE === 'mega' ? 1 : SIZE === 'village' || SIZE === 'farm' ? 4 : 3;
function splitLots(x, z, w, d, out, depth) {
  if (depth < LOT_DEPTH && rand() < (SIZE === 'mega' ? 0.6 : 0.88)) {
    const minS = SIZE === 'village' || SIZE === 'farm' ? 7 : 10;
    const canX = w >= minS, canZ = d >= minS;
    if (canX && (!canZ || rand() < 0.5)) { const s = Math.round(w * rr(.4, .6)); splitLots(x, z, s, d, out, depth + 1); splitLots(x + s, z, w - s, d, out, depth + 1); return; }
    if (canZ) { const s = Math.round(d * rr(.4, .6)); splitLots(x, z, w, s, out, depth + 1); splitLots(x, z + s, w, d - s, out, depth + 1); return; }
  }
  out.push([x, z, w, d]);
}
const BLOCKINFO = [];
const planLots = [];
function addLot(info, x0, z0, w, d, extra) {
  let mn = 1e9, mx = -1e9, sum = 0, n = 0;
  for (let z = z0; z <= z0 + d; z++) for (let x = x0; x <= x0 + w; x++) { const h = hvRaw[vI(x, z)]; mn = Math.min(mn, h); mx = Math.max(mx, h); sum += h; n++; }
  if (mn < LAND || mx - mn > 8) return null;
  const L = Math.max(1, Math.round(sum / n));
  const { ox, oz } = info;
  const lot = Object.assign({ x0, z0, w, d, L, info, edgeX0: x0 === ox + 1, edgeX1: x0 + w === ox + BLOCK - 1, edgeZ0: z0 === oz + 1, edgeZ1: z0 + d === oz + BLOCK - 1 }, extra);
  info.lots.push(lot); planLots.push(lot);
  for (let z = z0; z <= z0 + d; z++) for (let x = x0; x <= x0 + w; x++) setV(x, z, L);
  return lot;
}
const airportBlock = (bx, bz) => AIRPORT && (AIRPORT.horiz ? bz : bx) === (AIRPORT.outer === 0 ? 0 : BLOCKS - 1) ||
  AIRPORT && (AIRPORT.horiz ? bz : bx) === (AIRPORT.outer === 0 ? 1 : BLOCKS - 2);
const CROPS = ['#d9c26a', '#7fa33a', '#8a6844', '#a58fcf', '#e6c03a', '#5e8f3a', '#c9a456'];
const MID = (BLOCKS - 1) / 2;
for (let bx = 0; bx < BLOCKS; bx++) for (let bz = 0; bz < BLOCKS; bz++) {
  const ox = blockGX(bx), oz = blockGX(bz);
  const info = { bx, bz, ox, oz, use: 'empty', dome: blockDome(bx, bz), lots: [] };
  BLOCKINFO.push(info);
  if (airportBlock(bx, bz)) { info.use = 'airport'; continue; }
  let dry = 0, tot = 0;
  for (let z = oz; z <= oz + BLOCK; z += 2) for (let x = ox; x <= ox + BLOCK; x += 2) { tot++; if (hvRaw[vI(x, z)] >= LAND) dry++; }
  if (dry < tot * 0.5) { info.use = 'water'; continue; }
  const cxm = ox + BLOCK / 2 - HALF, czm = oz + BLOCK / 2 - HALF, bd = Math.hypot(cxm, czm);
  if (TYPE === 'harbor' && Math.hypot((cxm - FORD.x) / FORD.rx, (czm - FORD.z) / FORD.rz) < 1.3) { info.use = 'airfield'; continue; }
  if (MAPT === 'dday' && cxm - coastX(czm) < DDAY_BEACH) continue;
  if (MAPT === 'midway') continue;   // the beach and the bunker line stay open
  if (PLANET.domes && !info.dome) { info.use = rand() < 0.75 ? 'solar' : 'pad'; continue; }
  const centre = bx === Math.floor(MID) && bz === Math.floor(MID);
  if (SIZE === 'farm' || SIZE === 'village') {
    if (centre) { info.use = 'park'; info.green = true; continue; }   // village green
    const hamlet = SIZE === 'farm' ? Math.abs(bx - MID) + Math.abs(bz - MID) <= 1.01 : bd < 42;
    if (!hamlet) {
      if (PLANET.domes) { info.use = 'field'; info.crop = '#6fae52'; continue; }
      const r = rand();
      if (r < (SIZE === 'farm' ? 0.3 : 0.18)) { info.use = 'farm'; }
      else if (SIZE === 'village' && r < 0.35) { info.use = 'park'; continue; }
      else { info.use = 'field'; info.crop = pickOne(CROPS); info.pasture = rand() < 0.3; continue; }
      // farmstead: farmhouse, barn and silos on small flattened pads
      const flip = rand() < 0.5;
      const P = (x, z, w, d) => flip ? [ox + z, oz + x, d, w] : [ox + x, oz + z, w, d];
      addLot(info, ...P(1, 1, 4, 4), { special: 'farmhouse' });
      addLot(info, ...P(6, 1, 5, 6), { special: 'barn', along: flip ? 'x' : 'z' });
      addLot(info, ...P(7, 8, 3, 3), { special: 'silo' });
      if (rand() < 0.6) addLot(info, ...P(2, 8, 3, 3), { special: 'silo' });
      continue;
    }
  }
  const downtown = clamp(1 - bd / 64, 0, 1);
  if (SIZE !== 'farm' && SIZE !== 'village' &&
      ((!PLANET.domes && ((bx === 1 && bz === 5) || (bx === 5 && bz === 2) || (SIZE !== 'mega' && downtown < 0.5 && rand() < 0.07))) ||
       (PLANET.domes && info.dome && info.dome.H < 30 && rand() < 0.2))) { info.use = 'park'; continue; }
  info.use = 'build';
  const lots = [];
  splitLots(ox, oz, BLOCK, BLOCK, lots, 0);
  for (const [lx, lz, lw, ld] of lots) {
    const x0 = lx + 1, z0 = lz + 1, w = lw - 2, d = ld - 2;
    if (w < 2 || d < 2) continue;
    addLot(info, x0, z0, w, d);
  }
  if (!info.lots.length) info.use = 'park';
}
// village church: the biggest lot beside the green
if (SIZE === 'village' || SIZE === 'farm') {
  let best = null;
  for (const l of planLots) if (!l.special && Math.abs(l.info.bx - MID) + Math.abs(l.info.bz - MID) <= 1.01 && l.w >= 3 && l.d >= 5 && (!best || l.w * l.d > best.w * best.d)) best = l;
  if (best) best.special = 'church';
}
// the celebration centrepiece (giant tree / pumpkin) goes in the park nearest the centre
let FEATURE = null;
if (FEST === 'christmas' || FEST === 'halloween') {
  let best = null, bd = 1e9;
  for (const info of BLOCKINFO) {
    if (info.use !== 'park') continue;
    const d = Math.hypot(info.ox + BLOCK / 2 - HALF, info.oz + BLOCK / 2 - HALF);
    if (d < bd) { bd = d; best = info; }
  }
  if (best) {
    const cx = best.ox + BLOCK / 2, cz = best.oz + BLOCK / 2;
    let sum = 0, n = 0; for (let z = cz - 4; z <= cz + 4; z++) for (let x = cx - 4; x <= cx + 4; x++) { sum += hvRaw[vI(x, z)]; n++; }
    const L = Math.max(1, Math.round(sum / n));
    for (let z = cz - 5; z <= cz + 5; z++) for (let x = cx - 5; x <= cx + 5; x++) setV(x, z, L);
    FEATURE = { info: best, cx, cz, L, kind: FEST === 'christmas' ? 'tree' : 'pumpkin' };
    best.feature = FEATURE.kind;
  }
}
// relax the free vertices inside town so sidewalks, parks and lot edges blend smoothly
{
  const lo = Math.floor(COFF - 3), hi = Math.ceil(MAP - COFF + 3);
  for (let i = 0; i < HV * HV; i++) if (hvRaw[i] < LAND + 0.2) fixedV[i] = 1;
  for (let it = 0; it < 14; it++) {
    for (let iz = lo; iz <= hi; iz++) for (let ix = lo; ix <= hi; ix++) {
      const k = vI(ix, iz); if (fixedV[k]) continue;
      hv[k] = (hv[k - 1] + hv[k + 1] + hv[k - HV] + hv[k + HV]) * 0.25;
    }
  }
}

// ---------------------------------------------------------------------------
//  Paint: terrain base, then roads, sidewalks, parks, pads
// ---------------------------------------------------------------------------
paintTerrainBase();
for (const d of DOMES) { // habitat floor
  gctx.save(); gctx.beginPath();
  gctx.ellipse(gpt(d.cx), gpt(d.cz), d.rx * PX, d.rz * PX, 0, 0, 7);
  gctx.fillStyle = LOC === 'mars' ? '#8f9a72' : '#7d9a6a'; gctx.fill();
  gctx.lineWidth = 0.8 * PX; gctx.strokeStyle = '#d7dde2'; gctx.stroke(); gctx.restore();
}
const ASPHALT = PLANET.domes ? '#55565a' : '#41444b';
function paintRoads() {
  gctx.fillStyle = ASPHALT;
  for (const n of NODES) if (n.ok) gctx.fillRect(gpt(n.x - 2), gpt(n.z - 2), 4 * PX, 4 * PX);
  for (const e of EDGES) {
    if (e.kind === 'none') continue;
    const A = NODES[e.a], B = NODES[e.b];
    const spans = e.kind === 'bridge' ? [[0, e.g0], [e.g1, e.len]] : [[0, e.len]];
    for (const [s0, s1] of spans) {
      if (e.horiz) gctx.fillRect(gpt(A.x + s0), gpt(A.z - 2), (s1 - s0) * PX, 4 * PX);
      else gctx.fillRect(gpt(A.x - 2), gpt(A.z + s0), 4 * PX, (s1 - s0) * PX);
    }
  }
  // lane markings
  gctx.strokeStyle = PLANET.domes ? '#e3e3e3' : '#d8c35c'; gctx.lineWidth = 0.14 * PX; gctx.setLineDash([1.2 * PX, 1.0 * PX]);
  for (const e of EDGES) {
    if (e.kind === 'none') continue;
    const A = NODES[e.a];
    const spans = e.kind === 'bridge' ? [[2, e.g0], [e.g1, e.len - 2]] : [[2, e.len - 2]];
    for (const [s0, s1] of spans) {
      if (s1 <= s0) continue;
      gctx.beginPath();
      if (e.horiz) { gctx.moveTo(gpt(A.x + s0), gpt(A.z)); gctx.lineTo(gpt(A.x + s1), gpt(A.z)); }
      else { gctx.moveTo(gpt(A.x), gpt(A.z + s0)); gctx.lineTo(gpt(A.x), gpt(A.z + s1)); }
      gctx.stroke();
    }
  }
  gctx.setLineDash([]);
  // crosswalks
  gctx.fillStyle = 'rgba(235,235,230,0.85)';
  for (const n of NODES) {
    if (!n.ok || n.edges.length < 3) continue;
    const cx = n.x, cz = n.z;
    for (let s = -1.6; s <= 1.6; s += 0.8) {
      gctx.fillRect(gpt(cx + s - 0.18), gpt(cz - 2.9), 0.36 * PX, 0.8 * PX);
      gctx.fillRect(gpt(cx + s - 0.18), gpt(cz + 2.1), 0.36 * PX, 0.8 * PX);
      gctx.fillRect(gpt(cx - 2.9), gpt(cz + s - 0.18), 0.8 * PX, 0.36 * PX);
      gctx.fillRect(gpt(cx + 2.1), gpt(cz + s - 0.18), 0.8 * PX, 0.36 * PX);
    }
  }
}
for (const info of BLOCKINFO) {
  const { ox, oz } = info, X = ox * PX, Z = oz * PX, W = BLOCK * PX;
  if (info.use === 'build' || info.use === 'park') {
    gctx.fillStyle = PLANET.domes ? '#bdbab4' : '#b4b1a7'; gctx.fillRect(X, Z, W, W);
    gctx.strokeStyle = '#8e8b83'; gctx.lineWidth = 2; gctx.strokeRect(X + 1, Z + 1, W - 2, W - 2);
  }
  if (info.use === 'park') {
    gctx.fillStyle = '#6f9b4c'; gctx.fillRect(X + PX, Z + PX, W - 2 * PX, W - 2 * PX);
    gctx.strokeStyle = '#c9b98f'; gctx.lineWidth = 0.6 * PX;
    gctx.beginPath(); gctx.moveTo(X + PX, Z + PX); gctx.lineTo(X + W - PX, Z + W - PX); gctx.stroke();
    gctx.beginPath(); gctx.arc(X + W / 2, Z + W / 2, 2.2 * PX, 0, 7); gctx.fillStyle = HAS_WATER ? '#5c9fd0' : '#c9c3b5'; gctx.fill();
  } else if (info.use === 'solar') {
    gctx.fillStyle = 'rgba(70,70,74,0.35)'; gctx.fillRect(X + PX, Z + PX, W - 2 * PX, W - 2 * PX);
  } else if (info.use === 'pad') {
    gctx.beginPath(); gctx.arc(X + W / 2, Z + W / 2, 5 * PX, 0, 7); gctx.fillStyle = '#6d6d70'; gctx.fill();
    gctx.lineWidth = 0.4 * PX; gctx.strokeStyle = '#e8d24a'; gctx.stroke();
    gctx.font = `bold ${5 * PX}px sans-serif`; gctx.fillStyle = '#e8d24a'; gctx.textAlign = 'center'; gctx.textBaseline = 'middle';
    gctx.fillText('H', X + W / 2, Z + W / 2);
  }
  if (info.use === 'field') { // crop rows
    const along = (info.bx + info.bz) % 2 === 0;
    gctx.fillStyle = info.pasture ? '#7fa64f' : info.crop; gctx.fillRect(X, Z, W, W);
    if (!info.pasture) {
      gctx.fillStyle = PLANET.domes ? 'rgba(255,255,255,0.55)' : 'rgba(40,30,10,0.22)';
      for (let k = 0.6; k < BLOCK; k += 1.1) along ? gctx.fillRect(X, Z + k * PX, W, 0.35 * PX) : gctx.fillRect(X + k * PX, Z, 0.35 * PX, W);
    }
    gctx.strokeStyle = PLANET.domes ? '#e8eef2' : '#6b5a3a'; gctx.lineWidth = 0.25 * PX; gctx.strokeRect(X + 0.3 * PX, Z + 0.3 * PX, W - 0.6 * PX, W - 0.6 * PX);
  } else if (info.use === 'farm') { // farmyard: dirt and a paddock
    gctx.fillStyle = '#9b8a62'; gctx.fillRect(X, Z, W, W);
    gctx.fillStyle = '#86a552'; gctx.fillRect(X + 0.6 * PX, Z + 6.6 * PX, W - 1.2 * PX, 4.8 * PX);
    gctx.strokeStyle = '#f1ead8'; gctx.lineWidth = 0.18 * PX; gctx.strokeRect(X + 0.6 * PX, Z + 6.6 * PX, W - 1.2 * PX, 4.8 * PX);
  }
  for (const l of info.lots) { gctx.fillStyle = l.special ? '#a89c80' : '#9d9a91'; gctx.fillRect(l.x0 * PX - 3, l.z0 * PX - 3, l.w * PX + 6, l.d * PX + 6); }
  if (FEST === 'christmas' && !PLANET.domes && info.use !== 'water') { gctx.fillStyle = 'rgba(246,249,255,0.62)'; gctx.fillRect(X, Z, W, W); }
}
if (AIRPORT) paintAirport();
function paintAirport() {
  const quad = (a0, a1, c0, c1, style) => { // along a0..a1, across c0..c1
    const [x0, z0] = apW(a0, c0), [x1, z1] = apW(a1, c1);
    gctx.fillStyle = style; gctx.fillRect(gpt(Math.min(x0, x1)), gpt(Math.min(z0, z1)), Math.abs(x1 - x0) * PX, Math.abs(z1 - z0) * PX);
  };
  const { u0, u1 } = AIRPORT, D = Math.abs(AIRPORT.aIn - AIRPORT.aOut);
  quad(u0 - 2, u1 + 2, -1, D, FEST === 'christmas' ? '#e9eef2' : '#7c9f55');            // grass
  quad(u0 + 1, u1 - 1, 5, 11, '#3b3e44');                                                  // runway
  quad(u0 + 1, u1 - 1, 5.25, 5.45, '#f2f2f2'); quad(u0 + 1, u1 - 1, 10.55, 10.75, '#f2f2f2');
  for (let a = u0 + 12; a < u1 - 12; a += 4) quad(a, a + 2.2, 7.9, 8.1, '#f2f2f2');           // centreline
  for (const end of [u0 + 2, u1 - 5]) for (let c = 5.8; c < 10.4; c += 0.7) quad(end, end + 3, c, c + 0.35, '#f2f2f2'); // thresholds
  quad(u0 + 4, u1 - 4, 14.2, 16.6, '#4a4d53');                                              // taxiway
  quad(u0 + 4, u1 - 4, 15.3, 15.5, '#e8c547');
  for (const a of [u0 + 6, -20, 20, u1 - 6]) quad(a - 1.2, a + 1.2, 11, 14.2, '#4a4d53');    // links
  quad(-34, 34, 16.6, D - 0.5, '#a9aaa6');                                                   // apron
  for (let a = -30; a <= 30; a += 12) quad(a - 0.1, a + 0.1, 17, 26, '#e8c547');
  gctx.save(); gctx.fillStyle = '#f2f2f2'; gctx.font = `bold ${3 * PX}px sans-serif`; gctx.textAlign = 'center'; gctx.textBaseline = 'middle';
  for (const [a, t] of [[u0 + 8, AIRPORT.horiz ? '09' : '18'], [u1 - 8, AIRPORT.horiz ? '27' : '36']]) { const [x, z] = apW(a, 8); gctx.fillText(t, gpt(x), gpt(z)); }
  gctx.restore();
}
paintRoads();
buildGroundMeshes();

// ---------------------------------------------------------------------------
//  Buildings → cells
// ---------------------------------------------------------------------------
const buildings = [];
const cellList = [];       // x,y,z,b,col,mesh,anchor per cell (flattened)
let cellBase = 0;          // index of cellList[0]: 0 while the city is built, NC for ships added during play
const PAL_RES = [0xd8d2c4, 0xc9b79c, 0xa85c45, 0x8f9aa6, 0xe8e4da, 0xb9a07e, 0x6d7b8a, 0xcfc2a8, 0x9c6b52, 0xdedad0, 0xd9b48f, 0xc4a484, 0xe0c9a6];
const PAL_GLASS = [0x9fc3e0, 0x7fa6c9, 0xb8c6d4, 0x86b3b8, 0xd0d6dc, 0x6f8fb0, 0xa7b9c4, 0x8fb0a0, 0xc2cdd6];
const PAL_SHOP = [0xe76f51, 0x2a9d8f, 0xe9c46a, 0xf4a261, 0x457b9d, 0x9b5de5, 0x06a77d, 0xd62828, 0x3a86ff, 0xff006e];
const PAL_SPACE = [0xeef1f4, 0xdfe5ea, 0xc8d0d8, 0xf2efe8, 0xd4dbe2];
const M_RES = 0, M_GLASS = 1, M_SHOP = 2, M_PLAIN = 3;
function addCell(x, y, z, b, col, mesh, anchor) {
  if (x < 0 || z < 0 || x >= MAP || z >= MAP || y < 0 || y >= MAXH) return -1;
  if (occ[OI(x, y, z)]) return -1;
  const i = cellBase + cellList.length / 7;
  cellList.push(x, y, z, b.id, col, mesh, anchor ? 1 : 0);
  occ[OI(x, y, z)] = i + 1;
  b.cells.push(i);
  return i;
}
function newBuilding(props) {
  const b = Object.assign({ id: buildings.length, cells: [], alive: 0, total: 0, ground: 0, occ: 0, deathAcc: 0, damaged: false, destroyed: false,
    evac: 0, evacT: 0, weak: rr(0.6, 1.4), qAcc: 0, doors: [], kind: 'res', base: 0, h: 1, burn: 0 }, props);
  buildings.push(b); return b;
}
// attachments: balconies, awnings, store signs, bridge rails — hang off a cell and fall when it breaks
const ATT = { kind: [], cell: [], x: [], y: [], z: [], rot: [], col: [], mesh: [] };
const A_BAL = 0, A_AWN = 1, A_RAIL = 2, A_SIGN = 3;
function addAtt(kind, cell, x, y, z, rot, col, mesh) {
  if (cell < 0) return;
  ATT.kind.push(kind); ATT.cell.push(cell); ATT.x.push(x); ATT.y.push(y); ATT.z.push(z); ATT.rot.push(rot); ATT.col.push(col); ATT.mesh.push(mesh);
}
const SIGN_NAMES = PLANET.domes
  ? ['O2 BAR', 'HYDROPONICS', 'ROVER PARTS', 'CAFE', 'GROCERY', 'SUIT REPAIR', 'PIZZA', 'GYM', 'ARCADE', 'NOODLES', 'CLINIC', 'TOYS']
  : ['PIZZA', 'BAKERY', 'CAFE', 'BOOKS', 'MARKET', 'TOYS', 'SHOES', 'PHARMACY', 'BURGERS', 'DONUTS', 'SUSHI', 'TACOS', 'FLOWERS', 'GYM', 'BANK', 'DELI', 'ARCADE', 'GROCERY'];
const SIGN_BG = ['#c0392b', '#1e6091', '#2d6a4f', '#6a4c93', '#d35400', '#283618', '#9d0208', '#005f73', '#3d405b', '#7f5539'];
const FACES = [[-1, 0], [1, 0], [0, -1], [0, 1]]; // -x, +x, -z, +z
const faceRot = f => f === 0 ? -Math.PI / 2 : f === 1 ? Math.PI / 2 : f === 2 ? Math.PI : 0;

// a solid (or hollow) block of cells — used for barns, silos, the airport, the holiday centrepiece
function boxCells(b, x0, z0, w, d, y0, h, col, mesh, anchor, jitter = 0.05) {
  const base = new THREE.Color(col);
  for (let k = 0; k < h; k++) for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) {
    tmpC.copy(base).multiplyScalar(1 + rr(-jitter, jitter));
    addCell(x, y0 + k, z, b, tmpC.getHex(), mesh, anchor && k === 0);
  }
}
// stepped gable roof over a w×d footprint (ridge along the longer side unless told otherwise)
function gableRoof(b, x0, z0, w, d, y0, col, ridgeX) {
  const alongX = ridgeX === undefined ? w >= d : ridgeX;
  const span = alongX ? d : w;
  for (let r = 0; 2 * r < span; r++) {
    for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) {
      const c = alongX ? z - z0 : x - x0;
      if (c < r || c >= span - r) continue;
      if (r > 0 && c > r && c < span - r - 1) continue; // only the stepped edge of each layer + the ridge
      tmpC.setHex(col).multiplyScalar(rr(0.92, 1.06));
      addCell(x, y0 + r, z, b, tmpC.getHex(), M_PLAIN, false);
    }
  }
}
const ROOF_COLS = FEST === 'christmas' && !PLANET.domes ? [0xf2f5fa, 0xe8edf3, 0xf7f9fc] : [0x8c3b2a, 0x5b4636, 0x3d4f5c, 0x7a2e2e, 0x4a5a3c, 0x6b3e2e];
const SMALL = SIZE === 'village' || SIZE === 'farm';
function finishBuilding(b, w, d, occK) {
  b.total = b.alive = b.cells.length;
  b.ground = 0; for (const c of b.cells) if (cellList[c * 7 + 6]) b.ground++;
  b.occ = Math.round(w * d * Math.max(1, b.h) * occK);
}
for (const lot of planLots) {
  let { x0, z0, w, d } = lot;
  const { L, info } = lot;
  const lcx = x0 + w / 2 - HALF, lcz = z0 + d / 2 - HALF;
  const dome = info.dome;
  // farm buildings & the church: hand-built shapes
  if (lot.special === 'barn') {
    const b = newBuilding({ kind: 'barn', x0, z0, w, d, h: 3, base: L, cx: lcx, cz: lcz, weak: rr(0.9, 1.3) });
    const red = PLANET.domes ? 0xdfe5ea : pickOne([0xa4302a, 0x8e2a24, 0xb5452e]);
    boxCells(b, x0, z0, w, d, L, 3, red, M_PLAIN, true);
    gableRoof(b, x0, z0, w, d, L + 3, FEST === 'christmas' ? 0xf2f5fa : 0x3b3b3f, lot.along === 'x');
    finishBuilding(b, w, d, 0.05); continue;
  }
  if (lot.special === 'silo') {
    const b = newBuilding({ kind: 'silo', x0, z0, w: 3, d: 3, h: 9, base: L, cx: lcx, cz: lcz, weak: 1.1 });
    const hh = 7 + (rand() * 4 | 0), col = PLANET.domes ? 0xc8d0d8 : pickOne([0xb9bcbf, 0xd2d4d6, 0x9aa2a8]);
    for (let k = 0; k < hh + 2; k++) for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) {
      if (k >= hh && (x !== 1 || z !== 1) && !(k === hh && (x === 1 || z === 1))) continue; // domed cap
      tmpC.setHex(k >= hh ? 0x7d858c : col).multiplyScalar(k % 2 ? 0.95 : 1.03);
      addCell(x0 + x, L + k, z0 + z, b, tmpC.getHex(), M_PLAIN, k === 0);
    }
    finishBuilding(b, 3, 3, 0); continue;
  }
  if (lot.special === 'church') {
    const b = newBuilding({ kind: 'church', x0, z0, w, d, h: 4, base: L, cx: lcx, cz: lcz, weak: rr(0.8, 1.1) });
    const stone = PLANET.domes ? 0xeef1f4 : 0xe6e1d6, alongX = w >= d;
    boxCells(b, x0, z0, w, d, L, 4, stone, M_RES, true);
    gableRoof(b, x0, z0, w, d, L + 4, ROOF_COLS[0] === 0xf2f5fa ? 0xf2f5fa : 0x4b4f58, alongX);
    const tx = alongX ? x0 : x0 + (w >> 1) - 1, tz = alongX ? z0 + (d >> 1) - 1 : z0; // tower at the front end
    boxCells(b, tx, tz, 2, 2, L + 4, 6, stone, M_RES, false);
    for (let k = 0; k < 4; k++) addCell(tx + (k < 3 ? 0 : 0), L + 10 + k, tz, b, k < 3 ? 0x4b4f58 : 0xd4af37, M_PLAIN, false);
    b.doors.push(alongX ? [x0 - 0.7 - HALF, z0 + d / 2 - HALF] : [x0 + w / 2 - HALF, z0 - 0.7 - HALF]);
    finishBuilding(b, w, d, 1.5); continue;
  }
  const dtC = TYPE === 'mountain' ? 52 : SIZE === 'mega' ? 80 : 66;
  const dt = TYPE === 'harbor' || MAPT === 'dday' ? rr(0, 0.25) : clamp(1 - Math.hypot(lcx, lcz) / dtC, 0, 1);   // the naval base stays low-rise
  let kind;
  if (lot.special === 'farmhouse') kind = 'res';
  else if (SMALL) kind = w * d >= 9 && rand() < 0.22 ? 'store' : 'res';
  else if (dt < 0.4 && w * d >= 20 && rand() < (SIZE === 'mega' ? 0.12 : 0.28)) kind = 'store';
  else if (dt > (SIZE === 'mega' ? 0.2 : 0.42) && rand() < (SIZE === 'mega' ? 0.7 : 0.55)) kind = 'office';
  else kind = 'res';
  let h;
  if (SMALL) h = kind === 'store' ? 1 : 1 + (rand() < 0.45 ? 1 : 0);
  else if (kind === 'store') h = SIZE === 'mega' ? 2 + (rand() * 3 | 0) : rand() < 0.6 ? 1 : 2;
  else {
    h = Math.floor(2 + rand() * 4 + Math.pow(dt, 1.5) * (8 + rand() * 40));
    if (rand() < 0.06) h += 12;
    if (kind === 'office' && dt > 0.7 && rand() < 0.16 && w >= 4 && d >= 4) h = Math.floor(rr(52, 74));
    if (SIZE === 'mega') {
      h = Math.floor(h * SZ.hK + 6);
      if (kind === 'office' && dt > 0.55 && rand() < 0.22 && w >= 5 && d >= 5) h = Math.floor(rr(100, 138));
    }
  }
  if (MAPT === 'dday') h = Math.min(h, kind === 'store' ? 1 : 3);   // a Normandy village
  h = Math.min(h, MAXH - L - 9);
  if (dome) { // stay well under the glass
    while (h > 1) {
      let ok = true;
      for (const [cx, cz] of [[x0, z0], [x0 + w, z0], [x0, z0 + d], [x0 + w, z0 + d]]) if (domeRoom(dome, cx - HALF, L + h + (SMALL ? 3.5 : 1.5), cz - HALF) > 0.86) ok = false;
      if (ok) break; h--;
    }
  }
  if (h < 1) continue;
  // village houses sit back from the lot edges, with a yard
  if (SMALL && kind === 'res') { if (w >= 5) { x0++; w -= 2; } if (d >= 5) { z0++; d -= 2; } }
  const space = PLANET.domes;
  const color = space ? pickOne(PAL_SPACE) : kind === 'office' ? pickOne(PAL_GLASS) : kind === 'store' ? pickOne(PAL_SHOP) : pickOne(PAL_RES);
  const wallMesh = kind === 'office' ? M_GLASS : M_RES;
  const shop = kind === 'store' || (!SMALL && h >= 3 && dt > 0.25 && rand() < (kind === 'office' ? 0.35 : 0.4));
  const b = newBuilding({ kind, x0, z0, w, d, h, base: L, cx: x0 + w / 2 - HALF, cz: z0 + d / 2 - HALF, shop, dome, awnCol: pickOne(PAL_SHOP), sign: (rand() * SIGN_NAMES.length) | 0 });
  const tier = (h > 9 && w >= 4 && d >= 4 && rand() < 0.6) ? Math.floor(h * rr(.55, .75)) : 999;
  const tier2 = (tier < 999 && h > 16 && w >= 6 && d >= 6 && rand() < 0.6) ? Math.floor(h * rr(.8, .9)) : 999;
  // big towers are shells with a floor slab every third storey (keeps the cell count sane)
  const hollow = kind !== 'store' && w >= 6 && d >= 6 && h > 6;
  const base = new THREE.Color(color);
  for (let k = 0; k < h; k++) {
    const ins = k >= tier2 ? 2 : k >= tier ? 1 : 0;
    const slab = !hollow || k === 0 || k === h - 1 || k === tier - 1 || k === tier2 - 1 || k % 3 === 0;
    for (let x = x0 + ins; x < x0 + w - ins; x++) for (let z = z0 + ins; z < z0 + d - ins; z++) {
      const rim = x === x0 + ins || x === x0 + w - 1 - ins || z === z0 + ins || z === z0 + d - 1 - ins;
      if (!rim && !slab) continue;
      const edge = x === x0 || x === x0 + w - 1 || z === z0 || z === z0 + d - 1;
      const m = (k === 0 && shop && edge) ? M_SHOP : wallMesh;
      const kk = (k === 0 && !shop ? 0.78 : 1) * rr(0.93, 1.05);
      tmpC.copy(base).multiplyScalar(kk);
      addCell(x, L + k, z, b, tmpC.getHex(), m, k === 0);
    }
  }
  if (SMALL && !space) gableRoof(b, x0, z0, w, d, L + h, pickOne(ROOF_COLS));
  if (h > 15 && rand() < 0.45) { // antenna / spire
    const sx = x0 + (w >> 1), sz = z0 + (d >> 1), n = 3 + (rand() * (h > 45 ? 9 : 5) | 0);
    for (let k = 0; k < n; k++) addCell(sx, L + h + k, sz, b, 0x9aa3ad, M_PLAIN, false);
  }
  finishBuilding(b, w, d, kind === 'store' ? rr(1.5, 3) : rr(0.35, 0.7));
  // doors: the middle of each street-facing side
  const sides = [lot.edgeX0, lot.edgeX1, lot.edgeZ0, lot.edgeZ1];
  for (let f = 0; f < 4; f++) {
    const streetFacing = sides[f] || (!sides.some(Boolean) && f === 3);
    if (!streetFacing) continue;
    const [nx, nz] = FACES[f];
    const along = nx !== 0 ? [z0, d] : [x0, w];
    const fx = nx < 0 ? x0 - 1 : nx > 0 ? x0 + w : 0, fz = nz < 0 ? z0 - 1 : nz > 0 ? z0 + d : 0;
    const mid = along[0] + (along[1] >> 1);
    b.doors.push(nx !== 0 ? [fx + 0.5 - HALF + nx * 0.3, mid + 0.5 - HALF] : [mid + 0.5 - HALF, fz + 0.5 - HALF + nz * 0.3]);
    if (shop) { // awnings along the frontage + one sign
      for (let a = along[0]; a < along[0] + along[1]; a++) {
        const gx = nx !== 0 ? (nx < 0 ? x0 : x0 + w - 1) : a, gz = nz !== 0 ? (nz < 0 ? z0 : z0 + d - 1) : a;
        const c = occ[OI(gx, L, gz)] - 1; if (c < 0) continue;
        addAtt(A_AWN, c, gx + 0.5 - HALF + nx * 0.82, L + 0.74, gz + 0.5 - HALF + nz * 0.82, faceRot(f), b.awnCol, 0);
      }
      const gx = nx !== 0 ? (nx < 0 ? x0 : x0 + w - 1) : mid, gz = nz !== 0 ? (nz < 0 ? z0 : z0 + d - 1) : mid;
      const c = occ[OI(gx, L, gz)] - 1;
      const sy = h === 1 ? L + 1.22 : L + 0.95;
      addAtt(A_SIGN, c, gx + 0.5 - HALF + nx * 0.56, sy, gz + 0.5 - HALF + nz * 0.56, faceRot(f), 0xffffff, b.sign);
    }
  }
  // balconies on apartment blocks
  if (kind === 'res' && h >= 4 && rand() < 0.75) {
    const balCol = rand() < 0.5 ? 0xf2f2ee : 0xc9c9c9;
    for (let f = 0; f < 4; f++) {
      if (rand() < 0.45) continue;
      const [nx, nz] = FACES[f];
      const off = (rand() * 2) | 0;
      for (let k = 1; k < h - 1; k++) {
        const y = L + k;
        const n = nx !== 0 ? d : w;
        for (let a = off; a < n; a += 2) {
          // the outermost cell on this side at this height
          let gx, gz;
          if (nx !== 0) { gz = z0 + a; gx = nx < 0 ? x0 : x0 + w - 1; while (gx >= x0 && gx < x0 + w && !occ[OI(gx, y, gz)]) gx -= nx; if (gx < x0 || gx >= x0 + w) continue; }
          else { gx = x0 + a; gz = nz < 0 ? z0 : z0 + d - 1; while (gz >= z0 && gz < z0 + d && !occ[OI(gx, y, gz)]) gz -= nz; if (gz < z0 || gz >= z0 + d) continue; }
          if (occ[OI(gx + nx, y, gz + nz)]) continue;
          const c = occ[OI(gx, y, gz)] - 1;
          if (c < 0 || ATT.kind.length > 9000) continue;
          addAtt(A_BAL, c, gx + 0.5 - HALF + nx * 0.8, y, gz + 0.5 - HALF + nz * 0.8, faceRot(f), balCol, 0);
        }
      }
    }
  }
}
// airport: terminal, control tower and hangars along the apron
if (AIRPORT) {
  const L = AIRPORT.L;
  const rect = (a0, a1, c0, c1) => {
    const [xa, za] = apW(a0, c0), [xb, zb] = apW(a1, c1);
    const x0 = Math.round(Math.min(xa, xb) + HALF), z0 = Math.round(Math.min(za, zb) + HALF);
    return { x0, z0, w: Math.max(1, Math.round(Math.abs(xb - xa))), d: Math.max(1, Math.round(Math.abs(zb - za))) };
  };
  const mk = (kind, r, h) => newBuilding({ kind, x0: r.x0, z0: r.z0, w: r.w, d: r.d, h, base: L, cx: r.x0 + r.w / 2 - HALF, cz: r.z0 + r.d / 2 - HALF, weak: rr(0.8, 1.1) });
  const t = rect(-26, 26, 26.5, 30.5), term = mk('terminal', t, 3);
  boxCells(term, t.x0, t.z0, t.w, t.d, L, 3, 0xcfd8e0, M_GLASS, true);
  boxCells(term, t.x0, t.z0, t.w, t.d, L + 3, 1, 0xe9ecef, M_PLAIN, false);
  const [dx, dz] = apW(0, 31.2); term.doors.push([dx, dz]);
  finishBuilding(term, t.w, t.d, 2.5);
  const tw = rect(34, 37, 26, 29), cab = rect(33, 38, 25, 30), tower = mk('tower', tw, 16);
  boxCells(tower, tw.x0, tw.z0, tw.w, tw.d, L, 13, 0xe6e6e6, M_PLAIN, true);
  boxCells(tower, cab.x0, cab.z0, cab.w, cab.d, L + 13, 2, 0x5d7f9f, M_GLASS, false);
  boxCells(tower, cab.x0, cab.z0, cab.w, cab.d, L + 15, 1, 0xd9dde0, M_PLAIN, false);
  finishBuilding(tower, 3, 3, 1);
  for (const a0 of [-54, -41]) {
    const r = rect(a0, a0 + 11, 18.5, 26.5), hg = mk('hangar', r, 4);
    boxCells(hg, r.x0, r.z0, r.w, r.d, L, 4, 0x9aa7b4, M_PLAIN, true);
    gableRoof(hg, r.x0, r.z0, r.w, r.d, L + 4, FEST === 'christmas' ? 0xf2f5fa : 0x6d7a86, !AIRPORT.horiz);
    finishBuilding(hg, r.w, r.d, 0.1);
  }
}
// holiday centrepiece: a giant Christmas tree or jack-o'-lantern in the central park
if (FEATURE) {
  const { cx, cz, L } = FEATURE, big = !SMALL;
  if (FEATURE.kind === 'tree') {
    const R = big ? 5 : 3.6, H = big ? 22 : 15;
    const b = newBuilding({ kind: 'xtree', x0: cx - 5, z0: cz - 5, w: 11, d: 11, h: H, base: L, cx: cx + 0.5 - HALF, cz: cz + 0.5 - HALF, weak: 1.2 });
    for (let k = 0; k < 2; k++) addCell(cx, L + k, cz, b, 0x5a3a22, M_PLAIN, k === 0);
    const ORN = [0xd62828, 0xffd23f, 0x3a86ff, 0xf4f4f4, 0xff7ab6];
    for (let k = 2; k < H; k++) {
      const r = R * (1 - (k - 2) / (H - 2)) + 0.4 + ((k % 3) === 2 ? 0.5 : 0);
      for (let x = cx - 6; x <= cx + 6; x++) for (let z = cz - 6; z <= cz + 6; z++) {
        const dd = Math.hypot(x - cx, z - cz);
        if (dd > r || (k > 2 && dd < r - 1.4 && !(x === cx && z === cz))) continue;
        const col = dd > r - 1 && rand() < 0.14 ? pickOne(ORN) : pickOne([0x1f6b35, 0x2a7d3f, 0x185c2c, 0x236f3a]);
        addCell(x, L + k, z, b, col, M_PLAIN, false);
      }
    }
    for (const [x, y, z] of [[0, 0, 0], [0, 1, 0], [-1, 1, 0], [1, 1, 0], [0, 2, 0]]) addCell(cx + x, L + H + y, cz + z, b, 0xffd700, M_PLAIN, false);
    finishBuilding(b, 3, 3, 0); b.ground = 1;
  } else {
    const R = big ? 5.2 : 3.8, RY = R * 0.8, cy = L + RY;
    const b = newBuilding({ kind: 'xpumpkin', x0: cx - 6, z0: cz - 6, w: 12, d: 12, h: Math.ceil(RY * 2), base: L, cx: cx + 0.5 - HALF, cz: cz + 0.5 - HALF, weak: 1.1 });
    for (let y = L; y < L + RY * 2; y++) for (let x = cx - 6; x <= cx + 6; x++) for (let z = cz - 6; z <= cz + 6; z++) {
      const ex = (x - cx) / R, ey = (y + 0.5 - cy) / RY, ez = (z - cz) / R, e = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (e > 1 || (e < 0.72 && y > L)) continue;
      const u = ((x - cx) - (z - cz)) / Math.SQRT2 / R, v = (y + 0.5 - cy) / RY, f = ((x - cx) + (z - cz)) / Math.SQRT2 / R;
      let col = pickOne([0xf77f00, 0xf48c06, 0xe85d04]);
      if (f > 0.45) {
        const eye = v > 0.08 && v < 0.5 && Math.abs(Math.abs(u) - 0.38) < 0.08 + (0.5 - v) * 0.3;
        const mouth = v > -0.5 && v < -0.12 && Math.abs(u) < 0.58 && !(v > -0.25 && Math.round(u * 5) % 2 === 0);
        if (eye || mouth) col = 0xffd23f;
      }
      addCell(x, y, z, b, col, M_PLAIN, y === L);
    }
    for (let k = 0; k < 2; k++) addCell(cx, Math.ceil(cy + RY) + k, cz, b, 0x3d6b22, M_PLAIN, false);
    finishBuilding(b, 6, 6, 0);
  }
}
buildFleet();

// holiday light strings along roof edges (attachments, so they fall when their cell does)
const A_LIGHT = 4;
const LIGHT_COLS = FEST === 'christmas' ? [0xff2a2a, 0x2aff5a, 0xffd23f, 0x3a8bff, 0xffffff] : FEST === 'halloween' ? [0xff7a00, 0x9b30ff, 0x7cff3a, 0xff7a00] : [0xffd700, 0xffffff, 0x9ad0ff, 0xff4fd8];
if (FEST !== 'none') {
  const cand = [];
  for (const b of buildings) {
    if (b.kind === 'bridge' || b.kind === 'silo') continue;
    const tree = b.kind === 'xtree';
    for (const c of b.cells) {
      const o = c * 7, x = cellList[o], y = cellList[o + 1], z = cellList[o + 2];
      if (!tree && y + 1 < MAXH && occ[OI(x, y + 1, z)]) continue;
      for (let f = 0; f < 4; f++) {
        const [nx, nz] = FACES[f]; const ax = x + nx, az = z + nz;
        if (ax < 0 || az < 0 || ax >= MAP || az >= MAP || occ[OI(ax, y, az)]) continue;
        if (tree && rand() < 0.5) continue;
        cand.push([tree ? 1 : 0, c, x + 0.5 - HALF + nx * 0.53, y + (tree ? 0.5 : 0.93), z + 0.5 - HALF + nz * 0.53, faceRot(f)]);
      }
    }
  }
  const MAXL = QUALITY.lights;
  cand.sort((a, b) => b[0] - a[0] || rand() - 0.5);
  const keep = Math.min(MAXL, cand.length), step = cand.length > keep ? cand.length / keep : 1;
  for (let k = 0; k < cand.length && ATT.kind.length < 16000; k++) {
    const q = cand[k]; if (!q[0] && rand() * step > 1) continue;
    addAtt(A_LIGHT, q[1], q[2], q[3], q[4], q[5], pickOne(LIGHT_COLS), 0);
  }
}
// bridges: deck cells over the gap, anchored on the banks and on piers
const PIERS = [];
for (const e of EDGES) {
  if (e.kind !== 'bridge') continue;
  const A = NODES[e.a];
  const b = newBuilding({ kind: 'bridge', x0: 0, z0: 0, w: 1, d: 1, h: 1, base: e.deckTop - 1, cx: 0, cz: 0, weak: rr(0.8, 1.1), edge: e });
  e.bridge = b;
  const s0 = Math.floor(e.g0 - 1), s1 = Math.ceil(e.g1 + 1);
  const y = e.deckTop - 1;
  let sx = 0, sz = 0, n = 0;
  for (let s = s0; s < s1; s++) {
    const pier = (s - s0) % 6 === 3;
    for (let o = -2; o < 2; o++) {
      const gx = e.horiz ? Math.floor(A.x + s + HALF) : Math.floor(A.x + HALF) + o;
      const gz = e.horiz ? Math.floor(A.z + HALF) + o : Math.floor(A.z + s + HALF);
      const wx = gx + 0.5 - HALF, wz = gz + 0.5 - HALF;
      const onLand = rawAt(wx, wz) >= LAND && terrainH(wx, wz) > y - 0.5;
      const c = addCell(gx, y, gz, b, 0x6a6d72 + ((rand() * 3) | 0) * 0x010101, M_PLAIN, onLand || pier);
      if (c >= 0 && (o === -2 || o === 1)) addAtt(A_RAIL, c, wx + (e.horiz ? 0 : (o < 0 ? -0.45 : 0.45)), y + 1, wz + (e.horiz ? (o < 0 ? -0.45 : 0.45) : 0), e.horiz ? 0 : Math.PI / 2, 0xd9d9d9, 0);
      if (pier && !onLand && (o === -1)) PIERS.push([e.horiz ? wx : wx + 0.5, e.horiz ? wz + 0.5 : wz, y, terrainH(wx, wz)]);
      sx += wx; sz += wz; n++;
    }
  }
  b.cx = sx / Math.max(1, n); b.cz = sz / Math.max(1, n);
  b.total = b.alive = b.cells.length;
  let anchors = 0; for (const c of b.cells) if (cellList[c * 7 + 6]) anchors++;
  b.ground = anchors;
}
// Moon/Mars: a rocket on the landing pad
for (const info of BLOCKINFO) {
  if (info.use !== 'pad') continue;
  const cx = info.ox + 6, cz = info.oz + 6;
  const L = Math.max(1, Math.round(hv[vI(cx, cz)]));
  const b = newBuilding({ kind: 'rocket', x0: cx - 1, z0: cz - 1, w: 3, d: 3, h: 16, base: L, cx: cx - HALF, cz: cz - HALF, weak: 1.3 });
  for (let k = 0; k < 16; k++) {
    const r = k < 12 ? 1 : 0;
    for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
      if (r && x !== cx && z !== cz && k > 1) continue;
      const col = k >= 12 ? 0xd62828 : k < 2 ? 0x555555 : (k % 4 === 0 ? 0x2b2d42 : 0xf4f4f4);
      addCell(x, L + k, z, b, col, M_PLAIN, k === 0);
    }
  }
  b.total = b.alive = b.cells.length; b.ground = 5;
  break;
}

// ---------------------------------------------------------------------------
//  Cell arrays & instanced meshes (4 wall styles)
// ---------------------------------------------------------------------------
// water maps keep spare cell slots so battleships can be launched during play
let NC = cellList.length / 7;
const CELL_SPARE = HAS_WATER ? (LOWQ ? 9000 : 18000) : 0, CAP = NC + CELL_SPARE;
const CX = new Int16Array(CAP), CY = new Int16Array(CAP), CZ = new Int16Array(CAP), CB = new Int32Array(CAP), CCOL = new Uint32Array(CAP);
const CM = new Uint8Array(CAP), CLI = new Int32Array(CAP), CANCH = new Uint8Array(CAP);
const alive = new Uint8Array(CAP).fill(1);
const stamp = new Uint32Array(CAP); let stampId = 0;
const meshCount = [0, 0, 0, 0];
for (let i = 0; i < NC; i++) {
  const o = i * 7;
  CX[i] = cellList[o]; CY[i] = cellList[o + 1]; CZ[i] = cellList[o + 2]; CB[i] = cellList[o + 3]; CCOL[i] = cellList[o + 4]; CM[i] = cellList[o + 5]; CANCH[i] = cellList[o + 6];
  CLI[i] = meshCount[CM[i]]++;
}
cellList.length = 0;
const cwx = i => CX[i] - HALF + 0.5, cwy = i => CY[i] + 0.5, cwz = i => CZ[i] - HALF + 0.5;
let TOPY = 10; for (let i = 0; i < NC; i++) if (CY[i] + 1 > TOPY) TOPY = CY[i] + 1;
for (const b of buildings) { let top = 0; for (const c of b.cells) top = Math.max(top, CY[c] + 1); b.top = top; }

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const wallTex = canvasTex(64, 64, g => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#dcdcdc'; g.fillRect(0, 54, 64, 10);
  for (const x of [7, 36]) {
    g.fillStyle = '#2f3c50'; g.fillRect(x, 12, 21, 32);
    g.fillStyle = '#56708f'; g.fillRect(x + 2, 14, 8, 28);
    g.fillStyle = '#eef'; g.fillRect(x, 27, 21, 2);
  }
});
const glassTex = canvasTex(64, 64, g => {
  g.fillStyle = '#e8eef3'; g.fillRect(0, 0, 64, 64);
  const gr = g.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, '#5d7f9f'); gr.addColorStop(0.5, '#33506d'); gr.addColorStop(1, '#4a6a88');
  g.fillStyle = gr; g.fillRect(2, 4, 60, 50);
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(4, 6, 14, 46);
  g.fillStyle = '#e8eef3'; g.fillRect(31, 4, 2, 50);
});
const shopTex = canvasTex(64, 64, g => {
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#26323d'; g.fillRect(3, 14, 58, 46);
  g.fillStyle = 'rgba(255,240,200,0.55)'; g.fillRect(6, 30, 52, 26);
  g.fillStyle = '#f4f1ea'; g.fillRect(30, 14, 3, 46);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(8, 16, 8, 40);
});
const plainTex = canvasTex(32, 32, g => {
  g.fillStyle = '#d4d4d4'; g.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 40; i++) { g.fillStyle = rand() < .5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)'; g.fillRect(rand() * 32, rand() * 32, 2, 2); }
});
const roofTex = canvasTex(32, 32, g => { g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#c9c9c9'; g.fillRect(2, 2, 28, 28); });
const glowTex = [
  canvasTex(64, 64, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; for (const x of [7, 36]) g.fillRect(x + 1, 13, 19, 30); }),
  canvasTex(64, 64, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ddd'; g.fillRect(3, 6, 27, 46); g.fillStyle = '#999'; g.fillRect(34, 6, 27, 46); }),
  canvasTex(64, 64, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.fillRect(6, 30, 52, 26); g.fillStyle = '#888'; g.fillRect(4, 16, 56, 12); }),
];
const windowMats = [];
function glowWindows(mat, tex) {
  mat.emissive = new THREE.Color(0xffd29a); mat.emissiveMap = tex; mat.emissiveIntensity = 0;
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_INSTANCING_COLOR
        float lum = dot(vColor, vec3(0.333));
        float hsh = fract(sin(dot(vColor, vec3(127.1, 311.7, 74.7))) * 43758.5453);
        totalEmissiveRadiance *= smoothstep(0.06, 0.16, lum) * step(0.38, hsh) * (0.7 + 0.6 * fract(hsh * 7.13));
      #endif`);
  };
  windowMats.push(mat);
}
const roofMat = new THREE.MeshLambertMaterial({ map: roofTex, color: FEST === 'christmas' && !PLANET.domes ? 0xffffff : 0xffffff });
if (FEST === 'christmas' && !PLANET.domes) { roofMat.map = canvasTex(32, 32, g => { g.fillStyle = '#e9eef4'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#f7f9fc'; g.fillRect(2, 2, 28, 28); }); }
const cellMeshes = [wallTex, glassTex, shopTex, plainTex].map((tex, m) => {
  const wall = new THREE.MeshLambertMaterial({ map: tex });
  if (m !== M_PLAIN) glowWindows(wall, glowTex[m]);
  const r = m === M_PLAIN ? new THREE.MeshLambertMaterial({ map: plainTex }) : roofMat;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [wall, wall, r, r, wall, wall], Math.max(1, meshCount[m] + (m === M_RES || m === M_PLAIN ? CELL_SPARE : 0)));
  mesh.count = meshCount[m];
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
});
{
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < NC; i++) {
    const mesh = cellMeshes[CM[i]];
    mtx.makeTranslation(cwx(i), cwy(i), cwz(i)); mesh.setMatrixAt(CLI[i], mtx);
    mesh.setColorAt(CLI[i], tmpC.setHex(CCOL[i]));
  }
  for (const m of cellMeshes) { m.computeBoundingSphere(); if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
const cellsDirty = [false, false, false, false];
const cellColDirty = [false, false, false, false];
function hideCell(i) { cellMeshes[CM[i]].setMatrixAt(CLI[i], ZERO_M); cellsDirty[CM[i]] = true; }
function tintCell(i, hex) { cellMeshes[CM[i]].setColorAt(CLI[i], tmpC.setHex(hex)); cellColDirty[CM[i]] = true; }

// ---------------------------------------------------------------------------
//  Attachment meshes
// ---------------------------------------------------------------------------
const NA = ATT.kind.length;
const attAlive = new Uint8Array(NA).fill(1), attPerson = new Int32Array(NA).fill(-1), attLocal = new Int32Array(NA), attMeshOf = new Array(NA);
const attHead = new Int32Array(CAP).fill(-1), attNext = new Int32Array(NA).fill(-1);
const balconies = [];
const LIGHTS = { mesh: null, ids: [] };
{
  const geoBal = mergeGeometries([
    new THREE.BoxGeometry(1, 0.1, 0.6).translate(0, 0.05, 0),
    new THREE.BoxGeometry(1, 0.45, 0.05).translate(0, 0.32, 0.28),
    new THREE.BoxGeometry(0.05, 0.45, 0.6).translate(-0.48, 0.32, 0),
    new THREE.BoxGeometry(0.05, 0.45, 0.6).translate(0.48, 0.32, 0),
  ]);
  const awnTex = canvasTex(32, 16, (g, w, h) => { for (let x = 0; x < w; x += 8) { g.fillStyle = '#ffffff'; g.fillRect(x, 0, 4, h); g.fillStyle = '#d9d9d9'; g.fillRect(x + 4, 0, 4, h); } });
  const geoAwn = new THREE.BoxGeometry(1, 0.06, 0.66).rotateX(0.32);
  const geoRail = new THREE.BoxGeometry(1, 0.5, 0.08).translate(0, 0.25, 0);
  const geoSign = new THREE.BoxGeometry(2.4, 0.42, 0.08);
  const counts = {};
  const key = a => ATT.kind[a] === A_SIGN ? 's' + ATT.mesh[a] : 'k' + ATT.kind[a];
  for (let a = 0; a < NA; a++) counts[key(a)] = (counts[key(a)] || 0) + 1;
  const meshes = {};
  const make = (k, geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, counts[k]); m.castShadow = true; m.receiveShadow = true; scene.add(m); meshes[k] = { m, n: 0 }; };
  if (counts.k0) make('k0', geoBal, new THREE.MeshLambertMaterial({ color: 0xffffff }));
  if (counts.k1) make('k1', geoAwn, new THREE.MeshLambertMaterial({ map: awnTex }));
  if (counts.k2) make('k2', geoRail, new THREE.MeshLambertMaterial({ color: 0xffffff }));
  if (counts.k4) { make('k4', new THREE.BoxGeometry(0.17, 0.17, 0.17), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); meshes.k4.m.castShadow = meshes.k4.m.receiveShadow = false; LIGHTS.mesh = meshes.k4.m; }
  for (let s = 0; s < SIGN_NAMES.length; s++) {
    const k = 's' + s; if (!counts[k]) continue;
    const tex = canvasTex(256, 48, (g, w, h) => {
      g.fillStyle = SIGN_BG[s % SIGN_BG.length]; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = '#ffffff'; g.font = 'bold 30px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(SIGN_NAMES[s], w / 2, h / 2 + 1, w - 16);
    });
    const side = new THREE.MeshLambertMaterial({ color: 0x333333 }), face = new THREE.MeshLambertMaterial({ map: tex });
    make(k, geoSign, [side, side, side, side, face, face]);
  }
  for (let a = 0; a < NA; a++) {
    const M = meshes[key(a)], c = ATT.cell[a];
    attLocal[a] = M.n++; attMeshOf[a] = M.m;
    dummy.position.set(ATT.x[a], ATT.y[a], ATT.z[a]); dummy.rotation.set(0, ATT.rot[a], 0); dummy.scale.setScalar(1); dummy.updateMatrix();
    M.m.setMatrixAt(attLocal[a], dummy.matrix);
    if (ATT.kind[a] !== A_SIGN) M.m.setColorAt(attLocal[a], tmpC.setHex(ATT.col[a]));
    attNext[a] = attHead[c]; attHead[c] = a;
    if (ATT.kind[a] === A_BAL) balconies.push(a);
    if (ATT.kind[a] === A_LIGHT) LIGHTS.ids.push(a);
  }
  for (const k in meshes) { const m = meshes[k].m; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
}
const attDirty = new Set();

// ---------------------------------------------------------------------------
//  Props: trees (broadleaf, pine, palm) and solar panels
// ---------------------------------------------------------------------------
const propList = []; // x, z, scale, kind, [yaw]
const K_TREE = 0, K_PINE = 1, K_PALM = 2, K_PANEL = 3, K_LAMP = 4, K_PUMPKIN = 5, K_SNOWMAN = 6, K_COW = 7, K_HAY = 8;
const roadMask = new Uint8Array(MAP * MAP);
for (const n of NODES) if (n.ok) for (let dz = -3; dz < 3; dz++) for (let dx = -3; dx < 3; dx++) { const gx = Math.floor(n.x + HALF) + dx, gz = Math.floor(n.z + HALF) + dz; if (gx >= 0 && gz >= 0 && gx < MAP && gz < MAP) roadMask[gz * MAP + gx] = 1; }
for (const e of EDGES) {
  if (e.kind === 'none') continue;
  const A = NODES[e.a];
  for (let s = 0; s <= e.len; s++) for (let o = -3; o < 3; o++) {
    const gx = Math.floor((e.horiz ? A.x + s : A.x + o + 0.5) + HALF), gz = Math.floor((e.horiz ? A.z + o + 0.5 : A.z + s) + HALF);
    if (gx >= 0 && gz >= 0 && gx < MAP && gz < MAP) roadMask[gz * MAP + gx] = 1;
  }
}
const treeKindAt = (x, z, h) => {
  if (TYPE === 'mountain') return h > 5 || rand() < 0.4 ? K_PINE : K_TREE;
  if ((TYPE === 'island' || TYPE === 'coastal' || TYPE === 'harbor') && h < 3.2) { const k = Math.round(z + HALF) * HV + Math.round(x + HALF); if (shoreMask && shoreMask[k]) return K_PALM; }
  return rand() < 0.15 ? K_PINE : K_TREE;
};
for (const info of BLOCKINFO) {
  const { ox, oz } = info;
  if (info.use === 'build' && !PLANET.domes) {
    for (let k = 1; k < BLOCK; k += 3) {
      for (const [x, z] of [[ox + k + 0.5, oz + 0.5], [ox + k + 0.5, oz + BLOCK - 0.5], [ox + 0.5, oz + k + 0.5], [ox + BLOCK - 0.5, oz + k + 0.5]]) {
        if (rand() < 0.4 && !occ[OI(Math.floor(x), Math.max(0, Math.round(terrainH(x - HALF, z - HALF))), Math.floor(z))]) propList.push([x - HALF, z - HALF, 0.8, TYPE === 'island' && rand() < 0.5 ? K_PALM : K_TREE]);
      }
    }
  } else if (info.use === 'field' || info.use === 'farm') {
    if (PLANET.domes) continue;
    const cows = info.use === 'farm' || info.pasture, n = cows ? 3 + (rand() * 6 | 0) : info.crop === '#d9c26a' || info.crop === '#c9a456' ? 6 + (rand() * 8 | 0) : 0;
    for (let t = 0; t < n; t++) {
      const tx = ox + rr(1.5, BLOCK - 1.5), tz = info.use === 'farm' ? oz + rr(7.2, 11) : oz + rr(1.5, BLOCK - 1.5);
      propList.push([tx - HALF, tz - HALF, cows ? rr(1.1, 1.3) : 1, cows ? K_COW : K_HAY, rand() * 6.28]);
    }
  } else if (info.use === 'park') {
    const n = PLANET.domes ? 10 : 22;
    for (let t = 0; t < n; t++) {
      const tx = ox + rr(1.6, BLOCK - 1.6), tz = oz + rr(1.6, BLOCK - 1.6);
      if (Math.hypot(tx - ox - BLOCK / 2, tz - oz - BLOCK / 2) < (info.feature ? 6.8 : 3)) continue;
      if (FEST === 'christmas' && !PLANET.domes && t % 5 === 0) { propList.push([tx - HALF, tz - HALF, rr(1, 1.3), K_SNOWMAN, rr(0, 6.28)]); continue; }
      propList.push([tx - HALF, tz - HALF, rr(0.8, 1.4), TYPE === 'island' && rand() < 0.4 ? K_PALM : rand() < 0.2 ? K_PINE : K_TREE]);
    }
  } else if (info.use === 'solar') {
    for (let z = oz + 1.5; z < oz + BLOCK - 1; z += 2.2) for (let x = ox + 1.5; x < ox + BLOCK - 1; x += 1.6) propList.push([x - HALF, z - HALF, 1, K_PANEL]);
  }
}
// street lamps along the sidewalks
for (const e of EDGES) {
  if (e.kind === 'none') continue;
  const A = NODES[e.a];
  for (let s = 4; s < e.len - 3; s += 7) {
    if (e.kind === 'bridge' && s > e.g0 - 1 && s < e.g1 + 1) continue;
    const side = ((s / 7) | 0) % 2 ? 1 : -1;
    const x = e.horiz ? A.x + s : A.x + side * 2.7, z = e.horiz ? A.z + side * 2.7 : A.z + s;
    if (rawAt(x, z) < LAND || (PLANET.domes && !domeAt(x, z, 0.95)) || (SMALL && Math.hypot(x, z) > 46)) continue;
    const gy = Math.max(0, Math.round(terrainH(x, z)));
    if (occ[OI(Math.floor(x + HALF), Math.min(MAXH - 1, gy), Math.floor(z + HALF))]) continue;
    propList.push([x, z, 1, K_LAMP, e.horiz ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2)]);
  }
}
// Halloween pumpkins by the front doors
if (FEST === 'halloween') for (const b of buildings) for (const [dx, dz] of b.doors) if (rand() < 0.55) propList.push([dx + rr(-0.8, 0.8), dz + rr(-0.4, 0.4), rr(1, 1.5), K_PUMPKIN, rr(-0.5, 0.5) + Math.PI / 4]);
if (FEST === 'christmas' && !PLANET.domes) for (const b of buildings) if (b.kind === 'res' && b.doors.length && rand() < 0.2) { const [dx, dz] = b.doors[0]; propList.push([dx + rr(-1.2, 1.2), dz + rr(-0.6, 0.6), 0.9, K_SNOWMAN, rr(0, 6.28)]); }
if (!PLANET.domes) { // countryside: woods on dry land outside town
  for (let n = 0; n < 6000 && propList.length < 2600; n++) {
    const x = rr(-HALF + 1, HALF - 1), z = rr(-HALF + 1, HALF - 1);
    const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
    if (roadMask[gz * MAP + gx] || inAirport(x, z)) continue;
    if ([...FLAKS, ...GUNS, ...MORTARS].some(b => Math.abs(b.cx - x) < 4 && Math.abs(b.cz - z) < 4)) continue;   // keep the D-Day gun pits in the open
    const inTown = Math.abs(x) < CITY / 2 - 1 && Math.abs(z) < CITY / 2 - 1;
    if (inTown) { const bi = BLOCKINFO.find(b => gx >= b.ox && gx < b.ox + BLOCK && gz >= b.oz && gz < b.oz + BLOCK); if (!bi || bi.use !== 'empty') continue; }
    const h = terrainH(x, z);
    if (h < LAND + 0.2 || h > 30) continue;
    if (slopeAt(Math.round(x + HALF), Math.round(z + HALF)) > 1.1) continue;
    if (fbm(x / 22, z / 22, 2) < -0.08 && rand() < 0.85) continue;
    propList.push([x, z, rr(0.8, 1.5), treeKindAt(x, z, h)]);
  }
}
const NPROP = propList.length;
const prX = new Float32Array(NPROP), prZ = new Float32Array(NPROP), prY = new Float32Array(NPROP), prS = new Float32Array(NPROP), prK = new Uint8Array(NPROP), prL = new Int32Array(NPROP), prAlive = new Uint8Array(NPROP).fill(1);
const PROP_MESH = [];
{
  const cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < NPROP; i++) { const p = propList[i]; prX[i] = p[0]; prZ[i] = p[1]; prS[i] = p[2]; prK[i] = p[3]; prY[i] = terrainH(p[0], p[1]); prL[i] = cnt[prK[i]]++; }
  const defs = [
    [new THREE.CylinderGeometry(0.1, 0.14, 0.9, 5).translate(0, 0.45, 0), 0x6b4a2f, new THREE.IcosahedronGeometry(0.62, 0).translate(0, 1.35, 0), true],
    [new THREE.CylinderGeometry(0.09, 0.12, 0.6, 5).translate(0, 0.3, 0), 0x5a3e28, mergeGeometries([new THREE.ConeGeometry(0.6, 1.1, 6).translate(0, 1.0, 0), new THREE.ConeGeometry(0.45, 0.9, 6).translate(0, 1.6, 0)]), true],
    [new THREE.CylinderGeometry(0.07, 0.11, 1.9, 5).translate(0, 0.95, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.12, 0, 0, 0)), 0x8a6a45, new THREE.ConeGeometry(0.85, 0.35, 7).translate(0, 1.95, 0), true],
    [new THREE.CylinderGeometry(0.05, 0.05, 0.6, 4).translate(0, 0.3, 0), 0x9a9a9a, new THREE.BoxGeometry(1.4, 0.05, 0.9).rotateX(-0.5).translate(0, 0.65, 0), false],
    // street lamp: pole + arm, glowing head
    [mergeGeometries([new THREE.CylinderGeometry(0.06, 0.08, 2.5, 5).translate(0, 1.25, 0), new THREE.BoxGeometry(0.08, 0.08, 0.75).translate(0, 2.45, 0.35)]), 0x3a3f46,
      new THREE.BoxGeometry(0.28, 0.1, 0.36).translate(0, 2.38, 0.68), false, 0xfff2c8],
    // pumpkin (glows at night) + stem
    [new THREE.SphereGeometry(0.34, 8, 6).scale(1, 0.78, 1).translate(0, 0.27, 0), 0xf77f00, new THREE.CylinderGeometry(0.04, 0.05, 0.16, 4).translate(0, 0.58, 0), false, 0x3d6b22],
    // snowman + hat
    [mergeGeometries([new THREE.SphereGeometry(0.42, 8, 6).translate(0, 0.4, 0), new THREE.SphereGeometry(0.3, 8, 6).translate(0, 1.0, 0), new THREE.SphereGeometry(0.21, 8, 6).translate(0, 1.43, 0)]), 0xf4f7fb,
      mergeGeometries([new THREE.CylinderGeometry(0.17, 0.17, 0.26, 8).translate(0, 1.72, 0), new THREE.CylinderGeometry(0.25, 0.25, 0.03, 8).translate(0, 1.6, 0), new THREE.ConeGeometry(0.05, 0.22, 5).rotateX(Math.PI / 2).translate(0, 1.43, 0.27)]), false, 0x1a1a1a],
    // cow: body/head + legs, spots, muzzle
    [mergeGeometries([new THREE.BoxGeometry(0.5, 0.42, 0.95).translate(0, 0.62, 0), new THREE.BoxGeometry(0.32, 0.3, 0.34).translate(0, 0.82, 0.58)]), 0xf3efe4,
      mergeGeometries([...[[-0.17, 0.32], [0.17, 0.32], [-0.17, -0.32], [0.17, -0.32]].map(([x, z]) => new THREE.BoxGeometry(0.11, 0.42, 0.11).translate(x, 0.21, z)),
        new THREE.BoxGeometry(0.52, 0.22, 0.3).translate(0, 0.66, -0.12), new THREE.BoxGeometry(0.2, 0.12, 0.1).translate(0, 0.74, 0.76)]), false, 0x26221f],
    // hay bale
    [new THREE.CylinderGeometry(0.42, 0.42, 0.85, 10).rotateZ(Math.PI / 2).translate(0, 0.42, 0), 0xd9b44a, new THREE.CylinderGeometry(0.43, 0.43, 0.06, 10).rotateZ(Math.PI / 2).translate(0, 0.42, 0), false, 0xb08a30],
  ];
  defs.forEach(([g1, c1, g2, crownColored, c2], k) => {
    const n = Math.max(1, cnt[k]);
    const a = new THREE.InstancedMesh(g1, new THREE.MeshLambertMaterial({ color: c1 }), n);
    const b = new THREE.InstancedMesh(g2, new THREE.MeshLambertMaterial({ color: c2 !== undefined ? c2 : k === K_PANEL ? 0x1d2f5a : 0xffffff, flatShading: true }), n);
    a.count = b.count = cnt[k]; a.castShadow = b.castShadow = true; b.receiveShadow = k === K_PANEL;
    scene.add(a, b); PROP_MESH.push([a, b, crownColored]);
  });
  for (let i = 0; i < NPROP; i++) {
    const [a, b, cc] = PROP_MESH[prK[i]];
    const yaw = propList[i][4] !== undefined ? propList[i][4] : prK[i] === K_PANEL ? 0 : rand() * 6;
    dummy.position.set(prX[i], prY[i] - 0.05, prZ[i]); dummy.rotation.set(0, yaw, 0); dummy.scale.setScalar(prS[i]); dummy.updateMatrix();
    a.setMatrixAt(prL[i], dummy.matrix); b.setMatrixAt(prL[i], dummy.matrix);
    if (cc && FEST === 'christmas' && !PLANET.domes) b.setColorAt(prL[i], tmpC.setHSL(rr(0.3, 0.4), rr(0.1, 0.25), rr(0.78, 0.9)));
    else if (cc) b.setColorAt(prL[i], prK[i] === K_PINE ? tmpC.setHSL(rr(0.3, 0.38), rr(0.35, 0.5), rr(0.2, 0.28)) : prK[i] === K_PALM ? tmpC.setHSL(rr(0.22, 0.3), rr(0.5, 0.65), rr(0.32, 0.42)) : tmpC.setHSL(rr(0.24, 0.33), rr(0.4, 0.6), rr(0.28, 0.4)));
  }
  for (const [a, b] of PROP_MESH) { a.computeBoundingSphere(); b.computeBoundingSphere(); if (b.instanceColor) b.instanceColor.needsUpdate = true; }
}
// bucket grid for prop lookups
const PB = 8, PBN = MAP / PB;
const propBuckets = Array.from({ length: PBN * PBN }, () => []);
for (let i = 0; i < NPROP; i++) {
  const bx = clamp(Math.floor((prX[i] + HALF) / PB), 0, PBN - 1), bz = clamp(Math.floor((prZ[i] + HALF) / PB), 0, PBN - 1);
  propBuckets[bz * PBN + bx].push(i);
}
function propsNear(x, z, r, fn) {
  const r2 = r * r;
  const bx0 = clamp(Math.floor((x - r + HALF) / PB), 0, PBN - 1), bx1 = clamp(Math.floor((x + r + HALF) / PB), 0, PBN - 1);
  const bz0 = clamp(Math.floor((z - r + HALF) / PB), 0, PBN - 1), bz1 = clamp(Math.floor((z + r + HALF) / PB), 0, PBN - 1);
  for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) for (const i of propBuckets[bz * PBN + bx]) {
    if (!prAlive[i]) continue;
    const dx = prX[i] - x, dz = prZ[i] - z; if (dx * dx + dz * dz < r2) fn(i);
  }
}
let propsDirty = false;

// ---------------------------------------------------------------------------
//  Domes, bridge piers
// ---------------------------------------------------------------------------
{
  const glass = new THREE.MeshPhongMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.16, shininess: 120, specular: 0xffffff, depthWrite: false, side: THREE.DoubleSide });
  const frameMat = new THREE.LineBasicMaterial({ color: 0xe8f2ff, transparent: true, opacity: 0.42 });
  for (const d of DOMES) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass); shell.renderOrder = 2;
    const frame = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2)), frameMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 64).rotateX(Math.PI / 2), lam(0xcfd6dc));
    g.add(shell, frame, ring);
    g.position.set(d.cx, d.by, d.cz); g.scale.set(d.rx, d.H, d.rz);
    scene.add(g); d.mesh = g;
  }
}
if (PIERS.length) {
  const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.7, 1, 8).translate(0, 0.5, 0), lam(0x8d8f93), PIERS.length);
  PIERS.forEach(([x, z, top, bot], i) => { dummy.position.set(x, bot - 0.5, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, Math.max(0.5, top - bot + 0.5), 1); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix); });
  pm.castShadow = true; scene.add(pm);
}

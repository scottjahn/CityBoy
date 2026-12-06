// CityBoy — navy maps: voxel warships with crews walking the decks.
// Battle fleet, carrier strike group, age of sail, and Pearl Harbor (Battleship Row off Ford Island).
// Ships are buildings made of cells, so every weapon can chew through them. Badly hurt ships sink.
'use strict';

const NAVY = !!(CITY_TYPES[TYPE] && CITY_TYPES[TYPE].navy);
const DDAY_BEACH = 20;   // D-Day: city blocks closer than this to the shoreline are left as open beach
const BUNKERS = [];
const FLAKS = [];   // D-Day flak pits
const GUNS = [];    // D-Day artillery positions
const MORTARS = []; // D-Day mortar pits
const OPEN_SEA = NAVY && TYPE !== 'harbor';
const DECK = new Int16Array(MAP * MAP);   // walkable deck height per grid column (0 = no deck)
const ships = [];

// ---------------------------------------------------------------------------
//  Terrain for the navy maps (called from terrainRaw)
// ---------------------------------------------------------------------------
const FORD = { x: 0, z: -6, rx: 19, rz: 10 };   // Ford Island, in the middle of the harbor
const ISLETS = [[-190, -150, 40, 14], [210, 60, 30, 9], [-60, 230, 34, 11]];
function harborWet(x, z) {
  const e = (cx, cz, rx, rz) => 1 - Math.hypot((x - cx) / rx, (z - cz) / rz);
  let w = Math.max(e(4, 4, 62, 40), e(48, -40, 24, 24), e(-52, -22, 22, 30), e(-18, -58, 22, 18));
  const chx = 8 + Math.sin(z / 26) * 5;          // the entrance channel out to the ocean
  if (z > 8) w = Math.max(w, (1 - Math.abs(x - chx) / 11) * 0.6 * smoothstep(8, 24, z));
  const fi = e(FORD.x, FORD.z, FORD.rx, FORD.rz);
  if (fi > 0) w = -fi;
  return w;
}
function navyTerrain(x, z) {
  const r = Math.hypot(x, z);
  if (TYPE === 'harbor') {
    const w = harborWet(x, z);
    if (w > 0) return Math.max(-7.5, 0.9 - w * 45) + fbm(x / 20, z / 20, 2) * 0.3;
    let h = 1.3 + Math.min(-w, 0.3) * 2 + fbm(x / 30, z / 30, 2) * 0.25;
    h += smoothstep(95, 170, r) * (10 + fbm(x / 45 + 3, z / 45, 4) * 18);   // green mountains inland
    return h;
  }
  // open ocean, with a few rocky islets out on the horizon
  let h = -9 + fbm(x / 40, z / 40, 3) * 1.2;
  if (MAPT === 'midway') {   // the atoll: a ring reef just awash, Sand Island and Eastern Island inside it
    const ring = Math.abs(Math.hypot(x / 1.25, z) - 15);
    if (ring < 4) h = Math.max(h, -0.6 - ring * 1.6 + fbm(x / 6, z / 6, 2) * 0.4);
    for (const [ix, iz, R] of [[-7, 1, 8], [9, 3, 5]]) { const d = Math.hypot((x - ix) / 1.3, z - iz); if (d < R) h = Math.max(h, 1.5 * Math.pow(1 - d / R, 0.5) - 0.2 + fbm(x / 5, z / 5, 2) * 0.2); }
    return h;
  }
  for (const [ix, iz, R, H] of ISLETS) { const d = Math.hypot(x - ix, z - iz); if (d < R) h = Math.max(h, -9 + (H + 9) * Math.pow(1 - d / R, 1.3) + fbm(x / 8, z / 8, 2) * 1.5); }
  return h;
}

// ---------------------------------------------------------------------------
//  Ship designs: each draws into a local grid (u = along, bow at +u; v = across; y = up from the waterline)
// ---------------------------------------------------------------------------
const HAZE = 0x8a929a, HAZE2 = 0x737b83, GUNC = 0x3c4146, TEAK = 0xb69466, BOOT = 0x26282c, MODERN = 0x9aa1a8, CARRIER_DECK = 0x4b5056;
const WOOD = 0x6b4423, WOOD_D = 0x4a2e17, PLANK = 0xa07c50, SAIL_W = 0xf1ecdf, SAIL_B = 0x2a2a2a, GOLD = 0xc9a227;
function shipCtx(L) {
  const u0 = -Math.floor(L / 2);
  const S = {
    L, u0, cells: new Map(), walk: new Map(),
    at: t => u0 + Math.round(t * (L - 1)),
    set(u, v, y, col, mesh = M_PLAIN, anchor = false) { y = Math.round(y); if (y < 0) return; S.cells.set(`${Math.round(u)},${Math.round(v)},${y}`, [Math.round(u), Math.round(v), y, col, mesh, anchor]); },
    box(ua, ub, va, vb, ya, yb, col, mesh = M_PLAIN) {
      for (let u = Math.min(ua, ub); u <= Math.max(ua, ub); u++) for (let v = Math.min(va, vb); v <= Math.max(va, vb); v++) for (let y = ya; y <= yb; y++) S.set(u, v, y, col, mesh);
    },
    top: u => S.tops.get(u) || 0, tops: new Map(),
    // hull: solid below the deck, tapering to a bow; the waterline row is the keel anchor
    hull({ B, F, sheer = 1, bowT = 0.74, col = HAZE, deck = TEAK, boot = BOOT, sternW = 0.85, castle = 0, castleT = 0.2 }) {
      const hb = B / 2;
      for (let u = u0; u < u0 + L; u++) {
        const t = (u - u0 + 0.5) / L;
        let w = hb;
        if (t > bowT) w = hb * Math.sqrt(Math.max(0, 1 - Math.pow((t - bowT) / (1 - bowT), 1.7)));
        else if (t < 0.07) w = hb * sternW;
        const top = F + (t > 0.8 ? sheer : 0) + (t < castleT ? castle : 0);
        const vw = Math.max(0, Math.floor(w - 0.15));
        for (let v = -vw; v <= vw; v++) {
          for (let y = 0; y < top; y++) {
            const edge = Math.abs(v) === vw;
            S.set(u, v, y, y === 0 ? boot : y === top - 1 && !edge ? deck : col, M_PLAIN, y === 0);
          }
          S.walk.set(`${u},${v}`, top);
        }
        S.tops.set(u, top);
      }
    },
    turret(t, size, barrels, len, dir, raise = 0, col = HAZE2) {
      const u = S.at(t), h = Math.floor(size / 2), y = S.top(u) + raise;
      if (raise) S.box(u - h + 1, u + h - 1, -h + 1, h - 1, S.top(u), y - 1, col);   // barbette
      S.box(u - h, u - h + size - 1, -h, -h + size - 1, y, y + 1, col);
      const offs = barrels === 1 ? [0] : barrels === 2 ? [-1, 1] : [-1, 0, 1];
      const front = dir > 0 ? u - h + size - 1 : u - h;
      for (const v of offs) for (let k = 1; k <= len; k++) S.set(front + dir * k, v, y + 1, GUNC);
    },
    funnel(t, w, h, rake = 0, col = HAZE2) {
      const u = S.at(t), y0 = S.top(u);
      for (let k = 0; k < h; k++) { const du = Math.floor(k * rake); S.box(u - du, u - du + w - 1, -1, 1, y0 + k, y0 + k, k === h - 1 ? 0x222222 : col); }
    },
    mast(t, h, yard = 2, col = HAZE2, v = 0, y0 = null) {
      const u = S.at(t), b = y0 === null ? S.top(u) : y0;
      for (let k = 0; k < h; k++) S.set(u, v, b + k, col);
      if (yard) for (let k = -yard; k <= yard; k++) S.set(u, v + k, b + h - 2, col);
      return b + h;
    },
    // cage (lattice) mast: a 3x3 tower with only the corners filled, and a fighting top
    cage(t, h) {
      const u = S.at(t), b = S.top(u);
      for (let k = 0; k < h; k++) for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if ((k + du + dv) % 2 === 0 || k % 3 === 0) S.set(u + du, dv, b + k, HAZE2);
      S.box(u - 1, u + 1, -1, 1, b + h, b + h + 1, HAZE);
    },
    jet(u, v, y) { // a parked fighter, nose toward the bow
      const c = 0x9aa3ab;
      S.set(u, v, y, c); S.set(u + 1, v, y, c); S.set(u - 1, v, y, c); S.set(u, v - 1, y, c); S.set(u, v + 1, y, c); S.set(u - 1, v, y + 1, c);
    },
  };
  return S;
}

const SHIP_TYPES = {
  // --- battleships -----------------------------------------------------------
  dread: { name: 'Battleship', L: 44, B: 9, build(S, o) {
    S.hull({ B: 9, F: 4 });
    S.turret(0.88, 3, 2, 4, 1); S.turret(0.78, 3, 2, 4, 1, 1);
    S.turret(0.2, 3, 2, 4, -1, 1); S.turret(0.1, 3, 2, 4, -1);
    const ub = S.at(0.62), y = S.top(ub);
    S.box(ub - 2, ub + 2, -3, 3, y, y + 1, HAZE, M_RES); S.box(ub - 1, ub + 1, -2, 2, y + 2, y + 3, HAZE, M_RES);
    if (o.cage) { S.cage(0.64, 11); S.cage(0.32, 9); }
    else { const top = S.mast(0.64, 11, 0); S.box(S.at(0.64) - 1, S.at(0.64) + 1, -1, 1, top - 1, top, HAZE); S.mast(0.33, 8); }
    S.funnel(0.5, 2, 6); S.funnel(0.43, 2, 6);
    const ua = S.at(0.36); S.box(ua - 1, ua + 1, -2, 2, S.top(ua), S.top(ua) + 1, HAZE, M_RES);
    for (const v of [-3, 3]) S.box(S.at(0.46), S.at(0.47), v, v, S.top(S.at(0.46)), S.top(S.at(0.46)), 0xe8e8e8);
  } },
  fast: { name: 'Fast battleship', L: 52, B: 9, build(S) {
    S.hull({ B: 9, F: 4, sheer: 1 });
    S.turret(0.86, 3, 3, 5, 1); S.turret(0.76, 3, 3, 5, 1, 1); S.turret(0.18, 3, 3, 5, -1);
    const ub = S.at(0.62), y = S.top(ub);
    S.box(ub - 3, ub + 2, -3, 3, y, y + 2, HAZE, M_RES); S.box(ub - 2, ub + 1, -2, 2, y + 3, y + 5, HAZE, M_RES); S.box(ub - 1, ub, -1, 1, y + 6, y + 8, HAZE);
    S.mast(0.61, 13, 2, HAZE2, 0, y);
    S.funnel(0.5, 2, 6); S.funnel(0.42, 2, 6);
    const ua = S.at(0.32); S.box(ua - 2, ua + 1, -2, 2, S.top(ua), S.top(ua) + 2, HAZE, M_RES); S.mast(0.32, 6, 1, HAZE2, 0, S.top(ua) + 3);
    for (const t of [0.3, 0.38, 0.55, 0.7]) for (const v of [-4, 4]) { const u = S.at(t); S.box(u, u, v, v, S.top(u), S.top(u), HAZE2); S.set(u + 1, v, S.top(u), GUNC); }
  } },
  super: { name: 'Super battleship', L: 58, B: 11, build(S) {
    S.hull({ B: 11, F: 5, sheer: 1, bowT: 0.72 });
    S.turret(0.85, 4, 3, 6, 1); S.turret(0.74, 4, 3, 6, 1, 1); S.turret(0.18, 4, 3, 6, -1);
    // pagoda tower
    const ub = S.at(0.6); let y = S.top(ub);
    for (const [w, d, h] of [[3, 4, 2], [2, 3, 3], [2, 2, 3], [1, 2, 3], [1, 1, 3]]) { S.box(ub - d, ub + d - 1, -w, w, y, y + h - 1, HAZE, M_RES); y += h; }
    S.box(ub - 1, ub, -3, 3, y, y, HAZE2);                   // rangefinder
    S.mast(0.6, 4, 1, HAZE2, 0, y + 1);
    // raked funnel
    S.funnel(0.49, 3, 8, 0.4);
    const ua = S.at(0.3); S.box(ua - 2, ua + 2, -2, 2, S.top(ua), S.top(ua) + 2, HAZE, M_RES); S.mast(0.3, 7, 2, HAZE2, 0, S.top(ua) + 3);
    for (const t of [0.34, 0.42, 0.66, 0.7]) for (const v of [-5, 5]) { const u = S.at(t); S.set(u, v, S.top(u), HAZE2); S.set(u + 1, v, S.top(u), GUNC); }
  } },
  bcruiser: { name: 'Battlecruiser', L: 46, B: 7, build(S) {
    S.hull({ B: 7, F: 4, bowT: 0.7 });
    S.turret(0.87, 3, 2, 4, 1); S.turret(0.78, 3, 2, 4, 1, 1); S.turret(0.22, 3, 2, 4, -1, 1); S.turret(0.12, 3, 2, 4, -1);
    const ub = S.at(0.66), y = S.top(ub);
    S.box(ub - 1, ub + 1, -2, 2, y, y + 2, HAZE, M_RES); S.box(ub - 1, ub, -1, 1, y + 3, y + 4, HAZE);
    S.mast(0.66, 12, 2, HAZE2, 0, y);
    S.funnel(0.56, 2, 5); S.funnel(0.48, 2, 5); S.funnel(0.4, 2, 5);
    S.mast(0.3, 8);
  } },
  // --- modern carrier group --------------------------------------------------
  carrier: { name: 'Aircraft carrier', L: 66, B: 13, build(S, o = {}) {
    const ww2 = !!o.ww2, deckC = ww2 ? 0x8c6c48 : CARRIER_DECK;   // WW2 flattops had wooden flight decks
    S.hull({ B: 9, F: 5, sheer: 0, bowT: 0.8, col: ww2 ? HAZE : MODERN, deck: ww2 ? HAZE : MODERN });
    const y = 5;
    for (let u = S.u0 + 1; u < S.u0 + S.L; u++) {
      const t = (u - S.u0) / S.L;
      let vl = -6, vr = 6;
      if (!ww2 && t > 0.12 && t < 0.6) vl = -6 - Math.round(2.5 * Math.sin((t - 0.12) / 0.48 * Math.PI));   // angled deck sponson
      if (t > 0.88) { const k = Math.round((t - 0.88) / 0.12 * 4); vl += k; vr -= k; }
      for (let v = vl; v <= vr; v++) {
        let c = deckC;
        if (v === 0 && (u & 1) && (ww2 || t > 0.6)) c = 0xe8e8e8;                                    // bow centreline
        if (!ww2 && t < 0.6 && Math.abs(v - Math.round(-1 - (0.6 - t) * 6)) < 1 && (u & 1)) c = 0xe8e8e8; // angled landing line
        if (Math.abs(v) === Math.max(-vl, vr) && t < 0.6 && v < 0 && v === vl) c = 0xd9c14a;
        S.set(u, v, y, c);
        S.walk.set(`${u},${v}`, y + 1);
      }
      S.tops.set(u, y + 1);
    }
    // island on the starboard side
    const ua = S.at(0.56), ub2 = S.at(0.68);
    S.box(ua, ub2, 5, 6, y + 1, y + 5, MODERN, M_RES); S.box(ua + 2, ub2 - 1, 5, 6, y + 6, y + 7, MODERN, M_RES);
    S.mast(0.64, 6, 2, 0x5c636a, 6, y + 8);
    S.set(S.at(0.6), 5, y + 8, 0x222222);
    // parked jets along the bow and stern
    for (const [t, v] of [[0.92, 3], [0.86, 3], [0.8, 3], [0.74, 4], [0.24, 3], [0.18, 3], [0.12, 3], [0.06, 3], [0.18, -3], [0.06, -3]]) S.jet(S.at(t), v, y + 1);
  } },
  cruiser: { name: 'Guided-missile cruiser', L: 34, B: 7, build(S) {
    S.hull({ B: 7, F: 3, col: MODERN, deck: 0x6c737a });
    S.turret(0.88, 2, 1, 3, 1, 0, MODERN); S.turret(0.12, 2, 1, 3, -1, 0, MODERN);
    for (const t of [0.78, 0.22]) { const u = S.at(t); S.box(u - 1, u + 1, -2, 2, S.top(u), S.top(u), 0x3a3f44); }
    const ua = S.at(0.6); S.box(ua - 3, ua + 2, -2, 2, S.top(ua), S.top(ua) + 3, MODERN, M_RES);
    S.mast(0.6, 6, 2, 0x5c636a, 0, S.top(ua) + 4);
    const ub = S.at(0.36); S.box(ub - 2, ub + 2, -2, 2, S.top(ub), S.top(ub) + 2, MODERN, M_RES); S.mast(0.36, 4, 1, 0x5c636a, 0, S.top(ub) + 3);
  } },
  destroyer: { name: 'Destroyer', L: 28, B: 5, build(S) {
    S.hull({ B: 5, F: 3, col: MODERN, deck: 0x6c737a });
    S.turret(0.86, 2, 1, 3, 1, 0, MODERN);
    const uv = S.at(0.74); S.box(uv, uv + 1, -1, 1, S.top(uv), S.top(uv), 0x3a3f44);
    const ua = S.at(0.56); S.box(ua - 2, ua + 2, -2, 2, S.top(ua), S.top(ua) + 2, MODERN, M_RES);
    S.mast(0.56, 5, 2, 0x5c636a, 0, S.top(ua) + 3);
    S.funnel(0.42, 2, 3, 0, MODERN);
    for (let u = S.at(0.02); u <= S.at(0.2); u++) S.set(u, 0, S.top(u) - 1, 0xe8e8e8);   // helo deck line
  } },
  frigate: { name: 'Frigate', L: 24, B: 5, build(S) {
    S.hull({ B: 5, F: 3, col: MODERN, deck: 0x6c737a });
    S.turret(0.84, 2, 1, 2, 1, 0, MODERN);
    const ua = S.at(0.55); S.box(ua - 2, ua + 3, -2, 2, S.top(ua), S.top(ua) + 2, MODERN, M_RES);
    S.mast(0.58, 5, 1, 0x5c636a, 0, S.top(ua) + 3);
  } },
  sub: { name: 'Submarine', L: 26, B: 3, build(S) {
    S.hull({ B: 3.2, F: 2, sheer: 0, bowT: 0.85, col: 0x24282c, deck: 0x2c3034, boot: 0x1a1c1f, sternW: 0.6 });
    const u = S.at(0.66); S.box(u - 1, u + 1, 0, 0, 2, 4, 0x24282c); S.set(u, -1, 4, 0x24282c); S.set(u, 1, 4, 0x24282c);
    S.set(S.at(0.02), 0, 2, 0x24282c); S.set(S.at(0.02), 0, 3, 0x24282c);
  } },
  // --- age of sail ------------------------------------------------------------
  galleon: { name: 'Galleon', L: 26, B: 7, build(S, o) { sailShip(S, o, 7, [[0.3, 15], [0.55, 18], [0.78, 13]], 3); } },
  sloop: { name: 'Sloop', L: 18, B: 5, build(S, o) { sailShip(S, o, 5, [[0.42, 13], [0.7, 11]], 2); } },
};
function sailShip(S, o, B, masts, castle) {
  S.hull({ B, F: 3, sheer: 1, bowT: 0.68, col: WOOD, deck: PLANK, boot: WOOD_D, sternW: 0.95, castle, castleT: 0.2 });
  // gun ports and a gilded stripe
  for (const [key, c] of S.cells) {
    const [u, v, y] = c, vw = Math.floor(B / 2 - 0.15);
    if (Math.abs(v) >= vw - 0.5 && y === 1 && (u & 1)) c[3] = 0x151515;
    if (Math.abs(v) >= vw - 0.5 && y === 2) c[3] = GOLD;
  }
  // stern castle windows
  const us = S.at(0.01); for (let v = -1; v <= 1; v++) S.set(us - 1, v, 3 + castle - 2, 0xffd88a, M_RES);
  const sail = o.pirate ? SAIL_B : SAIL_W, flag = o.pirate ? 0x111111 : 0xd62828;
  for (const [t, h] of masts) {
    const u = S.at(t), b = S.top(u);
    for (let k = 0; k < h; k++) S.set(u, 0, b + k, WOOD_D);
    // square sails, getting narrower toward the top, hung just forward of the mast
    let y = b + 3, w = Math.floor(B / 2) + 1;
    while (y + 3 < b + h) { for (let v = -w; v <= w; v++) for (let k = 0; k < 3; k++) S.set(u + 1, v, y + k, sail); S.set(u + 1, -w - 1, y + 2, WOOD_D); S.set(u + 1, w + 1, y + 2, WOOD_D); y += 4; w = Math.max(1, w - 1); }
    S.set(u, 0, b + h, flag); S.set(u - 1, 0, b + h, flag);
  }
  const ub = S.u0 + S.L - 1; for (let k = 1; k <= 5; k++) S.set(ub + k, 0, S.top(ub) + Math.floor(k * 0.6), WOOD_D);   // bowsprit
  if (o.pirate) S.set(S.at(0.55) - 1, 0, S.top(S.at(0.55)) + masts[1][1] - 1, 0xf4f4f4);   // the skull & crossbones (well, a white square)
}

// ---------------------------------------------------------------------------
//  Placing ships: validate the footprint (in the map, in deep enough water, not touching another ship)
// ---------------------------------------------------------------------------
const shipMask = new Uint8Array(MAP * MAP);
function placeShip(kind, wx, wz, axis, sgn, opt = {}) {
  const T = SHIP_TYPES[kind];
  let S = opt.S;
  if (!S) { S = shipCtx(T.L); T.build(S, opt); }
  const cx = Math.round(wx + HALF), cz = Math.round(wz + HALF);
  const toG = (u, v) => axis === 'x' ? [cx + sgn * u, cz + sgn * v] : [cx - sgn * v, cz + sgn * u];
  const cols = new Set();
  for (const [u, v] of S.cells.values()) {
    const [gx, gz] = toG(u, v);
    if (gx < 2 || gz < 2 || gx >= MAP - 2 || gz >= MAP - 2) return null;
    const k = gz * MAP + gx;
    if (!cols.has(k)) {
      if (shipMask[k] || rawAt(gx + 0.5 - HALF, gz + 0.5 - HALF) > -1.2) return null;
      for (let y = 0; y < 4; y++) if (occ[OI(gx, y, gz)]) return null;
      cols.add(k);
    }
  }
  // mark the footprint plus a margin so ships don't touch
  for (const k of cols) { const gx = k % MAP, gz = (k / MAP) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) shipMask[(gz + dz) * MAP + gx + dx] = 1; }
  let x0 = MAP, z0 = MAP, x1 = 0, z1 = 0, top = 0;
  for (const k of cols) { const gx = k % MAP, gz = (k / MAP) | 0; x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); z0 = Math.min(z0, gz); z1 = Math.max(z1, gz); }
  const b = newBuilding({ kind: 'ship', ship: kind, shipName: T.name, x0, z0, w: x1 - x0 + 1, d: z1 - z0 + 1, base: 0, cx: wx, cz: wz, weak: rr(0.9, 1.2), axis, sgn, pirate: !!opt.pirate });
  const base = new THREE.Color(), tint = opt.tint !== undefined ? new THREE.Color(opt.tint) : null;
  for (const [u, v, y, col, mesh, anchor] of S.cells.values()) {
    const [gx, gz] = toG(u, v);
    base.setHex(col); if (tint) base.lerp(tint, 0.3);
    base.multiplyScalar(1 + rr(-0.04, 0.04));
    addCell(gx, y, gz, b, base.getHex(), mesh, anchor);
    top = Math.max(top, y + 1);
  }
  b.top = top; b.h = top;
  b.total = b.alive = b.cells.length;
  let anchors = 0; for (const c of b.cells) if (cellList[(c - cellBase) * 7 + 6]) anchors++;
  b.ground = anchors; b.keelLost = 0;
  b.occ = Math.round(b.cells.length * 0.06);   // crew below decks
  b.deckCols = [];
  for (const [key, h] of S.walk) {
    const [u, v] = key.split(',').map(Number), [gx, gz] = toG(u, v);
    DECK[gz * MAP + gx] = h; b.deckCols.push(gz * MAP + gx);
  }
  // hatches: crew come up here when the ship is hit
  for (let n = 0; n < 6; n++) { const k = pickOne(b.deckCols); b.doors.push([k % MAP + 0.5 - HALF, ((k / MAP) | 0) + 0.5 - HALF]); }
  b.side = opt.side || null;
  ships.push(b);
  return b;
}
// try a spot, then nudge it along the ship's axis until it fits
function placeNear(kind, wx, wz, axis, sgn, opt) {
  for (const s of [0, 3, -3, 6, -6]) for (const d of [0, 3, -3, 6, -6, 10, -10, 15, -15, 20, -20]) {
    const b = axis === 'x' ? placeShip(kind, wx + d, wz + s, axis, sgn, opt) : placeShip(kind, wx + s, wz + d, axis, sgn, opt);
    if (b) return b;
  }
  return null;
}
// Ford Island: a naval air station with a runway and hangars instead of town blocks
function buildFordIsland() {
  const g = v => (v + HALF) * PX;
  gctx.save();
  gctx.fillStyle = '#9a9890'; gctx.fillRect(g(-15), g(-12.5), 30 * PX, 6 * PX);           // apron
  gctx.fillStyle = '#3a3c40'; gctx.fillRect(g(-17), g(-6.5), 34 * PX, 4 * PX);            // runway
  gctx.fillStyle = '#f2f2f2';
  for (let x = -15; x < 15; x += 3) gctx.fillRect(g(x), g(-4.6), 1.6 * PX, 0.25 * PX);    // centreline
  for (let k = 0; k < 4; k++) { gctx.fillRect(g(-16.5), g(-6.1 + k * 0.9), 1.6 * PX, 0.4 * PX); gctx.fillRect(g(14.9), g(-6.1 + k * 0.9), 1.6 * PX, 0.4 * PX); }
  gctx.restore(); groundDirty = true;
  for (const [hx, w] of [[-12, 7], [-3, 7], [6, 6]]) {
    const x0 = Math.round(hx + HALF), z0 = Math.round(-14 + HALF), L = Math.max(1, Math.round(terrainH(hx, -12)));
    const b = newBuilding({ kind: 'hangar', x0, z0, w, d: 5, h: 5, base: L, cx: hx + w / 2, cz: -11.5, weak: 1 });
    boxCells(b, x0, z0, w, 5, L, 3, 0xb9b3a4, M_PLAIN, true);
    gableRoof(b, x0, z0, w, 5, L + 3, 0x6d7278, false);
    b.doors.push([hx + w / 2, -8.6]);
    finishBuilding(b, w, 5, 0.4);
  }
  const tx = Math.round(10 + HALF), tz = Math.round(-14 + HALF), L = Math.max(1, Math.round(terrainH(10, -13)));
  const t = newBuilding({ kind: 'tower', x0: tx, z0: tz, w: 2, d: 2, h: 9, base: L, cx: 11, cz: -13, weak: 1 });
  boxCells(t, tx, tz, 2, 2, L, 7, 0xd8d2c4, M_RES, true); boxCells(t, tx, tz, 2, 2, L + 7, 2, 0x9fc3e0, M_GLASS, false);
  t.doors.push([11, -11.6]); finishBuilding(t, 2, 2, 0.3);
}
const FLEET_N = { farm: 3, village: 5, town: 8, mega: 13 }[SIZE];
// D-Day: concrete bunkers along the top of the beach, steel hedgehogs on the sand, battleships offshore
// a gun pit inside a town block (never on a road), or out in the fields: 5x5 with a sandbag ring
// for flak, an earth berm open at the back for artillery, or a little 3x3 sandbag ring for a mortar
function digPits(list, kind, count, xMin, xMax, style) {
  const H = style === 'mortar' ? 1 : 2, gap = style === 'mortar' ? 9 : 16, M = style === 'mortar' ? 1 : 2;   // M: clearance from the block's edge road
  for (let n = 0, tries = 0; n < count && tries < 2000; tries++) {
    const z = rr(-62, 62), wx = coastX(z) + rr(xMin, xMax), gx = Math.round(wx + HALF), gz = Math.round(z + HALF);
    if ([...FLAKS, ...GUNS, ...MORTARS].some(f => Math.hypot(f.cx - wx, f.cz - z) < (f.kind === kind ? gap : 8 + H * 2))) continue;   // spread them along the front
    const L = Math.max(1, Math.round(terrainH(wx, z)));
    // off the streets: inside a block clear of its edge roads, or out in the fields past the ring road
    const t0 = blockGX(0) - 7, t1 = blockGX(BLOCKS) + 7;
    const offRoad = gx + H < t0 || gx - H > t1 || gz + H < t0 || gz - H > t1 ||
      BLOCKINFO.some(B => gx - H >= B.ox + M && gx + H <= B.ox + BLOCK - 1 - M && gz - H >= B.oz + M && gz + H <= B.oz + BLOCK - 1 - M);
    let free = offRoad && Math.abs(wx) < HALF - 6 && Math.abs(z) < HALF - 6 && terrainH(wx, z) >= LAND + 0.3;
    for (let dz = -H; dz <= H && free; dz++) for (let dx = -H; dx <= H; dx++) if (occ[OI(gx + dx, L, gz + dz)] || occ[OI(gx + dx, L + 1, gz + dz)] || Math.abs(terrainH(wx + dx, z + dz) - terrainH(wx, z)) > 1) { free = false; break; }
    if (!free) continue;
    const b = newBuilding({ kind, x0: gx - H, z0: gz - H, w: 2 * H + 1, d: 2 * H + 1, h: 2, base: L, cx: wx, cz: z, weak: 0.5 });
    for (let dz = -H; dz <= H; dz++) for (let dx = -H; dx <= H; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== H || (style === 'artillery' && dx === H && Math.abs(dz) < H)) continue;
      const c = style === 'artillery' ? ((dx + dz) & 1 ? 0x7a6a4a : 0x6d5e40) : ((dx + dz) & 1 ? 0xa89a72 : 0x9a8c66);
      addCell(gx + dx, L, gz + dz, b, c, M_PLAIN, true);
    }
    if (style !== 'mortar') addCell(gx, L, gz, b, 0x55583f, M_PLAIN, false);   // gun platform
    finishBuilding(b, H + 1, H + 1, 0.04);
    list.push(b); n++;
  }
}
function buildDDay() {
  const CONC = 0x9d998e;
  for (let z = -56; z <= 56; z += rr(15, 20)) {
    const wx = coastX(z) + 9, gx = Math.round(wx + HALF) - 2, gz = Math.round(z + HALF) - 2;
    const L = Math.max(1, Math.round(terrainH(wx, z)));
    const b = newBuilding({ kind: 'bunker', x0: gx, z0: gz, w: 4, d: 5, h: 4, base: L, cx: wx, cz: z, weak: 0.45 });
    for (let k = 1; k < 4; k++) addCell(gx, L + 1, gz + k, b, 0x1b1d1f, M_PLAIN, false);   // firing slit facing the sea
    addCell(gx - 1, L + 1, gz + 2, b, 0x2c3034, M_PLAIN, false);                           // gun barrel
    boxCells(b, gx, gz, 4, 5, L, 3, CONC, M_PLAIN, true, 0.08);
    boxCells(b, gx - 1, gz - 1, 6, 7, L + 3, 1, 0x8b877c, M_PLAIN, false, 0.06);
    b.doors.push([wx + 2.6, z]);
    finishBuilding(b, 4, 5, 0.08);   // a gun crew of half a dozen
    BUNKERS.push(b);
  }
  const nH = { farm: 14, village: 22, town: 30, mega: 40 }[SIZE];
  for (let n = 0, tries = 0; n < nH && tries < 400; tries++) {
    const z = rr(-62, 62), wx = coastX(z) + rr(-3, 5), gx = Math.round(wx + HALF), gz = Math.round(z + HALF);
    const L = Math.max(0, Math.round(terrainH(wx, z)));
    if (L > 2 || occ[OI(gx, L, gz)] || occ[OI(gx + 1, L, gz + 1)] || occ[OI(gx - 1, L, gz - 1)]) continue;
    const b = newBuilding({ kind: 'obstacle', x0: gx - 1, z0: gz - 1, w: 3, d: 3, h: 2, base: L, cx: wx, cz: z, weak: 0.6 });
    const c = 0x3a3330 + (rand() * 3 | 0) * 0x050505;
    addCell(gx, L, gz, b, c, M_PLAIN, true); addCell(gx - 1, L, gz - 1, b, c, M_PLAIN, true); addCell(gx + 1, L, gz + 1, b, c, M_PLAIN, true);
    addCell(gx + 1, L, gz - 1, b, c, M_PLAIN, true); addCell(gx, L + 1, gz, b, c, M_PLAIN, false);
    finishBuilding(b, 1, 1, 0); n++;
  }
  // sandbagged flak pits behind the bunker line, artillery positions further back and
  // mortar pits in the dunes beside the bunkers (their weapons are built and aimed in ww2.js)
  digPits(MORTARS, 'mortar', { farm: 2, village: 3, town: 4, mega: 6 }[SIZE], 4, 8, 'mortar');
  digPits(FLAKS, 'flak', { farm: 2, village: 3, town: 4, mega: 6 }[SIZE], 14, 70, 'flak');
  digPits(GUNS, 'artillery', { farm: 1, village: 2, town: 2, mega: 3 }[SIZE], 38, 110, 'artillery');
  const plan = [['dread', -30, 28], ['fast', 30, 28], ['destroyer', 0, 16], ['super', -2, 42]].slice(0, { farm: 1, village: 2, town: 3, mega: 4 }[SIZE]);
  for (const [kind, z, off] of plan) placeNear(kind, Math.max(-71, coastX(z) - off), z, 'z', 1);
}
// Midway: an American task force to the north and a Japanese one to the south, carriers at the heart of each
function buildMidway() {
  const per = { farm: 2, village: 3, town: 5, mega: 7 }[SIZE];
  const plan = [['carrier', 0, 50], ['destroyer', -38, 32], ['dread', -28, 66], ['cruiser', 36, 32], ['fast', 34, 66], ['destroyer', 0, 30], ['frigate', 62, 50]];
  for (const [side, s, tint] of [['us', -1, undefined], ['jp', 1, 0x55584c]]) {
    for (const [kind, x, z] of plan.slice(0, per)) {
      const b = placeNear(kind, x * -s, z * s, 'x', -s, { ww2: true, side, tint });
      if (b) b.side = side;
    }
  }
  // Sand Island airstrip
  const g = v => (v + HALF) * PX;
  gctx.save(); gctx.fillStyle = '#4a4a46'; gctx.fillRect(g(-14), g(0), 14 * PX, 2 * PX);
  gctx.fillStyle = '#efefef'; for (let x = -13; x < -1; x += 2.5) gctx.fillRect(g(x), g(0.9), 1.2 * PX, 0.2 * PX);
  gctx.restore(); groundDirty = true;
}
function buildFleet() {
  if (MAPT === 'dday') return buildDDay();
  if (!NAVY) return;
  if (MAPT === 'midway') return buildMidway();
  if (TYPE === 'fleet') {
    // battle lines: columns of battleships steaming the same way
    const kinds = ['super', 'fast', 'dread', 'bcruiser', 'fast', 'dread', 'super', 'bcruiser'];
    const lanes = FLEET_N <= 3 ? [-14, 16] : FLEET_N <= 5 ? [-34, -4, 26] : [-56, -28, 0, 28, 56];
    let n = 0, k = 0;
    for (const z of lanes) {
      let x = -74 + rr(0, 8);
      while (n < FLEET_N) {
        const kind = kinds[k % kinds.length], L = SHIP_TYPES[kind].L;
        if (x + L > 74) break;
        k++;
        if (placeShip(kind, x + L / 2, z, 'x', 1)) n++;
        x += L + rr(5, 11);
      }
    }
  } else if (TYPE === 'carrier') {
    const plan = SIZE === 'mega'
      ? [['carrier', 0, -24], ['carrier', 0, 24], ['cruiser', -50, -56], ['cruiser', 50, 56], ['destroyer', 45, -56], ['destroyer', -45, 56], ['frigate', -56, 0], ['frigate', 56, 0], ['sub', -20, 0], ['destroyer', 20, 0]]
      : [['carrier', 0, 0], ['destroyer', -50, -26], ['destroyer', 48, 28], ['cruiser', 0, -32], ['frigate', -56, 22], ['cruiser', 0, 32], ['sub', 56, -2], ['destroyer', 48, -30], ['frigate', -54, -2]];
    const n = { farm: 3, village: 5, town: 9, mega: 10 }[SIZE];
    for (const [kind, x, z] of plan.slice(0, n)) placeNear(kind, x, z, 'x', 1);
  } else if (TYPE === 'sail') {
    // two lines of battle: the navy heading east, pirates heading west
    const lanes = SIZE === 'mega' ? [[-50, 1], [-20, 1], [20, -1], [50, -1]] : [[-20, 1], [22, -1]];
    const per = Math.ceil(FLEET_N / lanes.length);
    for (const [z, sgn] of lanes) {
      let x = -70 + rr(0, 10), n = 0;
      while (n < per) {
        const kind = n % 2 ? 'sloop' : 'galleon', L = SHIP_TYPES[kind].L;
        if (x + L + 6 > 72) break;
        if (placeShip(kind, x + L / 2 + 3, z + rr(-3, 3), 'x', sgn, { pirate: sgn < 0 })) n++;
        x += L + rr(8, 14);
      }
    }
  } else if (TYPE === 'harbor') {
    buildFordIsland();
    // Battleship Row: moored in pairs along Ford Island, plus cruisers, destroyers and a submarine around the harbor
    const zi = FORD.z + FORD.rz + 6, zo = zi + 10;
    const plan = [['dread', -23, zi, 'x', { cage: true }], ['dread', 24, zi, 'x', {}], ['dread', -23, zo, 'x', {}], ['dread', 24, zo, 'x', { cage: true }],
      ['dread', 0, FORD.z - FORD.rz - 7, 'x', { cage: true }], ['cruiser', 44, -38, 'z', {}], ['destroyer', 38, -40, 'z', {}], ['destroyer', 50, -36, 'z', {}],
      ['cruiser', -50, -18, 'z', {}], ['sub', -18, -56, 'x', {}], ['destroyer', -44, -24, 'z', {}], ['fast', -30, -26, 'x', {}], ['destroyer', 8, 44, 'z', {}]];
    for (const [kind, x, z, axis, opt] of plan.slice(0, FLEET_N)) placeNear(kind, x, z, axis, 1, opt);
  }
}

// ---------------------------------------------------------------------------
//  Damage: decks give way under the crew, and a badly holed ship goes down
// ---------------------------------------------------------------------------
const sinking = [];
function shipCellLost(b, c) {
  if (CANCH[c]) b.keelLost++;
  const k = CZ[c] * MAP + CX[c], d = DECK[k];
  if (d && CY[c] === d - 1) {
    let y = d - 2; while (y >= 0 && !occ[OI(CX[c], y, CZ[c])]) y--;
    DECK[k] = y >= 0 ? y + 1 : 0;
    for (let j = pHead[k]; j >= 0; j = pNext[j]) if (isWalker(pSt[j])) launchPerson(j, rr(-1, 1), 0.5, rr(-1, 1));
  }
  if (!b.sunk && !b.sinkQueued && (b.alive < b.total * 0.55 || b.keelLost > b.ground * 0.45)) { b.sinkQueued = true; after(rr(0.6, 1.6), () => sinkShip(b)); }
}
function sinkShip(b) {
  if (b.sunk) return;
  b.sunk = b.destroyed = true;
  const cells = [];
  for (const c of b.cells) if (alive[c]) {
    alive[c] = 0; occ[OI(CX[c], CY[c], CZ[c])] = 0; cells.push(c);
    for (let a = attHead[c]; a >= 0; a = attNext[a]) dropAtt(a, 0, 0, 0);
  }
  b.alive = 0; stats.bDown++; stats.boats++;
  stats.dead += b.occ; b.occ = 0;
  for (const k of b.deckCols) {
    DECK[k] = 0;
    for (let j = pHead[k]; j >= 0; j = pNext[j]) if (pSt[j] && pSt[j] !== 4) launchPerson(j, rr(-2, 2), rr(0.5, 2), rr(-2, 2));
  }
  const ax = b.axis === 'x' ? b.sgn : 0, az = b.axis === 'z' ? b.sgn : 0;
  sinking.push({ b, cells, t: 0, ax, az, pitch: (rand() < 0.5 ? 1 : -1) * rr(0.25, 0.55), roll: (rand() < 0.5 ? 1 : -1) * rr(0.15, 0.4), speed: rr(0.35, 0.6), q: new THREE.Quaternion(), fxT: 0 });
  const what = b.ship === 'carrier' ? '🛳️ AIRCRAFT CARRIER SUNK!' : b.ship === 'sub' ? '🫧 Submarine sunk!' : SHIP_TYPES[b.ship].name.toUpperCase() + ' SUNK!';
  toast((b.ship === 'galleon' || b.ship === 'sloop' ? (b.pirate ? '🏴‍☠️ ' : '⛵ ') : '🚢 ') + what, 'shipsunk', 1);
  boom(3); shake.amt = Math.min(3, shake.amt + 1);
}
const _e = new THREE.Euler(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _ax = new THREE.Vector3(), _q2 = new THREE.Quaternion();
let fleetFrame = 0;
function updateFleet(dt) {
  if (!sinking.length) return;
  fleetFrame++;
  for (let k = sinking.length - 1; k >= 0; k--) {
    const S = sinking[k], b = S.b;
    S.t += dt;
    const f = Math.min(1, S.t / 9);
    // tilt about the ship's beam (bow or stern rises) and roll about its length
    _ax.set(-S.az, 0, S.ax); S.q.setFromAxisAngle(_ax, S.pitch * f);
    _q2.setFromAxisAngle(_ax.set(S.ax, 0, S.az), S.roll * f); S.q.multiply(_q2);
    const drop = S.speed * S.t + 0.05 * S.t * S.t;
    if (!(LOWQ && fleetFrame & 1)) {
      for (const c of S.cells) {
        _p.set(cwx(c) - b.cx, cwy(c), cwz(c) - b.cz).applyQuaternion(S.q);
        _p.x += b.cx; _p.z += b.cz; _p.y -= drop;
        const mesh = cellMeshes[CM[c]];
        if (_p.y < -9) mesh.setMatrixAt(CLI[c], ZERO_M);
        else { _m.compose(_p, S.q, _s); mesh.setMatrixAt(CLI[c], _m); }
        cellsDirty[CM[c]] = true;
      }
    }
    S.fxT -= dt;
    if (S.fxT <= 0 && S.t < 16) {
      S.fxT = LOWQ ? 0.15 : 0.06;
      const c = pickOne(S.cells);
      const x = cwx(c), z = cwz(c);
      if (rand() < 0.5) smoke(x, 2 + rand() * 3, z, rr(-.5, .5), rr(2, 4), rr(-.5, .5), rr(3, 6), 1, rr(3, 6), 0x1e1e1e, 0x5a5a5a, 1.5);
      else splash(x + rr(-2, 2), WL + 0.3, z + rr(-2, 2), 6, 1);
      if (S.t < 6 && rand() < 0.4) fire(x, 3, z, rr(-1, 1), rr(2, 5), rr(-1, 1), 0.8, 0.8, 1.8);
    }
    if (S.t > 24) { for (const c of S.cells) { cellMeshes[CM[c]].setMatrixAt(CLI[c], ZERO_M); cellsDirty[CM[c]] = true; } sinking.splice(k, 1); }
  }
}

// sailors (or pirates) on deck
const SAILOR_COLS = [0xf4f4f4, 0xf4f4f4, 0x1d3557, 0x22384f];
const PIRATE_COLS = [0xb22222, 0xf4f4f4, 0x2a2a2a, 0x8b5a2b, 0x1d3557];
function crewColor(x, z) {
  const gx = Math.floor(x + HALF), gz = Math.floor(z + HALF);
  if (gx < 0 || gz < 0 || gx >= MAP || gz >= MAP || !DECK[gz * MAP + gx]) return -1;
  if (TYPE === 'sail') { for (const b of ships) if (b.pirate && gx >= b.x0 && gx < b.x0 + b.w && gz >= b.z0 && gz < b.z0 + b.d) return pickOne(PIRATE_COLS); return pickOne([0x1d3557, 0xf4f4f4, 0xd62828]); }
  return pickOne(SAILOR_COLS);
}
// ---------------------------------------------------------------------------
//  Battleship tool: launch a new warship during play, into the spare cell slots reserved in city.js
// ---------------------------------------------------------------------------
const LAUNCH_KINDS = ['dread', 'fast', 'super', 'bcruiser', 'carrier'];
let launchN = 0;
function commitNewCells() {   // copy cells added since the city was built into the live arrays and meshes
  const n = cellList.length / 7, mtx = new THREE.Matrix4(), touched = new Set();
  for (let j = 0; j < n; j++) {
    const o = j * 7, i = NC + j;
    CX[i] = cellList[o]; CY[i] = cellList[o + 1]; CZ[i] = cellList[o + 2]; CB[i] = cellList[o + 3]; CCOL[i] = cellList[o + 4]; CM[i] = cellList[o + 5]; CANCH[i] = cellList[o + 6];
    alive[i] = 1; charred[i] = 0; attHead[i] = -1;
    const mesh = cellMeshes[CM[i]];
    CLI[i] = mesh.count++;
    mtx.makeTranslation(cwx(i), cwy(i), cwz(i)); mesh.setMatrixAt(CLI[i], mtx); mesh.setColorAt(CLI[i], tmpC.setHex(CCOL[i]));
    touched.add(CM[i]);
    if (CY[i] + 1 > TOPY) TOPY = CY[i] + 1;
  }
  for (const m of touched) { const mesh = cellMeshes[m]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere(); }
  NC += n; cellList.length = 0; cellBase = NC;
}
function spawnBattleship(x, z) {
  if (rawAt(x, z) > -1.2 || cellAt(x, WL + 0.5, z) >= 0) return toast('🌊 Battleships need deep, open water', 'bshipwater', 1);
  const kind = LAUNCH_KINDS[launchN % LAUNCH_KINDS.length];
  const T = SHIP_TYPES[kind], S = shipCtx(T.L); T.build(S, {});
  const room = Math.min(CAP - NC, cellMeshes[M_RES].instanceMatrix.count - cellMeshes[M_RES].count, cellMeshes[M_PLAIN].instanceMatrix.count - cellMeshes[M_PLAIN].count);
  if (S.cells.size > room) return toast('⚓ The harbor is full — no room for more ships', 'bshipfull', 2);
  // line up along the camera-facing axis that fits, either way round
  cellBase = NC;
  const first = rand() < 0.5 ? 'x' : 'z', sg = rand() < 0.5 ? 1 : -1;
  let b = null;
  for (const [axis, sgn] of [[first, sg], [first, -sg], [first === 'x' ? 'z' : 'x', sg], [first === 'x' ? 'z' : 'x', -sg]]) {
    b = placeNear(kind, x, z, axis, sgn, { S });
    if (b) break;
  }
  if (!b) { cellList.length = 0; return toast('🌊 No room for a battleship there', 'bshiproom', 1); }
  commitNewCells();
  launchN++; realBuildings++;
  // crew on deck
  const n = Math.round(b.deckCols.length * 0.09 * QUALITY.people);
  for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
    const k = pickOne(b.deckCols), px = k % MAP + rr(0.15, 0.85) - HALF, pz = ((k / MAP) | 0) + rr(0.15, 0.85) - HALF;
    if (blockedXZ(px, pz)) continue;
    spawnPerson(px, pz, 1, Math.floor(rand() * 4) * Math.PI / 2); i++;
  }
  splash(b.cx, WL, b.cz, 40, 3);
  toast(`⚓ ${T.name} launched!`, 'bship', 1);
  return b;
}
function spawnCrews() {
  for (const b of ships) {
    const n = Math.round(b.deckCols.length * 0.09 * QUALITY.people);
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const k = pickOne(b.deckCols), x = k % MAP + rr(0.15, 0.85) - HALF, z = ((k / MAP) | 0) + rr(0.15, 0.85) - HALF;
      if (blockedXZ(x, z)) continue;
      spawnPerson(x, z, 1, Math.floor(rand() * 4) * Math.PI / 2); i++;
    }
  }
}

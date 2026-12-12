import { createScreenAtlas } from './garageScreens.js';

// A full garage fit-out per equipped bay: white engineering cabinets, three
// glass-fronted screen booths on the back wall, a lit canopy over the car,
// tyre-blanket racks, wall TVs, a data cart and LED profile strips.
//
// Everything here is authored as plain meshes from a handful of shared unit
// geometries and cached materials. batchStatic() later folds them into one
// draw call per look, so the detail costs triangles, not draw calls. Lighting
// is faked with emissive strips (bloom does the rest) instead of real lights,
// which would cost every pixel in the scene.

// Bay-local frame: x across the bay, z from the opening (-0.7) to the back
// wall (inner face -10.45), floor y=0, ceiling y=4.85.
const BACK = -10.45, LEFT = -4.26, RIGHT = 4.46, CEIL = 4.85;

export function createGarageInterior(T, resources) {
  const { materials, geometries, textures } = resources;
  const screens = createScreenAtlas(T, resources);
  const cube = new T.BoxGeometry(1, 1, 1), cylinder = new T.CylinderGeometry(1, 1, 1, 14), coil = new T.TorusGeometry(1, .14, 5, 18);
  const tyreProfile = [[.225, -.13], [.3, -.155], [.36, -.13], [.39, -.07], [.395, .07], [.36, .13], [.3, .155], [.225, .13], [.225, -.13]].map(v => new T.Vector2(...v));
  const blanketGeometry = new T.LatheGeometry(tyreProfile, 18), bandGeometry = new T.CylinderGeometry(.398, .398, .07, 18, 1, true);
  geometries.push(cube, cylinder, coil, blanketGeometry, bandGeometry);

  const cache = new Map();
  const once = (key, make) => { if (!cache.has(key)) { const m = make(); materials.push(m); cache.set(key, m); } return cache.get(key); };
  const std = (color, roughness = .6, metalness = .1, emissive = 0) => once(`s${color}${roughness}${metalness}${emissive}`, () => {
    const m = new T.MeshStandardMaterial({ color, roughness, metalness });
    if (emissive) { m.emissive.set(color); m.emissiveIntensity = emissive; }
    return m;
  });
  // Unlit HDR colour: values above 1 cross the bloom threshold and read as light.
  const glow = (color, power) => once(`g${color}${power}`, () => {
    const m = new T.MeshBasicMaterial({ color }); m.color.multiplyScalar(power); return m;
  });

  const signs = createSignage(T, textures);
  const decal = once('decal', () => new T.MeshStandardMaterial({ map: signs.texture, transparent: true, depthWrite: false, roughness: .45, polygonOffset: true, polygonOffsetFactor: -2 }));
  const print = once('print', () => new T.MeshStandardMaterial({ map: signs.texture, roughness: .5, metalness: .05 }));
  const lit = once('lit', () => new T.MeshStandardMaterial({ map: signs.texture, emissiveMap: signs.texture, emissive: '#ffffff', emissiveIntensity: .9, roughness: .4 }));

  const epoxy = std('#59626c', .26, .12), cabinet = std('#c9d1d8', .42, .12, .05), steel = std('#9aa5ad', .28, .85), alloy = std('#4a5660', .35, .7);
  const black = std('#0d1116', .8, .1), bezel = std('#05070a', .5, .3), wallPanel = std('#151c24', .75, .1), frame = std('#1d2731', .45, .4);
  const duct = std('#aeb7be', .32, .88), rubber = std('#14171b', .95), diffuser = glow('#e6f1ff', 1.25), ceilingStrip = glow('#e8f3ff', 2.6);

  function add(parent, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) {
    const o = new T.Mesh(geometry, material);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = shadow && !material.isMeshBasicMaterial && !material.transparent;
    o.receiveShadow = !material.isMeshBasicMaterial;
    parent.add(o); return o;
  }
  const box = (p, w, h, d, m, x, y, z, ry = 0) => { const o = add(p, cube, m, x, y, z, 0, ry); o.scale.set(w, h, d); return o; };
  const rod = (p, r, len, m, x, y, z, rx = 0, rz = 0) => { const o = add(p, cylinder, m, x, y, z, rx, 0, rz); o.scale.set(r, len, r); return o; };
  const plane = (p, geometry, m, x, y, z, rx = 0, ry = 0) => { geometries.push(geometry); return add(p, geometry, m, x, y, z, rx, ry, 0, false); };
  const sign = (p, key, w, h, m, x, y, z, ry = 0, rx = 0) => plane(p, signs.quad(key, w, h), m, x, y, z, rx, ry);

  // Monitor: bezel plus screen quad, built in its own group so it can be angled.
  function monitor(p, tile, w, h, x, y, z, ry = 0, stand = false) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
    box(g, w + .07, h + .07, .05, bezel, 0, 0, 0);
    plane(g, screens.quad(tile, w, h), screens.material, 0, 0, .027);
    if (stand) { box(g, .06, .36, .05, alloy, 0, -h / 2 - .14, -.05); box(g, .34, .03, .22, alloy, 0, -h / 2 - .32, -.04); }
    return g;
  }
  const strip = (p, w, h, d, color, x, y, z, power = 4.5) => box(p, w, h, d, glow(color, power), x, y, z);

  function tyreSet(p, x, z, c) {
    box(p, .84, .07, .84, black, x, .035, z);
    for (let j = 0; j < 4; j++) {
      const y = .24 + j * .31;
      add(p, blanketGeometry, std(c.base, .92, 0), x, y, z);
      add(p, bandGeometry, std(c.accent, .7, 0, .25), x, y, z);
    }
  }

  function hose(p, x, z) {
    rod(p, .016, 1.5, rubber, x, 3.17, z);
    for (let k = 0; k < 3; k++) { const o = add(p, coil, rubber, x, 2.42 - k * .04, z, Math.PI / 2); o.scale.setScalar(.12); }
  }

  // Booth wall layout shared by all bays; tiles rotate so neighbours differ.
  const rotate = (list, n) => list.map((_, k) => list[(k + n) % list.length]);

  function build(g, c, i) {
    const hero = i === 0, shift = ((i % 4) + 4) % 4 * 3;
    const tiles = rotate(['timing', 'gaps', 'strategy', 'radio', 'trackmap', 'energy', 'brakes', 'laps', 'engine', 'onboard', 'weather', 'risk', 'pitstop', 'session', 'telemetry', 'tyres'], hero ? 0 : shift);
    const accent = c.accent;

    // Floor: glossy epoxy, threshold stripe, painted bay graphic, toe-kick glow.
    box(g, RIGHT - LEFT, .012, 9.72, epoxy, (LEFT + RIGHT) / 2, .006, -5.58);
    box(g, RIGHT - LEFT - .1, .014, .14, std(accent, .4, .1, .6), (LEFT + RIGHT) / 2, .008, -1.02);
    sign(g, `floor-${c.team}`, 5.6, 2.8, decal, .1, .016, -4.6, 0, -Math.PI / 2);

    // Back wall: cabinet run with worktop.
    box(g, 7.9, .08, .56, black, .1, .04, BACK + .33);
    box(g, 7.9, .84, .62, cabinet, .1, .5, BACK + .32);
    for (let k = 0; k < 4; k++) sign(g, 'cabinet', 1.93, .8, print, .1 - 2.94 + k * 1.96, .5, BACK + .635);
    box(g, 8.0, .05, .7, steel, .1, .945, BACK + .34);
    strip(g, 7.8, .012, .04, accent, .1, .014, BACK + .66, 3.2);

    // Three recessed booths above the counter, outlined in LED profile.
    box(g, 8.9, 2.3, .06, wallPanel, .1, 2.12, BACK + .03);
    for (const x of [-4.0, -1.33, 1.33, 4.0]) box(g, .2, 2.3, .42, frame, x + .1, 2.12, BACK + .25);
    box(g, 8.7, .14, .42, frame, .1, 3.2, BACK + .25);
    box(g, 8.7, .08, .42, frame, .1, 1.01, BACK + .25);
    for (const ox of [-2.665, 0, 2.665]) {
      const x = ox + .1, z = BACK + .47;
      strip(g, 2.47, .025, .025, accent, x, 3.115, z);
      strip(g, 2.47, .025, .025, accent, x, 1.065, z);
      strip(g, .025, 2.03, .025, accent, x - 1.235, 2.09, z);
      strip(g, .025, 2.03, .025, accent, x + 1.235, 2.09, z);
    }
    const wallZ = BACK + .1;
    [[-2.565, tiles[0], tiles[1], tiles[2], tiles[3]], [2.765, tiles[5], tiles[6], tiles[7], tiles[8]]].forEach(([x, a, b, d, e]) => {
      monitor(g, a, 1.08, .61, x - .57, 2.36, wallZ); monitor(g, b, 1.08, .61, x + .57, 2.36, wallZ);
      monitor(g, d, 1.08, .61, x - .57, 1.66, wallZ); monitor(g, e, 1.08, .61, x + .57, 1.66, wallZ);
    });
    monitor(g, tiles[4], 2.22, 1.25, .1, 2.04, wallZ);

    // Lit header fascia with LED edges.
    box(g, 8.9, .52, .14, std(c.base, .5, .3), .1, 3.56, BACK + .2);
    sign(g, `fascia-${c.team}`, 8.3, .44, lit, .1, 3.56, BACK + .275);
    strip(g, 8.6, .02, .03, accent, .1, 3.285, BACK + .3);
    strip(g, 8.6, .02, .03, accent, .1, 3.835, BACK + .3);

    // Left wall: tyre blanket stacks, heater boxes, big TV, tool chest.
    for (const z of [-2.4, -3.35, -4.3]) {
      tyreSet(g, LEFT + .5, z, c);
      box(g, .14, .3, .22, black, LEFT + .08, 1.45, z);
      strip(g, .02, .04, .04, '#38ff8a', LEFT + .16, 1.53, z, 3);
    }
    monitor(g, tiles[9], 1.9, 1.07, LEFT + .06, 2.55, -7.0, Math.PI / 2);
    box(g, .62, 1.05, 1.5, std(c.secondary, .45, .25), LEFT + .33, .53, -9.0);
    sign(g, 'cabinet', 1.45, .95, print, LEFT + .645, .53, -9.0, Math.PI / 2);
    monitor(g, tiles[10], .7, .4, LEFT + .36, 1.47, -9.0, Math.PI / 2 - .2, true);
    strip(g, .04, 4.6, .04, accent, LEFT + .04, 2.4, BACK + .05);

    // Right wall: workbench, angled bench monitors, wall TVs, run-plan board.
    box(g, .62, .84, 3.7, cabinet, RIGHT - .33, .5, -7.75);
    for (const z of [-6.82, -8.68]) sign(g, 'cabinet', 1.8, .8, print, RIGHT - .645, .5, z, -Math.PI / 2);
    box(g, .72, .05, 3.8, steel, RIGHT - .36, .945, -7.75);
    strip(g, .04, .012, 3.6, accent, RIGHT - .68, .014, -7.75, 3.2);
    monitor(g, tiles[12], .95, .54, RIGHT - .34, 1.42, -6.7, -Math.PI / 2 + .4, true);
    monitor(g, tiles[13], .95, .54, RIGHT - .34, 1.42, -8.6, -Math.PI / 2 + .4, true);
    monitor(g, tiles[11], 1.5, .85, RIGHT - .06, 2.6, -6.6, -Math.PI / 2);
    monitor(g, hero ? 'risk' : tiles[3], 1.5, .85, RIGHT - .06, 2.6, -8.5, -Math.PI / 2);
    box(g, .04, .94, 1.6, frame, RIGHT - .03, 2.45, -4.55);
    sign(g, 'runplan', 1.5, .84, print, RIGHT - .055, 2.45, -4.55, -Math.PI / 2);
    strip(g, .04, 4.6, .04, accent, RIGHT - .04, 2.4, BACK + .05);

    // Canopy light box over the car's working area.
    // High enough that its front edge frames the top of the hero shot
    // instead of covering the booth wall behind it.
    const cz = -5.6, cy = 4.12, cw = 5.8, cd = 5.2;
    const housing = std(c.base, .45, .35);
    box(g, cw, .4, .06, housing, 0, cy, cz + cd / 2); box(g, cw, .4, .06, housing, 0, cy, cz - cd / 2);
    box(g, .06, .4, cd, housing, -cw / 2, cy, cz); box(g, .06, .4, cd, housing, cw / 2, cy, cz);
    box(g, cw, .03, cd, housing, 0, cy + .2, cz);
    box(g, cw - .12, .012, cd - .12, diffuser, 0, cy - .19, cz);
    strip(g, cw, .025, .03, accent, 0, cy - .205, cz + cd / 2 - .02, 5);
    strip(g, cw, .025, .03, accent, 0, cy - .205, cz - cd / 2 + .02, 5);
    strip(g, .03, .025, cd, accent, -cw / 2 + .02, cy - .205, cz, 5);
    strip(g, .03, .025, cd, accent, cw / 2 - .02, cy - .205, cz, 5);
    sign(g, `fascia-${c.team}`, cw - .12, .34, lit, 0, cy, cz + cd / 2 + .032);
    sign(g, `fascia-${c.team}`, cd - .12, .34, lit, -cw / 2 - .032, cy, cz, -Math.PI / 2);
    sign(g, `fascia-${c.team}`, cd - .12, .34, lit, cw / 2 + .032, cy, cz, Math.PI / 2);
    for (const x of [-2.6, 2.6]) for (const z of [cz - 2.4, cz + 2.4]) rod(g, .012, CEIL - cy - .2, steel, x, (CEIL + cy + .2) / 2, z);
    for (const [x, z] of [[-2.45, cz + 1.9], [2.45, cz + 1.9], [-2.45, cz - 1.2], [2.45, cz - 1.2]]) hose(g, x, z);

    // Ducts: one across the opening with lettering, one along the bay.
    rod(g, .24, RIGHT - LEFT, duct, (LEFT + RIGHT) / 2, 4.38, -1.55, 0, Math.PI / 2);
    for (let k = 0; k < 5; k++) { const o = add(g, coil, steel, LEFT + .5 + k * 1.9, 4.38, -1.55, 0, Math.PI / 2); o.scale.setScalar(.25); }
    // On the duct's lower front face, tilted to face down toward the lane.
    sign(g, `duct-${c.team}`, 5.2, .2, decal, .1, 4.27, -1.32, 0, .45);
    rod(g, .17, 9.2, duct, LEFT + .9, 4.5, -5.9, Math.PI / 2);
    for (const x of [LEFT + .3, RIGHT - .3]) box(g, .12, .03, 8.6, ceilingStrip, x, CEIL - .02, -5.8);

    // Data cart behind the car: the live screens that show over its roof.
    const cart = new T.Group(); cart.position.set(2.25, 0, -2.85); cart.rotation.y = -.28; g.add(cart);
    box(cart, 1.05, .07, .62, black, 0, .17, 0);
    for (const [x, z] of [[-.45, -.24], [.45, -.24], [-.45, .24], [.45, .24]]) rod(cart, .05, .06, rubber, x, .06, z, 0, Math.PI / 2);
    box(cart, .08, 2.1, .08, steel, 0, 1.2, -.2);
    box(cart, .9, .04, .5, alloy, 0, .95, 0);
    box(cart, .42, .03, .3, bezel, -.18, .985, .02);
    strip(cart, 1.0, .015, .02, accent, 0, .21, .31, 3.5);
    monitor(cart, hero ? 'telemetry' : tiles[14], 1.0, .56, 0, 1.55, -.14);
    monitor(cart, hero ? 'tyres' : tiles[15], 1.0, .56, 0, 2.16, -.14);
  }

  return { build, update: screens.update };
}

// Printed and lit graphics for every team in one 2048x1024 canvas.
function createSignage(T, textures) {
  const W = 2048, H = 1024, canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const rects = {};
  const region = (key, x, y, w, h, draw) => { rects[key] = [x, y, w, h]; c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(w, h); c.restore(); };
  const font = (w, px, italic = '') => `${italic} ${w} ${px}px Arial, Helvetica, sans-serif`;
  const teams = [
    { team: 'carbon', number: '64', name: 'CARBONSPLIT', base: '#101b28', accent: '#70d8ef', secondary: '#dce7ed', duct: '@CARBONSPLIT   ·   CARBONSPLIT.GITHUB.IO   ·   PIT 64' },
    { team: 'redbull', number: '1', name: 'VERSTAPPEN', base: '#07142e', accent: '#ee2439', secondary: '#ffd52c', duct: 'CAR 1   ·   RACE ENGINEERING   ·   PIT 01' },
    { team: 'mercedes', number: '63', name: 'RUSSELL', base: '#071c20', accent: '#28d9c4', secondary: '#bcc6ce', duct: 'CAR 63   ·   RACE ENGINEERING   ·   PIT 63' },
    { team: 'ferrari', number: '44', name: 'HAMILTON', base: '#ac1226', accent: '#ff3441', secondary: '#ffe159', duct: 'CAR 44   ·   RACE ENGINEERING   ·   PIT 44' },
  ];
  teams.forEach((t, k) => {
    // Painted floor graphic: number, name and chevrons, slightly worn.
    region(`floor-${t.team}`, k * 512, 0, 512, 256, (w, h) => {
      c.globalAlpha = .82;
      c.strokeStyle = t.accent; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = t.accent; c.font = font(900, 150, 'italic'); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t.number, 34, 120);
      c.fillStyle = '#e9eef2'; c.font = font(900, t.name.length > 9 ? 48 : 60, 'italic'); c.fillText(t.name, 34 + (t.number.length > 1 ? 180 : 100), 108, w - 240);
      c.fillStyle = t.accent;
      for (let j = 0; j < 5; j++) { const x = 230 + j * 46; c.beginPath(); c.moveTo(x, 168); c.lineTo(x + 26, 168); c.lineTo(x + 48, 196); c.lineTo(x + 26, 224); c.lineTo(x, 224); c.lineTo(x + 22, 196); c.fill(); }
      c.globalAlpha = 1;
    });
    // Fascia: team panel, number block, discipline line, chevrons.
    region(`fascia-${t.team}`, (k % 2) * 1024, 256 + Math.floor(k / 2) * 96, 1024, 96, (w, h) => {
      c.fillStyle = t.base; c.fillRect(0, 0, w, h);
      c.fillStyle = t.secondary; c.fillRect(0, 0, 120, h);
      c.fillStyle = t.base; c.font = font(900, 62, 'italic'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t.number, 60, 50);
      c.fillStyle = '#f4f7fa'; c.textAlign = 'left'; c.font = font(800, 40); c.fillText(t.name, 150, 38);
      c.fillStyle = t.accent; c.font = font(700, 20); c.fillText('TELEMETRY  ·  STRATEGY  ·  RACE ENGINEERING', 152, 74);
      for (let j = 0; j < 4; j++) { const x = w - 190 + j * 40; c.beginPath(); c.moveTo(x, 14); c.lineTo(x + 22, 14); c.lineTo(x - 2, 82); c.lineTo(x - 24, 82); c.fill(); }
      c.fillRect(0, h - 5, w, 5);
    });
    // Duct lettering, printed dark on the aluminium.
    region(`duct-${t.team}`, (k % 2) * 1024, 448 + Math.floor(k / 2) * 64, 1024, 64, (w, h) => {
      c.fillStyle = '#1b222a'; c.font = font(800, 30); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t.duct, w / 2, h / 2 + 2, w - 20);
    });
  });
  // Drawer fronts: pale panels, seams, long pull handles, small label tabs.
  region('cabinet', 0, 576, 512, 256, (w, h) => {
    c.fillStyle = '#d7dde2'; c.fillRect(0, 0, w, h);
    const rows = [0, 46, 92, 138, 194, 256];
    for (let r = 0; r < rows.length - 1; r++) {
      const y0 = rows[r], y1 = rows[r + 1];
      c.fillStyle = '#9aa4ad'; c.fillRect(0, y1 - 3, w, 3);
      c.fillStyle = '#5d6770'; c.fillRect(24, y0 + 10, w - 48, 6);
      c.fillStyle = '#eef2f5'; c.fillRect(w - 86, y0 + 20, 54, 14);
    }
    c.fillStyle = '#9aa4ad'; c.fillRect(w / 2 - 1, 0, 3, h);
  });
  // Run plan whiteboard.
  region('runplan', 512, 576, 512, 288, (w, h) => {
    c.fillStyle = '#eef1f3'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#20262c'; c.font = font(800, 24); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('RUN PLAN  —  RACE', 18, 36);
    c.strokeStyle = '#9aa3ab'; c.lineWidth = 2;
    for (let r = 0; r < 6; r++) { c.beginPath(); c.moveTo(18, 56 + r * 36); c.lineTo(w - 18, 56 + r * 36); c.stroke(); }
    const plan = [['STINT 1', 'SOFT', 'L1–25', 'PUSH / MANAGE T4'], ['BOX', '2.3s', 'L24–29', 'UNDERCUT ON VER'], ['STINT 2', 'MEDIUM', 'L26–57', 'FUEL SAVE 0.04'], ['SC PLAN', 'HARD', 'ANY', 'DOUBLE STACK NO'], ['TARGET', '1:31.9', 'LAP', 'BIAS 56.5 F']];
    plan.forEach((row, r) => row.forEach((cell, j) => { c.fillStyle = j === 1 ? (cell === 'SOFT' ? '#d8222f' : cell === 'MEDIUM' ? '#c99a00' : '#1d4e89') : '#23303c'; c.font = font(j === 0 ? 800 : 600, 17); c.fillText(cell, 22 + [0, 104, 200, 290][j], 82 + r * 36); }));
  });

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  textures.push(texture);

  function quad(key, w, h) {
    const [x, y, rw, rh] = rects[key];
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    const u0 = (x + 1) / W, u1 = (x + rw - 1) / W, v0 = 1 - (y + rh - 1) / H, v1 = 1 - (y + 1) / H;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    return g;
  }
  return { texture, quad };
}

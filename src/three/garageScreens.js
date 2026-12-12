// Every garage screen is a tile in one 2048x1152 canvas, drawn once at load.
// All screens share one unlit material, so after batching the whole lane's
// monitors are a single draw call. Traces, the radio log and the ticker move
// on the GPU: each quad carries a scroll window and velocity, and the shader
// wraps the texture lookup inside that window. No per-frame canvas work.

const TW = 512, TH = 288, COLS = 4, W = TW * COLS, H = TH * 4;
export const SCREEN_TILES = ['timing', 'telemetry', 'tyres', 'trackmap', 'weather', 'strategy', 'energy', 'brakes', 'gaps', 'onboard', 'engine', 'radio', 'risk', 'laps', 'pitstop', 'session'];

const C = {
  bg: '#04070c', bar: '#0b131c', grid: '#14212d', text: '#d9e4ee', dim: '#6c8295', faint: '#33465a',
  cyan: '#5ee0ef', purple: '#b26bff', green: '#36d97a', yellow: '#ffd23f', red: '#ff4848', orange: '#ff8a1e', blue: '#4a9cfa', white: '#f4f8fb',
};
const SANS = (w, px) => `${w} ${px}px Arial, Helvetica, sans-serif`;
const MONO = px => `bold ${px}px Consolas, Menlo, "DejaVu Sans Mono", monospace`;
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// One synthetic lap: speed with straights and braking zones. Periodic over [0,1).
const lapSpeed = t => {
  const v = .6 + .24 * Math.sin(TAU * t * 3) + .12 * Math.sin(TAU * t * 7 + 1) + .07 * Math.sin(TAU * t * 11 + 2);
  return 72 + 258 * Math.pow(clamp(v), 1.25);
};

function frame(c, title, sub, accent = C.cyan) {
  c.fillStyle = C.bg; c.fillRect(0, 0, TW, TH);
  c.fillStyle = C.bar; c.fillRect(0, 0, TW, 30);
  c.fillStyle = accent; c.fillRect(0, 0, 4, 30);
  c.font = SANS('bold', 14); c.fillStyle = C.white; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText(title, 14, 15);
  c.textAlign = 'right'; c.font = SANS('bold', 11); c.fillStyle = C.dim; c.fillText(sub, TW - 52, 15);
  c.fillStyle = C.red; c.beginPath(); c.arc(TW - 40, 15, 4, 0, TAU); c.fill();
  c.fillStyle = C.text; c.font = SANS('bold', 10); c.textAlign = 'left'; c.fillText('LIVE', TW - 32, 15);
  c.fillStyle = C.faint; c.fillRect(0, TH - 2, TW, 2);
  c.textBaseline = 'alphabetic';
}
const text = (c, s, x, y, font, color, align = 'left') => { c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y); };
const rrect = (c, x, y, w, h, r) => (c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h));
const pill = (c, x, y, w, h, color) => { c.fillStyle = color; c.beginPath(); rrect(c, x, y, w, h, h / 2); c.fill(); };
const tyre = (c, x, y, compound) => {
  const col = { S: C.red, M: C.yellow, H: C.white, I: C.green }[compound];
  c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.stroke();
  text(c, compound, x, y + 4, SANS('bold', 10), col, 'center');
};
// Draw `draw(offset)` twice so anything crossing the window's edge wraps
// around, making the window seamless when the shader scrolls it.
function wrapX(c, x, y, w, h, draw) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); draw(0); draw(-w); c.restore(); }
function wrapY(c, x, y, w, h, draw) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); draw(0); draw(-h); c.restore(); }

const DRIVERS = [
  ['C64', C.cyan], ['VER', '#3b6ff5'], ['RUS', '#28d9c4'], ['HAM', '#ff3441'], ['MOR', '#ff8a1e'],
  ['LAN', '#8f9bff'], ['KAI', '#c6ff4a'], ['DEV', '#ff6fb1'], ['ORT', '#bfc9d2'], ['SIL', '#ffc44a'],
];

const TILES = {
  timing(c) {
    frame(c, 'LIVE TIMING', 'LAP 23 / 57');
    text(c, 'POS   DRIVER        GAP        INT       TYRE      LAST LAP', 14, 46, SANS('bold', 10), C.dim);
    const gaps = ['LEADER', '+1.284', '+3.902', '+4.417', '+9.115', '+11.62', '+14.07', '+18.33', '+21.90', '+25.48'];
    const last = ['1:31.402', '1:31.688', '1:31.951', '1:32.104', '1:32.377', '1:31.997', '1:32.640', '1:32.218', '1:32.905', '1:33.112'];
    const comp = 'SMMHSMHHMS';
    DRIVERS.forEach(([code, col], k) => {
      const y = 58 + k * 22.6;
      if (k === 0) { c.fillStyle = 'rgba(94,224,239,.13)'; c.fillRect(6, y - 2, TW - 12, 21); }
      text(c, String(k + 1), 22, y + 14, MONO(14), C.white, 'center');
      c.fillStyle = col; c.fillRect(42, y + 1, 4, 16);
      text(c, code, 54, y + 14, MONO(14), k === 0 ? C.cyan : C.white);
      text(c, gaps[k], 196, y + 14, MONO(13), k === 0 ? C.cyan : C.text, 'right');
      const int = k === 0 ? '' : (parseFloat(gaps[k]) - parseFloat(gaps[k - 1] === 'LEADER' ? '0' : gaps[k - 1])).toFixed(3);
      text(c, int ? `+${int}` : 'INTERVAL', 282, y + 14, MONO(13), k === 0 ? C.dim : C.text, 'right');
      tyre(c, 318, y + 9, comp[k]);
      text(c, String(4 + ((k * 7) % 15)), 334, y + 14, MONO(12), C.dim);
      text(c, last[k], 492, y + 14, MONO(14), k === 0 ? C.purple : k === 5 ? C.green : C.white, 'right');
    });
  },
  telemetry(c, scroll) {
    frame(c, 'TELEMETRY  ·  CAR 64', 'LAP 23  ·  1:31.902');
    const x0 = 76, w = 420, lanes = [['SPEED', 44, 86, C.cyan], ['THROTTLE', 138, 46, C.green], ['BRAKE', 192, 34, C.red], ['GEAR', 234, 44, C.yellow]];
    const val = ['287 km/h', '100 %', '0 bar', '7'];
    lanes.forEach(([name, y, h], k) => {
      text(c, name, 12, y + 14, SANS('bold', 10), C.dim);
      text(c, val[k], 12, y + 32, MONO(13), C.white);
      c.fillStyle = '#070d14'; c.fillRect(x0, y, w, h);
      c.strokeStyle = C.grid; c.lineWidth = 1;
      for (let j = 1; j < 3; j++) { c.beginPath(); c.moveTo(x0, y + h * j / 3 + .5); c.lineTo(x0 + w, y + h * j / 3 + .5); c.stroke(); }
    });
    const N = w, sp = [], d = [];
    for (let i = 0; i < N; i++) sp.push(lapSpeed(i / N));
    for (let i = 0; i < N; i++) d.push(sp[(i + 1) % N] - sp[i]);
    const plot = (y, h, color, fn, step = false) => {
      c.strokeStyle = color; c.lineWidth = 2; c.beginPath();
      let prev = 0;
      for (let i = 0; i <= N; i++) {
        const yy = y + h - 3 - fn(i % N) * (h - 6);
        if (i === 0) c.moveTo(x0, yy); else if (step) { c.lineTo(x0 + i, prev); c.lineTo(x0 + i, yy); } else c.lineTo(x0 + i, yy);
        prev = yy;
      }
      c.stroke();
    };
    for (let i = 0; i <= 8; i++) { c.fillStyle = C.grid; c.fillRect(x0 + Math.round(i * w / 8), 44, 1, 234); }
    plot(44, 86, C.cyan, i => (sp[i] - 60) / 280);
    plot(138, 46, C.green, i => clamp(.55 + d[i] * .9));
    plot(192, 34, C.red, i => clamp(-d[i] * 1.4 - .15));
    plot(234, 44, C.yellow, i => (Math.min(8, Math.max(1, 1 + Math.floor((sp[i] - 62) / 34))) - 1) / 7, true);
    scroll(x0, 44, w, 234, .028, 0);
    c.fillStyle = C.white; c.fillRect(x0 + w + 2, 44, 2, 234);
  },
  tyres(c) {
    frame(c, 'TYRES  ·  SOFT C4', 'STINT 2  ·  12 LAPS');
    c.fillStyle = '#121c27'; c.beginPath(); rrect(c, 226, 52, 60, 210, 18); c.fill();
    c.fillRect(196, 62, 120, 10); c.fillRect(206, 248, 100, 12);
    const corner = [['FL', 166, 84, [96, 101, 98], '23.1', 18], ['FR', 290, 84, [99, 104, 100], '23.3', 21], ['RL', 166, 176, [91, 94, 97], '21.4', 14], ['RR', 290, 176, [93, 96, 99], '21.6', 15]];
    const heat = t => t < 92 ? C.green : t < 99 ? C.yellow : t < 103 ? C.orange : C.red;
    for (const [name, x, y, temps, psi, wear] of corner) {
      temps.forEach((t, k) => { c.fillStyle = heat(t); c.fillRect(x + k * 19, y, 18, 62); });
      const right = x > 256, tx = right ? x + 72 : x - 14, al = right ? 'left' : 'right';
      text(c, name, tx, y + 12, SANS('bold', 11), C.dim, al);
      text(c, `${Math.round(temps.reduce((a, b) => a + b) / 3)}°`, tx, y + 36, SANS('bold', 24), C.white, al);
      text(c, `${psi} PSI`, tx, y + 54, MONO(12), C.text, al);
      const bx = right ? tx : tx - 70; c.fillStyle = C.grid; c.fillRect(bx, y + 62, 70, 5); c.fillStyle = C.cyan; c.fillRect(bx, y + 62, 70 * wear / 40, 5);
      text(c, `WEAR ${wear}%`, tx, y + 80, SANS('bold', 10), C.dim, al);
    }
  },
  trackmap(c) {
    frame(c, 'TRACK MAP', 'DRS ENABLED  ·  TRACK CLEAR');
    const pts = [[70, 232], [42, 186], [62, 128], [122, 100], [158, 62], [242, 52], [298, 78], [330, 126], [300, 160], [246, 150], [216, 182], [258, 212], [318, 226], [344, 258], [150, 264], [70, 232]];
    const path = new Path2D();
    path.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
    for (let i = 1; i < pts.length; i++) { const p = pts[i], n = pts[(i + 1) % (pts.length - 1)]; path.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2); }
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = '#1c2b39'; c.lineWidth = 13; c.stroke(path);
    c.strokeStyle = '#33485c'; c.lineWidth = 7; c.stroke(path);
    c.setLineDash([140, 1000]); c.lineDashOffset = -40; c.strokeStyle = C.purple; c.lineWidth = 3.5; c.stroke(path);
    c.lineDashOffset = -300; c.strokeStyle = C.green; c.stroke(path);
    c.lineDashOffset = -560; c.strokeStyle = C.yellow; c.stroke(path); c.setLineDash([]);
    c.fillStyle = C.white; c.fillRect(98, 244, 3, 16);
    [[120, 101, '#3b6ff5'], [250, 52, '#28d9c4'], [328, 120, '#ff3441'], [232, 166, '#ff8a1e'], [304, 228, '#8f9bff'], [56, 150, '#c6ff4a']].forEach(([x, y, col]) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); });
    c.strokeStyle = C.cyan; c.lineWidth = 2; c.beginPath(); c.arc(180, 263, 10, 0, TAU); c.stroke();
    c.fillStyle = C.cyan; c.beginPath(); c.arc(180, 263, 6, 0, TAU); c.fill();
    text(c, '64', 180, 249, SANS('bold', 11), C.cyan, 'center');
    const rows = [['S1', '28.114', C.purple], ['S2', '35.902', C.green], ['S3', '27.886', C.yellow], ['LAP', '1:31.902', C.white], ['BEST', '1:31.402', C.purple]];
    rows.forEach(([k, v, col], i) => { text(c, k, 384, 66 + i * 38, SANS('bold', 11), C.dim); text(c, v, 500, 66 + i * 38 + 18, MONO(18), col, 'right'); });
  },
  weather(c) {
    frame(c, 'WEATHER RADAR', 'UPDATED 14:32');
    const cx = 132, cy = 160, r = 112;
    c.fillStyle = '#04120c'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.clip();
    const blob = (x, y, s, col) => { const g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); };
    blob(70, 110, 50, 'rgba(54,217,122,.75)'); blob(84, 102, 22, 'rgba(255,210,63,.85)'); blob(200, 220, 44, 'rgba(54,217,122,.6)'); blob(60, 210, 30, 'rgba(54,217,122,.45)');
    if (c.createConicGradient) { const sweep = c.createConicGradient(-1.1, cx, cy); sweep.addColorStop(0, 'rgba(94,239,160,.35)'); sweep.addColorStop(.12, 'rgba(94,239,160,0)'); c.fillStyle = sweep; c.fillRect(cx - r, cy - r, r * 2, r * 2); }
    c.restore();
    c.strokeStyle = '#1d4a35'; c.lineWidth = 1; for (const k of [.33, .66, 1]) { c.beginPath(); c.arc(cx, cy, r * k, 0, TAU); c.stroke(); }
    c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
    c.strokeStyle = C.white; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, cy, 22, 13, -.4, 0, TAU); c.stroke();
    const rows = [['TRACK', '41.2°C'], ['AIR', '27.8°C'], ['HUMIDITY', '54 %'], ['WIND', '3.1 m/s NE']];
    rows.forEach(([k, v], i) => { text(c, k, 268, 62 + i * 34, SANS('bold', 10), C.dim); text(c, v, 268, 62 + i * 34 + 19, MONO(17), C.white); });
    text(c, 'RAIN RISK · NEXT 60 MIN', 268, 206, SANS('bold', 10), C.dim);
    [8, 12, 20, 34, 46, 40].forEach((p, i) => { c.fillStyle = p > 30 ? C.yellow : C.green; c.fillRect(270 + i * 38, 270 - p, 26, p); text(c, `${p}`, 283 + i * 38, 262 - p, MONO(10), C.text, 'center'); });
  },
  strategy(c) {
    frame(c, 'RACE STRATEGY', 'PIT WINDOW  L24 – L29');
    const x0 = 64, x1 = 500, laps = 57, X = l => x0 + (x1 - x0) * l / laps;
    c.fillStyle = 'rgba(94,224,239,.12)'; c.fillRect(X(24), 40, X(29) - X(24), 206);
    for (let l = 0; l <= laps; l += 10) { c.fillStyle = C.grid; c.fillRect(X(l), 40, 1, 206); text(c, `L${l}`, X(l), 258, MONO(10), C.dim, 'center'); }
    const plans = [['C64', [['S', 0, 25], ['M', 25, 57]]], ['VER', [['M', 0, 21], ['H', 21, 57]]], ['RUS', [['M', 0, 27], ['H', 27, 57]]], ['HAM', [['S', 0, 18], ['M', 18, 41], ['S', 41, 57]]], ['MOR', [['H', 0, 33], ['M', 33, 57]]], ['LAN', [['M', 0, 24], ['H', 24, 57]]], ['KAI', [['S', 0, 16], ['H', 16, 57]]]];
    const col = { S: C.red, M: C.yellow, H: '#d9e0e6' };
    plans.forEach(([code, stints], k) => {
      const y = 46 + k * 28.5;
      text(c, code, 14, y + 15, MONO(13), k === 0 ? C.cyan : C.white);
      for (const [cmp, a, b] of stints) { c.fillStyle = col[cmp]; c.globalAlpha = .85; c.beginPath(); rrect(c, X(a) + 1, y + 3, X(b) - X(a) - 2, 15, 4); c.fill(); c.globalAlpha = 1; }
    });
    c.fillStyle = C.white; c.fillRect(X(23), 38, 2, 210);
    text(c, 'UNDERCUT +1.8s     OVERCUT −0.6s     SAFETY CAR 34%', 14, 280, SANS('bold', 11), C.text);
  },
  energy(c) {
    frame(c, 'ERS  ·  ENERGY', 'MODE 6  ·  HOTLAP');
    c.lineCap = 'round'; c.lineWidth = 16; c.strokeStyle = C.grid; c.beginPath(); c.arc(104, 150, 74, .75 * Math.PI, 2.25 * Math.PI); c.stroke();
    c.strokeStyle = C.cyan; c.beginPath(); c.arc(104, 150, 74, .75 * Math.PI, (.75 + 1.5 * .64) * Math.PI); c.stroke(); c.lineCap = 'butt';
    text(c, '64%', 104, 156, SANS('bold', 34), C.white, 'center'); text(c, 'BATTERY', 104, 178, SANS('bold', 10), C.dim, 'center');
    text(c, 'DEPLOY / HARVEST · LAST 12 LAPS', 210, 52, SANS('bold', 10), C.dim);
    c.fillStyle = C.faint; c.fillRect(210, 150, 290, 1);
    for (let i = 0; i < 12; i++) {
      const up = 30 + 40 * Math.abs(Math.sin(i * 1.7)), dn = 26 + 38 * Math.abs(Math.cos(i * 1.3));
      c.fillStyle = C.green; c.fillRect(214 + i * 24, 150 - up, 15, up);
      c.fillStyle = C.blue; c.fillRect(214 + i * 24, 151, 15, dn);
    }
    text(c, 'FUEL 48.3 kg    TARGET 1.72 kg/lap    DELTA +0.04', 14, 270, SANS('bold', 12), C.text);
  },
  brakes(c) {
    frame(c, 'BRAKE TEMPS', 'BIAS 56.5% F');
    const corners = [['FL', 742], ['FR', 768], ['RL', 611], ['RR', 594]];
    corners.forEach(([k, t], i) => {
      const x = 14 + (i % 2) * 250, y = 44 + Math.floor(i / 2) * 118;
      c.fillStyle = '#08101a'; c.fillRect(x, y, 236, 106);
      text(c, k, x + 12, y + 22, SANS('bold', 12), C.dim);
      text(c, `${t}°C`, x + 224, y + 30, SANS('bold', 28), t > 700 ? C.orange : C.yellow, 'right');
      const g = c.createLinearGradient(x + 12, 0, x + 224, 0); g.addColorStop(0, C.blue); g.addColorStop(.5, C.yellow); g.addColorStop(1, C.red);
      c.fillStyle = g; c.fillRect(x + 12, y + 52, 212, 8);
      c.fillStyle = C.white; c.fillRect(x + 12 + 212 * clamp((t - 300) / 700), y + 46, 3, 20);
      text(c, `DISC ${(32 - i * .4).toFixed(1)} mm    PAD ${(18 - i * .6).toFixed(1)} mm`, x + 12, y + 88, MONO(11), C.text);
    });
  },
  gaps(c, scroll) {
    frame(c, 'GAP TO LEADER', 'LAST 20 LAPS  ·  SECONDS');
    const x0 = 36, w = 400, y0 = 40, h = 232;
    for (let s = 0; s <= 20; s += 5) { const y = y0 + h - 4 - (h - 8) * s / 20; c.fillStyle = C.grid; c.fillRect(x0, y, w, 1); text(c, `${s}`, x0 - 6, y + 4, MONO(10), C.dim, 'right'); }
    const lines = [[0, C.cyan, 0], [1.6, '#3b6ff5', 1], [4.2, '#28d9c4', 2], [6.1, '#ff3441', 3], [10.4, '#ff8a1e', 4], [14.8, '#8f9bff', 5]];
    wrapX(c, x0, y0, w, h, off => {
      for (const [base, col, k] of lines) {
        c.strokeStyle = col; c.lineWidth = k === 0 ? 3 : 2; c.beginPath();
        for (let i = 0; i <= w; i += 2) {
          const g = k === 0 ? 0 : base + 1.4 * Math.sin(TAU * i / w * 2 + k) + .7 * Math.sin(TAU * i / w * 5 + k * 2);
          const y = y0 + h - 4 - (h - 8) * clamp(g / 20);
          if (i === 0) c.moveTo(x0 + i + off, y); else c.lineTo(x0 + i + off, y);
        }
        c.stroke();
      }
    });
    scroll(x0, y0, w, h, .02, 0);
    DRIVERS.slice(0, 6).forEach(([code, col], k) => { c.fillStyle = col; c.fillRect(446, 52 + k * 36, 10, 10); text(c, code, 462, 62 + k * 36, MONO(13), C.white); });
  },
  onboard(c) {
    const sky = c.createLinearGradient(0, 0, 0, 150); sky.addColorStop(0, '#0b1530'); sky.addColorStop(.75, '#3d2a52'); sky.addColorStop(1, '#ff8a4a');
    c.fillStyle = sky; c.fillRect(0, 0, TW, 150);
    c.fillStyle = '#0b0f14'; c.fillRect(0, 150, TW, 138);
    const vx = 280, vy = 146;
    c.fillStyle = '#2a3038'; c.beginPath(); c.moveTo(vx - 6, vy); c.lineTo(vx + 6, vy); c.lineTo(TW + 120, TH); c.lineTo(-160, TH); c.fill();
    for (let k = 0; k < 9; k++) {
      const a = Math.pow(k / 9, 2), b = Math.pow((k + 1) / 9, 2);
      for (const side of [-1, 1]) {
        c.fillStyle = k % 2 ? C.white : C.red;
        const e = t => [vx + side * (6 + t * 390), vy + t * 142], f = t => [vx + side * (6 + t * 330), vy + t * 142];
        const [ax, ay] = e(a), [bx, by] = e(b), [cx2, cy2] = f(b), [dx, dy] = f(a);
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx2, cy2); c.lineTo(dx, dy); c.fill();
      }
    }
    c.fillStyle = '#10161d'; c.beginPath(); c.moveTo(0, TH); c.quadraticCurveTo(TW / 2, 200, TW, TH); c.fill();
    c.fillStyle = 'rgba(4,7,12,.7)'; c.fillRect(0, 0, TW, 30);
    text(c, 'ONBOARD  ·  CAR 64', 14, 20, SANS('bold', 14), C.white);
    c.fillStyle = C.red; c.beginPath(); c.arc(TW - 40, 15, 4, 0, TAU); c.fill(); text(c, 'LIVE', TW - 32, 19, SANS('bold', 10), C.text);
    for (let k = 0; k < 15; k++) { c.fillStyle = k < 9 ? C.green : k < 12 ? C.yellow : C.red; c.globalAlpha = k < 12 ? 1 : .35; c.fillRect(146 + k * 15, 42, 11, 8); } c.globalAlpha = 1;
    text(c, '287', 256, 252, SANS('bold', 38), C.white, 'center'); text(c, 'KM/H', 256, 270, SANS('bold', 10), C.dim, 'center');
    c.strokeStyle = C.white; c.lineWidth = 2; c.strokeRect(318, 222, 34, 40); text(c, '7', 335, 254, SANS('bold', 28), C.white, 'center');
  },
  engine(c) {
    frame(c, 'POWER UNIT', 'ICE  ·  MGU-K  ·  MGU-H');
    text(c, '11 840', 14, 94, SANS('bold', 46), C.white); text(c, 'RPM', 196, 94, SANS('bold', 12), C.dim);
    for (let k = 0; k < 24; k++) { c.fillStyle = k < 16 ? C.cyan : k < 21 ? C.yellow : C.red; c.globalAlpha = k < 19 ? 1 : .3; c.fillRect(14 + k * 10, 108, 7, 18); } c.globalAlpha = 1;
    const stats = [['OIL', '118 °C'], ['WATER', '104 °C'], ['OIL P', '4.9 bar'], ['FUEL P', '498 bar'], ['MGU-K', '120 kW'], ['MGU-H', '41k rpm']];
    stats.forEach(([k, v], i) => { const x = 14 + (i % 3) * 82, y = 150 + Math.floor(i / 3) * 56; text(c, k, x, y + 12, SANS('bold', 10), C.dim); text(c, v, x, y + 34, MONO(15), C.white); });
    text(c, 'CYLINDER TEMPS', 284, 52, SANS('bold', 10), C.dim);
    [612, 628, 604, 619, 640, 609].forEach((t, k) => { const h = (t - 560) * 2.4; c.fillStyle = t > 630 ? C.orange : C.cyan; c.fillRect(290 + k * 36, 250 - h, 24, h); text(c, `C${k + 1}`, 302 + k * 36, 268, MONO(10), C.dim, 'center'); text(c, `${t}`, 302 + k * 36, 244 - h, MONO(10), C.text, 'center'); });
  },
  radio(c, scroll) {
    frame(c, 'TEAM RADIO', 'CH 1  ·  CAR 64');
    const lines = [
      ['ENG', 'Box this lap, box this lap.'], ['DRV', 'Copy. Rears are starting to go.'], ['ENG', 'Gap behind 2.4 seconds. Push now.'],
      ['ENG', 'Switch to strat mode six.'], ['DRV', 'Understood, managing the fronts.'], ['ENG', 'Purple sector one. Keep it up.'],
      ['ENG', 'Rain expected in fifteen minutes.'], ['DRV', 'Balance feels good on the softs.'], ['ENG', 'Yellow flag turn nine, careful.'], ['ENG', 'DRS enabled. Target 1:31.9.'],
    ];
    const x = 8, y = 36, w = 496, h = 240, step = h / lines.length;
    wrapY(c, x, y, w, h, off => lines.forEach(([who, msg], k) => {
      const yy = y + k * step + off + 17;
      text(c, `14:${String(20 + k).padStart(2, '0')}`, x + 6, yy, MONO(11), C.dim);
      pill(c, x + 54, yy - 12, 36, 16, who === 'ENG' ? 'rgba(94,224,239,.22)' : 'rgba(255,138,30,.22)');
      text(c, who, x + 72, yy, SANS('bold', 10), who === 'ENG' ? C.cyan : C.orange, 'center');
      text(c, msg, x + 100, yy, SANS('normal', 14), C.text);
    }));
    scroll(x, y, w, h, 0, -.035);
  },
  risk(c) {
    frame(c, 'CARBONSPLIT  ·  RISK DESK', 'FX  ·  METALS  ·  FUTURES');
    const x0 = 14, y0 = 46, w = 280, h = 170, pts = [];
    for (let i = 0; i <= 60; i++) pts.push(.18 + .65 * i / 60 + .06 * Math.sin(i * .55) - .05 * Math.max(0, Math.sin(i * .21 + 2)));
    const P = (i, v) => [x0 + w * i / 60, y0 + h - h * v];
    const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, 'rgba(94,224,239,.35)'); g.addColorStop(1, 'rgba(94,224,239,0)');
    c.beginPath(); pts.forEach((v, i) => { const [x, y] = P(i, v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.lineTo(x0 + w, y0 + h); c.lineTo(x0, y0 + h); c.fillStyle = g; c.fill();
    c.beginPath(); pts.forEach((v, i) => { const [x, y] = P(i, v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.strokeStyle = C.cyan; c.lineWidth = 2.5; c.stroke();
    text(c, 'EQUITY', x0, y0 + 12, SANS('bold', 10), C.dim);
    const pos = [['EURUSD', '1.0842', '+0.38%', C.green], ['XAUUSD', '2384.1', '−0.12%', C.red], ['NQ', '18902', '+0.61%', C.green], ['GBPJPY', '197.42', '+0.21%', C.green], ['CL', '78.64', '−0.47%', C.red]];
    pos.forEach(([s, p, ch, col], i) => { const y = 64 + i * 32; text(c, s, 312, y, MONO(13), C.white); text(c, p, 436, y, MONO(13), C.text, 'right'); text(c, ch, 500, y, MONO(12), col, 'right'); });
    text(c, 'RISK / TRADE 0.50%     MAX DD 3.1%     R:R 1 : 2.4', 14, 262, SANS('bold', 12), C.text);
  },
  laps(c) {
    frame(c, 'LAP TIMES  ·  CAR 64', 'BEST 1:31.402');
    text(c, 'LAP       TIME          DELTA       S1   S2   S3', 14, 48, SANS('bold', 10), C.dim);
    const times = ['1:32.118', '1:31.954', '1:32.402', '1:31.402', '1:31.771', '1:32.015', '1:31.688', '1:31.902', '1:32.230', '1:31.860'];
    const sectors = ['GYY', 'GGY', 'YYY', 'PPG', 'GYG', 'YGY', 'GPG', 'PGY', 'YYG', 'GGG'];
    const col = { P: C.purple, G: C.green, Y: C.yellow };
    times.forEach((t, k) => {
      const y = 70 + k * 21.5, best = t === '1:31.402';
      text(c, `L${14 + k}`, 14, y, MONO(13), C.dim);
      text(c, t, 70, y, MONO(14), best ? C.purple : C.white);
      const delta = ((parseFloat(t.slice(2)) - 31.402)).toFixed(3);
      text(c, best ? 'BEST' : `+${delta}`, 220, y, MONO(13), best ? C.purple : C.text, 'right');
      [...sectors[k]].forEach((s, j) => { c.fillStyle = col[s]; c.fillRect(260 + j * 30, y - 11, 24, 12); });
    });
    text(c, 'AVG', 380, 92, SANS('bold', 10), C.dim); text(c, '1:31.934', 380, 116, MONO(18), C.white);
    text(c, 'THEORETICAL', 380, 160, SANS('bold', 10), C.dim); text(c, '1:31.188', 380, 184, MONO(18), C.purple);
  },
  pitstop(c) {
    frame(c, 'PIT STOP', 'BOX LAP 23');
    text(c, '2.31', 20, 136, SANS('bold', 78), C.white); text(c, 's', 184, 136, SANS('bold', 30), C.dim);
    text(c, 'STATIONARY', 22, 160, SANS('bold', 11), C.dim);
    text(c, 'PIT LANE 19.84s   DELTA −0.42', 22, 262, SANS('bold', 12), C.green);
    const rows = [['JACK UP', .21], ['FRONT L', 1.92], ['FRONT R', 1.88], ['REAR L', 2.04], ['REAR R', 1.97], ['RELEASE', 2.31]];
    rows.forEach(([k, t], i) => {
      const y = 54 + i * 36;
      text(c, k, 258, y + 12, SANS('bold', 10), C.dim);
      c.fillStyle = C.grid; c.fillRect(322, y + 2, 140, 12);
      c.fillStyle = i === 5 ? C.cyan : C.green; c.fillRect(322, y + 2, 140 * t / 2.5, 12);
      text(c, t.toFixed(2), 504, y + 13, MONO(12), C.white, 'right');
    });
  },
  session(c, scroll) {
    frame(c, 'SESSION', 'GREEN FLAG', C.green);
    text(c, '00:42:17', 256, 104, SANS('bold', 58), C.white, 'center');
    text(c, 'REMAINING', 256, 124, SANS('bold', 11), C.dim, 'center');
    [['LAP', '23 / 57'], ['TRACK', '41.2 °C'], ['AIR', '27.8 °C']].forEach(([k, v], i) => { text(c, k, 80 + i * 176, 160, SANS('bold', 10), C.dim, 'center'); text(c, v, 80 + i * 176, 184, MONO(17), C.white, 'center'); });
    c.fillStyle = C.green; c.fillRect(14, 204, TW - 28, 8);
    const x = 0, y = 230, w = TW, h = 50;
    c.fillStyle = '#08101a'; c.fillRect(x, y, w, h);
    const items = [['EURUSD', '▲ 0.38', C.green], ['XAUUSD', '▼ 0.12', C.red], ['NQ', '▲ 0.61', C.green], ['GBPJPY', '▲ 0.21', C.green]];
    wrapX(c, x, y, w, h, off => items.forEach(([s, ch, col], k) => {
      const xx = x + k * (w / items.length) + off + 12;
      text(c, s, xx, y + 31, MONO(13), C.white); text(c, ch, xx + 62, y + 31, MONO(12), col);
    }));
    scroll(x, y, w, h, .045, 0);
  },
};

export function createScreenAtlas(T, { textures, materials }) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const tiles = {};
  SCREEN_TILES.forEach((name, k) => {
    const x = (k % COLS) * TW, y = Math.floor(k / COLS) * TH;
    const tile = tiles[name] = { x, y, scroll: [0, 0, 0, 0], vel: [0, 0] };
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, TW, TH); c.clip();
    TILES[name](c, (rx, ry, rw, rh, u, v) => {
      // Scroll window in texture space (canvas is flipped on upload).
      tile.scroll = [(x + rx) / W, 1 - (y + ry + rh) / H, (x + rx + rw) / W, 1 - (y + ry) / H];
      tile.vel = [u, v];
    });
    c.restore();
  });

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  textures.push(texture);

  const time = { value: 0 };
  const material = new T.MeshBasicMaterial({ map: texture });
  material.color.setScalar(1.08);
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = 'attribute vec4 scrollRect;\nattribute vec2 scrollVel;\nvarying vec4 vScrollRect;\nvarying vec2 vScrollVel;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvScrollRect = scrollRect;\nvScrollVel = scrollVel;');
    shader.fragmentShader = 'uniform float uTime;\nvarying vec4 vScrollRect;\nvarying vec2 vScrollVel;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 screenUv = vMapUv;
        vec2 lo = vScrollRect.xy, hi = vScrollRect.zw;
        if (dot(vScrollVel, vScrollVel) > 0. && all(greaterThan(screenUv, lo)) && all(lessThan(screenUv, hi))) {
          vec2 span = hi - lo;
          screenUv = lo + fract((screenUv - lo) / span + vScrollVel * uTime) * span;
        }
        // Gradients from the unwrapped UV keep mip selection steady at the seam.
        vec4 sampledDiffuseColor = textureGrad(map, screenUv, dFdx(vMapUv), dFdy(vMapUv));
        diffuseColor *= sampledDiffuseColor;
        // Faint rolling refresh band, like a camera catching a real panel.
        diffuseColor.rgb *= 1.0 + 0.045 * smoothstep(0.9, 1.0, fract(vMapUv.y * 4.0 - uTime * 0.35));`);
  };
  material.customProgramCacheKey = () => 'garage-screens-v1';
  materials.push(material);

  // A screen quad whose UVs point at one tile, carrying that tile's scroll window.
  function quad(name, w, h) {
    const t = tiles[name] ?? tiles.timing;
    const g = new T.PlaneGeometry(w, h);
    const u0 = (t.x + 1) / W, u1 = (t.x + TW - 1) / W, v0 = 1 - (t.y + TH - 1) / H, v1 = 1 - (t.y + 1) / H;
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    g.setAttribute('scrollRect', new T.Float32BufferAttribute(Array.from({ length: 4 }, () => t.scroll).flat(), 4));
    g.setAttribute('scrollVel', new T.Float32BufferAttribute(Array.from({ length: 4 }, () => t.vel).flat(), 2));
    return g;
  }

  return { material, quad, update(t) { time.value = t; } };
}

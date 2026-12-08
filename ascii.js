/* ASCII pieces around the site.
   - [data-ascii="mark"]: the monogram drawn in characters. Strokes are dense
     glyphs in the logo's own colours, the inside of each letter is filled with
     faint dots. Now and then a scan line passes over it; near the pointer the
     characters scramble and settle back.
   - [data-ascii="jupiter"]: Jupiter on Cassini's map of the planet, with the
     four Galilean moons in their real order and periods, turning at night.
   - [data-ascii="sky"]: a strip of drifting character stars, with the odd
     shooting star.
   - .sect: a small quiet marker (number and name) beside the section.
   Every canvas runs only while it is on screen. */
(() => {
  const root = document.documentElement;
  const isLight = () => root.dataset.theme === "light";
  const token = (n) => getComputedStyle(root).getPropertyValue(n).trim();
  const RAMP = " .:-=+*#%@";
  const NOISE = "01<>/\\|_=+*#%&$@{}[]~^";
  const pick = (s) => s[(Math.random() * s.length) | 0];
  const mono = () => getComputedStyle(root).getPropertyValue("--font-mono").trim() || "monospace";

  /* fit reads layout only after the canvas was resized (or the zoom changed), not every frame */
  const fitAll = [], dirty = new WeakSet();
  const ro = new ResizeObserver((es) => es.forEach((e) => dirty.add(e.target)));
  addEventListener("resize", () => fitAll.forEach((c) => dirty.add(c)));
  const fit = (c) => {
    if (!c.dataset.fit) { c.dataset.fit = "1"; fitAll.push(c); ro.observe(c); dirty.add(c); }
    if (!dirty.has(c)) return false;
    dirty.delete(c);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    // layout size, not the transformed rect: a scaled or hidden parent must not resize the canvas
    const lw = c.offsetWidth, lh = c.offsetHeight;
    if (!lw || !lh) { dirty.add(c); return false; }
    const w = Math.round(lw * dpr), h = Math.round(lh * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; }
    return false;
  };
  const whileVisible = (el, frame, fps = 24) => {
    let raf = 0, seen = false, last = 0, prev = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 1000 / fps - 2) return;
      const dt = Math.min(0.1, (t - (prev || t)) / 1000); prev = last = t;
      frame(t, dt);
    };
    const sync = () => {
      const go = seen && !document.hidden;
      if (go && !raf) { prev = 0; raf = requestAnimationFrame(loop); }
      if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(el);
    document.addEventListener("visibilitychange", sync);
  };
  const pointerIn = (el) => {
    const p = { x: -1e4, y: -1e4, on: false };
    let vis = false;
    new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (!vis) p.on = false; }).observe(el);
    addEventListener("pointermove", (e) => {
      if (!vis) return;   // read the rect only while the canvas is on screen
      const r = el.getBoundingClientRect();
      p.x = (e.clientX - r.left) / r.width; p.y = (e.clientY - r.top) / r.height;
      p.on = p.x > -0.2 && p.x < 1.2 && p.y > -0.2 && p.y < 1.2;
    }, { passive: true });
    return p;
  };

  /* ---------- the monogram ----------
     The picture itself stays on show. Where the pointer passes, the picture
     gives way to characters in the same colours, and they settle back into the
     picture behind it. Now and then a diagonal band does the same on its own. */
  const mark = (host) => {
    const src = host.dataset.src || "/assets/pfp.png";
    const COLS = Math.max(44, Math.min(+host.dataset.cols || 120, Math.round((host.offsetWidth || host.getBoundingClientRect().width) / 3.2))), ROWS = Math.round(COLS / 1.8);
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-canvas"; canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d");
    const ptr = pointerIn(canvas);
    let cells = null;

    const pics = { dark: new Image(), light: new Image() };
    pics.dark.src = src;
    pics.light.src = host.dataset.srcLight || "/assets/pfp-inverted.png";
    const img = new Image();
    img.onload = () => {
      const S = 6, w = COLS * S, h = Math.round(ROWS * S * 1.8), SY = S * 1.8;
      const off = document.createElement("canvas"); off.width = w; off.height = h;
      const o = off.getContext("2d"); o.drawImage(img, 0, 0, w, h);
      const d = o.getImageData(0, 0, w, h).data;
      const cov = new Float32Array(COLS * ROWS), rgb = [];
      for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
        let n = 0, r = 0, g = 0, b = 0;
        for (let y = 0; y < SY; y++) for (let x = 0; x < S; x++) {
          const k = ((Math.floor(cy * SY) + y) * w + cx * S + x) * 4;
          if (d[k + 3] > 90) { n++; r += d[k]; g += d[k + 1]; b += d[k + 2]; }
        }
        const i = cy * COLS + cx;
        cov[i] = n / (S * SY);
        rgb[i] = n ? [r / n, g / n, b / n] : null;
      }
      // cells next to a stroke wall the letters in; flood the outside from the border
      const WR = Math.max(1, Math.round(COLS / 55));
      const wall = (x, y) => {
        for (let dy = -WR; dy <= WR; dy++) for (let dx = -WR; dx <= WR; dx++) {
          const X = x + dx, Y = y + dy;
          if (X >= 0 && X < COLS && Y >= 0 && Y < ROWS && cov[Y * COLS + X] > 0.04) return true;
        }
        return false;
      };
      const out = new Uint8Array(COLS * ROWS), stack = [];
      for (let x = 0; x < COLS; x++) stack.push([x, 0], [x, ROWS - 1]);
      for (let y = 0; y < ROWS; y++) stack.push([0, y], [COLS - 1, y]);
      while (stack.length) {
        const [x, y] = stack.pop();
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
        const i = y * COLS + x;
        if (out[i] || wall(x, y)) continue;
        out[i] = 1; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
      cells = [];
      for (let y = 0; y < ROWS; y++) {
        let carry = null;
        for (let x = 0; x < COLS; x++) {
          const i = y * COLS + x;
          if (rgb[i] && cov[i] > 0.04) {
            carry = rgb[i];
            const lv = Math.min(9, 6 + Math.round(cov[i] * 4));
            cells.push({ x, y, kind: 1, rgb: rgb[i], lv, ch: RAMP[lv], hot: 0, seed: Math.random() });
          } else if (!out[i] && !cov[i]) {
            cells.push({ x, y, kind: 0, rgb: carry, lv: 1 + ((x + y) % 2), ch: (x + y) % 2 ? ":" : ".", hot: 0, seed: Math.random() });
          }
        }
      }
      // inside cells take the colour of the stroke that encloses them
      for (const c of cells) if (!c.rgb) c.rgb = [227, 178, 79];
      host.dataset.live = "";
      start();
    };
    img.src = src;

    const colour = (rgb, light) => {
      const [r, g, b] = rgb, grey = Math.max(r, g, b) - Math.min(r, g, b) < 40;
      if (!light) return grey ? "238,234,242" : `${r | 0},${g | 0},${b | 0}`;
      return grey ? "28,25,20" : `${(r * 0.62) | 0},${(g * 0.48) | 0},${(b * 0.2) | 0}`;
    };

    let sweep = -1, nextSweep = 1500;
    const start = () => whileVisible(canvas, (t, dt) => {
      fit(canvas);
      const W = canvas.width, H = canvas.height, cw = W / COLS, ch = H / ROWS;
      const light = isLight(), pic = light ? pics.light : pics.dark;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W, H);
      if (pic.complete && pic.naturalWidth) ctx.drawImage(pic, 0, 0, W, H);
      // the scan: a bright scrambling edge crosses the picture from top left to
      // bottom right, leaving characters behind that fade back into the picture
      if (t > nextSweep) { sweep = 0; nextSweep = t + 5000 + Math.random() * 1500; }
      if (sweep >= 0) { sweep += dt * 1.3; if (sweep > 1.5) sweep = -1; }
      const front = sweep - 0.35;
      const px = ptr.x * COLS, py = ptr.y * ROWS, R = COLS * 0.14;
      const hot = [];
      for (const c of cells) {
        const diag = (c.x / COLS + c.y / ROWS) / 2;
        const d = sweep >= 0 ? diag - front : 9;
        c.flash = d > -0.035 && d < 0.02 ? 1 - Math.abs(d + 0.0075) / 0.0275 : 0;
        const tail = d <= 0 && d > -0.07 ? 1 + d / 0.07 : 0;
        const near = ptr.on ? Math.min(1, Math.max(0, 1 - Math.hypot(c.x - px, (c.y - py) * 1.8) / R) * 1.6) : 0;
        c.ph = Math.max((c.ph || 0) - dt * 0.9, near);   // the pointer trail lingers, the scan does not
        c.hot = Math.max(c.ph, tail, c.flash);
        if (c.hot > 0.02) hot.push(c);
        else c.tmp = null;
      }
      if (!hot.length) return;
      // cut the picture away under the hot cells
      ctx.globalCompositeOperation = "destination-out";
      for (const c of hot) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, c.hot * 1.4).toFixed(2)})`;
        ctx.fillRect(c.x * cw, c.y * ch, cw + 0.5, ch + 0.5);
      }
      // and draw the characters in its place
      ctx.globalCompositeOperation = "source-over";
      ctx.font = `600 ${(ch * 0.95).toFixed(1)}px ${mono()}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const c of hot) {
        if (c.flash > 0.1) {
          // the edge itself: scrambled, bright, glowing
          c.tmp = c.kind ? pick(NOISE) : Math.random() < 0.5 ? "0" : "1";
          const col = light ? "28,25,20" : "255,241,207";
          ctx.shadowColor = light ? "rgba(166,114,12,0.6)" : "rgba(255,226,160,0.9)";
          ctx.shadowBlur = ch * 0.9;
          ctx.fillStyle = `rgba(${col},${(c.kind ? 1 : 0.7) * Math.min(1, 0.4 + c.flash).toFixed(2)})`;
          ctx.fillText(c.tmp, (c.x + 0.5) * cw, (c.y + 0.5) * ch);
          ctx.shadowBlur = 0;
          continue;
        }
        if (c.hot > 0.5 && Math.random() < dt * 8) c.tmp = c.kind ? pick(NOISE) : Math.random() < 0.5 ? "0" : "1";
        if (c.hot <= 0.5) c.tmp = null;
        const a = Math.min(1, c.hot * 1.4) * (c.kind ? 1 : light ? 0.45 : 0.4);
        ctx.fillStyle = `rgba(${colour(c.rgb, light)},${a.toFixed(2)})`;
        ctx.fillText(c.tmp || c.ch, (c.x + 0.5) * cw, (c.y + 0.5) * ch);
      }
    });
  };

  /* ---------- Jupiter ----------
     Cassini's cylindrical map of the planet (NASA/JPL/Space Science Institute,
     public domain), wrapped on a sphere and shaded per pixel: lit from the upper
     left, soft at the limb. It turns once every 9 h 55 m of Jupiter's own day,
     and the four Galilean moons keep their true order, relative sizes and
     periods, each locked to its orbit. One clock runs all of it. */
  const jupiter = (host) => {
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-canvas"; canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d");
    const TW = 2048, TH = 1024, N = 160;    // map (lon x lat) and the rendered disc size
    let map = null;                          // the map, once it has loaded
    const pic = new Image();
    pic.onload = () => {
      const c2 = document.createElement("canvas"); c2.width = TW; c2.height = TH;
      const o2 = c2.getContext("2d", { willReadFrequently: true });
      o2.drawImage(pic, 0, 0, TW, TH);
      map = o2.getImageData(0, 0, TW, TH).data;
    };
    pic.src = "/assets/space/jupiter.webp";
    function smooth(a, b, v) { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
    const off = document.createElement("canvas"); off.width = off.height = N;
    const octx = off.getContext("2d"), img = octx.createImageData(N, N), px = img.data;
    const L = (() => { const v = [-0.55, -0.45, 0.7], m = Math.hypot(...v); return v.map((c) => c / m); })();
    const TILT = 0.05;                                       // 3 degrees of axial tilt
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    const TURN = 30;                                          // seconds per turn of the planet
    const JOV = 9.925 / 24;                                    // its day, in Earth days
    /* The Galileans: real periods in days, real radii in planet radii, orbits
       squeezed to fit the square, and drawn three times life size so a moon of
       a few pixels still reads as a world. */
    const moons = [
      { p: 1.769, r: 0.0260, o: 0.62, a: 0.2 },     // Io
      { p: 3.551, r: 0.0223, o: 0.75, a: 2.1 },     // Europa
      { p: 7.155, r: 0.0377, o: 0.91, a: 4.0 },     // Ganymede
      { p: 16.689, r: 0.0345, o: 1.16, a: 1.1 },    // Callisto
    ].map((m) => ({ ...m, size: m.r * 3 }));

    /* ---------- each moon's own ground ----------
       A small equirectangular skin, made once per moon: maria and highlands out
       of noise, craters as bright rims over dark floors, and Europa's lineae as
       streaks. The sphere below wears it and turns it once per orbit, which is
       what a locked moon really does. */
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const vn = (x, y, per) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = hash(((xi % per) + per) % per, yi), b = hash((((xi + 1) % per) + per) % per, yi);
      const c = hash(((xi % per) + per) % per, yi + 1), d = hash((((xi + 1) % per) + per) % per, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const ground = (base, dark, bright, seed, craters, lines) => {
      const w = 128, h = 64, out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const nx = x / w, ny = y / h;
        const n = vn(nx * 8 + seed, ny * 5 + seed, 8) * 0.6 + vn(nx * 20 + seed, ny * 13 + seed, 20) * 0.4;
        const t = Math.min(1, Math.max(-1, (n - 0.5) * 2.6));
        let col = t < 0 ? mix(base, dark, -t) : mix(base, bright, t * 0.7);
        if (lines && vn(nx * 3 + seed, ny * 26, 3) > 0.62) col = mix(col, dark, 0.6);
        const k = hash(x + seed * 17.3, y + seed * 5.1);
        if (k > 1 - craters) col = bright;
        else if (k < craters * 0.45) col = dark;
        const o = (y * w + x) * 4;
        out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = 255;
      }
      return { d: out, w, h };
    };
    const SKIN = [
      ground([240, 228, 176], [176, 96, 44], [252, 246, 214], 1, 0.02, false),    // Io, sulphur
      ground([238, 236, 230], [150, 112, 92], [252, 252, 250], 2, 0.006, true),   // Europa, ice and cracks
      ground([172, 160, 144], [96, 88, 80], [232, 226, 214], 3, 0.05, false),     // Ganymede, old and bright
      ground([116, 110, 102], [64, 60, 56], [212, 206, 194], 4, 0.11, false),     // Callisto, cratered
    ];
    moons.forEach((m, i) => (m.skin = SKIN[i]));
    /* the disc never changes shape, only the longitude under it: work out once,
       per pixel, where it looks (latitude row, longitude offset) and how it is
       lit, so each redraw is only the map lookup */
    const G = { lon: new Float32Array(N * N), disc: null, y0: new Uint16Array(N * N), fy: new Float32Array(N * N), sh: new Float32Array(N * N), a: new Uint8Array(N * N) };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = ((x + 0.5) / N) * 2 - 1, Y = ((y + 0.5) / N) * 2 - 1, r2 = X * X + Y * Y, i = y * N + x;
      if (r2 >= 1) continue;
      const Z = Math.sqrt(1 - r2), yy = Y * ct - Z * st, zz = Y * st + Z * ct;
      const lat = Math.asin(Math.max(-1, Math.min(1, -yy))), ty = (0.5 - lat / Math.PI) * (TH - 1);
      G.lon[i] = Math.atan2(X, zz); G.y0[i] = Math.min(TH - 2, Math.floor(ty)); G.fy[i] = ty - Math.floor(ty);
      const lit = Math.max(0, X * L[0] + Y * L[1] + Z * L[2]);
      const limb = 0.35 + 0.65 * Math.pow(Z, 0.55);     // soft darkening toward the edge
      const spec = Math.pow(Math.max(0, 2 * lit * Z - L[2]), 24) * 0.45;   // specular highlight
      const rim = Math.pow(Math.max(0, 1 - Z), 3) * 0.18;                 // rim light
      G.sh[i] = Math.min(1.2, (0.1 + 1.0 * Math.pow(lit, 0.8)) * limb + spec + rim);
      G.a[i] = 255 * (1 - smooth(0.965, 1, Math.sqrt(r2)));  // anti-aliased rim
      G.lon[i] /= Math.PI * 2;                            // longitude as a fraction of a turn
    }
    { const d = []; for (let i = 0; i < N * N; i++) if (G.a[i]) d.push(i); G.disc = Int32Array.from(d); }   // only the disc is redrawn
    const render = (spin) => {
      if (!map) return false;
      const s = spin / (Math.PI * 2), disc = G.disc;
      for (let k = 0, n = disc.length; k < n; k++) {
        const i = disc[k], o = i * 4, a = G.a[i];
        let u = G.lon[i] + s; u -= Math.floor(u);
        const tx = u * TW, x0 = tx | 0, fx = tx - x0, fy = G.fy[i], y0 = G.y0[i];
        const x1 = x0 + 1 === TW ? 0 : x0 + 1;
        const m00 = (y0 * TW + x0) * 4, m10 = (y0 * TW + x1) * 4, m01 = ((y0 + 1) * TW + x0) * 4, m11 = ((y0 + 1) * TW + x1) * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy, sh = G.sh[i];
        px[o] = Math.min(255, (map[m00] * w00 + map[m10] * w10 + map[m01] * w01 + map[m11] * w11) * sh);
        px[o + 1] = Math.min(255, (map[m00 + 1] * w00 + map[m10 + 1] * w10 + map[m01 + 1] * w01 + map[m11 + 1] * w11) * sh);
        px[o + 2] = Math.min(255, (map[m00 + 2] * w00 + map[m10 + 2] * w10 + map[m01 + 2] * w01 + map[m11 + 2] * w11) * sh * 0.97);
        px[o + 3] = a;
      }
      octx.putImageData(img, 0, 0);
      return true;
    };
    /* a moon: a real sphere of its own, its ground turning once per orbit, lit
       by the same sun as the planet, with a thin airless limb */
    const drawMoon = (d, R, t) => {
      const rr = Math.max(2.5, d.m.size * R * (d.front ? 1.1 : 0.9));
      const S = Math.max(6, Math.ceil(rr * 2)), sk = d.m.skin;
      if (!d.m.buf || d.m.buf.c.width !== S) {   // (a new size also drops the cached skin)
        const mc = document.createElement("canvas"); mc.width = mc.height = S;
        const mg = mc.getContext("2d");
        d.m.buf = { c: mc, g: mg, im: mg.createImageData(S, S) };
      }
      const { c: mc, g: mg, im } = d.m.buf, p = im.data, sd = sk.d;
      // a moon turns once per orbit: the skin only needs redrawing about 8 times a second
      if (d.m.buf.t !== undefined && t - d.m.buf.t < 120) { ctx.drawImage(mc, d.x - S / 2, d.y - S / 2, S, S); return; }
      d.m.buf.t = t;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const X = ((x + 0.5) / S) * 2 - 1, Y = ((y + 0.5) / S) * 2 - 1, r2 = X * X + Y * Y, o = (y * S + x) * 4;
        if (r2 >= 1) { p[o + 3] = 0; continue; }
        const Z = Math.sqrt(1 - r2);
        const lat = Math.asin(Math.max(-1, Math.min(1, -Y))), lon = Math.atan2(X, Z) + d.turn + 0.25;   // spin nudge
        const tx = (((lon / (Math.PI * 2)) % 1) + 1) % 1 * sk.w, ty = (0.5 - lat / Math.PI) * (sk.h - 1);
        const x0 = Math.floor(tx) % sk.w, fx = tx - Math.floor(tx), y0 = Math.min(sk.h - 2, Math.floor(ty)), fy = ty - y0, x1 = (x0 + 1) % sk.w;
        const a0 = (y0 * sk.w + x0) * 4, a1 = (y0 * sk.w + x1) * 4, b0 = ((y0 + 1) * sk.w + x0) * 4, b1 = ((y0 + 1) * sk.w + x1) * 4;
        const r = (sd[a0] * (1 - fx) + sd[a1] * fx) * (1 - fy) + (sd[b0] * (1 - fx) + sd[b1] * fx) * fy;
        const g = (sd[a0 + 1] * (1 - fx) + sd[a1 + 1] * fx) * (1 - fy) + (sd[b0 + 1] * (1 - fx) + sd[b1 + 1] * fx) * fy;
        const b = (sd[a0 + 2] * (1 - fx) + sd[a1 + 2] * fx) * (1 - fy) + (sd[b0 + 2] * (1 - fx) + sd[b1 + 2] * fx) * fy;
        const lit = Math.max(0, X * L[0] + Y * L[1] + Z * L[2]);
        const spec = Math.pow(Math.max(0, 2 * lit * Z - L[2]), 18) * 0.32;   // moon specular nudge
        const sh = Math.min(1.15, (0.05 + 0.95 * Math.pow(lit, 0.85)) * (0.62 + 0.38 * Math.pow(Z, 0.5)) + spec);
        const edge = 1 - Math.min(1, Math.max(0, (Math.sqrt(r2) - 0.94) / 0.06));
        p[o] = r * sh; p[o + 1] = g * sh; p[o + 2] = b * sh; p[o + 3] = edge * 255;
      }
      mg.putImageData(im, 0, 0);
      ctx.drawImage(mc, d.x - S / 2, d.y - S / 2, S, S);
    };
    let halo = null, haloKey = "", ready = false;
    const frame = (t, dt) => {
      fit(canvas);
      const W = canvas.width, H = canvas.height, cx = W * 0.5, cy = H * 0.5;
      // planet, haze and every moon (outermost orbit plus the moon's own radius) stay inside the canvas
      const R = Math.min(W, H) * 0.2, PAD = 3 * (devicePixelRatio || 1);
      const reach = Math.max(...moons.map((m) => m.o));   // outermost orbit, in planet radii before scaling
      const ORB = Math.min(2.2, (Math.min(cx, cy) - PAD - 0.15 * R) / (reach * R));
      const time = t / 1000, spin = (time / TURN) * Math.PI * 2;
      ctx.clearRect(0, 0, W, H);
      const light = isLight();
      // a faint haze around the planet
      const key = W + "x" + H + light;
      if (key !== haloKey) {   // the gradient only changes with the size or the theme
        haloKey = key;
        halo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.28);
        halo.addColorStop(0, light ? "rgba(196,140,90,0.14)" : "rgba(227,178,79,0.16)"); halo.addColorStop(1, "rgba(0,0,0,0)");
      }
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      // every moon, its own period against Jupiter's own day
      const place = (m) => {
        const turn = (time / TURN) * (JOV / m.p) + m.a;
        const ang = turn % (Math.PI * 2);
        return {
          m, turn, front: Math.sin(ang) > 0,
          x: cx + Math.cos(ang) * m.o * R * ORB,
          y: cy + Math.sin(ang) * m.o * R * ORB * 0.082 - m.o * R * 0.05,
        };
      };
      const ds = moons.map(place);
      ds.filter((d) => !d.front).forEach((d) => drawMoon(d, R, t));
      ready = render(spin) || ready;   // every frame: about 20k pixels, well under a millisecond
      ctx.imageSmoothingQuality = "medium";
      if (ready) ctx.drawImage(off, cx - R, cy - R, R * 2, R * 2);
      ds.filter((d) => d.front).forEach((d) => drawMoon(d, R, t));
    };
    whileVisible(canvas, frame, 60);
  };

  /* ---------- a strip of drifting stars ---------- */
  const sky = (host) => {
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-canvas"; canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d");
    let stars = [], shot = null, nextShot = 2000;
    const seed = (W, H, cw, ch) => {
      const cols = W / cw, rows = H / ch;
      stars = Array.from({ length: Math.round(cols * rows * 0.03) }, () => {
        const z = Math.random();
        return { x: Math.random() * cols, y: (Math.random() * rows) | 0, z, c: z > 0.85 ? pick("*+") : z > 0.5 ? "+" : ".", p: Math.random() * 6 };
      });
    };
    whileVisible(canvas, (t, dt) => {
      const changed = fit(canvas);
      const W = canvas.width, H = canvas.height, ch = 14 * (W / canvas.getBoundingClientRect().width), cw = ch * 0.62;
      if (changed || !stars.length) seed(W, H, cw, ch);
      const cols = W / cw, light = isLight();
      ctx.clearRect(0, 0, W, H);
      ctx.font = `500 ${ch.toFixed(1)}px ${mono()}`; ctx.textBaseline = "top";
      const warm = light ? "140,90,10" : "227,178,79", cool = light ? "92,96,108" : "214,224,255";
      for (const s of stars) {
        s.x -= dt * (0.4 + s.z * 2.2);
        if (s.x < -1) s.x += cols + 1;
        const a = (0.2 + s.z * 0.6) * (0.7 + 0.3 * Math.sin(t / 700 + s.p));
        ctx.fillStyle = `rgba(${s.p > 4 ? cool : warm},${a.toFixed(2)})`;
        ctx.fillText(s.c, Math.round(s.x) * cw, s.y * ch);
      }
      if (!shot && t > nextShot) shot = { x: cols + 2, y: Math.random() * (H / ch - 1) | 0, v: 28 + Math.random() * 20 };
      if (shot) {
        shot.x -= dt * shot.v;
        const tail = "*=-~-.  ";
        for (let k = 0; k < tail.length; k++) {
          ctx.fillStyle = `rgba(${warm},${(1 - k / tail.length).toFixed(2)})`;
          ctx.fillText(tail[k], Math.round(shot.x + k) * cw, shot.y * ch);
        }
        if (shot.x < -10) { shot = null; nextShot = t + 3000 + Math.random() * 5000; }
      }
    }, 15);
  };

  /* ---------- section markers ----------
     A small quiet label beside the content: its number and name. */
  const marker = (sect, i) => {
    const el = document.createElement("div");
    el.className = "sect-mark"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<b>${String(i + 2).padStart(2, "0")}</b><span>${sect.dataset.rule || sect.id || ""}</span>`;
    sect.prepend(el);
  };

  const run = () => {
    document.querySelectorAll('[data-ascii="mark"]').forEach(mark);
    document.querySelectorAll('[data-ascii="jupiter"]').forEach(jupiter);
    document.querySelectorAll('[data-ascii="sky"]').forEach(sky);
    document.querySelectorAll(".sect").forEach(marker);
  };
  document.fonts && document.fonts.ready ? document.fonts.ready.then(run) : run();
})();

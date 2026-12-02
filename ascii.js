/* ASCII pieces around the site.
   - [data-ascii="mark"]: the monogram drawn in characters. Strokes are dense
     glyphs in the logo's own colours, the inside of each letter is filled with
     faint dots. Now and then a scan line passes over it; near the pointer the
     characters scramble and settle back.
   - [data-ascii="jupiter"]: Jupiter with the Great Red Spot and four moons,
     turning slowly (canvas, shaded per pixel).
   - [data-ascii="sky"]: a strip of drifting character stars, with the odd
     shooting star.
   - .sect: a small quiet marker (number and name) beside the section.
   Every canvas runs only while it is on screen. Reduced motion draws once. */
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const isLight = () => root.dataset.theme === "light";
  const token = (n) => getComputedStyle(root).getPropertyValue(n).trim();
  const RAMP = " .:-=+*#%@";
  const NOISE = "01<>/\\|_=+*#%&$@{}[]~^";
  const pick = (s) => s[(Math.random() * s.length) | 0];
  const mono = () => getComputedStyle(root).getPropertyValue("--font-mono").trim() || "monospace";

  const fit = (c) => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    // layout size, not the transformed rect: a scaled or hidden parent must not resize the canvas
    const lw = c.offsetWidth, lh = c.offsetHeight;
    if (!lw || !lh) return false;
    const w = Math.round(lw * dpr), h = Math.round(lh * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; }
    return false;
  };
  const whileVisible = (el, frame, fps = 30) => {
    if (reduce) { requestAnimationFrame((t) => frame(t, 0)); return; }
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
    addEventListener("pointermove", (e) => {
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
    const src = host.dataset.src || "assets/pfp.png";
    const COLS = Math.max(44, Math.min(+host.dataset.cols || 120, Math.round((host.offsetWidth || host.getBoundingClientRect().width) / 3.2))), ROWS = Math.round(COLS / 1.8);
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-canvas"; canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d");
    const ptr = pointerIn(canvas);
    let cells = null;

    const pics = { dark: new Image(), light: new Image() };
    pics.dark.src = src;
    pics.light.src = host.dataset.srcLight || "assets/pfp-inverted.png";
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
     A banded gas giant, shaded as a sphere (soft limb, lit from the upper left),
     with the Great Red Spot and four small moons. The cloud texture is made once;
     each frame turns it and shades it. */
  const jupiter = (host) => {
    host.style.aspectRatio = "5 / 4";
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-canvas"; canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d");
    const TW = 512, TH = 256, N = 340;      // texture (lon x lat) and the rendered disc size
    // smooth value noise, tiling in longitude
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const vnoise = (x, y, per) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = hash(((xi % per) + per) % per, yi), b = hash((((xi + 1) % per) + per) % per, yi);
      const c = hash(((xi % per) + per) % per, yi + 1), d = hash((((xi + 1) % per) + per) % per, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const PAL = [[238, 226, 200], [222, 192, 150], [196, 150, 104], [170, 112, 74], [214, 178, 138], [150, 100, 70]];
    const tex = new Float32Array(TW * TH * 3);
    const SPOT = { lon: 0.62 * TW, lat: 0.655 * TH, rx: 0.075 * TW, ry: 0.052 * TH };
    for (let y = 0; y < TH; y++) {
      const lat = (y / TH - 0.5) * Math.PI;                 // -90 .. 90
      for (let x = 0; x < TW; x++) {
        const nx = x / TW;
        // zonal flow: each band is stretched along longitude and wobbles at its edge
        const warp = (vnoise(nx * 10, y / 14, 10) - 0.5) * 0.35 + (vnoise(nx * 26, y / 6, 26) - 0.5) * 0.12;
        const q = Math.sin(lat * 7.2 + warp * 2.4) * 0.55 + Math.sin(lat * 17 + 1.3 + warp) * 0.22 + (vnoise(nx * 40, y / 3, 40) - 0.5) * 0.18;
        const t = Math.min(0.999, Math.max(0, q * 0.5 + 0.5)) * (PAL.length - 1) * 0.84;
        const i0 = Math.floor(t), f = t - i0;
        let r = PAL[i0][0] + (PAL[i0 + 1][0] - PAL[i0][0]) * f, g = PAL[i0][1] + (PAL[i0 + 1][1] - PAL[i0][1]) * f, b = PAL[i0][2] + (PAL[i0 + 1][2] - PAL[i0][2]) * f;
        // poles are hazy and darker
        const pole = Math.pow(Math.abs(lat) / (Math.PI / 2), 3);
        r = r * (1 - pole * 0.45) + 70 * pole * 0.45; g = g * (1 - pole * 0.4) + 74 * pole * 0.4; b = b * (1 - pole * 0.3) + 88 * pole * 0.3;
        // the Great Red Spot: an oval in the south, with a pale collar
        let dx = Math.abs(x - SPOT.lon); dx = Math.min(dx, TW - dx);
        const dd = Math.hypot(dx / SPOT.rx, (y - SPOT.lat) / SPOT.ry);
        if (dd < 1.5) {
          const core = 1 - smooth(0.55, 1.0, dd), collar = smooth(0.9, 1.0, dd) * (1 - smooth(1.0, 1.5, dd));
          const sw = (vnoise(nx * 60, y / 2, 60) - 0.5) * 0.25;
          r += (188 - r) * core + (240 - r) * collar * 0.45; g += (84 + sw * 60 - g) * core + (222 - g) * collar * 0.45; b += (58 - b) * core + (190 - b) * collar * 0.45;
        }
        const o = (y * TW + x) * 3; tex[o] = r; tex[o + 1] = g; tex[o + 2] = b;
      }
    }
    function smooth(a, b, v) { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
    const off = document.createElement("canvas"); off.width = off.height = N;
    const octx = off.getContext("2d"), img = octx.createImageData(N, N), px = img.data;
    const L = (() => { const v = [-0.55, -0.45, 0.7], m = Math.hypot(...v); return v.map((c) => c / m); })();
    const TILT = 0.07;                                      // a touch of axial tilt
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    const moons = [
      { r: 0.62, p: 5.4, a: 0.2, s: 0.017, c: "236,214,150" },   // Io
      { r: 0.76, p: 9.6, a: 2.1, s: 0.014, c: "226,222,214" },   // Europa
      { r: 0.94, p: 19, a: 4.0, s: 0.022, c: "190,176,160" },    // Ganymede
      { r: 1.12, p: 44, a: 1.1, s: 0.02, c: "132,120,108" },     // Callisto
    ];
    const render = (spin) => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const X = ((x + 0.5) / N) * 2 - 1, Y = ((y + 0.5) / N) * 2 - 1, r2 = X * X + Y * Y, o = (y * N + x) * 4;
        if (r2 >= 1) { px[o + 3] = 0; continue; }
        const Z = Math.sqrt(1 - r2), yy = Y * ct - Z * st, zz = Y * st + Z * ct;
        const lat = Math.asin(Math.max(-1, Math.min(1, -yy))), lon = Math.atan2(X, zz) + spin;
        let tx = ((lon / (Math.PI * 2)) % 1 + 1) % 1 * TW, ty = (0.5 - lat / Math.PI) * (TH - 1);
        const x0 = Math.floor(tx), fx = tx - x0, y0 = Math.min(TH - 2, Math.floor(ty)), fy = ty - y0, x1 = (x0 + 1) % TW;
        let r = 0, g = 0, b = 0;
        for (let k = 0; k < 3; k++) {
          const v = (tex[(y0 * TW + x0) * 3 + k] * (1 - fx) + tex[(y0 * TW + x1) * 3 + k] * fx) * (1 - fy) + (tex[((y0 + 1) * TW + x0) * 3 + k] * (1 - fx) + tex[((y0 + 1) * TW + x1) * 3 + k] * fx) * fy;
          if (k === 0) r = v; else if (k === 1) g = v; else b = v;
        }
        const lit = Math.max(0, X * L[0] + Y * L[1] + Z * L[2]);
        const limb = 0.35 + 0.65 * Math.pow(Z, 0.55);     // soft darkening toward the edge
        const sh = Math.min(1.05, 0.1 + 1.0 * Math.pow(lit, 0.8)) * limb;
        const edge = 1 - smooth(0.965, 1, Math.sqrt(r2));  // anti-aliased rim
        px[o] = Math.min(255, r * sh); px[o + 1] = Math.min(255, g * sh); px[o + 2] = Math.min(255, b * sh * 0.97); px[o + 3] = 255 * edge;
      }
      octx.putImageData(img, 0, 0);
    };
    let spin = Math.random() * 6, last = -1e9;
    whileVisible(canvas, (t, dt) => {
      const resized = fit(canvas);
      const W = canvas.width, H = canvas.height, R = Math.min(W * 0.3, H * 0.4), cx = W * 0.5, cy = H * 0.5;
      spin += dt * 0.05;
      ctx.clearRect(0, 0, W, H);
      const light = isLight(), tt = t / 1000;
      // a faint haze around the planet
      const halo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.28);
      halo.addColorStop(0, light ? "rgba(196,140,90,0.14)" : "rgba(227,178,79,0.16)"); halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      const dot = (m) => {
        const ang = m.a + (tt / m.p) * Math.PI * 2 * 0.6, mx = cx + Math.cos(ang) * m.r * R * 2.2, my = cy + Math.sin(ang) * m.r * R * 0.18 - m.r * R * 0.05;
        return { m, x: mx, y: my, front: Math.sin(ang) > 0, vis: !(Math.abs(mx - cx) < R && Math.sin(ang) <= 0) };
      };
      const ds = moons.map(dot);
      const drawMoon = (d) => {
        if (!d.vis) return;
        const rr = d.m.s * W * (d.front ? 1.1 : 0.9);
        ctx.fillStyle = `rgba(${d.m.c},${light ? 0.95 : 0.9})`;
        ctx.beginPath(); ctx.arc(d.x, d.y, rr, 0, Math.PI * 2); ctx.fill();
        // dark side of each moon
        ctx.fillStyle = "rgba(10,9,8,0.45)";
        ctx.beginPath(); ctx.arc(d.x + rr * 0.35, d.y + rr * 0.3, rr, 0, Math.PI * 2); ctx.arc(d.x, d.y, rr, 0, Math.PI * 2, true); ctx.fill("evenodd");
      };
      ds.filter((d) => !d.front).forEach(drawMoon);
      if (t - last > 70 || resized || reduce) { last = t; render(spin); }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off, cx - R, cy - R, R * 2, R * 2);
      ds.filter((d) => d.front).forEach(drawMoon);
    }, 20);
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
      stars = Array.from({ length: Math.round(cols * rows * 0.05) }, () => {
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
      if (!shot && t > nextShot && !reduce) shot = { x: cols + 2, y: Math.random() * (H / ch - 1) | 0, v: 28 + Math.random() * 20 };
      if (shot) {
        shot.x -= dt * shot.v;
        const tail = "*=-~-.  ";
        for (let k = 0; k < tail.length; k++) {
          ctx.fillStyle = `rgba(${warm},${(1 - k / tail.length).toFixed(2)})`;
          ctx.fillText(tail[k], Math.round(shot.x + k) * cw, shot.y * ch);
        }
        if (shot.x < -10) { shot = null; nextShot = t + 3000 + Math.random() * 5000; }
      }
    }, 20);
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

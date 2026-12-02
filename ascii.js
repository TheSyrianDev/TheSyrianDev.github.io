/* ASCII pieces around the site.
   - [data-ascii="mark"]: the monogram drawn in characters. Strokes are dense
     glyphs in the logo's own colours, the inside of each letter is filled with
     faint dots. Now and then a scan line passes over it; near the pointer the
     characters scramble and settle back.
   - [data-ascii="planet"]: a ringed planet in characters, turning slowly; the
     pointer moves its sun.
   - [data-ascii="sky"]: a strip of drifting character stars, with the odd
     shooting star.
   - .sect: a mono rule with the section's name across its top.
   - [data-corners]: + marks on the four corners of a card.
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

  /* ---------- a ringed planet ---------- */
  const planet = (host) => {
    const COLS = +host.dataset.cols || 58, ROWS = Math.round(COLS * 0.42);
    host.style.aspectRatio = `${COLS} / ${(ROWS * 1.8).toFixed(1)}`;
    const canvas = document.createElement("canvas");
    canvas.className = "ascii-canvas"; canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d"), ptr = pointerIn(canvas);
    const sun = { x: -0.6, y: -0.5 };
    let spin = 0;
    // a few fixed background stars in the empty cells
    const stars = Array.from({ length: 26 }, () => ({ x: (Math.random() * COLS) | 0, y: (Math.random() * ROWS) | 0, c: pick(".  .+*"), p: Math.random() * 6 }));
    whileVisible(canvas, (t, dt) => {
      fit(canvas);
      const W = canvas.width, H = canvas.height, cw = W / COLS, ch = H / ROWS, light = isLight();
      ctx.clearRect(0, 0, W, H);
      ctx.font = `600 ${(ch * 0.9).toFixed(1)}px ${mono()}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      spin += dt * 0.35;
      const tx = ptr.on ? (ptr.x - 0.5) * 2.4 : -0.6 + Math.sin(t / 5000) * 0.5, ty = ptr.on ? (ptr.y - 0.5) * 2.4 : -0.5;
      sun.x += (tx - sun.x) * Math.min(1, dt * 3); sun.y += (ty - sun.y) * Math.min(1, dt * 3);
      let lx = sun.x, ly = -sun.y, lz = 0.9; const ll = Math.hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;
      const R = ROWS * 0.3, cx = COLS / 2, cy = ROWS / 2, ASP = 1.8;   // characters are about twice as tall as wide
      const tilt = 0.32, ct = Math.cos(tilt), st = Math.sin(tilt);
      const warm = light ? [140, 90, 10] : [240, 196, 110], cool = light ? [92, 96, 108] : [110, 118, 136];
      const put = (x, y, g, a, c) => { ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(2)})`; ctx.fillText(g, (x + 0.5) * cw, (y + 0.5) * ch); };
      const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      const ringAt = (x, y, front) => {
        // the ring is a flat ellipse; it is in front of the planet on its lower half
        const X = (x - cx) / ASP, Y = (y - cy);
        const rx = X, ry = Y / 0.28;   // squash for the view angle
        const rr = Math.hypot(rx, ry) / R;
        if (rr < 1.35 || rr > 2.05) return null;
        if (front !== (Y > 0)) return null;
        const band = Math.sin(rr * 26) * 0.5 + 0.5;
        return { lv: 2 + Math.round(band * 4), k: (rr - 1.35) / 0.7 };
      };
      for (const s of stars) put(s.x, s.y, s.c, (0.25 + 0.25 * Math.sin(t / 900 + s.p)) * (light ? 0.6 : 1), light ? [80, 70, 60] : [200, 196, 230]);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const X = (x + 0.5 - cx) / ASP / R, Y = (y + 0.5 - cy) / R;
        const r2 = X * X + Y * Y;
        const back = ringAt(x + 0.5, y + 0.5, false);
        if (r2 <= 1) {
          const Z = Math.sqrt(1 - r2);
          // tilt the planet, then read its bands by latitude and its storms by longitude
          const yy = Y * ct - Z * st, zz = Y * st + Z * ct;
          const lat = Math.asin(Math.max(-1, Math.min(1, -yy))), lon = Math.atan2(X, zz) + spin;
          const bands = 0.5 + 0.5 * Math.sin(lat * 9 + Math.sin(lon * 2 + lat * 3) * 0.6);
          const lit = Math.max(0, X * lx - Y * ly + Z * lz);
          const v = Math.min(1, 0.06 + lit * (0.55 + 0.45 * bands));
          const front = ringAt(x + 0.5, y + 0.5, true);
          if (front) { put(x, y, RAMP[front.lv + 2], 0.85, mix(warm, cool, front.k)); continue; }
          const lv = Math.max(1, Math.round(v * 9));
          put(x, y, RAMP[lv], 0.35 + v * 0.65, mix(cool, warm, Math.min(1, lit * 1.2)));
        } else {
          const front = ringAt(x + 0.5, y + 0.5, true) || back;
          if (front) put(x, y, RAMP[front.lv], 0.7, mix(warm, cool, front.k));
        }
      }
    }, 24);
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

  /* ---------- section rules ---------- */
  const rule = (sect) => {
    const el = document.createElement("div");
    el.className = "ascii-rule"; el.setAttribute("aria-hidden", "true");
    sect.prepend(el);
    const name = sect.dataset.rule || sect.id || "";
    const right = sect.dataset.ruleEnd || "";
    const head = document.createElement("span"), fill = document.createElement("span"), tail = document.createElement("span");
    head.textContent = `+-- ${name} `; fill.className = "ascii-fill"; tail.textContent = ` ${right ? right + " " : ""}--+`;
    const base = "-".repeat(400);
    fill.textContent = base;
    el.append(head, fill, tail);
    if (reduce) return;
    // a short glitch now and then: a few characters flip and settle back
    const glitch = () => {
      const chars = [...base], n = Math.max(8, Math.floor(fill.clientWidth / 7.2));
      for (let k = 0; k < 4; k++) chars[(Math.random() * n) | 0] = pick("=~*+#");
      fill.textContent = chars.join("");
      setTimeout(() => (fill.textContent = base), 140);
      setTimeout(glitch, 2500 + Math.random() * 6000);
    };
    setTimeout(glitch, 1500 + Math.random() * 4000);
  };

  /* ---------- card corners ---------- */
  const corners = (el) => {
    for (const c of ["tl", "tr", "bl", "br"]) {
      const s = document.createElement("span");
      s.className = `cn cn-${c}`; s.setAttribute("aria-hidden", "true"); s.textContent = "+";
      el.append(s);
    }
  };

  const run = () => {
    document.querySelectorAll('[data-ascii="mark"]').forEach(mark);
    document.querySelectorAll('[data-ascii="planet"]').forEach(planet);
    document.querySelectorAll('[data-ascii="sky"]').forEach(sky);
    document.querySelectorAll(".sect").forEach(rule);
    document.querySelectorAll("[data-corners]").forEach(corners);
  };
  document.fonts && document.fonts.ready ? document.fonts.ready.then(run) : run();
})();

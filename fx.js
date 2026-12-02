/* The hero sky, in characters.
   Stars sit on a sphere around the viewer, and the view turns slowly on its
   own, like a panorama. Each star is a character chosen by its brightness, and
   it leaves a short trail of dots behind it as the sky turns. The pointer does
   not move anything. Positions are kept in floating point and drawn every frame,
   so the motion is smooth rather than stepping from cell to cell.
   Reduced motion: one still frame. */
(() => {
  const stage = document.querySelector(".stage");
  const canvas = document.getElementById("fx");
  if (!stage || !canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const art = document.querySelector(".mark-art");
  const hud = stage.querySelector("[data-hud]");

  const COUNT = 1400;
  const SPIN = 0.045;              // rad/s, the panorama turn
  const FOV = (62 * Math.PI) / 180;
  const TRAIL_EVERY = 70, TRAIL_LEN = 12;   // ms between samples, samples kept (about 0.8 s)

  // directions on a sphere; most stars faint, a few bright
  const stars = Array.from({ length: COUNT }, () => {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const m = Math.random() ** 2.4;
    return {
      x: s * Math.cos(a), y: u * 0.75, z: s * Math.sin(a), m,
      glyph: m > 0.82 ? "*" : m > 0.55 ? "+" : m > 0.25 ? ":" : ".",
      cool: Math.random() < 0.3,
      tw: Math.random() * Math.PI * 2, tws: 0.6 + Math.random() * 1.6,
      trail: [], on: false, X: 0, Y: 0,
    };
  });

  let W = 0, H = 0, dpr = 1, f = 1, font = "monospace";
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W; canvas.height = H;
    f = H / 2 / Math.tan(FOV / 2);
    font = getComputedStyle(root).getPropertyValue("--font-mono").trim() || "monospace";
    for (const s of stars) s.trail.length = 0;
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  const palette = () => root.dataset.theme === "light"
    ? { warm: "166,114,12", cool: "74,79,176", core: "107,71,6", k: 0.75 }
    : { warm: "227,178,79", cool: "169,196,255", core: "255,241,207", k: 1 };

  /* The sky behind the stars: a panorama painted once from noise and wrapped
     around the full turn, so it moves with the stars. Deep navy, a Milky Way
     band with dark dust lanes through it, and a few emission clouds in
     magenta, teal and gold. */
  const TW = 768, TH = 288;
  let sky = null;
  const paint = () => {
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const noise = (x, y, P) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = (i, j) => hash(((ix + i) % P + P) % P, iy + j);
      return (a(0, 0) * (1 - ux) + a(1, 0) * ux) * (1 - uy) + (a(0, 1) * (1 - ux) + a(1, 1) * ux) * uy;
    };
    const fbm = (x, y, P, o = 5, seed = 0) => { let v = 0, amp = 0.5, k = 1; for (let i = 0; i < o; i++) { v += amp * noise(x * k + seed, y * k + seed * 3, P * k); amp *= 0.5; k *= 2; } return v; };
    const c = document.createElement("canvas"); c.width = TW; c.height = TH;
    const g = c.getContext("2d"), img = g.createImageData(TW, TH), d = img.data;
    const P = 8;   // lattice cells across the full turn
    const clouds = [   // u across the turn, v down, size, colour
      [0.12, 0.42, 0.10, [210, 60, 150]], [0.2, 0.62, 0.07, [60, 170, 190]],
      [0.47, 0.35, 0.12, [120, 80, 230]], [0.56, 0.55, 0.06, [235, 150, 70]],
      [0.78, 0.48, 0.11, [200, 70, 120]], [0.86, 0.3, 0.07, [70, 150, 220]],
    ];
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const u = x / TW, v = y / TH, nx = u * P, ny = v * P * (TH / TW) * 2.2;
      // the band follows a gentle wave around the sky
      const bc = 0.5 + 0.16 * Math.sin(u * Math.PI * 2 + 0.8);
      const bd = Math.exp(-(((v - bc) / 0.13) ** 2));
      const n1 = fbm(nx, ny, P), n2 = fbm(nx * 1.7, ny * 1.7, Math.round(P * 1.7), 5, 11);
      const glow = bd * (0.35 + 0.9 * n1 ** 1.6);
      const dust = Math.max(0, Math.min(1, (n2 - 0.48) * 3.2)) * Math.exp(-(((v - bc) / 0.06) ** 2));
      // deep space base, a touch bluer near the band
      let R = 4 + 6 * bd, G = 6 + 8 * bd, B = 16 + 18 * bd;
      // the band: warm core fading to a cool edge
      const core = Math.exp(-(((v - bc) / 0.05) ** 2));
      R += glow * (60 + 90 * core); G += glow * (58 + 70 * core); B += glow * (88 + 30 * core);
      for (const [cu, cv, cs, col] of clouds) {
        let du = Math.abs(u - cu); du = Math.min(du, 1 - du);
        const fall = Math.exp(-((du / cs) ** 2 + ((v - cv) / (cs * 1.6)) ** 2));
        if (fall < 0.01) continue;
        const wisp = Math.max(0, fbm(nx * 2.3, ny * 2.3, Math.round(P * 2.3), 5, cu * 97) - 0.38) * 2.4;
        const k = fall * wisp * 0.75;
        R += col[0] * k; G += col[1] * k; B += col[2] * k;
      }
      const shade = 1 - dust * 0.85;
      const i = (y * TW + x) * 4;
      d[i] = Math.min(255, R * shade); d[i + 1] = Math.min(255, G * shade); d[i + 2] = Math.min(255, B * shade); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    sky = c;
  };
  const drawSky = (yaw, pitch, light) => {
    if (!sky) return;
    // the panorama spans a full turn, at the same scale the stars use at the centre
    const w = Math.PI * 2 * f, h = w * (TH / TW);
    let x0 = W / 2 - ((yaw / (Math.PI * 2)) % 1) * w;
    while (x0 > 0) x0 -= w;
    const y0 = H / 2 - h / 2 + pitch * f;
    if (light) return;
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = "high";
    for (let x = x0; x < W; x += w) ctx.drawImage(sky, x, y0, w, h);
    ctx.globalAlpha = 1;
  };
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 1)))(() => { paint(); if (reduce) requestAnimationFrame(draw); });

  let yaw = Math.random() * Math.PI * 2, prev = 0, sampleAt = 0, hudAt = 0;

  const draw = (now) => {
    const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now;
    if (!reduce) yaw += SPIN * dt;
    const pitch = 0.14 * Math.sin((now / 1000) * 0.06);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const p = palette(), light = root.dataset.theme === "light";
    const sample = now - sampleAt >= TRAIL_EVERY;
    if (sample) sampleAt = now;
    ctx.clearRect(0, 0, W, H);
    drawSky(yaw, pitch, light);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const small = `500 ${Math.round(11 * dpr)}px ${font}`, big = `600 ${Math.round(15 * dpr)}px ${font}`;
    const gap = 6 * dpr;   // trail dots at least this far apart

    // trails first, so the stars sit on top of them
    ctx.font = small;
    for (const s of stars) {
      // turn the sky: yaw around the vertical axis, then a slow pitch
      const x1 = s.x * cy - s.z * sy, z1 = s.x * sy + s.z * cy;
      const y2 = s.y * cp - z1 * sp, z2 = s.y * sp + z1 * cp;
      if (z2 < 0.08) { s.trail.length = 0; s.on = false; continue; }
      const X = W / 2 + (x1 / z2) * f, Y = H / 2 - (y2 / z2) * f;
      s.on = X > -40 && X < W + 40 && Y > -40 && Y < H + 40;
      if (!s.on) { s.trail.length = 0; continue; }
      s.X = X; s.Y = Y;
      if (sample && s.m > 0.2) { s.trail.unshift([X, Y]); if (s.trail.length > TRAIL_LEN) s.trail.pop(); }
      let lx = X, ly = Y;
      for (let i = 0; i < s.trail.length; i++) {
        const [tx, ty] = s.trail[i];
        if (Math.hypot(tx - lx, ty - ly) < gap) continue;
        lx = tx; ly = ty;
        const a = (0.1 + s.m * 0.5) * (1 - i / TRAIL_LEN) ** 1.5 * p.k;
        ctx.fillStyle = `rgba(${s.cool ? p.cool : p.warm},${a.toFixed(3)})`;
        ctx.fillText(".", tx, ty);
      }
    }
    // the stars
    for (const s of stars) {
      if (!s.on) continue;
      const tw = 0.75 + 0.25 * Math.sin((now / 1000) * s.tws + s.tw);
      const a = Math.min(1, (0.25 + s.m * 0.85) * tw) * p.k;
      const bright = s.glyph === "*";
      ctx.font = bright || s.glyph === "+" ? big : small;
      ctx.fillStyle = `rgba(${bright && !light ? p.core : s.cool ? p.cool : p.warm},${a.toFixed(3)})`;
      ctx.fillText(s.glyph, s.X, s.Y);
    }

    if (hud && now - hudAt > 200) {
      hudAt = now;
      const az = (((yaw * 180) / Math.PI) % 360 + 360) % 360, alt = (pitch * 180) / Math.PI;
      hud.textContent = `az ${az.toFixed(1).padStart(5, "0")}°  alt ${alt >= 0 ? "+" : "-"}${Math.abs(alt).toFixed(1).padStart(4, "0")}°  drift`;
    }
    // the monogram sways a little with the sky
    if (art && !reduce) art.style.transform = `perspective(900px) rotateY(${(Math.sin((now / 1000) * 0.35) * 7).toFixed(2)}deg) rotateX(${(Math.sin((now / 1000) * 0.23) * 4).toFixed(2)}deg)`;
  };

  stage.classList.add("fx-on");
  if (reduce) {
    requestAnimationFrame(draw);
    document.addEventListener("themechange", () => requestAnimationFrame(draw));
    return;
  }

  let raf = 0, seen = true;
  const loop = (now) => { raf = requestAnimationFrame(loop); draw(now); };
  const sync = () => {
    const go = seen && !document.hidden;
    if (go && !raf) { prev = 0; raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  sync();
})();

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

  const COUNT = 320;
  const SPIN = 0.045;              // rad/s, the panorama turn
  const FOV = (62 * Math.PI) / 180;
  const TRAIL_EVERY = 70, TRAIL_LEN = 12;   // ms between samples, samples kept (about 0.8 s)

  // directions on a sphere; most stars faint, a few bright
  const stars = Array.from({ length: COUNT }, () => {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const m = Math.random() ** 2.2;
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
      if (sample) { s.trail.unshift([X, Y]); if (s.trail.length > TRAIL_LEN) s.trail.pop(); }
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

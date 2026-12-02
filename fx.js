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
  const prog = () => parseFloat(getComputedStyle(stage).getPropertyValue("--p")) || 0;

  const COUNT = 2000;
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
    ? { warm: "255,248,225", cool: "255,255,255", core: "255,255,255", k: 0.5 }
    : { warm: "227,178,79", cool: "214,224,255", core: "255,241,207", k: 1 };

  /* The sky behind the stars: real 360 degree photographs, wrapped around the
     full turn so they move with the stars.
     Night: the Milky Way, ESO/S. Brunier (CC BY 4.0), tilted across the hero.
     Day: a partly cloudy sky, Poly Haven "Kloofendal 48d Partly Cloudy" (CC0).
     Each spans 360 degrees across, so one turn of the view is one width. */
  const load = (src) => { const i = new Image(); i.decoding = "async"; i.src = src; return i; };
  const pics = { night: null, day: null };
  const ready = (i) => i && i.complete && i.naturalWidth > 0;
  const want = () => {
    const k = root.dataset.theme === "light" ? "day" : "night";
    if (!pics[k]) pics[k] = load(`assets/sky/${k}.webp`);
    return pics[k];
  };
  const drawSky = (yaw, pitch, light) => {
    const pic = want();
    if (!ready(pic)) return;
    // one full turn is one image width, at the scale the stars use at the centre
    const w = Math.round(Math.PI * 2 * f), h = Math.round(w * (pic.naturalHeight / pic.naturalWidth));
    const tilt = light ? 0 : -0.32;                 // the band crosses the hero on a slant
    const reach = Math.hypot(W, H) / 2 + 2;         // tiles must cover the rotated frame
    let x0 = Math.round(-((((yaw / (Math.PI * 2)) % 1) + 1) % 1) * w);
    while (x0 > -reach) x0 -= w;
    // day: horizon a little below the hero, so mostly sky shows; night: band through the middle
    const y0 = (light ? -h * 0.55 : -h / 2) + pitch * f;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(tilt);
    ctx.imageSmoothingQuality = "high";
    for (let x = x0; x < reach; x += w) ctx.drawImage(pic, x, y0, w + 1, h);
    ctx.restore();
  };
  if (reduce) for (const k of ["night", "day"]) { const i = load(`assets/sky/${k}.webp`); pics[k] = i; i.onload = () => requestAnimationFrame(draw); }

  let yaw = Math.random() * Math.PI * 2, prev = 0, sampleAt = 0, hudAt = 0;

  const draw = (now) => {
    const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now;
    if (!reduce) yaw += SPIN * dt * (1 - 0.85 * (root.classList.contains("story-on") ? Math.min(1, prog()) : 0));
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

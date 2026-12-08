/* The world behind the page.
   One fixed backdrop, painted here, that the whole page sits on. It is a view
   into a sky that is turning slowly on its own, and scrolling tilts the view
   upward: light theme: day sky and clouds at the top of the page, dusk, then deep space with
   the Milky Way and stars further down. Dark theme: always night, from the first
   frame (the theme is read from <html data-theme>, set by the head script); scrolling
   only deepens it. Light theme: sunny sky easing into a
   soft warm paper tone. Nothing cuts; every layer crossfades with scroll.
   Stars are characters chosen by brightness, with a short trail of dots. */
(() => {
  const canvas = document.getElementById("fx");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  const root = document.documentElement;
  const art = document.querySelector(".mark-art");
  const hud = document.querySelector("[data-hud]");

  const mq = matchMedia("(prefers-reduced-motion: reduce)");
  let still = mq.matches;          // reduced motion: one static draw, no spin, twinkle, trails or sway
  const COUNT = 900;
  const SPIN = 0.045;              // rad/s, the panorama turn
  const FOV = (62 * Math.PI) / 180;
  const LIFT = 0.8;                // rad the view tilts up over the whole page
  const TRAIL_EVERY = 90, TRAIL_LEN = 6;   // ms between samples, samples kept
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  // directions on a sphere; most stars faint, a few bright
  const stars = Array.from({ length: COUNT }, () => {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const m = Math.random() ** 2.4;
    return {
      x: s * Math.cos(a), y: u * 0.8, z: s * Math.sin(a), m,
      glyph: m > 0.82 ? "*" : m > 0.55 ? "+" : m > 0.25 ? ":" : ".",
      cool: Math.random() < 0.3,
      tw: Math.random() * Math.PI * 2, tws: 0.6 + Math.random() * 1.6,
      trail: [], on: false, X: 0, Y: 0,
    };
  });

  let W = 0, H = 0, dpr = 1, f = 1, font = "monospace", bg = "14,13,11";
  const tokens = () => {
    font = getComputedStyle(root).getPropertyValue("--font-mono").trim() || "monospace";
    const h = getComputedStyle(root).getPropertyValue("--bg").trim().replace("#", "");
    if (h.length === 6) bg = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",");
  };
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    const r = canvas.getBoundingClientRect();
    const nw = Math.max(1, Math.round(r.width * dpr)), nh = Math.max(1, Math.round(r.height * dpr));
    if (nw === W && nh === H) return;   // same size: resetting the canvas would only clear it
    W = nw; H = nh;
    canvas.width = W; canvas.height = H;
    f = H / 2 / Math.tan(FOV / 2);
    tokens();
    for (const s of stars) s.trail.length = 0;
  };
  let rzT = 0;   // a window drag fires many resizes; settle, then resize once
  new ResizeObserver(() => { clearTimeout(rzT); rzT = setTimeout(() => { resize(); if (typeof once === "function") once(); }, 120); }).observe(canvas);
  resize();

  /* Real 360 degree photographs, wrapped around the full turn so they move with
     the stars. Night: the Milky Way, ESO/S. Brunier (CC BY 4.0). Day: a partly
     cloudy sky, Poly Haven "Kloofendal 48d Partly Cloudy" (CC0). */
  const load = (src) => { const i = new Image(); i.decoding = "async"; i.src = src; return i; };
  const pics = { night: load("/assets/sky/night.webp"), day: load("/assets/sky/day.webp") };
  const ready = (i) => i.complete && i.naturalWidth > 0;
  const layer = (pic, alpha, yaw, pitch, tilt, frac) => {
    if (alpha < 0.004 || !ready(pic)) return;
    // one full turn is one image width at the scale the stars use. Only the frame
    // itself has to be covered, and only the tilt makes it taller than the
    // screen: a picture tall enough is shown at its true angle, never enlarged.
    const reach = Math.hypot(W, H) / 2 + 2;
    const cover = (Math.abs(Math.sin(tilt)) * W + Math.abs(Math.cos(tilt)) * H) / 2 + 28;
    let w = Math.round(Math.PI * 2 * f), h = Math.round(w * (pic.naturalHeight / pic.naturalWidth));
    if (h < cover * 2) { const k = (cover * 2) / h; w = Math.round(w * k); h = Math.round(h * k); }
    let x0 = Math.round(-((((yaw / (Math.PI * 2)) % 1) + 1) % 1) * w);
    while (x0 > -reach) x0 -= w;
    const y0 = Math.min(-cover, Math.max(cover - h, -h * frac + pitch * f * 0.9));   // never show the picture's edge
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(tilt);
    ctx.imageSmoothingQuality = "medium";
    for (let x = x0; x < reach; x += w) ctx.drawImage(pic, x, y0, w + 1, h);
    ctx.restore();
  };

  let nightAt = 0;
  let yaw = Math.random() * Math.PI * 2, prev = 0, sampleAt = 0, hudAt = 0, ts = -1;
  const scrollP = () => clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));

  const draw = (now) => {
    const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now;
    const sp = scrollP();
    ts = still || ts < 0 ? sp : ts + (sp - ts) * Math.min(1, dt * 3.2);   // the world eases after the scroll
    const light = root.dataset.theme === "light";
    if (!still) yaw += SPIN * dt;
    const pitch = (still ? 0 : 0.1 * Math.sin((now / 1000) * 0.06)) + LIFT * smooth(0, 1, ts);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp2 = Math.sin(pitch);
    const space = smooth(0.0, 0.62, ts);           // 0 = day sky, 1 = deep space
    const sample = !still && now - sampleAt >= TRAIL_EVERY;
    if (sample) sampleAt = now;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = light ? `rgb(${bg})` : "#0a0908";
    ctx.fillRect(0, 0, W, H);

    if (light) {
      layer(pics.day, 1, yaw, pitch, 0, 0.55);
      // the sky thins toward paper as you go down, but never leaves it
      ctx.fillStyle = `rgba(${bg},${(0.55 * smooth(0.03, 0.4, ts)).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      // always night. A deep blue base shows until the photograph has loaded, then it fades in.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#070a14"); g.addColorStop(1, "#0b0a10");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (ready(pics.night) && !nightAt) nightAt = now;
      const fade = nightAt ? clamp((now - nightAt) / 700) : 0;
      layer(pics.night, fade, yaw, pitch, -0.32, 0.5);
      // scrolling only varies the night: dimmer and bluer near the top, the Milky Way
      // clearer further down, and a faint aurora-green and violet wash in between
      ctx.fillStyle = `rgba(6,8,18,${(0.42 - 0.3 * space).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      const au = 0.05 + 0.1 * Math.sin(Math.PI * smooth(0.08, 0.95, ts));
      const ag = ctx.createLinearGradient(0, H * 0.1, 0, H);
      ag.addColorStop(0, `rgba(60,200,170,0)`); ag.addColorStop(0.45, `rgba(70,190,170,${au.toFixed(3)})`);
      ag.addColorStop(0.75, `rgba(120,90,200,${(au * 0.8).toFixed(3)})`); ag.addColorStop(1, "rgba(120,90,200,0)");
      ctx.fillStyle = ag; ctx.fillRect(0, 0, W, H);
    }

    const k = light ? 0.55 * (1 - smooth(0.0, 0.3, ts)) : 0.6 + 0.4 * smooth(0.05, 0.55, ts);   // night stars: already out, deeper further down
    if (k > 0.01) {
      const p = light
        ? { warm: "255,248,225", cool: "255,255,255", core: "255,255,255" }
        : { warm: "227,178,79", cool: "214,224,255", core: "255,241,207" };
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const small = `500 ${Math.round(11 * dpr)}px ${font}`, big = `600 ${Math.round(15 * dpr)}px ${font}`;
      const gap = 6 * dpr;   // trail dots at least this far apart

      for (const s of stars) {
        // turn the sky: yaw around the vertical axis, then the pitch
        const x1 = s.x * cy - s.z * sy, z1 = s.x * sy + s.z * cy;
        const y2 = s.y * cp - z1 * sp2, z2 = s.y * sp2 + z1 * cp;
        if (z2 < 0.08) { s.trail.length = 0; s.on = false; continue; }
        const X = W / 2 + (x1 / z2) * f, Y = H / 2 - (y2 / z2) * f;
        s.on = X > -40 && X < W + 40 && Y > -40 && Y < H + 40;
        if (!s.on) { s.trail.length = 0; continue; }
        s.X = X; s.Y = Y;
      }
      // trails first, so the stars sit on top of them
      ctx.font = small;
      for (const s of stars) {
        if (!s.on || still) continue;
        if (sample && s.m > 0.3) { s.trail.unshift([s.X, s.Y]); if (s.trail.length > TRAIL_LEN) s.trail.pop(); }
        let lx = s.X, ly = s.Y;
        for (let i = 0; i < s.trail.length; i++) {
          const [tx, ty] = s.trail[i];
          if (Math.hypot(tx - lx, ty - ly) < gap) continue;
          lx = tx; ly = ty;
          const a = (0.1 + s.m * 0.5) * (1 - i / TRAIL_LEN) ** 1.5 * k;
          ctx.fillStyle = `rgba(${s.cool ? p.cool : p.warm},${a.toFixed(3)})`;
          ctx.fillText(".", tx, ty);
        }
      }
      for (const s of stars) {
        if (!s.on) continue;
        const tw = still ? 1 : 0.75 + 0.25 * Math.sin((now / 1000) * s.tws + s.tw);
        const a = Math.min(1, (0.25 + s.m * 0.85) * tw) * k;
        const bright = s.glyph === "*";
        ctx.font = bright || s.glyph === "+" ? big : small;
        ctx.fillStyle = `rgba(${bright && !light ? p.core : s.cool ? p.cool : p.warm},${a.toFixed(3)})`;
        ctx.fillText(s.glyph, s.X, s.Y);
      }
    }

    if (hud && now - hudAt > 200) {
      hudAt = now;
      const az = (((yaw * 180) / Math.PI) % 360 + 360) % 360, alt = (pitch * 180) / Math.PI;
      hud.textContent = `az ${az.toFixed(1).padStart(5, "0")}°  alt ${alt >= 0 ? "+" : "-"}${Math.abs(alt).toFixed(1).padStart(4, "0")}°  ${light ? (space < 0.33 ? "day" : space < 0.75 ? "dusk" : "night") : space < 0.5 ? "night" : "deep night"}`;
    }
    // the monogram sways a little with the sky
    if (art && !still) art.style.transform = `perspective(900px) rotateY(${(Math.sin((now / 1000) * 0.35) * 7).toFixed(2)}deg) rotateX(${(Math.sin((now / 1000) * 0.23) * 4).toFixed(2)}deg)`;
  };

  let raf = 0, lastDraw = 0, FPS = 20, queued = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    if (now - lastDraw < 1000 / FPS) return;
    lastDraw = now;
    draw(now);
  };
  // still mode: redraw only when something changed (scroll, theme, size, image load)
  const once = () => { if (queued || !still) return; queued = requestAnimationFrame((t) => { queued = 0; draw(t); }); };
  const sync = () => {
    const go = !document.hidden && !still;
    if (go && !raf) { prev = 0; lastDraw = 0; raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (still) once();
  };
  const setMotion = () => {
    still = mq.matches;
    if (still && art) art.style.transform = "";
    prev = 0; sync();
  };
  document.addEventListener("themechange", () => { tokens(); once(); });
  addEventListener("scroll", () => { if (still) { ts = scrollP(); once(); } }, { passive: true });
  for (const p of Object.values(pics)) p.addEventListener("load", () => { if (still) nightAt = -1e9; once(); });
  if (mq.addEventListener) mq.addEventListener("change", setMotion);
  document.addEventListener("visibilitychange", sync);
  sync();
})();

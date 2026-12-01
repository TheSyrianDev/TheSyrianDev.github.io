/* Hero ideas. Each idea runs only while it is on screen. */

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const isLight = () => document.documentElement.dataset.theme === "light";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* A canvas that matches its box at device resolution. */
const fit = (canvas, scale = 1) => {
  const dpr = Math.min(devicePixelRatio || 1, 2) * scale;
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; return true; }
  return false;
};

/* A loop that runs while `el` is visible and the tab is shown. */
const runWhileVisible = (el, frame, onShow) => {
  let raf = 0, seen = false, prev = 0;
  const loop = (t) => { const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t; frame(t, dt); raf = requestAnimationFrame(loop); };
  const sync = () => {
    const go = seen && !document.hidden;
    if (go && !raf) { prev = 0; raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was && onShow) onShow(); sync(); }, { threshold: 0.15 }).observe(el);
  document.addEventListener("visibilitychange", sync);
};

/* ---------- switcher: mark the idea in view ---------- */
{
  const tabs = new Map([...document.querySelectorAll("[data-tab]")].map((a) => [a.dataset.tab, a]));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      tabs.forEach((a) => a.removeAttribute("aria-current"));
      tabs.get(e.target.dataset.hero)?.setAttribute("aria-current", "true");
    }
  }, { threshold: 0.55 });
  document.querySelectorAll("[data-hero]").forEach((s) => io.observe(s));
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea") || e.altKey || e.ctrlKey || e.metaKey) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) document.querySelectorAll("[data-hero]")[n - 1]?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  });
}

/* ---------- 1. stream: the headline is decoded at LastEngine's measured speed ---------- */
{
  const sec = document.querySelector('[data-hero="stream"]');
  const out = sec.querySelector("[data-out]"), sub = sec.querySelector("[data-out-sub]");
  const dc = sec.querySelector("[data-dc]");
  const DECODE = 31.7;   // tok/s, logged 2026-11-06 on an RTX 3050 Laptop 4 GB
  const parts = [["I'm Omar. I build AI that runs on "], ["your", "gold"], [" machine."]];
  const subText = sub.textContent;
  // Rough sub-word pieces, close to how a tokenizer splits English.
  const pieces = (text) => text.match(/\s?[A-Za-z']{1,5}|\s?[^\sA-Za-z']|\s+/g) || [];
  let job = 0;

  const play = async () => {
    const id = ++job;
    await document.fonts.ready;
    // hold the finished size, so the page does not grow while the text streams in
    out.style.minHeight = sub.style.minHeight = "";
    out.innerHTML = 'I\'m Omar. I build AI that runs on <span class="gold">your</span> machine.'; sub.textContent = subText;
    out.style.minHeight = out.offsetHeight + "px"; sub.style.minHeight = sub.offsetHeight + "px";
    out.textContent = ""; sub.textContent = "";
    if (reduce) {
      parts.forEach(([t, cls]) => { const s = document.createElement("span"); if (cls) s.className = cls; s.textContent = t; out.append(s); });
      sub.textContent = subText; return;
    }
    sec.classList.add("is-running");
    const caret = document.createElement("span"); caret.className = "caret"; caret.setAttribute("aria-hidden", "true");
    out.append(caret);
    await new Promise((r) => setTimeout(r, 450));   // reading the prompt
    // one span per part, so "your" stays gold; tokens append into their part
    const queue = [];
    parts.forEach(([t, cls]) => {
      const box = document.createElement("span"); if (cls) box.className = cls;
      out.insertBefore(box, caret);
      pieces(t).forEach((p) => queue.push([box, p]));
    });
    pieces(subText).forEach((p) => queue.push([sub, p]));
    const t0 = performance.now();
    for (let i = 0; i < queue.length; i++) {
      if (id !== job) return;
      const wait = t0 + (i * 1000) / DECODE - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      const [box, text] = queue[i];
      if (box === sub && caret.parentNode !== sub) sub.append(caret);
      const s = document.createElement("span"); s.className = "tok hot"; s.textContent = text;
      if (box === sub) sub.insertBefore(s, caret); else box.append(s);
      requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove("hot")));
      if (i > 3) dc.textContent = ((i * 1000) / (performance.now() - t0)).toFixed(1);
    }
    dc.textContent = DECODE.toFixed(1);
    setTimeout(() => { if (id === job) { caret.remove(); sec.classList.remove("is-running"); } }, 1600);
  };
  let played = false;
  runWhileVisible(sec, () => {}, () => { if (!played) { played = true; play(); } });
  sec.querySelector("[data-replay]").addEventListener("click", play);
}

/* ---------- 2. swarm: the monogram as particles in their own colours ---------- */
{
  const sec = document.querySelector('[data-hero="swarm"]');
  const canvas = sec.querySelector("[data-swarm]");
  const glow = document.createElement("canvas");   // a blurred copy on top, so every particle glows in its own colour
  glow.className = "hx-canvas"; glow.setAttribute("aria-hidden", "true");
  glow.style.cssText = "filter: blur(9px); opacity: .85; mix-blend-mode: screen; pointer-events: none; z-index: -1";
  canvas.after(glow);
  const ctx = canvas.getContext("2d"), gtx = glow.getContext("2d");
  let ps = [], buckets = [], cx = 0, cy = 0, img = null, built = "";
  const ptr = { x: -1e4, y: -1e4, last: -1e9 };

  const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
  const build = async () => {
    const light = isLight();
    img = img || await load("assets/pfp.png");
    fit(canvas); glow.width = canvas.width >> 1; glow.height = canvas.height >> 1;
    const W = canvas.width, H = canvas.height, dpr = W / canvas.getBoundingClientRect().width;
    const wide = W / dpr > 860;
    const size = Math.round(wide ? Math.min(H * 0.78, W * 0.44) : Math.min(W * 0.78, H * 0.38));
    cx = wide ? W * 0.72 : W / 2; cy = wide ? H / 2 : H * 0.27;
    const off = document.createElement("canvas"); off.width = off.height = size;
    const o = off.getContext("2d"); o.drawImage(img, 0, 0, size, size);
    const data = o.getImageData(0, 0, size, size).data;
    const step = Math.max(2, Math.round(2.6 * dpr));
    const old = ps; ps = [];
    const map = new Map();
    for (let y = 0; y < size; y += step) for (let x = 0; x < size; x += step) {
      const k = (y * size + x) * 4;
      if (data[k + 3] < 140) continue;
      // keep colours few, so drawing can batch by colour
      const q = (v) => Math.round(v / 32) * 32;
      let r = data[k], g = data[k + 1], bl = data[k + 2];
      // on the light page white strokes turn to ink and gold deepens
      if (light) { const grey = Math.max(r, g, bl) - Math.min(r, g, bl) < 40; [r, g, bl] = grey ? [40, 34, 26] : [r * 0.62, g * 0.5, bl * 0.2]; }
      const key = `rgb(${q(r)},${q(g)},${q(bl)})`;
      if (!map.has(key)) map.set(key, []);
      const hx = cx - size / 2 + x, hy = cy - size / 2 + y;
      const prev = old[ps.length];
      const p = { hx, hy, x: prev ? prev.x : cx + (Math.random() - 0.5) * W, y: prev ? prev.y : cy + (Math.random() - 0.5) * H, vx: 0, vy: 0, z: 0, s: step * 0.62, seed: Math.random() * 6.28 };
      ps.push(p); map.get(key).push(p);
    }
    buckets = [...map.entries()];
    built = `${W}x${H}${light}`;
  };

  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect(), d = canvas.width / r.width;
    ptr.x = (e.clientX - r.left) * d; ptr.y = (e.clientY - r.top) * d; ptr.last = performance.now();
  });
  canvas.addEventListener("pointerleave", () => { ptr.x = ptr.y = -1e4; });
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect(), d = canvas.width / r.width;
    const bx = (e.clientX - r.left) * d, by = (e.clientY - r.top) * d;
    for (const p of ps) {
      const dx = p.x - bx, dy = p.y - by, dist = Math.hypot(dx, dy) + 20;
      const f = 2600 * d / dist;
      p.vx += (dx / dist) * f * (0.6 + Math.random() * 0.8); p.vy += (dy / dist) * f * (0.6 + Math.random() * 0.8);
    }
  });

  let spin = 0, ramp = 0;
  const frame = (t, dt) => {
    if (!img) return;
    const r = canvas.getBoundingClientRect();
    if (fit(canvas) || built.indexOf(String(isLight())) < 0) { build(); return; }
    const W = canvas.width, H = canvas.height, d = W / r.width;
    const idle = t - ptr.last > 2500;
    ramp = clamp(ramp + (idle ? dt / 4 : -dt / 0.8), 0, 1);
    const sp = ramp * ramp * (3 - 2 * ramp);
    spin += sp * 0.9 * dt;
    // at rest the monogram turns on its vertical axis, like a slow panorama
    const ang = Math.sin(spin) * 1.05 * sp, ca = Math.cos(ang), sa = Math.sin(ang);
    const R = 120 * d, k = 1 - Math.exp(-dt * 7.5), damp = Math.exp(-dt * 5.5);
    for (const p of ps) {
      const lx = p.hx - cx;
      const wob = sp * Math.sin(t / 700 + p.seed) * 2 * d;
      const tx = cx + lx * ca, ty = p.hy + wob;
      p.z = lx * sa;
      const ax = (tx - p.x) * 64, ay = (ty - p.y) * 64;
      p.vx = (p.vx + ax * dt) * damp; p.vy = (p.vy + ay * dt) * damp;
      const dx = p.x - ptr.x, dy = p.y - ptr.y, dd = dx * dx + dy * dy;
      if (dd < R * R) { const dist = Math.sqrt(dd) || 1, f = (1 - dist / R) * 3400 * d; p.vx += (dx / dist) * f * dt; p.vy += (dy / dist) * f * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    const light = isLight();
    // fade the last frame out instead of clearing: moving particles leave short trails
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = `rgba(0,0,0,${reduce ? 1 : 1 - Math.exp(-dt * 16)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = light ? "source-over" : "lighter";
    for (const [color, list] of buckets) {
      ctx.fillStyle = color;
      for (const p of list) {
        const depth = 1 + p.z / (W * 0.9);
        const s = p.s * depth;
        const speed = Math.min(1, Math.hypot(p.vx, p.vy) / (900 * d));
        ctx.globalAlpha = clamp(0.55 + 0.45 * depth - speed * 0.2, 0.2, 1);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    gtx.clearRect(0, 0, glow.width, glow.height);
    gtx.drawImage(canvas, 0, 0, glow.width, glow.height);
    glow.style.mixBlendMode = light ? "multiply" : "screen";
    glow.style.opacity = light ? ".35" : ".9";
  };
  runWhileVisible(sec, frame, () => { if (!img) build(); });
  document.addEventListener("themechange", () => { built = ""; });
}

/* ---------- 3. experts: routing a mixture-of-experts model through a small card ---------- */
{
  const sec = document.querySelector('[data-hero="experts"]');
  const canvas = sec.querySelector("[data-experts]");
  const ctx = canvas.getContext("2d");
  const COLS = 16, ROWS = 8, N = COLS * ROWS, SLOTS = 16, PICK = 8;
  // Illustration: the counts are for the drawing, not the model's real layout.
  const heat = new Float32Array(N), slotHeat = new Float32Array(SLOTS);
  const slots = Array.from({ length: SLOTS }, (_, i) => i * 7 % N), lastUse = new Float32Array(SLOTS);
  const flights = [];
  let next = 0, hover = -1, pal = {};
  const readPal = () => { pal = { ram: css("--rule-2"), vram: css("--gold-dim"), gold: css("--gold"), ink: css("--ink-3"), bg: css("--bg-2"), text: css("--ink-2") }; };
  readPal(); document.addEventListener("themechange", readPal);

  const layout = () => {
    const W = canvas.width, H = canvas.height, pad = W * 0.02;
    const gw = W - pad * 2, cell = gw / COLS;
    const top = H * 0.08, gridH = cell * ROWS;
    const slotY = top + gridH + H * 0.16, slotCell = gw / SLOTS;
    return { W, H, pad, cell, top, gridH, slotY, slotCell };
  };
  const cellXY = (L, i) => [L.pad + (i % COLS) * L.cell + L.cell / 2, L.top + Math.floor(i / COLS) * L.cell + L.cell / 2];
  const slotXY = (L, j) => [L.pad + j * L.slotCell + L.slotCell / 2, L.slotY + L.slotCell / 2];

  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect(), d = canvas.width / r.width, L = layout();
    const x = (e.clientX - r.left) * d - L.pad, y = (e.clientY - r.top) * d - L.top;
    const c = Math.floor(x / L.cell), rr = Math.floor(y / L.cell);
    hover = c >= 0 && c < COLS && rr >= 0 && rr < ROWS ? rr * COLS + c : -1;
  });
  canvas.addEventListener("pointerleave", () => { hover = -1; });

  const route = (t, L) => {
    // pick experts, leaning toward ones already on the card (what makes caching pay)
    const chosen = new Set();
    while (chosen.size < PICK) {
      const warm = Math.random() < 0.55;
      chosen.add(warm ? slots[Math.floor(Math.random() * SLOTS)] : Math.floor(Math.random() * N));
    }
    if (hover >= 0) chosen.add(hover);
    for (const e of chosen) {
      heat[e] = 1;
      let j = slots.indexOf(e);
      if (j >= 0) { slotHeat[j] = 1; lastUse[j] = t; continue; }
      // miss: evict the slot used longest ago and fly the expert down to it
      j = 0; for (let s = 1; s < SLOTS; s++) if (lastUse[s] < lastUse[j]) j = s;
      slots[j] = e; lastUse[j] = t + 1e3;
      const [x0, y0] = cellXY(L, e), [x1, y1] = slotXY(L, j);
      flights.push({ x0, y0, x1, y1, t0: t, j });
    }
  };

  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const frame = (t, dt) => {
    fit(canvas);
    const L = layout(), d = canvas.width / canvas.getBoundingClientRect().width;
    if (t > next) { route(t, L); next = t + (reduce ? 1e9 : 420); }
    ctx.clearRect(0, 0, L.W, L.H);
    ctx.font = `${11 * d}px "Geist Mono", monospace`; ctx.fillStyle = pal.ink; ctx.textBaseline = "alphabetic";
    ctx.fillText("experts in system memory", L.pad, L.top - 8 * d);
    ctx.fillText("expert slots on the 4 GB card", L.pad, L.slotY - 8 * d);
    const g = L.cell * 0.14;
    for (let i = 0; i < N; i++) {
      heat[i] = Math.max(0, heat[i] - dt * 1.4);
      const [x, y] = cellXY(L, i), s = L.cell - g * 2, h = heat[i] + (i === hover ? 0.6 : 0);
      ctx.fillStyle = pal.ram; rr(x - s / 2, y - s / 2, s, s, s * 0.18); ctx.fill();
      if (h > 0.01) {
        ctx.save(); ctx.globalAlpha = Math.min(1, h);
        if (!isLight()) { ctx.shadowColor = pal.gold; ctx.shadowBlur = 16 * d * h; }
        ctx.fillStyle = pal.gold; rr(x - s / 2, y - s / 2, s, s, s * 0.18); ctx.fill(); ctx.restore();
      }
    }
    // the card: shared weights stay put, expert slots change
    const cardY = L.slotY - L.slotCell * 0.35, cardH = L.slotCell * 2.6;
    ctx.strokeStyle = pal.ram; ctx.lineWidth = 1 * d; rr(L.pad - 4 * d, cardY, L.W - L.pad * 2 + 8 * d, cardH, 10 * d); ctx.stroke();
    ctx.fillStyle = pal.vram; ctx.globalAlpha = 0.5; rr(L.pad, L.slotY + L.slotCell * 1.15, L.W - L.pad * 2, L.slotCell * 0.8, 6 * d); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = pal.text; ctx.fillText("shared weights, always on the card", L.pad + 10 * d, L.slotY + L.slotCell * 1.15 + L.slotCell * 0.4 + 4 * d);
    for (let j = 0; j < SLOTS; j++) {
      slotHeat[j] = Math.max(0, slotHeat[j] - dt * 1.6);
      const [x, y] = slotXY(L, j), s = L.slotCell - g * 2;
      ctx.fillStyle = pal.vram; rr(x - s / 2, y - s / 2, s, s, s * 0.18); ctx.fill();
      if (slotHeat[j] > 0.01) {
        ctx.save(); ctx.globalAlpha = slotHeat[j];
        if (!isLight()) { ctx.shadowColor = pal.gold; ctx.shadowBlur = 14 * d; }
        ctx.fillStyle = pal.gold; rr(x - s / 2, y - s / 2, s, s, s * 0.18); ctx.fill(); ctx.restore();
      }
    }
    // experts in flight, with a short motion-blurred tail
    for (let f = flights.length - 1; f >= 0; f--) {
      const fl = flights[f], u = (t - fl.t0) / 520;
      if (u >= 1) { slotHeat[fl.j] = 1; lastUse[fl.j] = t; flights.splice(f, 1); continue; }
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const ub = Math.max(0, u - 0.09), eb = ub < 0.5 ? 4 * ub * ub * ub : 1 - (-2 * ub + 2) ** 3 / 2;
      const bend = (q) => Math.sin(q * Math.PI) * L.cell * 0.8;
      const x = fl.x0 + (fl.x1 - fl.x0) * e + bend(e), y = fl.y0 + (fl.y1 - fl.y0) * e;
      const xb = fl.x0 + (fl.x1 - fl.x0) * eb + bend(eb), yb = fl.y0 + (fl.y1 - fl.y0) * eb;
      const grad = ctx.createLinearGradient(xb, yb, x, y);
      grad.addColorStop(0, "transparent"); grad.addColorStop(1, pal.gold);
      ctx.strokeStyle = grad; ctx.lineCap = "round"; ctx.lineWidth = L.cell * 0.32;
      ctx.beginPath(); ctx.moveTo(xb, yb); ctx.lineTo(x, y); ctx.stroke();
    }
  };
  runWhileVisible(sec, frame, () => sec.classList.add("is-in"));
}

/* ---------- 4. type: weight and width follow the pointer; at rest a sine wave runs through ---------- */
{
  const sec = document.querySelector('[data-hero="type"]');
  const name = sec.querySelector("[data-name]");
  const chars = [...name.textContent].map((c) => { const s = document.createElement("span"); s.className = "ch"; s.textContent = c; s.setAttribute("aria-hidden", "true"); return s; });
  name.textContent = ""; name.append(...chars);
  const cur = chars.map(() => ({ wg: 700, wd: 100, g: 0 }));
  const ptr = { x: -1e4, y: 0, last: -1e9 };
  addEventListener("pointermove", (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.last = performance.now(); }, { passive: true });
  let clock = 0, ramp = 0;
  const frame = (t, dt) => {
    const idle = t - ptr.last > 2000;
    ramp = clamp(ramp + (idle ? dt / 2.5 : -dt / 0.5), 0, 1);
    const sp = ramp * ramp * (3 - 2 * ramp);
    clock += dt * (0.4 + 1.8 * sp);
    const boxes = chars.map((c) => c.getBoundingClientRect());
    chars.forEach((c, i) => {
      const b = boxes[i], mx = b.left + b.width / 2, my = b.top + b.height / 2;
      const near = Math.exp(-(((ptr.x - mx) / (b.width * 1.1)) ** 2) - (((ptr.y - my) / (b.height * 1.6)) ** 2));
      const wave = (Math.sin(clock * 2.2 - i * 1.1) + 1) / 2;
      const v = idle ? wave * sp + near * (1 - sp) : near;
      const k = 1 - Math.exp(-dt * 9);
      const tg = { wg: 200 + 600 * v, wd: 75 + 25 * v, g: 85 * v };
      for (const key in tg) cur[i][key] += (tg[key] - cur[i][key]) * k;
      c.style.setProperty("--wg", cur[i].wg.toFixed(0));
      c.style.setProperty("--wd", cur[i].wd.toFixed(1));
      c.style.setProperty("--g", cur[i].g.toFixed(0) + "%");
    });
  };
  if (!reduce) runWhileVisible(sec, frame);
}

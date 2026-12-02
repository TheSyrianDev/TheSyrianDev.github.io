/* The flow: everything that ties the page together while you scroll.
   - a thin progress line down the left edge, with a tick per section
   - a section label that crossfades as you move from one section to the next
   - the monogram: it starts in the hero and, as you scroll, drifts and shrinks
     into the logo slot in the top bar (a shared element), and back again
   - a little parallax on elements marked data-par (offset from the screen
     centre times the factor), the hero copy lagging and fading out slowly
   - content rising into place once as it enters ([data-rv])
   Reduced motion (no html.flow-on): the line and label still show where you
   are, but nothing travels, fades or rises; the monogram stays in the hero. */
(() => {
  const root = document.documentElement;
  const motion = root.classList.contains("flow-on");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

  /* reveals */
  if (motion) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll("[data-rv]").forEach((n) => io.observe(n));
  }

  /* progress line, ticks, section label */
  const secs = [...document.querySelectorAll("main > section")].filter((s) => s.dataset.label || s.id);
  const names = secs.map((s) => s.dataset.label || s.id);
  const rail = el("div", "rail"); rail.setAttribute("aria-hidden", "true");
  const fill = el("i", "rail-fill");
  const ticks = secs.map(() => el("b", "tick"));
  rail.append(fill, ...ticks);
  const lab = el("div", "flabel"); lab.setAttribute("aria-hidden", "true");
  const labs = names.map((n, i) => el("span", "fl", `<em>${String(i + 1).padStart(2, "0")}</em>${n}`));
  lab.append(...labs);
  document.body.append(rail, lab);

  const foot = document.querySelector("footer");
  let tops = [];
  const measure = () => {
    const max = Math.max(1, root.scrollHeight - innerHeight);
    tops = secs.map((s) => s.getBoundingClientRect().top + scrollY);
    ticks.forEach((t, i) => (t.style.top = `${clamp(tops[i] / max, 0, 0.985) * 100}%`));
    boxes();
  };

  /* the monogram as a shared element */
  const slot = motion ? document.querySelector(".mark") : null;
  const art = slot && slot.querySelector(".mark-art");
  let fly = null;
  if (art) {
    fly = el("div", "fly");
    fly.setAttribute("aria-hidden", "true");
    fly.append(art);
    document.body.append(fly);
    root.classList.add("has-fly");
  }
  const logo = () => document.querySelector(root.dataset.theme === "light" ? ".who .on-light" : ".who .on-dark");
  let slotW = 1;
  const boxes = () => { if (fly) { slotW = slot.offsetWidth; fly.style.width = fly.style.height = `${slotW}px`; } };
  if (slot) new ResizeObserver(boxes).observe(slot);

  const par = motion ? [...document.querySelectorAll("[data-par]")] : [];
  const copy = motion ? document.querySelector(".hero-copy") : null;
  let cur = -1, ticking = false;

  const frame = () => {
    ticking = false;
    const sy = scrollY, vh = innerHeight, max = Math.max(1, root.scrollHeight - vh), sp = clamp(sy / max);
    root.style.setProperty("--sp", sp.toFixed(4));
    fill.style.transform = `scaleY(${sp.toFixed(4)})`;
    let a = 0;
    for (let i = 0; i < tops.length; i++) if (tops[i] - sy <= vh * 0.45) a = i;
    const ft = foot ? foot.getBoundingClientRect().top : Infinity;
    lab.style.setProperty("--near", clamp((vh - ft + 40) / 120).toFixed(3));
    if (a !== cur) {
      cur = a;
      labs.forEach((l, i) => l.classList.toggle("on", i === a));
      ticks.forEach((t, i) => { t.classList.toggle("on", i === a); t.classList.toggle("past", i < a); });
    }
    if (!motion) return;

    for (const n of par) {
      const r = n.parentElement.getBoundingClientRect();
      n.style.transform = `translate3d(0, ${((r.top + r.height / 2 - vh / 2) * parseFloat(n.dataset.par)).toFixed(1)}px, 0)`;
    }
    if (copy) {
      copy.style.transform = `translate3d(0, ${(sy * 0.3).toFixed(1)}px, 0)`;
      copy.style.opacity = clamp(1 - sy / (vh * 0.5)).toFixed(3);
    }
    if (fly) {
      const q = clamp(sy / (vh * 0.5)), e = q * q * q * (q * (q * 6 - 15) + 10);   // smootherstep
      const from = slot.getBoundingClientRect(), L = logo(), to = L ? L.getBoundingClientRect() : from;
      const k = 1 + (to.width / slotW - 1) * e;
      fly.style.transform = `translate3d(${(from.left + (to.left - from.left) * e).toFixed(2)}px, ${(from.top + (to.top - from.top) * e).toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
      fly.style.setProperty("--e", e.toFixed(3));
      root.style.setProperty("--fe", e.toFixed(3));
      // the top-bar name steps aside while the monogram crosses it, then returns
      const nm = 1 - smooth(0.45, 0.6, e) * (1 - smooth(0.975, 1, e));
      root.style.setProperty("--nm", nm.toFixed(3));
    }
  };
  const tick = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener("scroll", tick, { passive: true });
  addEventListener("resize", () => { measure(); tick(); });
  document.addEventListener("themechange", tick);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); tick(); });
  new ResizeObserver(() => { measure(); tick(); }).observe(document.body);
  measure(); frame();
})();

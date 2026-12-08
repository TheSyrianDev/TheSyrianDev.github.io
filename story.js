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
  /* the wordmark: a copy of the top-bar name flies from the hero line under the monogram */
  const heroName = slot && slot.querySelector(".hero-name");
  let flyName = null;
  if (fly && heroName) {
    flyName = el("div", "fly fly-name", heroName.innerHTML);
    flyName.setAttribute("aria-hidden", "true");
    document.body.append(flyName);
  }
  const logos = { light: document.querySelector(".who .on-light"), dark: document.querySelector(".who .on-dark") };
  const logo = () => (root.dataset.theme === "light" ? logos.light : logos.dark);
  const whoTxt = document.querySelector(".who-txt");
  /* the bar's links sit in the middle while the logo and the name are out
     flying; this is how far they travel from there to their own place */
  const bar = motion ? document.querySelector(".top-in") : null;
  const end = bar ? bar.querySelector(".top-end") : null;
  let shift = 0;
  const space = () => {
    if (!end) return;
    // layout only: offsetLeft ignores the transform the flight puts on the group
    // offsetLeft is measured from the offsetParent: the bar itself when it is positioned, else a shared ancestor
    const left = end.offsetParent === bar ? end.offsetLeft - bar.clientLeft : end.offsetLeft - bar.offsetLeft;
    shift = (bar.clientWidth - end.offsetWidth) / 2 - left;
  };
  let slotW = 1;
  const boxes = () => { if (fly) { slotW = slot.offsetWidth; fly.style.width = fly.style.height = `${slotW}px`; } space(); };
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
    // read every rect first, write after: one layout pass per frame
    const ft = foot ? foot.getBoundingClientRect().top : Infinity;
    const parTop = par.map((n) => { const r = n.parentElement.getBoundingClientRect(); return r.top + r.height / 2 - vh / 2; });
    let from, L, to, tr, hr, fw = 1, fh = 1;
    if (motion && fly) {
      from = slot.getBoundingClientRect(); L = logo(); to = L ? L.getBoundingClientRect() : from;
      if (flyName) { tr = whoTxt ? whoTxt.getBoundingClientRect() : null; hr = heroName.getBoundingClientRect(); fw = flyName.offsetWidth || 1; fh = flyName.offsetHeight || 1; }
    }
    lab.style.setProperty("--near", clamp((vh - ft + 40) / 120).toFixed(3));
    if (a !== cur) {
      cur = a;
      labs.forEach((l, i) => l.classList.toggle("on", i === a));
      ticks.forEach((t, i) => { t.classList.toggle("on", i === a); t.classList.toggle("past", i < a); });
    }
    if (!motion) return;

    par.forEach((n, i) => { n.style.transform = `translate3d(0, ${(parTop[i] * parseFloat(n.dataset.par)).toFixed(1)}px, 0)`; });
    if (copy) {
      copy.style.transform = `translate3d(0, ${(sy * 0.3).toFixed(1)}px, 0)`;
      copy.style.opacity = clamp(1 - sy / (vh * 0.5)).toFixed(3);
    }
    if (fly) {
      const q = clamp(sy / (vh * 0.5)), e = q * q * q * (q * (q * 6 - 15) + 10);   // smootherstep
      const k = 1 + (to.width / slotW - 1) * e;
      fly.style.transform = `translate3d(${(from.left + (to.left - from.left) * e).toFixed(2)}px, ${(from.top + (to.top - from.top) * e).toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
      fly.style.setProperty("--e", e.toFixed(3));
      root.style.setProperty("--fe", e.toFixed(3));
      // the bar is there from the first frame: its links sit centred in the gap
      // the logo and the name will fill, and slide aside as those two come in
      const land = clamp((e - 0.6) / 0.37);
      if (end) end.style.transform = `translate3d(${(shift * (1 - land)).toFixed(2)}px, 0, 0)`;
      root.classList.toggle("landed", e > 0.995);
      if (flyName) {
        if (tr && tr.width > 4) {
          const s0 = hr.width / fw, s1 = tr.width / fw, sc = s0 + (s1 - s0) * e;
          const cx = hr.left + (tr.left - hr.left) * e, cy = hr.top + hr.height / 2 + ((tr.top + tr.height / 2) - (hr.top + hr.height / 2)) * e;
          flyName.style.transform = `translate3d(${cx.toFixed(2)}px, ${(cy - (fh * sc) / 2).toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
          flyName.style.opacity = "";
        } else {
          // no name in the bar at this width: it follows the monogram in and fades
          const sc = hr.width / fw;
          flyName.style.transform = `translate3d(${hr.left.toFixed(2)}px, ${hr.top.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
          flyName.style.opacity = (1 - smooth(0.05, 0.5, e)).toFixed(3);
        }
      }
    }
  };
  const tick = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener("scroll", tick, { passive: true });
  document.addEventListener("themechange", tick);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); tick(); });
  new ResizeObserver(() => { measure(); tick(); }).observe(document.body);
  measure(); frame();

  /* hold-to-copy (reel-inspired): copy email on click or long-press */
  const copyBtns = [...document.querySelectorAll("[data-copy]")];
  for (const btn of copyBtns) {
    const idle = btn.textContent, ok = btn.dataset.copied || "copied";
    const done = () => { btn.textContent = ok; btn.classList.add("done"); setTimeout(() => { btn.textContent = idle; btn.classList.remove("done"); }, 1400); };
    const exec = () => {
      const v = btn.dataset.copy;
      const fallback = () => { try { const ta = document.createElement("textarea"); ta.value = v; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove(); done(); } catch (e) {} };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done).catch(fallback);
      else fallback();
    };
    btn.addEventListener("click", exec);
  }
})();

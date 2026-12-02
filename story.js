/* Scroll story, fallback driver. Browsers with CSS scroll-driven animations
   (animation-timeline: view()) need none of this: style.css animates --p
   itself. Without them (Firefox for now) this sets the same --p from the scroll
   position, and reveals [data-rv] with an IntersectionObserver.
   The inline script in <head> adds html.story-on (motion allowed) and
   html.js-story (this fallback is needed). Reduced motion: neither, so the
   page is static and fully visible. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("js-story")) return;

  // progress range (fraction of element height + viewport) used when a section is not pinned
  const RANGE = { log: [0.05, 0.7], work: [0.08, 0.6] };
  const els = [...document.querySelectorAll("[data-story]")].map((el) => ({
    el, pin: el.querySelector(":scope > .pin"), r: RANGE[el.dataset.story] || [0, 1],
  }));
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let queued = false;
  const update = () => {
    queued = false;
    const V = innerHeight;
    for (const s of els) {
      const b = s.el.getBoundingClientRect();
      let p;
      if (s.pin && getComputedStyle(s.pin).position === "sticky") p = clamp(-b.top / Math.max(1, b.height - V));
      else p = clamp(((V - b.top) / (b.height + V) - s.r[0]) / (s.r[1] - s.r[0]));
      s.el.style.setProperty("--p", p.toFixed(4));
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  addEventListener("pageshow", queue);
  addEventListener("load", queue);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  update();

  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { rootMargin: "0px 0px -12% 0px" });
  document.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
})();

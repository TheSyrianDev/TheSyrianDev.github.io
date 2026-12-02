/* Scroll story, fallback driver. Browsers with CSS scroll-driven animations
   (animation-timeline: view()) need none of this: style.css animates --p
   itself. Without them (Firefox for now) this sets the same --p from the scroll
   position, and reveals [data-rv] with an IntersectionObserver.
   The inline script in <head> adds html.story-on (motion allowed) and
   html.js-story (this fallback is needed). Reduced motion: neither, so the
   page is static and fully visible. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("flow-on")) return;

  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
})();

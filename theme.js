/* Light and dark. The page starts in the saved choice, else the system's (set
   by the inline script in <head> so there is no flash). The button flips it
   and remembers; until then the page follows the system as it changes. */
(() => {
  const root = document.documentElement;
  const btn = document.querySelector("[data-theme-toggle]");
  const sys = matchMedia("(prefers-color-scheme: light)");
  let saved = null;
  try { saved = localStorage.getItem("tsd-theme"); } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  /* three.js and the sun map are about 1.7 MB, and the sun only shows by day:
     the first time light is shown, fetch them; dark visitors never do. */
  let sun = false;
  const loadSun = () => {
    if (sun || !document.querySelector("[data-sun]")) return;
    sun = true;
    import("./sun.js").catch(() => {});
  };
  const ar = root.lang === "ar";
  const apply = (t) => {
    if (t === "light") loadSun();
    root.dataset.theme = t;
    if (meta) meta.content = t === "light" ? "#f3eee3" : "#0e0d0b";
    if (btn) btn.setAttribute("aria-label", ar ? (t === "light" ? "التبديل إلى المظهر الداكن" : "التبديل إلى المظهر الفاتح")
                                           : (t === "light" ? "Switch to dark theme" : "Switch to light theme"));
    document.dispatchEvent(new CustomEvent("themechange", { detail: t }));
  };
  apply(root.dataset.theme === "light" ? "light" : "dark");
  sys.addEventListener("change", () => { if (!saved) apply(sys.matches ? "light" : "dark"); });
  btn?.addEventListener("click", () => {
    saved = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("tsd-theme", saved); } catch {}
    apply(saved);
  });
  /* the preferences sheet: "auto" follows the system again, light or dark is fixed */
  document.addEventListener("themeset", (e) => {
    const t = e.detail;
    saved = t === "light" || t === "dark" ? t : null;
    apply(saved || (sys.matches ? "light" : "dark"));
  });
})();

/* the top bar is clear over the hero and frosts once the page scrolls */
(() => {
  const r = document.documentElement;
  const on = () => { const s = scrollY > 8; if (s !== ("scrolled" in r.dataset)) s ? (r.dataset.scrolled = "") : delete r.dataset.scrolled; };
  addEventListener("scroll", on, { passive: true }); on();
})();

/* --foot-h: the footer's height, so the last section can fill the screen above it (style.css). */
(() => {
  const f = document.querySelector(".foot");
  if (f) new ResizeObserver(() => document.documentElement.style.setProperty("--foot-h", f.offsetHeight + "px")).observe(f);
})();

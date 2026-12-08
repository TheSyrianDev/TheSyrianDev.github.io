/* First-visit preferences: colour mode (auto, light, dark; auto follows the
   system) and language (English, Arabic). Shown once; "Continue" saves both to
   localStorage and, when the language changes, opens the same page in the
   other language. The footer's "Preferences" link opens it again.
   Keys: tsd-theme ("light" | "dark", absent = auto), tsd-lang ("en" | "ar"),
   tsd-prefs ("1" once the sheet has been answered). */
(() => {
  const root = document.documentElement;
  const ar = root.lang === "ar";
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

  const T = ar ? {
    title: "أهلاً بك", sub: "اختر كيف تريد أن ترى الموقع. يمكنك تغيير ذلك لاحقاً من أسفل الصفحة.",
    mode: "المظهر", auto: "تلقائي", light: "فاتح", dark: "داكن", lang: "اللغة", go: "متابعة",
  } : {
    title: "Welcome", sub: "Pick how you want to see the site. You can change this later at the bottom of the page.",
    mode: "Colour mode", auto: "Auto", light: "Light", dark: "Dark", lang: "Language", go: "Continue",
  };

  /* the same page in the other language */
  const other = (lang) => {
    const p = location.pathname.replace(/\/index\.html$/, "/");
    const inAr = /^\/ar(\/|$)/.test(p);
    if (lang === "ar" && !inAr) return "/ar" + (p === "/" ? "/" : p) + location.hash;
    if (lang === "en" && inAr) return (p.replace(/^\/ar/, "") || "/") + location.hash;
    return null;
  };

  /* Glass thumb on a segmented choice. Hold: it lifts and grows. Drag: it follows on a spring and
     stretches with its speed, so it wobbles. Release: it settles and snaps to the nearest option.
     Clicks and arrow keys still go through the radios; the thumb follows their change event. */
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const thumb = (seg) => {
    const t = document.createElement("i");
    t.className = "seg-thumb";
    t.setAttribute("aria-hidden", "true");
    seg.prepend(t);
    const labels = [...seg.querySelectorAll("label")];
    const inputs = labels.map((l) => l.querySelector("input"));
    let x = 0, v = 0, goal = 0, w = 0, s = 1, sv = 0, held = false, raf = 0, last = 0, grab = 0;
    const box = (l) => [l.offsetLeft, l.offsetWidth];
    const draw = () => {
      const st = still.matches ? 0 : Math.min(0.3, Math.abs(v) / 2600);
      t.style.width = w + "px";
      t.style.transform = `translateX(${x}px) scale(${s * (1 + st)}, ${s * (1 - st * 0.55)})`;
    };
    const frame = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      const lift = held ? 1.14 : 1;
      if (still.matches) { x = goal; v = 0; s = lift; sv = 0; }
      else {
        v += (560 * (goal - x) - 26 * v) * dt; x += v * dt;
        sv += (700 * (lift - s) - 20 * sv) * dt; s += sv * dt;
      }
      draw();
      const moving = held || Math.abs(goal - x) > 0.3 || Math.abs(v) > 2 || Math.abs(lift - s) > 0.002 || Math.abs(sv) > 0.02;
      raf = moving ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const snap = (jump) => {
      const i = Math.max(0, inputs.findIndex((n) => n.checked));
      [goal, w] = box(labels[i]);
      if (jump) { x = goal; v = 0; draw(); } else kick();
    };
    /* goal is where the finger put the thumb; x lags behind it on the spring, so a quick tap would miss */
    const nearest = () => {
      let best = 0, d = Infinity;
      labels.forEach((l, i) => { const [a, b] = box(l), e = Math.abs(a + b / 2 - (goal + w / 2)); if (e < d) { d = e; best = i; } });
      return best;
    };
    const lo = () => Math.min(...labels.map((l) => l.offsetLeft));
    const hi = () => Math.max(...labels.map((l) => l.offsetLeft + l.offsetWidth)) - w;
    seg.addEventListener("change", () => snap(false));
    seg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      held = true;
      seg.classList.add("held");
      seg.setPointerCapture(e.pointerId);
      const r = seg.getBoundingClientRect();
      const px = e.clientX - r.left - seg.clientLeft;
      /* grabbed outside the thumb: it jumps under the finger */
      grab = px >= x && px <= x + w ? px - x : w / 2;
      goal = Math.min(hi(), Math.max(lo(), px - grab));
      kick();
    });
    seg.addEventListener("pointermove", (e) => {
      if (!held) return;
      const r = seg.getBoundingClientRect();
      goal = Math.min(hi(), Math.max(lo(), e.clientX - r.left - seg.clientLeft - grab));
    });
    const drop = () => {
      if (!held) return;
      held = false;
      seg.classList.remove("held");
      const n = inputs[nearest()];
      if (!n.checked) { n.checked = true; n.dispatchEvent(new Event("change", { bubbles: true })); }
      n.focus({ preventScroll: true });
      snap(false);
    };
    seg.addEventListener("pointerup", drop);
    seg.addEventListener("pointercancel", drop);
    /* with the pointer captured the label never gets the click; the drop above already chose */
    seg.addEventListener("click", (e) => { if (e.detail) e.preventDefault(); });
    new ResizeObserver(() => snap(true)).observe(seg);
    return () => snap(true);
  };
  const thumbs = [];

  let dlg = null;
  const build = () => {
    dlg = document.createElement("dialog");
    dlg.className = "prefs";
    dlg.setAttribute("aria-labelledby", "prefs-title");
    const opt = (name, value, label, lang) =>
      `<label${lang ? ` lang="${lang}"` : ""}><input type="radio" name="${name}" value="${value}">${label}</label>`;
    dlg.innerHTML = `<form method="dialog" class="prefs-in">
      <div><h2 id="prefs-title">${T.title}</h2><p>${T.sub}</p></div>
      <fieldset><legend>${T.mode}</legend><div class="seg">${opt("theme", "auto", T.auto)}${opt("theme", "light", T.light)}${opt("theme", "dark", T.dark)}</div></fieldset>
      <fieldset><legend>${T.lang}</legend><div class="seg">${opt("lang", "en", "English", "en")}${opt("lang", "ar", "العربية", "ar")}</div></fieldset>
      <button class="prefs-go" type="submit" value="ok">${T.go}</button>
    </form>`;
    document.body.append(dlg);
    dlg.querySelectorAll(".seg").forEach((seg) => thumbs.push(thumb(seg)));
    const form = dlg.querySelector("form");
    /* preview the colour mode while choosing */
    form.addEventListener("change", (e) => {
      if (e.target.name !== "theme") return;
      document.dispatchEvent(new CustomEvent("themeset", { detail: e.target.value }));
    });
    form.addEventListener("submit", () => {
      const theme = form.theme.value, lang = form.lang.value;
      set("tsd-theme", theme === "auto" ? null : theme);
      set("tsd-lang", lang);
      set("tsd-prefs", "1");
      document.dispatchEvent(new CustomEvent("themeset", { detail: theme }));
      const go = other(lang);
      if (go) location.href = go;
    });
    /* Escape keeps whatever is saved: put the preview back */
    dlg.addEventListener("cancel", () => {
      document.dispatchEvent(new CustomEvent("themeset", { detail: get("tsd-theme") || "auto" }));
      set("tsd-prefs", "1");
    });
  };

  const open = () => {
    if (!dlg) build();
    const f = dlg.querySelector("form");
    f.theme.value = get("tsd-theme") || "auto";
    f.lang.value = root.lang === "ar" ? "ar" : "en";
    dlg.showModal();
    thumbs.forEach((sync) => sync());
    dlg.querySelector(".prefs-go").focus();
  };

  /* the header's language link: remember the choice, else the saved language would send the visitor back */
  document.querySelectorAll("[data-lang-switch]").forEach((a) => a.addEventListener("click", () => set("tsd-lang", a.dataset.langSwitch)));
  document.querySelectorAll("[data-prefs-open]").forEach((b) => b.addEventListener("click", open));
  if (get("tsd-prefs") !== "1" && typeof HTMLDialogElement === "function") {
    /* after the first paint, so the sky is there behind the glass */
    requestAnimationFrame(() => setTimeout(open, 250));
  }
})();

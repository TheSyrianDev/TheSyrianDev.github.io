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

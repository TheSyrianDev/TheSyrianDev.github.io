/* Live commit heatmap: pulls authored commits for the last 8 weeks from the
   GitHub Search API, with caching, stale-while-revalidate, and rate-limit
   hardening. Falls back to the static markup on failure. */
(() => {
  const USER = "TheSyrianDev";
  const WEEKS = 8;
  const CACHE_KEY = "tsd-heat-v4";
  const LOCK_KEY = "tsd-heat-lock";
  const CACHE_TTL = 15 * 60 * 1000;   // fresh for 15 min
  const STALE_TTL = 6 * 60 * 60 * 1000; // serve stale up to 6 h
  const LOCK_TTL = 30 * 1000;
  const REQ_TIMEOUT = 15000;

  const heat = document.querySelector(".heat");
  if (!heat) return;

  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  function iso(d) { return d.toISOString().slice(0, 10); }
  function short(d) { return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; }
  function level(n) {
    if (n <= 0) return 0;
    if (n <= 5) return 1;
    if (n <= 15) return 2;
    if (n <= 40) return 3;
    return 4;
  }

  function buildWindow() {
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const sundayThisWeek = new Date(todayUTC);
    sundayThisWeek.setUTCDate(todayUTC.getUTCDate() - todayUTC.getUTCDay());
    const firstSunday = new Date(sundayThisWeek);
    firstSunday.setUTCDate(sundayThisWeek.getUTCDate() - (WEEKS - 1) * 7);
    const days = [];
    for (let i = 0; i < WEEKS * 7; i++) {
      const d = new Date(firstSunday);
      d.setUTCDate(firstSunday.getUTCDate() + i);
      days.push(d);
    }
    return { days, todayUTC, firstSunday };
  }

  function render(counts) {
    const { days, todayUTC } = buildWindow();
    const cells = days.map((d, i) => {
      const key = iso(d);
      const n = counts[key] || 0;
      const future = d > todayUTC;
      const cls = future ? "d pre" : `d l${level(n)}`;
      const title = future ? "" : `${short(d)}: ${n} commit${n === 1 ? "" : "s"}`;
      return `<li style="--i:${i}" class="${cls}" title="${title}"${future ? "" : ` aria-label="${title}"`}></li>`;
    });
    heat.innerHTML = cells.join("");

    const monthsEl = document.querySelector(".heat-months");
    if (monthsEl) {
      const weekMonths = [];
      for (let w = 0; w < WEEKS; w++) weekMonths.push(days[w * 7].getUTCMonth());
      const spans = [];
      let s = 0;
      for (let w = 1; w <= WEEKS; w++) {
        if (w === WEEKS || weekMonths[w] !== weekMonths[s]) {
          spans.push(`<span style="grid-column:${s + 1} / span ${w - s}">${MONTHS[weekMonths[s]]}</span>`);
          s = w;
        }
      }
      monthsEl.innerHTML = spans.join("");
    }

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const active = Object.values(counts).filter(n => n > 0).length;
    const totalEl = document.querySelector(".heat-total");
    if (totalEl) {
      totalEl.innerHTML = `${total} commits <span>on ${active} days, ${short(days[0])} to ${short(days[days.length - 1])}</span>`;
    }
    heat.setAttribute("aria-label", `Commits per day from ${short(days[0])} to ${short(days[days.length - 1])}`);
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const { ts, data } = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      return { ts, data, age: Date.now() - ts };
    } catch (e) { return null; }
  }
  function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data })); } catch (e) {}
  }

  function acquireLock() {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (raw) {
        const { ts } = JSON.parse(raw);
        if (Date.now() - ts < LOCK_TTL) return false;
      }
      localStorage.setItem(LOCK_KEY, JSON.stringify({ ts: Date.now() }));
      return true;
    } catch (e) { return true; }
  }
  function releaseLock() {
    try { localStorage.removeItem(LOCK_KEY); } catch (e) {}
  }

  async function fetchWithTimeout(url, opts) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), REQ_TIMEOUT);
    try {
      const res = await fetch(url, { ...opts, signal: ctrl.signal });
      return res;
    } finally {
      clearTimeout(t);
    }
  }

  async function fetchCounts() {
    if (!acquireLock()) {
      // another tab is fetching; rely on cache
      const c = readCache();
      return c ? c.data : null;
    }
    try {
      const { firstSunday, todayUTC } = buildWindow();
      const since = iso(firstSunday);
      const until = iso(todayUTC);

      const counts = {};
      let total = null;
      let page = 1;
      let complete = false;
      let rateLimited = false;
      let retryAfter = 0;

      while (page <= 10) {
        const url = `https://api.github.com/search/commits?q=author:${USER}+author-date:${since}..${until}&per_page=100&sort=author-date&order=asc&page=${page}`;
        let res;
        try { res = await fetchWithTimeout(url, { headers: { "Accept": "application/vnd.github+json" } }); }
        catch (e) { break; } // network/timeout

        if (res.status === 403 || res.status === 429) {
          rateLimited = true;
          const ra = res.headers.get("Retry-After");
          const reset = res.headers.get("X-RateLimit-Reset");
          if (ra) retryAfter = parseInt(ra, 10) * 1000;
          else if (reset) retryAfter = Math.max(0, (parseInt(reset, 10) * 1000) - Date.now());
          break;
        }
        if (!res.ok) break; // 5xx or other

        let data;
        try { data = await res.json(); }
        catch (e) { break; }
        if (!data || !Array.isArray(data.items)) break;

        if (typeof data.total_count === "number") total = data.total_count;
        for (const item of data.items) {
          const date = (item.commit && item.commit.author && item.commit.author.date || "").slice(0, 10);
          if (date) counts[date] = (counts[date] || 0) + 1;
        }
        if (data.items.length < 100) { complete = true; break; }
        if (total !== null && page * 100 >= total) { complete = true; break; }
        page++;
        await new Promise(r => setTimeout(r, 300));
      }

      if (rateLimited) {
        // Don't cache partial; schedule nothing here (caller decides).
        // Stash retry hint.
        try { localStorage.setItem("tsd-heat-retry", String(Date.now() + (retryAfter || 60000))); } catch (e) {}
        return { counts: null, complete: false, rateLimited: true, retryAfter };
      }

      if (!complete) {
        // Incomplete due to network/parse error: discard partial.
        return { counts: null, complete: false, rateLimited: false, retryAfter: 0 };
      }

      // Success: cache and return.
      writeCache(counts);
      return { counts, complete: true, rateLimited: false, retryAfter: 0 };
    } finally {
      releaseLock();
    }
  }

  async function run() {
    const cache = readCache();

    // Serve stale immediately if available.
    if (cache && cache.age < STALE_TTL) {
      render(cache.data);
    }

    // Decide whether to revalidate.
    let shouldFetch = true;
    if (cache && cache.age < CACHE_TTL) shouldFetch = false;
    // Respect retry hint from a previous rate-limit.
    try {
      const retry = localStorage.getItem("tsd-heat-retry");
      if (retry && Date.now() < parseInt(retry, 10)) shouldFetch = false;
    } catch (e) {}

    if (!shouldFetch) return;

    const result = await fetchCounts();
    if (result && result.complete && result.counts) {
      try { localStorage.removeItem("tsd-heat-retry"); } catch (e) {}
      render(result.counts);
    } else if (result && result.rateLimited) {
      // Keep stale render (already shown) or static fallback.
      if (!cache) {
        // nothing to show; leave static markup
      }
    }
    // else: incomplete -> keep stale/static
  }

  // Defer fetch until the heatmap scrolls into view (avoids fetching when the
  // user never reaches the log section).
  if ("IntersectionObserver" in window) {
    const section = heat.closest("section") || heat;
    let triggered = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && !triggered) {
          triggered = true;
          io.disconnect();
          run();
        }
      }
    }, { rootMargin: "200px" });
    io.observe(section);
  } else {
    run();
  }
})();

/* Live commit heatmap: pulls public commits authored on GitHub for the last 8
   weeks from the Search API, with caching, a per-request timeout, a single
   delayed retry on rate limits and a failure backoff. On failure the static
   markup (or stale cache) stays and .heat-total says the live count is unavailable. */
(() => {
  const USER = "TheSyrianDev";
  const WEEKS = 8;
  const CACHE_KEY = "tsd-heat-v7"
  const FAIL_KEY = "tsd-heat-fail";
  const FAIL_BACKOFF = 8 * 60 * 1000;  // after a failure, do not refetch for 8 min
  const MAX_PAGES = 7;                 // 8 weeks of commits fits in ~7 pages of 100;
  const CACHE_TTL = 15 * 60 * 1000;   // fresh for 15 min
  const STALE_TTL = 6 * 60 * 60 * 1000; // serve stale up to 6 h
  const REQ_TIMEOUT = 15000;
  const RETRY_DELAY = 3000;            // single retry delay on 403/429

  const heat = document.querySelector(".heat");
  if (!heat) return;

  const AR = document.documentElement.lang === "ar";
  // Arabic uses the Levantine month names, as in Syria
  const MONTHS = AR
    ? ["كانون الثاني","شباط","آذار","نيسان","أيار","حزيران","تموز","آب","أيلول","تشرين الأول","تشرين الثاني","كانون الأول"]
    : ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const nDays = (n) => n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n >= 3 && n <= 10 ? `${n} أيام` : `${n} يوماً`;
  const nCommits = (n) => AR ? `${n} ${n === 1 ? "إيداع" : n === 2 ? "إيداعان" : n >= 3 && n <= 10 ? "إيداعات" : "إيداعاً"}` : `${n} commit${n === 1 ? "" : "s"}`;
  function iso(d) { return d.toISOString().slice(0, 10); }
  // commit dates carry the author's UTC offset; bucket them by UTC day like the window
  function utcDay(s) { const d = new Date(s); return isNaN(d) ? "" : iso(d); }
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

  function render(counts, meta) {
    meta = meta || {};
    const { days, todayUTC } = buildWindow();
    const cells = days.map((d, i) => {
      const key = iso(d);
      const n = Number(counts[key]) || 0;
      const future = d > todayUTC;
      const cls = future ? "d pre" : `d l${level(n)}`;
      const title = future ? "" : `${short(d)}: ${nCommits(n)}`;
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

    const vals = Object.values(counts).map(Number).filter(Number.isFinite);
    const sum = vals.reduce((a, b) => a + b, 0);
    const total = meta.capped ? (meta.capped === "1000+" ? "1000+" : `${sum}+`) : sum;
    const active = vals.filter(n => n > 0).length;
    const totalEl = document.querySelector(".heat-total");
    if (totalEl) {
      totalEl.innerHTML = AR
        ? `${nCommits(total)} <span>في ${nDays(active)}، من ${short(days[0])} إلى ${short(days[days.length - 1])}</span>`
        : `${total} commits <span>on ${active} days, ${short(days[0])} to ${short(days[days.length - 1])}</span>`;
      if (meta.unavailable) totalEl.insertAdjacentHTML("beforeend", AR ? `<span>العدد المباشر غير متاح، هذه آخر بيانات محفوظة.</span>` : `<span>Live count unavailable, showing the last saved data.</span>`);
    }
    heat.setAttribute("aria-label", AR ? `الإيداعات العامة كل يوم من ${short(days[0])} إلى ${short(days[days.length - 1])}` : `Public commits per day from ${short(days[0])} to ${short(days[days.length - 1])}`);
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const { ts, data, capped } = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      return { ts, data, capped: capped || false, age: Date.now() - ts };
    } catch (e) { return null; }
  }
  function failedRecently() {
    try { return Date.now() - Number(localStorage.getItem(FAIL_KEY)) < FAIL_BACKOFF; } catch (e) { return false; }
  }
  function markFailed() { try { localStorage.setItem(FAIL_KEY, String(Date.now())); } catch (e) {} }
  function writeCache(data, capped) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data, capped: capped || false })); } catch (e) {}
  }

  async function fetchWithTimeout(url, opts) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), REQ_TIMEOUT);
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal });
    } finally {
      clearTimeout(t);
    }
  }

  // Returns counts object on success, or null on failure/rate-limit.
  async function attemptFetch() {
    const { firstSunday, todayUTC } = buildWindow();
    const since = iso(firstSunday);
    const until = iso(todayUTC);

    const counts = {};
    let total = null;
    let page = 1;
    let complete = false;
    let capped = false;
    let rateLimited = false;

    while (page <= MAX_PAGES) {
      const url = `https://api.github.com/search/commits?q=author:${USER}+author-date:${since}..${until}&per_page=100&sort=author-date&order=asc&page=${page}`;
      let res;
      try { res = await fetchWithTimeout(url, { headers: { "Accept": "application/vnd.github+json" } }); }
      catch (e) { break; } // network/timeout
      if (res.status === 403 || res.status === 429) { rateLimited = true; break; }
      if (!res.ok) break; // other 4xx/5xx

      let data;
      try { data = await res.json(); }
      catch (e) { break; }
      if (!data || !Array.isArray(data.items)) break;

      if (typeof data.total_count === "number") total = data.total_count;
      for (const item of data.items) {
        const date = utcDay(item.commit && item.commit.author && item.commit.author.date);
        if (date) counts[date] = (counts[date] || 0) + 1;
      }
      if (data.items.length < 100) { complete = true; break; }
      if (total !== null && page * 100 >= total) { complete = true; break; }
      if (page === MAX_PAGES) { complete = true; capped = true; break; }   // Search API tops out at 1000 results
      page++;
      await new Promise(r => setTimeout(r, 300));
    }

    if (rateLimited) return { rateLimited: true, counts: null };
    if (!complete) return { rateLimited: false, counts: null };
    capped = capped && total !== null && total > MAX_PAGES * 100 ? (total >= 1000 ? "1000+" : "more") : false;
    writeCache(counts, capped);
    return { rateLimited: false, counts, capped };
  }

  async function fetchCounts() {
    let result = await attemptFetch();
    // Single delayed retry on rate limit.
    if (result.rateLimited) {
      await new Promise(r => setTimeout(r, RETRY_DELAY));
      result = await attemptFetch();
    }
    return result; // counts is null on failure
  }

  async function run() {
    const cache = readCache();

    // Serve stale immediately if available.
    if (cache && cache.age < STALE_TTL) render(cache.data, { capped: cache.capped });

    // Revalidate if cache is missing or stale, unless we failed a moment ago.
    if (cache && cache.age < CACHE_TTL) return;
    if (failedRecently()) { if (cache && cache.age < STALE_TTL) render(cache.data, { capped: cache.capped, unavailable: true }); else markUnavailable(); return; }

    const r = await fetchCounts();
    if (r.counts) { render(r.counts, { capped: r.capped }); return; }
    markFailed();
    if (cache && cache.age < STALE_TTL) render(cache.data, { capped: cache.capped, unavailable: true });
    else markUnavailable();
  }

  // no usable cache: keep the static markup, but say it is not live
  function markUnavailable() {
    const el = document.querySelector(".heat-total");
    if (el && !el.querySelector(".heat-off")) el.insertAdjacentHTML("beforeend", `<span class="heat-off">Live count unavailable, showing a saved snapshot.</span>`);
  }

  // Defer fetch until the heatmap section scrolls into view.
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

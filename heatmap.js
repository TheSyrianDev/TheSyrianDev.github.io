/* Live commit heatmap: pulls commits from the GitHub Search API and renders
   the last 8 weeks of activity. Falls back to the static markup on failure. */
(() => {
  const USER = "TheSyrianDev";
  const WEEKS = 8;
  const CACHE_KEY = "tsd-heat-v3";
  const CACHE_TTL = 10 * 60 * 1000;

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

  async function fetchCounts() {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const { ts, data } = JSON.parse(cached);
        if (Date.now() - ts < CACHE_TTL) return data;
      }
    } catch (e) {}

    const { days, todayUTC, firstSunday } = buildWindow();
    const since = iso(firstSunday);
    const until = iso(todayUTC);

    const counts = {};
    let total = null;
    let page = 1;
    let gotAny = false;
    while (page <= 10) {
      const url = `https://api.github.com/search/commits?q=author:${USER}+author-date:${since}..${until}&per_page=100&sort=author-date&order=asc&page=${page}`;
      let res;
      try { res = await fetch(url, { headers: { "Accept": "application/vnd.github+json" } }); }
      catch (e) { break; }
      if (!res.ok) break;
      const data = await res.json();
      if (!data || !Array.isArray(data.items)) break;
      gotAny = true;
      if (typeof data.total_count === "number") total = data.total_count;
      for (const item of data.items) {
        const date = (item.commit && item.commit.author && item.commit.author.date || "").slice(0, 10);
        if (date) counts[date] = (counts[date] || 0) + 1;
      }
      if (data.items.length < 100) break;
      if (total !== null && page * 100 >= total) break;
      page++;
      await new Promise(r => setTimeout(r, 300));
    }
    if (!gotAny) return null;

    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: counts })); } catch (e) {}
    return counts;
  }

  fetchCounts().then((counts) => {
    if (counts && Object.keys(counts).length) render(counts);
  }).catch(() => {});
})();

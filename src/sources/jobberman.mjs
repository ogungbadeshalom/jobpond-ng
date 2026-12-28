// jobberman source adapter — Jobberman Nigeria (plain HTTP, NO browser).
// Rewritten 2026-12-11: the old Playwright adapter was dead on this box
// (missing chromium binary). Live probe proved Jobberman serves the full
// listing HTML to a plain fetch (200, ~870KB, 16 cards on page 1) — the
// "SPA needs a browser" assumption was wrong. Selectors verified on
// jobberman.com/jobs?page=1 (from abisolami/job-market-intelligence-Jobberman):
//   card:     div[data-cy=listing-cards-components]  (flex-wrap col-span-1...)
//   title:    [data-cy=listing-title-link]  (href = /listings/<slug>)
//   company:  span.truncate.text-text-secondary  ("Anonymous employer" = hidden)
//   spans:    mb-3 px-3 py-1 rounded bg-brand-secondary-100...  [location, type, salary]

const BASE = 'https://www.jobberman.com';
// Cities to sweep in one pass (each yields up to ~20 listings on page 1)
const CITIES = ['lagos', 'abuja', 'ibadan', 'port-harcourt'];
const PAGE_SIZE = 1; // page 1 per city is enough for daily freshness
const TIMEOUT = 25000;

function strip(h) {
  return String(h || '').replace(/\s+/g, ' ').trim();
}

/** Parse Jobberman cards out of raw HTML (regex over the card blocks). */
export function parseJobbermanHtml(html) {
  const jobs = [];
  const seen = new Set();
  // each card is an <article data-cy="listing-cards-components" ...>...</article>
  const cardRe = /<article[\s\S]*?data-cy="listing-cards-components"[\s\S]*?<\/article>/g;
  const cards = html.match(cardRe);
  for (const block of cards || []) {
    const titleM = block.match(/data-cy="listing-title-link"[^>]*>([\s\S]*?)<\/a>/);
    const title = strip(titleM ? titleM[1].replace(/<[^>]+>/g, '') : '');
    const hrefM = block.match(/href="(https?:\/\/[^"]*\/listings\/[^"]+)"/) || block.match(/href="(\/listings\/[^"]+)"/);
    const href = hrefM ? hrefM[1] : '';
    if (!title || !href || seen.has(href)) continue;
    seen.add(href);
    let company = '';
    const coM = block.match(/<span[^>]*class="[^"]*truncate[^"]*text-text-secondary[^"]*"[^>]*>([\s\S]*?)<\/span>/);
    if (coM) company = strip(coM[1].replace(/<[^>]+>/g, ''));
    if (/anonymous employer/i.test(company)) company = '';
    // location from the muted spans row (fallback: known NG cities in card text)
    let location = '';
    const cardText = strip(block.replace(/<[^>]+>/g, ' '));
    const locM = cardText.match(/\b(Lagos|Abuja|Ibadan|Port Harcourt|Lekki|Victoria Island|Ikoyi|Ogun|Rivers|Kano)\b/i);
    if (locM) location = locM[1];
    jobs.push({ title, company, location, job_url: href.startsWith('http') ? href : `https://www.jobberman.com${href}`, date: '', source: 'jobberman' });
  }
  return jobs;
}

/** Fetch Jobberman jobs across cities. Returns jobs array. */
export async function fetchJobberman({ limit = 100 } = {}) {
  const all = [];
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  for (const city of CITIES) {
    const url = `${BASE}/jobs?&l=${city}&page=${PAGE_SIZE}`;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const res = await fetch(url, {
        signal: ctl.signal,
        headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
      });
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const jobs = parseJobbermanHtml(html);
      all.push(...jobs);
      console.log(`[jobberman] ${city}: ${jobs.length} (${(html.length / 1024) | 0}KB)`);
    } catch (e) {
      console.error(`[jobberman] ${city} error: ${String(e?.message || e).slice(0, 90)}`);
    } finally {
      clearTimeout(t);
    }
    // polite gap between cities (Jobberman is fine with plain fetch, stay polite)
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!all.length) throw new Error('jobberman: 0 jobs across all cities');
  return all.slice(0, limit);
}

export const jobbermanSource = {
  name: 'jobberman',
  listJobs: (opts) => fetchJobberman(opts),
};
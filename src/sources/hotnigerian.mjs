// hotnigerianjobs source adapter — HotNigerianJobs.com (volume aggregator, $0).
// Posting pattern observed: <a href="/hotjobs/<id>/<slug>.html">Company Job
// Recruitment (N Positions)</a> on the homepage. Title format:
//   "<Company> Job Recruitment (N Positions)" — company = prefix before
//   "Job Recruitment". The site serves slightly different HTML to curl vs a
//   real browser, so the fetcher sends a browser UA + minimal headers.
// Because this board aggregates from many employers, the scam gate at ingest
// (store.mjs) matters most here.

const BASE = 'https://www.hotnigerianjobs.com';
const PAUSE_MS = 2500;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function strip(h) {
  return String(h || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
}

function cleanUrl(raw) {
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('http') ? raw : BASE + raw);
    u.hash = '';
    return u.toString();
  } catch { return raw; }
}

/** Parse the homepage HTML into job cards (hotjobs links only). */
export function parseHotNigerian(html) {
  const jobs = [];
  const seen = new Set();
  const aRe = /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(html)) !== null) {
    const href = m[1];
    const label = strip(m[2]);
    if (!label || label.length < 15 || label.length > 150) continue;
    let url;
    try { url = new URL(href, BASE); } catch { continue; }
    if (!/\/hotjobs\/\d+\//.test(url.pathname)) continue; // only real postings
    if (seen.has(url.pathname)) continue;
    seen.add(url.pathname);
    let title = label;
    // "<Company> Job Recruitment (N Positions)" -> company=prefix; or
    // "<Role> at <Company>" -> company=after " at "
    const mC = title.match(/^(.*?)\s+Job Recruitment/);
    let company = mC ? mC[1].trim() : '';
    if (!company && title.includes(' at ')) {
      company = title.split(' at ').pop().trim();
    }
    // Location sometimes embedded in label
    let location = '';
    const locM = label.match(/\b(Lagos|Abuja|Ibadan|Port Harcourt|Enugu|Kano|Rivers|Oyo|Ogun|Kaduna|Delta)\b/i);
    if (locM) location = locM[1];
    jobs.push({ title, company, location, job_url: url.toString(), date: '', source: 'hotnigerianjobs' });
  }
  return jobs;
}

/** Fetch the homepage listing. Returns jobs array. */
export async function fetchHotNigerian({ limit = 80 } = {}) {
  const res = await fetch(BASE + '/', {
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (res.status !== 200) throw new Error(`hotnigerianjobs HTTP ${res.status}`);
  const jobs = parseHotNigerian(await res.text());
  await new Promise((r) => setTimeout(r, PAUSE_MS));
  return jobs.slice(0, limit);
}

export const hotnigerianSource = {
  name: 'hotnigerianjobs',
  listJobs: (opts) => fetchHotNigerian(opts),
};
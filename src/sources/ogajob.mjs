// ogajob source adapter — OgaJob.com.ng (WordPress, static HTML, $0).
// Homepage lists latest jobs+titles as post titles linking to /job-title-slug/.
// Parse the listing page: title anchors + company when present.

const BASE = 'https://www.ogajob.com.ng';
const PAUSE_MS = 2000;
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

// WP post slugs: /slug/ with hyphenated words; exclude obvious non-job paths
const NON_JOB = /^\/(about|contact|privacy|terms|glossary|category|tag|author|glossary\/|page\/|feed|wp-|jobseeker|employers|login|sign|register|search|resources|news|blog)\b/i;

function cleanUrl(raw) {
  if (!raw) return '';
  try {
    const u = new URL(raw.startsWith('http') ? raw : BASE + raw);
    u.hash = '';
    return u.toString();
  } catch { return raw; }
}

/** Parse OgaJob homepage/post-list HTML into job cards. */
export function parseOgaJob(html) {
  const jobs = [];
  const seen = new Set();
  const aRe = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(html)) !== null) {
    const href = m[1];
    const label = strip(m[2]);
    if (!label || label.length < 8 || label.length > 120) continue;
    // job-ish labels: contain ' at ', 'recruitment', or role keywords
    if (!/( at |recruitment|vacanc|hiring|role|job|position|graduate|trainee|Intern)/i.test(label)) continue;
    let url;
    try { url = new URL(href, BASE); } catch { continue; }
    if (NON_JOB.test(url.pathname)) continue;
    if (seen.has(url.pathname)) continue;
    seen.add(url.pathname);
    const title = label;
    let company = '';
    if (title.includes(' at ')) {
      company = title.split(' at ').pop().trim();
    }
    let location = '';
    // try to find Lagos/Abuja/etc in the label
    const locM = label.match(/\b(Lagos|Abuja|Ibadan|Port Harcourt|Enugu|Kano|Ogun|Rivers|Oyo|Kaduna)\b/i);
    if (locM) location = locM[1];
    jobs.push({ title, company, location, job_url: url.toString(), date: '', source: 'ogajob' });
  }
  return jobs;
}

/** Fetch the homepage listing. Returns jobs array. */
export async function fetchOgaJob({ limit = 60 } = {}) {
  const res = await fetch(BASE + '/', {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
    signal: AbortSignal.timeout(25000),
  });
  if (res.status !== 200) throw new Error(`ogajob HTTP ${res.status}`);
  const jobs = parseOgaJob(await res.text());
  await new Promise((r) => setTimeout(r, PAUSE_MS));
  return jobs.slice(0, limit);
}

export const ogajobSource = {
  name: 'ogajob',
  listJobs: (opts) => fetchOgaJob(opts),
};
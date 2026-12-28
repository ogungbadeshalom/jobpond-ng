// myjobmag source adapter — MyJobMag Nigeria, via its PUBLIC RSS FEED ($0).
// Feed: https://www.myjobmag.com/feeds/ng/jobsxml.xml  (rss 2.0, ttl=10)
// Each item: title "Role at Company", link, guid, pubDate, industry.
// Discovered via the findjob-ng project's source adapter; implemented fresh.
// RSS gives us pubDate (date field) which the HTML homepage scrape lacked.

const BASE = 'https://www.myjobmag.com';
const FEED = 'https://www.myjobmag.com/feeds/ng/jobsxml.xml';
const PAUSE_MS = 1500;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function strip(h) {
  return String(h || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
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

/** Parse the RSS XML into job cards. */
export function parseMyJobMagFeed(xml) {
  const jobs = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = itemRe.exec(xml)) !== null) {
    const block = m[1];
    const titleM = block.match(/<title>([\s\S]*?)<\/title>/);
    const linkM = block.match(/<link>([\s\S]*?)<\/link>/);
    const dateM = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
    if (!titleM || !linkM) continue;
    const title = strip(titleM[1]);
    if (!title || title.length < 5) continue;
    let company = '';
    if (title.includes(' at ')) {
      company = title.split(' at ').pop().trim();
    }
    jobs.push({
      title,
      company,
      location: '',
      job_url: cleanUrl(strip(linkM[1])),
      date: dateM ? strip(dateM[1]) : '',
      source: 'myjobmag',
    });
  }
  return jobs;
}

/** Fetch the RSS feed. Returns jobs array. */
export async function fetchMyJobMag({ limit = 200 } = {}) {
  const res = await fetch(FEED, {
    headers: { 'User-Agent': UA, 'Accept': 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(25000),
  });
  if (res.status !== 200) throw new Error(`myjobmag feed HTTP ${res.status}`);
  const jobs = parseMyJobMagFeed(await res.text());
  await new Promise((r) => setTimeout(r, PAUSE_MS));
  return jobs.slice(0, limit);
}

export const myjobmagSource = {
  name: 'myjobmag',
  listJobs: (opts) => fetchMyJobMag(opts),
};
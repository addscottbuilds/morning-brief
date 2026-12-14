// Daily data build: ASX/FX prices from Yahoo Finance + a cross-spectrum news
// digest from RSS feeds. Writes data/data.json, which the app fetches at load.
//
// If ANTHROPIC_API_KEY is set, Claude writes neutral summaries and flags
// stories where left- and right-leaning coverage genuinely diverges.
// Without a key, the digest still works: clustered headlines grouped by lean.
import { readFileSync, writeFileSync } from "node:fs";
import "../js/edition-health.js";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import Parser from "rss-parser";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------- markets --
const SYMBOLS = [
  { sym: "^AXJO", label: "ASX 200", name: "S&P/ASX 200 index", fmt: "index" },
  { sym: "BGBL.AX", label: "BGBL", name: "Global Shares ETF", fmt: "aud" },
  { sym: "A200.AX", label: "A200", name: "Australia 200 ETF", fmt: "aud" },
  { sym: "NDQ.AX", label: "NDQ", name: "NASDAQ 100 ETF", fmt: "aud" },
  { sym: "SEMI.AX", label: "SEMI", name: "Semiconductor ETF", fmt: "aud" },
  { sym: "AUDUSD=X", label: "AUD/USD", name: "Exchange rate", fmt: "fx" },
];

async function fetchQuote({ sym, label, name, fmt }) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10d&interval=1d`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${sym}: HTTP ${res.status}`);
  const data = (await res.json()).chart.result[0];
  const closes = (data.indicators.quote[0].close || []).filter(v => v != null);
  const price = data.meta.regularMarketPrice;
  // last close in the series may be today's live price; take the close before it
  let prev = closes.length > 1 ? closes[closes.length - 2] : null;
  if (prev != null && Math.abs(closes[closes.length - 1] - price) > Math.abs(price) * 0.02) {
    prev = closes[closes.length - 1]; // series lags; latest close is the previous one
  }
  const chgPct = prev ? ((price - prev) / prev) * 100 : null;
  const high52 = data.meta.fiftyTwoWeekHigh || null;
  const off52 = high52 ? ((price - high52) / high52) * 100 : null;
  return { sym, label, name, fmt, price, chgPct, high52, off52 };
}

// Big-name movers: a fixed universe of ASX majors + US megacaps; anything
// that moved ≥2.5% in a day makes the board, biggest swing first.
const MOVER_UNIVERSE = [
  ["BHP.AX", "BHP", "ASX"], ["CBA.AX", "CommBank", "ASX"], ["CSL.AX", "CSL", "ASX"],
  ["NAB.AX", "NAB", "ASX"], ["WBC.AX", "Westpac", "ASX"], ["ANZ.AX", "ANZ", "ASX"],
  ["WES.AX", "Wesfarmers", "ASX"], ["MQG.AX", "Macquarie", "ASX"], ["GMG.AX", "Goodman", "ASX"],
  ["WOW.AX", "Woolworths", "ASX"], ["TLS.AX", "Telstra", "ASX"], ["RIO.AX", "Rio Tinto", "ASX"],
  ["FMG.AX", "Fortescue", "ASX"], ["TCL.AX", "Transurban", "ASX"], ["WDS.AX", "Woodside", "ASX"],
  ["COL.AX", "Coles", "ASX"], ["QAN.AX", "Qantas", "ASX"], ["REA.AX", "REA Group", "ASX"],
  ["XRO.AX", "Xero", "ASX"], ["STO.AX", "Santos", "ASX"],
  ["AAPL", "Apple", "US"], ["MSFT", "Microsoft", "US"], ["NVDA", "Nvidia", "US"],
  ["GOOGL", "Alphabet", "US"], ["AMZN", "Amazon", "US"], ["META", "Meta", "US"],
  ["TSLA", "Tesla", "US"], ["AVGO", "Broadcom", "US"], ["JPM", "JPMorgan", "US"],
  ["NFLX", "Netflix", "US"], ["LLY", "Eli Lilly", "US"], ["BRK-B", "Berkshire", "US"],
];

async function buildMovers() {
  const found = [];
  for (let i = 0; i < MOVER_UNIVERSE.length; i += 6) {
    await Promise.all(MOVER_UNIVERSE.slice(i, i + 6).map(async ([sym, name, market]) => {
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5d&interval=1d`;
        const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
        if (!res.ok) return;
        const d = (await res.json()).chart.result[0];
        const closes = (d.indicators.quote[0].close || []).filter(v => v != null);
        const price = d.meta.regularMarketPrice;
        let prev = closes.length > 1 ? closes[closes.length - 2] : null;
        if (prev != null && Math.abs(closes[closes.length - 1] - price) > Math.abs(price) * 0.02) {
          prev = closes[closes.length - 1];
        }
        if (!prev) return;
        found.push({ sym, name, market, price, currency: d.meta.currency, chgPct: ((price - prev) / prev) * 100 });
      } catch { /* one symbol down — skip it */ }
    }));
  }
  return found
    .filter(m => Math.abs(m.chgPct) >= 2.5)
    .sort((a, b) => Math.abs(b.chgPct) - Math.abs(a.chgPct))
    .slice(0, 6);
}

async function buildMarkets() {
  const items = [];
  const failed = [];
  for (const s of SYMBOLS) {
    try { items.push(await fetchQuote(s)); }
    catch (e) { failed.push(s.label); console.error(`market fail ${s.label}: ${e.message}`); }
  }
  // buy-plan note: which watched ETF is furthest below its 52-week high
  let note = null;
  const etfs = items.filter(i => i.fmt === "aud" && i.off52 != null);
  if (etfs.length) {
    const dip = etfs.reduce((a, b) => (a.off52 < b.off52 ? a : b));
    if (dip.off52 <= -10) {
      note = `${dip.label} is ${Math.abs(dip.off52).toFixed(0)}% below its 52-week high ($${dip.high52.toFixed(2)}) — the deepest discount on the watchlist.`;
    }
  }
  return { items, failed, note };
}

// ------------------------------------------------------------------- news --
// Lean tags follow common media-bias ratings (AllSides-style). Feeds fail
// gracefully — a dead feed is skipped and reported in sourcesFailed.
// `cat` routes each feed into a tab: top | politics | tech | business.
const CATEGORIES = [
  { key: "top", label: "Top", max: 7 },
  { key: "politics", label: "Politics", max: 6 },
  { key: "tech", label: "Tech", max: 6 },
  { key: "business", label: "Business", max: 6 },
  { key: "sports", label: "Sports", max: 6 },
  { key: "entertainment", label: "Entertainment", max: 6 },
];

const FEEDS = [
  // Top stories
  { outlet: "Guardian Australia", lean: "left", cat: "top", url: "https://www.theguardian.com/au/rss" },
  { outlet: "Crikey", lean: "left", cat: "top", url: "https://www.crikey.com.au/feed/" },
  { outlet: "The Age", lean: "left", cat: "top", url: "https://www.theage.com.au/rss/feed.xml" },
  { outlet: "ABC News", lean: "centre", cat: "top", url: "https://www.abc.net.au/news/feed/51120/rss.xml" },
  { outlet: "SBS News", lean: "centre", cat: "top", url: "https://www.sbs.com.au/news/topic/latest/feed" },
  { outlet: "BBC World", lean: "centre", cat: "top", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { outlet: "7News", lean: "centre", cat: "top", url: "https://7news.com.au/feed" },
  { outlet: "Daily Mail Australia", lean: "right", cat: "top", url: "https://www.dailymail.co.uk/auhome/index.rss" },
  { outlet: "Fox News", lean: "right", cat: "top", url: "https://moxie.foxnews.com/google-publisher/latest.xml" },
  // Politics
  { outlet: "Guardian AU Politics", lean: "left", cat: "politics", url: "https://www.theguardian.com/australia-news/australian-politics/rss" },
  { outlet: "The Age Federal Politics", lean: "left", cat: "politics", url: "https://www.theage.com.au/rss/politics/federal.xml" },
  { outlet: "The Conversation", lean: "centre", cat: "politics", url: "https://theconversation.com/au/politics/articles.atom" },
  { outlet: "Fox News Politics", lean: "right", cat: "politics", url: "https://moxie.foxnews.com/google-publisher/politics.xml" },
  // Tech
  { outlet: "Guardian Tech", lean: "left", cat: "tech", url: "https://www.theguardian.com/uk/technology/rss" },
  { outlet: "BBC Tech", lean: "centre", cat: "tech", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
  { outlet: "Ars Technica", lean: "centre", cat: "tech", url: "https://feeds.arstechnica.com/arstechnica/index" },
  { outlet: "The Verge", lean: "centre", cat: "tech", url: "https://www.theverge.com/rss/index.xml" },
  // Business
  { outlet: "Guardian AU Business", lean: "left", cat: "business", url: "https://www.theguardian.com/au/business/rss" },
  { outlet: "The Age Business", lean: "left", cat: "business", url: "https://www.theage.com.au/rss/business.xml" },
  { outlet: "ABC Business", lean: "centre", cat: "business", url: "https://www.abc.net.au/news/feed/51892/rss.xml" },
  { outlet: "AFR", lean: "centre", cat: "business", url: "https://www.afr.com/rss/feed.xml" },
  { outlet: "Fox Business", lean: "right", cat: "business", url: "https://moxie.foxbusiness.com/google-publisher/latest.xml" },
  // Sports
  { outlet: "Guardian AU Sport", lean: "left", cat: "sports", url: "https://www.theguardian.com/au/sport/rss" },
  { outlet: "BBC Sport", lean: "centre", cat: "sports", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
  { outlet: "ABC Sport", lean: "centre", cat: "sports", url: "https://www.abc.net.au/news/feed/2942460/rss.xml" },
  { outlet: "7News Sport", lean: "centre", cat: "sports", url: "https://7news.com.au/sport/feed" },
  // Entertainment: movies, shows, anime
  { outlet: "Variety", lean: "centre", cat: "entertainment", url: "https://variety.com/feed/" },
  { outlet: "Deadline", lean: "centre", cat: "entertainment", url: "https://deadline.com/feed/" },
  { outlet: "Screen Rant", lean: "centre", cat: "entertainment", url: "https://screenrant.com/feed/" },
  { outlet: "Anime News Network", lean: "centre", cat: "entertainment", url: "https://www.animenewsnetwork.com/all/rss.xml" },
  { outlet: "Guardian Film", lean: "left", cat: "entertainment", url: "https://www.theguardian.com/film/rss" },
];

const STOP = new Set(["about", "after", "again", "against", "amid", "another", "australia", "australian", "because", "been", "before", "being", "between", "calls", "could", "does", "down", "during", "every", "first", "from", "have", "here", "his", "into", "just", "life", "like", "live", "made", "make", "more", "most", "much", "need", "news", "over", "part", "says", "should", "some", "such", "take", "than", "that", "their", "them", "then", "there", "these", "they", "this", "those", "through", "under", "until", "warns", "week", "were", "what", "when", "where", "which", "while", "will", "with", "without", "would", "year", "years", "your",
  // tabloid glue words — common enough to bridge unrelated stories
  "accused", "aged", "arrested", "body", "boss", "charged", "claims", "court", "dead", "death", "dies", "family", "fears", "found", "inside", "missing", "moment", "police", "report", "reveals", "revealed", "shock", "slams", "star", "update", "watch", "woman",
  // generic domain words that look "rare" inside a small category
  "game", "games", "match", "million", "season", "soccer", "work", "world"]);

function tokens(title) {
  return new Set(
    title.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/)
      .filter(w => w.length >= 4 && !STOP.has(w))
  );
}

// Feed text is often HTML inside XML, so entities like &#8217; and &amp;
// survive parsing. Decode them (the app escapes on output) rather than
// blanking them, which turned "Google's" into "Google s".
const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", hellip: "...", lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"' };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : " ";
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? " ";
  });
}
function stripHtml(s) {
  return decodeEntities((s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

// Some feeds ship stray "&" characters that break strict XML parsing —
// escape any ampersand that isn't already part of an entity.
function sanitizeXml(xml) {
  return xml.replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,30}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g, "&amp;");
}

async function fetchFeed(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; MorningBrief/1.0)", Accept: "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  if (/^\s*<!doctype html|^\s*<html/i.test(body)) throw new Error("served HTML, not a feed");
  return sanitizeXml(body);
}

function clusterCategory(items, maxStories) {
  // Cluster on shared headline tokens, weighted by rarity (IDF): a match must
  // share at least one story-specific "anchor" word (a name/place that appears
  // in almost no other headline today), not just generic news vocabulary.
  // Cross-lean merges demand a stronger fingerprint match than same-lean ones,
  // so "both sides covered this" is only ever claimed for the same story.
  const toks = items.map(i => tokens(i.title));
  const N = items.length || 1;
  const df = new Map();
  for (const set of toks) for (const t of set) df.set(t, (df.get(t) || 0) + 1);
  const idf = t => Math.log(N / (df.get(t) || 1));
  const RARE = 3; // an "anchor" word appears in at most 3 of the day's headlines

  function sameStory(i, j) {
    let sharedCount = 0, idfSum = 0, anchors = 0;
    for (const t of toks[i]) {
      if (!toks[j].has(t)) continue;
      sharedCount++;
      idfSum += idf(t);
      if ((df.get(t) || N) <= RARE) anchors++;
    }
    if (sharedCount < 2 || anchors < 1) return false;
    if (anchors >= 2) return true; // two story-specific words shared: same story
    const crossLean = items[i].lean !== items[j].lean;
    return idfSum >= (crossLean ? 6 : 4.5);
  }

  // Greedy seed-linkage clustering (no union-find chaining): an item joins a
  // cluster only if it matches the cluster's seed story, or a majority of its
  // members — so A~B and B~C can no longer drag unrelated A and C together.
  const order = items.map((_, i) => i).sort((a, b) => items[a].ts - items[b].ts);
  const rawClusters = []; // arrays of item indexes; [0] is the seed
  for (const i of order) {
    let joined = false;
    for (const cl of rawClusters) {
      const hits = cl.filter(j => sameStory(i, j)).length;
      if (sameStory(i, cl[0]) || hits >= Math.ceil(cl.length / 2)) {
        cl.push(i);
        joined = true;
        break;
      }
    }
    if (!joined) rawClusters.push([i]);
  }
  const groups = rawClusters.map(cl => cl.map(i => items[i]));

  // rank clusters by outlet breadth, then recency
  const clusters = groups
    .map(g => {
      const outlets = new Set(g.map(x => x.outlet));
      return { g, breadth: outlets.size, latest: Math.max(...g.map(x => x.ts)) };
    })
    .sort((a, b) => b.breadth - a.breadth || b.latest - a.latest);

  // multi-outlet clusters first, then fresh single-outlet stories to fill
  const picked = clusters.filter(c => c.breadth >= 2).slice(0, maxStories);
  if (picked.length < maxStories) {
    const singles = clusters.filter(c => !picked.includes(c)).sort((a, b) => b.latest - a.latest);
    for (const c of singles) {
      if (picked.length >= maxStories) break;
      picked.push(c);
    }
  }

  return picked.map(c => {
    // one item per outlet (its most recent in the cluster)
    const byOutlet = new Map();
    for (const it of c.g.sort((a, b) => b.ts - a.ts)) {
      if (!byOutlet.has(it.outlet)) byOutlet.set(it.outlet, it);
    }
    const srcs = [...byOutlet.values()];
    const leans = new Set(srcs.map(s => s.lean));
    const centre = srcs.find(s => s.lean === "centre");
    const lead = centre || srcs.reduce((a, b) => (a.title.length <= b.title.length ? a : b));
    return {
      id: -1, // assigned globally by buildNews
      headline: lead.title,
      summary: lead.desc,
      ts: c.latest,
      img: lead.img || (srcs.find(s => s.img) || {}).img || null,
      divergent: null, left_view: null, right_view: null, common_ground: null,
      hasBothSides: leans.has("left") && leans.has("right"),
      sources: srcs.map(s => ({ outlet: s.outlet, lean: s.lean, title: s.title, desc: s.desc, link: s.link })),
    };
  });
}

// Pick a story image from the feed item's media tags: smallest variant that's
// still sharp at card size (~460px covers 2x retina), largest otherwise.
function itemImage(it, outlet) {
  const cands = [];
  // ABC nests its images inside <media:group>, so look there too
  const media = [...(it.media || []), ...(it.mgroup || []).flatMap(g => g["media:content"] || [])];
  for (const m of media) if (m.$?.url) cands.push({ url: m.$.url, w: Number(m.$.width) || 0, kind: m.$.medium || m.$.type || "" });
  for (const t of it.thumb || []) if (t.$?.url) cands.push({ url: t.$.url, w: Number(t.$.width) || 0, kind: "image" });
  if (it.enclosure?.url && /image/.test(it.enclosure.type || "")) cands.push({ url: it.enclosure.url, w: 0, kind: "image" });
  const imgs = cands.filter(c => !/video|audio/.test(c.kind) && /^https:/.test(c.url));
  const sharp = imgs.filter(c => c.w >= 300).sort((a, b) => a.w - b.w)[0];
  const best = sharp || imgs.sort((a, b) => b.w - a.w)[0];
  if (best) return best.url.slice(0, 400);
  if (outlet !== "The Verge") return null;

  // The Verge puts its lead photo in the Atom content rather than a media tag.
  const lead = /^\s*<figure\b[^>]*>\s*(<img\b(?:[^"'<>]|"[^"]*"|'[^']*')*>)/i.exec(it.content || "")?.[1];
  if (!lead) return null;
  const attributes = Object.fromEntries(Array.from(
    lead.matchAll(/\s([\w-]+)\s*=\s*(["'])([\s\S]*?)\2/g),
    ([, name, , value]) => [name.toLowerCase(), value],
  ));
  const source = attributes.src || "";
  if (attributes["data-has-syndication-rights"] !== "1" || source.length > 2048
    || !/^https:\/\/platform\.theverge\.com\//i.test(source)) return null;
  const url = new URL(decodeEntities(source));
  url.searchParams.set("w", "480");
  return url.href;
}

async function buildNews() {
  const parser = new Parser({
    customFields: {
      item: [
        ["media:content", "media", { keepArray: true }],
        ["media:thumbnail", "thumb", { keepArray: true }],
        ["media:group", "mgroup", { keepArray: true }],
      ],
    },
  });
  const itemsByCat = new Map(CATEGORIES.map(c => [c.key, []]));
  const ok = [], failed = [];
  const cutoff = Date.now() - 36 * 3600 * 1000;

  await Promise.all(FEEDS.map(async f => {
    let body = "";
    try {
      body = await fetchFeed(f.url);
      const feed = await parser.parseString(body);
      let n = 0;
      for (const it of feed.items || []) {
        if (n >= 25) break;
        const date = it.isoDate || it.pubDate;
        const ts = date ? Date.parse(date) : Date.now();
        if (ts < cutoff) continue;
        itemsByCat.get(f.cat).push({
          outlet: f.outlet, lean: f.lean,
          title: stripHtml(it.title).slice(0, 200),
          desc: stripHtml(it.contentSnippet || it.content || it.summary).slice(0, 400),
          link: /^https?:\/\//i.test(it.link || "") ? it.link : "", ts, // no javascript: hrefs
          img: itemImage(it, f.outlet),
        });
        n++;
      }
      ok.push(f.outlet);
    } catch (e) {
      failed.push(f.outlet);
      // the body's opening shows what CI actually received (bot page, empty shell, ...)
      const head = body ? ` | body starts: ${body.slice(0, 200).replace(/\s+/g, " ")}` : "";
      console.error(`feed fail ${f.outlet}: ${e.message}${head}`);
    }
  }));

  let nextId = 0;
  const categories = CATEGORIES.map(c => {
    const stories = clusterCategory(itemsByCat.get(c.key), c.max);
    for (const s of stories) s.id = nextId++;
    return { key: c.key, label: c.label, stories };
  });

  let mode = "basic";
  const allStories = categories.flatMap(c => c.stories);
  if (process.env.ANTHROPIC_API_KEY && allStories.length) {
    try {
      await enrichWithClaude(allStories);
      mode = "llm";
    } catch (e) {
      console.error(`claude enrich failed, shipping basic digest: ${e.message}`);
    }
  }

  return { mode, categories, sourcesOk: ok, sourcesFailed: failed };
}

// --------------------------------------------------------------- releases --
// New & popular movies / shows (Cinemeta, IMDb ratings) and currently
// airing anime (AniList, no key). Shown at the top of the Entertainment tab.
async function fetchJson(url, opts = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), ...opts });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function buildReleases() {
  const out = { movies: [], shows: [], anime: [] };
  const thisYear = new Date().getFullYear();

  // spoiler-safe blurb: Cinemeta descriptions are official loglines; trim to
  // the first couple of sentences anyway
  const blurb = s => {
    const clean = (s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (clean.length <= 240) return clean || null;
    const cut = clean.slice(0, 240);
    return cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, 180)).trim() + (cut.endsWith(".") ? "" : "…");
  };

  const toRelease = x => ({
    title: x.name, year: (x.releaseInfo || "").slice(0, 4),
    rating: x.imdbRating ? Number(x.imdbRating) : null,
    genres: (x.genres || x.genre || []).slice(0, 3),
    overview: blurb(x.description),
    released: x.released ? x.released.slice(0, 10) : null,
  });

  try {
    // "year" catalog = newest releases; "top" = popular (used as backfill so
    // the board is never thin). Newest actually-released titles lead.
    const [newest, popular] = await Promise.all([
      fetchJson("https://cinemeta-catalogs.strem.io/year/catalog/movie/year.json"),
      fetchJson("https://cinemeta-catalogs.strem.io/top/catalog/movie/top.json"),
    ]);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const fresh = (newest.metas || [])
      .filter(x => x.released && x.released.slice(0, 10) <= tomorrow)
      .sort((a, b) => b.released.localeCompare(a.released))
      .map(toRelease);
    const pop = (popular.metas || [])
      .filter(x => Number((x.releaseInfo || "").slice(0, 4)) >= thisYear - 1)
      .map(toRelease);
    const seen = new Set();
    out.movies = [...fresh, ...pop]
      .filter(x => !seen.has(x.title) && seen.add(x.title))
      .slice(0, 5);
  } catch (e) { console.error(`releases movies fail: ${e.message}`); }

  try {
    const [newest, popular] = await Promise.all([
      fetchJson("https://cinemeta-catalogs.strem.io/year/catalog/series/year.json"),
      fetchJson("https://cinemeta-catalogs.strem.io/top/catalog/series/top.json"),
    ]);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const fresh = (newest.metas || [])
      .filter(x => x.released && x.released.slice(0, 10) <= tomorrow)
      .sort((a, b) => b.released.localeCompare(a.released))
      .map(toRelease);
    const pop = (popular.metas || []).slice(0, 20).map(toRelease);
    // newest premieres first (at most two without ratings yet), then the
    // best of what's currently popular to round out the list
    const seen = new Set();
    const dedupe = arr => arr.filter(x => !seen.has(x.title) && seen.add(x.title));
    out.shows = [
      ...dedupe([...fresh.filter(x => x.rating != null), ...fresh.filter(x => x.rating == null).slice(0, 2)]),
      ...dedupe(pop.filter(x => x.rating != null)),
    ].slice(0, 5);
  } catch (e) { console.error(`releases shows fail: ${e.message}`); }

  try {
    // same newest-first treatment as movies: fresh premieres lead (with a
    // popularity floor to skip obscurities), current-season hits backfill
    const q = `query {
      fresh: Page(perPage: 10) { media(type: ANIME, status: RELEASING, format_in: [TV, ONA], sort: START_DATE_DESC, popularity_greater: 3000) { ...f } }
      pop: Page(perPage: 10) { media(type: ANIME, status: RELEASING, format_in: [TV, ONA], sort: POPULARITY_DESC) { ...f } }
    }
    fragment f on Media { title { english romaji } averageScore startDate { year month day } genres description(asHtml: false) }`;
    const a = await fetchJson("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: q }),
    });
    const toAnime = x => ({
      title: x.title.english || x.title.romaji,
      year: String(x.startDate.year),
      rating: x.averageScore ? Math.round(x.averageScore) / 10 : null,
      genres: (x.genres || []).slice(0, 3),
      // AniList descriptions can ramble into episode detail — keep the setup only
      overview: blurb((x.description || "").split(/\n|<br>/)[0]),
      released: x.startDate.year
        ? `${x.startDate.year}-${String(x.startDate.month || 1).padStart(2, "0")}-${String(x.startDate.day || 1).padStart(2, "0")}`
        : null,
    });
    const fresh = (a.data.fresh.media || []).map(toAnime);
    const pop = (a.data.pop.media || [])
      .filter(x => x.startDate && x.startDate.year >= thisYear - 1)
      .map(toAnime);
    const seenA = new Set();
    const dedupeA = arr => arr.filter(x => !seenA.has(x.title) && seenA.add(x.title));
    out.anime = [
      ...dedupeA([...fresh.filter(x => x.rating != null), ...fresh.filter(x => x.rating == null).slice(0, 2)]),
      ...dedupeA(pop),
    ].slice(0, 5);
  } catch (e) { console.error(`releases anime fail: ${e.message}`); }

  return out;
}

// ------------------------------------------------------------------ deals --
// OzBargain front-page deals (community-upvoted best). The ozb:meta attrs
// aren't worth an XML-parser config — parse the item blocks directly.
async function buildDeals() {
  try {
    const xml = await fetchFeed("https://www.ozbargain.com.au/feed");
    const deals = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const block = m[1];
      const pick = re => { const x = block.match(re); return x ? x[1] : ""; };
      const title = stripHtml(pick(/<title>([\s\S]*?)<\/title>/)).slice(0, 180);
      const link = pick(/<link>([\s\S]*?)<\/link>/).trim();
      if (!title || !link) continue;
      deals.push({
        title,
        link,
        votes: Number(pick(/votes-pos="(\d+)"/)) || 0,
        neg: Number(pick(/votes-neg="(\d+)"/)) || 0,
        category: stripHtml(pick(/<category[^>]*>([\s\S]*?)<\/category>/)).slice(0, 40),
        ts: Date.parse(pick(/<pubDate>([\s\S]*?)<\/pubDate>/)) || 0,
      });
    }
    // best deals first: net community score (downvotes count against a deal)
    deals.sort((a, b) => (b.votes - b.neg) - (a.votes - a.neg));
    return deals.slice(0, 15);
  } catch (e) {
    console.error(`deals fail: ${e.message}`);
    return [];
  }
}

// ------------------------------------------------------ commonwealth games --
// Glasgow 2026. Before day one: countdown + latest Games headlines. Once the
// Wikipedia medal-table page stops being a redirect (day one), the parsed
// tally takes over. Parser verified against the 2022 table format.
const CG = { start: "2026-07-23", end: "2026-08-02", host: "Glasgow" };
const CGF_NAMES = {
  AUS: "Australia", ENG: "England", CAN: "Canada", IND: "India", NZL: "New Zealand",
  SCO: "Scotland", WAL: "Wales", NIR: "N. Ireland", NGR: "Nigeria", RSA: "South Africa",
  KEN: "Kenya", JAM: "Jamaica", MAS: "Malaysia", SGP: "Singapore", CYP: "Cyprus",
  PAK: "Pakistan", UGA: "Uganda", TTO: "Trinidad & Tobago", BOT: "Botswana", GHA: "Ghana",
  SRI: "Sri Lanka", BAH: "Bahamas", FIJ: "Fiji", PNG: "Papua New Guinea", SAM: "Samoa",
  GRN: "Grenada", BER: "Bermuda", GUY: "Guyana", MRI: "Mauritius", NAM: "Namibia",
  ZAM: "Zambia", BAR: "Barbados", IOM: "Isle of Man", JEY: "Jersey", GGY: "Guernsey",
  MLT: "Malta", CMR: "Cameroon", TAN: "Tanzania", BAN: "Bangladesh", SEY: "Seychelles",
};
async function buildCommGames() {
  const out = { start: CG.start, end: CG.end, host: CG.host, medals: null, upcoming: [] };
  if (Date.now() > Date.parse(CG.end) + 4 * 86400000) return null; // long over

  // upcoming events from the Wikipedia calendar table — each cell carries a
  // <!--day--> comment; gold cells (#ffcc00) hold the day's medal-event count
  try {
    const r = await fetchJson("https://en.wikipedia.org/w/api.php?action=parse&page=" +
      encodeURIComponent("2026 Commonwealth Games") + "&prop=wikitext&format=json&formatversion=2");
    const w = (r.parse && r.parse.wikitext) || "";
    const anchor = w.indexOf("<!--23-->");
    const table = w.slice(w.lastIndexOf("{|", anchor), w.indexOf("|}", anchor));
    const dayToDate = d => (d >= 23 ? `2026-07-${d}` : `2026-08-0${d}`);
    const schedule = {};
    for (const row of table.split(/\n\|-/).slice(1)) {
      const nameMatch = [...row.matchAll(/\[\[[^\]|]*\|([^\]]+)\]\]/g)].pop();
      if (!nameMatch || !row.includes("<!--")) continue;
      const sport = nameMatch[1].trim();
      if (/ceremon/i.test(sport)) continue;
      for (const cell of row.matchAll(/<!--\s*(\d{1,2})\s*-->(.*?)(?=<!--|$)/gs)) {
        const date = dayToDate(Number(cell[1]));
        const body = cell[2];
        if (!schedule[date]) schedule[date] = { date, finals: [], competing: [] };
        if (/ffcc00/.test(body)) {
          const g = body.match(/'''(\d+)'''/);
          schedule[date].finals.push({ sport, golds: g ? Number(g[1]) : 1 });
        } else if (/3399ff/.test(body)) {
          schedule[date].competing.push(sport);
        }
      }
    }
    const glasgowToday = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    out.upcoming = Object.values(schedule)
      .filter(d => d.date >= glasgowToday && (d.finals.length || d.competing.length))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 2);
  } catch (e) { console.error(`cg schedule fail: ${e.message}`); }

  // medal tally from Wikipedia's {{Medals table}} template
  try {
    const r = await fetchJson("https://en.wikipedia.org/w/api.php?action=parse&page=" +
      encodeURIComponent("2026 Commonwealth Games medal table") +
      "&prop=wikitext&format=json&formatversion=2");
    const w = (r.parse && r.parse.wikitext) || "";
    if (!/^\s*#REDIRECT/i.test(w)) {
      const grab = k => {
        const o = {};
        for (const m of w.matchAll(new RegExp(`${k}_([A-Z]{2,3})\\s*=\\s*(\\d+)`, "g"))) o[m[1]] = +m[2];
        return o;
      };
      const g = grab("gold"), s = grab("silver"), b = grab("bronze");
      const rows = [...new Set([...Object.keys(g), ...Object.keys(s), ...Object.keys(b)])]
        .map(c => ({ code: c, country: CGF_NAMES[c] || c, g: g[c] || 0, s: s[c] || 0, b: b[c] || 0, total: (g[c] || 0) + (s[c] || 0) + (b[c] || 0) }))
        .filter(x => x.total > 0)
        .sort((a, b2) => b2.g - a.g || b2.s - a.s || b2.b - a.b);
      rows.forEach((x, i) => { x.rank = i + 1; });
      if (rows.length) {
        const top = rows.slice(0, 3);
        const aus = rows.find(x => x.code === "AUS");
        if (aus && !top.includes(aus)) top.push(aus);
        out.medals = top;
      }
    }
  } catch (e) { console.error(`cg medals fail: ${e.message}`); }

  return out;
}

// ------------------------------------------------------------ word of day --
// Pick today's word from the curated bank (non-adjacent stride so runs of
// days don't walk the list alphabetically) and fetch its definition from the
// free dictionary API. A failed word falls through to the next candidate.
async function buildWotd() {
  try {
    const { words } = JSON.parse(readFileSync(join(root, "data/wotd-words.json"), "utf8"));
    // day boundary must be MELBOURNE's date, not UTC's — the 5-something-am
    // build runs while UTC is still on yesterday's date
    const melbDate = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
    const dayNum = Math.round((Date.parse(melbDate) - Date.parse("2026-07-09")) / 86400000);
    for (let i = 0; i < 6; i++) {
      const word = words[((dayNum + i) * 37) % words.length];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
            { signal: AbortSignal.timeout(15000) }
          );
          if (res.status === 429) { await new Promise(r => setTimeout(r, 12000)); continue; }
          if (!res.ok) break; // 404/522 — fall through to Wiktionary
          const entry = (await res.json())[0];
          const meaning = entry?.meanings?.[0];
          const def = meaning?.definitions?.[0];
          if (!def?.definition) break;
          return {
            word: entry.word || word,
            phonetic: entry.phonetic || ((entry.phonetics || []).find(p => p.text) || {}).text || "",
            pos: meaning.partOfSpeech || "",
            def: def.definition,
            example: def.example || null,
            audio: await firstLiveAudio(entry.phonetics),
          };
        } catch { /* timeout or network hiccup — retry this word */ }
      }
      // dictionaryapi.dev hangs/522s on uncached rare words — Wiktionary's
      // REST API (already used by the crossword factory) is the reliable path
      const wikt = await wiktWotd(word);
      if (wikt) return wikt;
      await new Promise(r => setTimeout(r, 1500)); // space candidates for the rate limiter
    }
  } catch (e) { console.error(`wotd fail: ${e.message}`); }
  // every candidate failed (usually a rate-limited API) — keep yesterday's
  // word rather than dropping the section for the day
  try {
    const prev = JSON.parse(readFileSync(join(root, "data/data.json"), "utf8")).wotd;
    if (prev?.word) {
      console.error("wotd: lookup failed, reusing previous word");
      return { ...prev, carried: true };
    }
  } catch { /* no previous data.json */ }
  return null;
}

// Wiktionary fallback: definition from the REST API, pronunciation from the
// page's Commons audio file (via its mp3 transcode — iOS can't play .ogg)
async function wiktWotd(word) {
  const H = { headers: { "User-Agent": "MorningBrief/1.0 (personal daily brief)" }, signal: AbortSignal.timeout(15000) };
  try {
    const res = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`, H);
    if (!res.ok) return null;
    const data = await res.json();
    const posEntry = (data.en || []).find(p => p.definitions?.some(d => stripHtml(d.definition || "").trim()));
    if (!posEntry) return null;
    const clean = html => stripHtml(html || "").replace(/\.mw-parser-output[^}]*\}/g, " ")
      .replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
    const defObj = posEntry.definitions.find(d => clean(d.definition));
    const example = clean(defObj.parsedExamples?.[0]?.example || defObj.examples?.[0] || "") || null;
    let audio = null;
    try {
      const ml = await (await fetch(`https://en.wiktionary.org/api/rest_v1/page/media-list/${encodeURIComponent(word)}`, H)).json();
      const files = (ml.items || []).filter(i => /\.(ogg|oga|wav|flac)$/i.test(i.title || ""))
        .sort((a, b) => /^File:En[-_]/i.test(b.title) - /^File:En[-_]/i.test(a.title)); // prefer English recordings
      for (const f of files.slice(0, 3)) {
        const q = await (await fetch(`https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(f.title)}&prop=videoinfo&viprop=derivatives&format=json`, H)).json();
        const derivs = Object.values(q.query?.pages || {})[0]?.videoinfo?.[0]?.derivatives || [];
        const mp3 = derivs.find(d => /audio\/mpeg/.test(d.type));
        if (mp3?.src && await audioAlive(mp3.src)) { audio = mp3.src; break; }
      }
    } catch { /* no recording — the app falls back to the device voice */ }
    return { word, phonetic: "", pos: posEntry.partOfSpeech || "", def: clean(defObj.definition), example, audio };
  } catch { return null; }
}

async function audioAlive(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    return r.ok && (await r.arrayBuffer()).byteLength > 500;
  } catch { return false; }
}

// the dictionary API lists audio URLs that often 404 — only bake in one that
// actually serves a real file, so the app's play button is never a dud
async function firstLiveAudio(phonetics) {
  for (let url of (phonetics || []).map(p => p.audio).filter(Boolean)) {
    if (url.startsWith("//")) url = "https:" + url;
    if (!/^https:/.test(url)) continue; // http would be blocked as mixed content
    if (await audioAlive(url)) return url;
  }
  return null;
}

// ------------------------------------------------------------- llm enrich --
async function enrichWithClaude(stories) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic();

  const input = stories.map(s => ({
    id: s.id,
    coverage: s.sources.map(x => ({ outlet: x.outlet, lean: x.lean, headline: x.title, blurb: x.desc })),
  }));

  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["stories"],
    properties: {
      stories: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "headline", "summary", "divergent", "left_view", "right_view", "common_ground"],
          properties: {
            id: { type: "integer" },
            headline: { type: "string" },
            summary: { type: "string" },
            divergent: { type: "boolean" },
            left_view: { anyOf: [{ type: "string" }, { type: "null" }] },
            right_view: { anyOf: [{ type: "string" }, { type: "null" }] },
            common_ground: { anyOf: [{ type: "string" }, { type: "null" }] },
          },
        },
      },
    },
  };

  const prompt = `You are the neutral editor of a personal morning news brief. Below are today's top story clusters, each with coverage from outlets tagged by their general editorial lean (left / centre / right).

For each story, return:
- "headline": a short, strictly neutral headline (no loaded language from either side).
- "summary": 1-2 sentences stating the established facts all outlets agree on.
- "divergent": true ONLY if the left-leaning and right-leaning coverage frame the story in materially different ways (different villains, different implied causes, meaningfully different emphasis). Mere tone differences or one side simply not covering it yet is NOT divergence.
- If divergent is true: "left_view" and "right_view" (one sentence each, describing fairly how each side is framing it, e.g. "Left-leaning outlets emphasise ...") and "common_ground" (one sentence on what both sides accept as fact). If divergent is false, set all three to null.

Keep every id from the input. Story clusters:

${JSON.stringify(input, null, 1)}`;

  const response = await client.messages.create({
    model: "claude-opus-5",
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: prompt }],
  });

  if (response.stop_reason === "refusal") throw new Error("model refused");
  const text = response.content.find(b => b.type === "text")?.text;
  const parsed = JSON.parse(text);
  const byId = new Map(parsed.stories.map(s => [s.id, s]));
  for (const s of stories) {
    const e = byId.get(s.id);
    if (!e) continue;
    s.headline = e.headline;
    s.summary = e.summary;
    s.divergent = e.divergent;
    s.left_view = e.left_view;
    s.right_view = e.right_view;
    s.common_ground = e.common_ground;
  }
}

// -------------------------------------------------------------------- main --
const [markets, news, releases, wotd, commGames, movers, deals] = await Promise.all([buildMarkets(), buildNews(), buildReleases(), buildWotd(), buildCommGames(), buildMovers(), buildDeals()]);
markets.movers = movers;

// A source that fails for a few days (AniList returned 403 from 06 to 12/09)
// shouldn't blank its section: reuse the last good copy, but only for a
// limited time so a dead source can't freeze a section forever. `carried`
// records when each carry started.
let prev = {};
try { prev = JSON.parse(readFileSync(join(root, "data/data.json"), "utf8")); } catch { /* first build */ }
const carried = {};
function lastGood(key, cur, prevVal, maxDays) {
  if (Array.isArray(cur) && cur.length) return cur;
  if (!Array.isArray(prevVal) || !prevVal.length) return cur;
  const since = prev.carried?.[key] || new Date().toISOString();
  if (Date.now() - Date.parse(since) > maxDays * 86400000) {
    console.error(`${key}: source still failing after ${maxDays} days, section left empty`);
    return cur;
  }
  console.error(`${key}: source returned nothing, reusing last good copy (carried since ${since.slice(0, 10)})`);
  carried[key] = since;
  return prevVal;
}
for (const k of ["movies", "shows", "anime"]) {
  releases[k] = lastGood(`releases.${k}`, releases[k], prev.releases?.[k], 7);
}
const dealsOut = lastGood("deals", deals, prev.deals, 2);

const out = {
  generatedAt: new Date().toISOString(),
  markets,
  news,
  releases,
  wotd,
  commGames,
  deals: dealsOut,
  carried,
};
const verdict = globalThis.MorningBriefEdition.inspect(out);
if (verdict.state !== "current") throw new Error("Keeping the previous digest. " + verdict.reason);
writeFileSync(join(root, "data/data.json"), JSON.stringify(out, null, 1));
console.log(`data.json written: ${markets.items.length} quotes, ` +
  news.categories.map(c => `${c.key}:${c.stories.length}`).join(" ") +
  ` (news mode: ${news.mode})`);
if (news.sourcesFailed.length) console.warn(`::warning::News feeds unavailable (other feeds retained): ${news.sourcesFailed.join(", ")}`);

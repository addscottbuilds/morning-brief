const STOP = new Set(["about", "after", "again", "against", "amid", "another", "australia", "australian", "because", "been", "before", "being", "between", "calls", "could", "does", "down", "during", "every", "first", "from", "have", "here", "his", "into", "just", "life", "like", "live", "made", "make", "more", "most", "much", "need", "news", "over", "part", "says", "should", "some", "such", "take", "than", "that", "their", "them", "then", "there", "these", "they", "this", "those", "through", "under", "until", "warns", "week", "were", "what", "when", "where", "which", "while", "will", "with", "without", "would", "year", "years", "your",
  // tabloid glue words — common enough to bridge unrelated stories
  "accused", "aged", "arrested", "body", "boss", "charged", "claims", "court", "dead", "death", "dies", "family", "fears", "found", "inside", "missing", "moment", "police", "report", "reveals", "revealed", "shock", "slams", "star", "update", "watch", "woman",
  // generic domain words that look "rare" inside a small category
  "game", "games", "match", "million", "season", "soccer", "work", "world"]);

// An infrequent word isn't necessarily evidence of the same event. News
// titles often share calendar words, clickbait vocabulary or a broad topic.
for (const t of ["christmas", "holiday", "holidays", "festive", "viral", "trending", "trailer",
  "latest", "today", "tomorrow", "yesterday", "exclusive", "breaking", "ahead", "behind",
  "official", "officially", "major", "massive", "stunning", "huge", "biggest", "new", "get",
  "back", "say", "said", "show", "shows", "look", "looks", "time", "two", "three", "one",
  "media", "social", "question", "questions", "story", "stories", "video", "videos",
  "weekend", "morning", "night", "reporting", "called", "could", "aussie",
  "the", "and", "for", "are", "but", "not", "you", "its", "was", "has", "had", "she", "him", "her",
  "our", "out", "who", "how", "why", "can", "may", "too", "yet", "via", "off", "per", "put", "use",
  "meeting", "further", "first", "prime", "minister", "read", "continue", "reading", "subscribe", "newsletter", "article", "click", "website", "follow", "share"]) STOP.add(t);

const ALIASES = new Map(Object.entries({
  woolies: "woolworths", woolworths: "woolworths", coles: "coles", series: "series", shoots: "shoot", shooting: "shoot", shot: "shoot",
  returned: "return", returns: "return", rejoin: "return", rejoins: "return",
  offences: "offence", agents: "agent", models: "model", remains: "remains",
  years: "year", seven: "7", six: "6", five: "5", four: "4",
}));

function normalize(word) {
  if (ALIASES.has(word)) return ALIASES.get(word);
  if (word.length > 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && word.endsWith("s") && !/(ss|us|is|as)$/.test(word)) return word.slice(0, -1);
  return word;
}

function sequence(text) {
  return ((text || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['’]s\b/g, "").match(/[a-z0-9]+/g)?.flatMap(raw => {
      const word = normalize(raw);
      return raw.length >= 3 && !STOP.has(raw) && !STOP.has(word) ? [word] : [];
    }) || []);
}

function words(text) { return new Set(sequence(text)); }

function intersection(a, b) { return [...a].filter(t => b.has(t)); }
function ratio(n, d) { return d ? n / d : 0; }

function canonicalLink(link) {
  try {
    const url = new URL(link);
    if (!/^https?:$/.test(url.protocol)) return null;
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(utm_|ns_|fbclid$|gclid$|ito$)/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    return url.hostname.toLowerCase().replace(/^www\./, "") + url.pathname.replace(/\/$/, "") + url.search;
  } catch { return null; }
}

function articleKind(title) {
  // A list, review or guide is a different editorial angle from a news
  // report about the subject, even if a related-news blurb mentions the event.
  if (/\b(?:\d+\s+(?:best|worst|top|greatest|scariest|biggest|ways to)|ranked (?:from|worst|best)|location guide|gift guide|buying guide|how to|in (?:photos|pictures)|photos of the day|your horoscope)\b/i.test(title) ||
      /\b(?:review|reviews|roundup|round-up|opinion)\s*(?::|[–—-]|$)/i.test(title)) return "feature";
  return "report";
}

export function isEditorialItem(item) {
  // Leave subjective interests to the reader. Exclude clearly labelled
  // advertising and non-stories; do not penalise a relevant single-source item.
  const title = String(item?.title || "").trim();
  return Boolean(title && /^https?:\/\//i.test(item?.link || "") && Number.isFinite(item.ts)) &&
    !/^(?:today[’\']?s )?(?:daily )?(?:wordle|crossword|sudoku|connections|horoscope)\b.*\b(?:answer|solution|hint|puzzle|horoscope)s?\b/i.test(title) &&
    !/^(?:\[|\()?(?:sponsored(?: content)?|advertorial|paid (?:partner|partnership|promotion)|advertisement)(?:\s*[:\])]|\s+-|$)/i.test(title);
}

function fingerprint(item) {
  const heading = words(item.title);
  // Related-story links and newsletter boilerplate commonly appear at
  // the tail of RSS summaries; compare the lead portion only.
  const blurb = words((item.desc || "").split(/(?:continue reading|read more|sign up for)/i)[0].slice(0, 200));
  return { heading, blurb, kind: articleKind(item.title || ""), sequence: sequence(item.title), full: new Set([...heading, ...blurb]),
    exact: (item.title || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(),
    link: canonicalLink(item.link) };
}

function longestSharedRun(a, b) {
  let best = [];
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    let k = 0;
    while (i + k < a.length && j + k < b.length && a[i+k] === b[j+k]) k++;
    if (k > best.length) best = a.slice(i, i+k);
  }
  return best;
}

function match(a, b) {
  if (a.link && a.link === b.link) return true;
  if (a.exact === b.exact && a.heading.size >= 3) return true;
  if (a.kind !== b.kind) return false;
  const h = intersection(a.heading, b.heading);
  const aGround = intersection(a.heading, b.full);
  const bGround = intersection(b.heading, a.full);
  const grounded = new Set([...aGround, ...bGround]);
  const support = intersection(a.blurb, b.blurb);
  // Both headlines must be independently supported by the other article.
  // At least one headline word must agree. A common name or topic on its own
  // is not enough, even when its words happen to be rare in the feed.
  if (!h.length || aGround.length < 2 || bGround.length < 2 || grounded.size < 3) return false;
  const aShare = ratio(aGround.length, a.heading.size);
  const bShare = ratio(bGround.length, b.heading.size);
  if (Math.min(aShare, bShare) < 0.25 || (aShare + bShare) / 2 < 0.43) return false;
  // Require independent event evidence. Four genuinely shared headline
  // words are enough only at substantial overlap; otherwise insist on text
  // corroboration, including a term beyond the shared headline words.
  const beyondTitle = [...new Set([...grounded, ...support])].filter(t => !h.includes(t));
  // A long common phrase can be just a film, product or person's name.
  // If that phrase is almost all the headline overlap, look for a separate
  // event detail that is corroborated rather than matching on the name alone.
  const run = new Set(longestSharedRun(a.sequence, b.sequence));
  if (run.size >= 3 && h.filter(t => !run.has(t)).length <= 1 &&
      a.heading.size > run.size && b.heading.size > run.size) {
    const independent = [...new Set([...grounded, ...support])].filter(t => !run.has(t));
    const repeatedDetail = support.some(t => !run.has(t) && grounded.has(t));
    if ((!repeatedDetail && independent.length < 2) || ![...grounded].some(t => !run.has(t))) return false;
  }
  const strongHeadline = h.length >= 4 && ratio(h.length, Math.max(a.heading.size, b.heading.size)) >= 0.40;
  return strongHeadline || (beyondTitle.length >= 2 && (h.length >= 2 || grounded.size >= 5) &&
    (support.length >= 2 || (aGround.length >= 3 && bGround.length >= 3)));
}

export function sameStory(a, b) { return match(fingerprint(a), fingerprint(b)); }

export function clusterCategory(items) {
  const valid = items.filter(isEditorialItem);
  // Deterministic order despite concurrent feed fetches. Every member must
  // match every other member; no seed-linkage or majority chaining.
  const order = valid.map(item => ({ item, fp: fingerprint(item) }))
    .sort((a, b) => a.item.ts - b.item.ts || a.item.outlet.localeCompare(b.item.outlet) ||
      a.item.link.localeCompare(b.item.link));
  const groups = [];
  for (const entry of order) {
    const group = groups.find(g => g.every(other => match(entry.fp, other.fp)));
    if (group) group.push(entry);
    else groups.push([entry]);
  }

  const clusters = groups.map(group => {
    const g = group.map(entry => entry.item);
    return { g, breadth: new Set(g.map(x => x.outlet)).size, latest: Math.max(...g.map(x => x.ts)),
      feature: group.every(entry => entry.fp.kind === "feature") };
  }).sort((a, b) => Number(a.feature) - Number(b.feature) || b.breadth - a.breadth || b.latest - a.latest ||
    a.g[0].title.localeCompare(b.g[0].title));

  // Rank reports before secondary features, then corroborated coverage and
  // freshness. Never discard an editorial story just because a category is full.
  return clusters.map(c => {
    const byOutlet = new Map();
    for (const it of c.g.sort((a, b) => b.ts - a.ts)) {
      if (!byOutlet.has(it.outlet)) byOutlet.set(it.outlet, it);
    }
    const srcs = [...byOutlet.values()];
    const leans = new Set(srcs.map(s => s.lean));
    const centre = srcs.find(s => s.lean === "centre");
    const lead = centre || srcs.reduce((a, b) => (a.title.length <= b.title.length ? a : b));
    return {
      id: -1, headline: lead.title, summary: lead.desc, ts: c.latest,
      img: lead.img || (srcs.find(s => s.img) || {}).img || null,
      divergent: null, left_view: null, right_view: null, common_ground: null,
      hasBothSides: leans.has("left") && leans.has("right"),
      sources: srcs.map(s => ({ outlet: s.outlet, lean: s.lean, title: s.title, desc: s.desc, link: s.link })),
    };
  });
}

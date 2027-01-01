import "../js/story-tools.js";
import { breachReport, sameBreach } from "./news-incidents.mjs";
import { retailOfferHeadline, rankedFeature } from "./news-editorial.mjs";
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

// Multiple feeds from a single newsroom are not independent perspectives.
// Preserve the displayed outlet on the selected article, but count the actual
// publisher once across general and specialist feed sections.
export function publisherKey(outlet) {
  return String(outlet || "").replace(/^(Guardian)(?: Australia| AU Politics| Tech| AU Business| AU Sport| Film)$/, "$1")
    .replace(/^(The Age)(?: Federal Politics| Business)$/, "$1")
    .replace(/^(ABC|BBC)(?: News| World| Tech| Business| Sport)$/, "$1")
    .replace(/^(7News) Sport$/, "$1").replace(/^(Fox News) Politics$/, "$1")
    // Phys.org and Tech Xplore are Science X sister publications. Multiple
    // category feeds or a cross-post aren't additional independent publishers.
    .replace(/^(?:Phys\.org|Tech Xplore)(?: (?:Physics|Space|Energy|Materials|Robotics|Spotlight))?$/, "Science X")
    .replace(/^Interesting Engineering (?:Energy|Robotics)$/, "Interesting Engineering");
}

export function canonicalLink(link) {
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
  if (retailOfferHeadline(title)) return "offer";
  if (rankedFeature(title) || /\b(?:\d+\s+(?:best|worst|top|greatest|scariest|biggest|ways to)|ranked (?:from|worst|best)|location guide|gift guide|buying guide|how to|in (?:photos|pictures)|photos of the day|your horoscope)\b/i.test(title) ||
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

function eventSignature(title, desc) {
  const context = title + " " + desc;
  const auto=/\b(?:auto(?:s|motive)?|vehicles?|cars?|automobiles?)\b/i.test(title);
  const us=/\b(?:US|United States|Trump|Washington)\b/i.test(title);
  if (auto && us && /\b(?:Canadian|Canada)\b/i.test(title) && /\btariffs?\b/i.test(title) &&
      /\b(?:hikes?|raises?|increases?|lifts? to|raised|increased)\b/i.test(title) &&
      !/\b(?:plans?|proposes?|considering|threatens?)\b/i.test(title))
    return {kind:"auto-tariff",id:"us-ca-increase",rate:title.match(/(\d+(?:\.\d+)?)%/)?.[1]};
  if (auto && us && /\bChinese\b/i.test(title) && /\bban(?:s|ned|ning)?\b/i.test(title) &&
      !/\b(?:proposes?|considers?|lifts?|repeals?|delays?|challenges?|may|might|could|seeks?)\b/i.test(title))
    return {kind:"vehicle-law",id:"us-cn-ban"};
  if (/\b(?:hack\w*|theft|stolen|breach|attack\w*)\b/i.test(title)) {
    const actor = title.match(/\b(?:Google|Anthropic|Microsoft|OpenAI|Woolworths|Coles|CommSec|Electrolux)\b/i)?.[0]?.toLowerCase();
    if(actor)return {kind:"security-event",actor,outcome:/\b(?:prevented|blocked|thwarted|foils?|foiled|fended off)\b/i.test(title)?"prevented":
      /\b(?:back online|restoration|restored)\b/i.test(title)?"recovery":/\b(?:cost|sales|loss)\b/i.test(title)?"impact":
      /\b(?:stolen|leaked|theft)\b/i.test(title)?"theft":""};
  }
  // A lineup announcement and a different player's withdrawal are not one
  // event just because both refer to the same match and returning players.
  // Only use these narrowly evidenced event forms; no generic topic merging.
  const cricket = /\bboxing day test\b/i.test(title);
  if (cricket && /\b(?:ruled out|withdraws?|miss(?:es|ing)?)\b/i.test(title.split(/\bas\b/i)[0]))
    return { kind:"cricket-withdrawal", id:"", blockLineup:true };
  if (cricket && /\b(?:confirmed starters?|return|back as captain|changes for)\b/i.test(title))
    return { kind:"cricket-lineup", id:"" };
  // Today's first cyclone of the Queensland season is a concrete shared
  // event even where one outlet also describes interstate bushfire danger.
  if (/\bfirst cyclone of the season\b/i.test(title) &&
      /\bqueensland(?:ers)?\b/i.test(context))
    return { kind:"cyclone", id:"queensland:first-of-season" };
  // Distinct coverage of the same withdrawn, named privacy test. One
  // report may not mention the internal name but must describe the specific
  // fraud-prevention test and tracking; generic Anthropic patches don't match.
  if (/\banthropic\b/i.test(context) && /\b(?:pulls?|pulled|turns? off|turned off|removes?|removed|disables?|disabled|halts?|stops?|ends?|shuts? down)\b/i.test(title) &&
      (/\bumber finch\b/i.test(context) || (/\bhidden Claude Desktop device check\b/i.test(title) && /\bprivacy backlash\b/i.test(title)) || (/\bfraud[- ]prevention test\b/i.test(context) && /\b(?:track\w*|scann\w*|collect\w*|gather\w*|security settings)\b/i.test(context))))
    return { kind:"privacy-test-withdrawal", id:"anthropic:umber-finch" };
  // Distinguish a tested-materials facility improvement from actual tokamak
  // plasma-duration experiments; don't merge articles simply for "fusion".
  if (/\b(?:SWORD|Chixiao)\b/i.test(context) && /\b(?:particle flux|material testing|plasma[- ]facing materials?)\b/i.test(context) &&
      /\b(?:10\s*[×x]|tenfold|ten-fold|10[- ]fold|ten times)\s*/i.test(context))
    return {kind:"fusion-material-test",id:"sword:particle-flux:tenfold"};
  if (/\bHH[- ]?70\b/i.test(context) && /\b(?:sustain\w*|discharge|plasma operation|record)\b/i.test(context)) {
    const duration=title.match(/\b(\d{1,2}[,.]?\d{3}) seconds\b/i)||context.match(/\b(\d{1,2}[,.]?\d{3}) seconds\b/i);
    if(duration)return {kind:"fusion-duration",id:"hh70:"+duration[1].replace(/[,\.]/g,"")+"-seconds"};
    if (/\b(?:5 hours (?:and )?30 minutes|5[.,]5 hours)\b/i.test(context))
      return {kind:"fusion-duration",id:"hh70:19835-seconds"};
    if (/\b3 hours (?:and )?9 minutes\b/i.test(context))
      return {kind:"fusion-duration",id:"hh70:11339-seconds"};
  }
  // Same annual speech and same substantive point, independent of whether
  // the headline uses “King Charles” or the possessive “King's”.
  if (/\bking(?: charles|[’']s)\b/i.test(title) &&
      /\bchristmas (?:address|speech|message)\b/i.test(title) &&
      /\b(?:AI|artificial intelligence)\b/i.test(title))
    return { kind:"royal-address-ai", id:"king-charles:christmas-address:ai" };
  // Named product + jurisdiction + explicit sales restriction. This handles
  // press headline variants while keeping unrelated privacy stories separate.
  const jurisdictions = [
    ["netherlands", /\b(?:dutch|netherlands)\b/i], ["australia", /\baustralia(?:n)?\b/i],
    ["united kingdom", /\b(?:UK|United Kingdom|British)\b/i],
    ["united states", /\b(?:US|United States|American)\b/i], ["france", /\b(?:French|France)\b/i],
    ["germany", /\b(?:German|Germany)\b/i],
  ];
  const jurisdiction = jurisdictions.filter(([,pattern])=>pattern.test(title));
  const regions = jurisdiction.length ? jurisdiction : jurisdictions.filter(([,pattern])=>pattern.test(context));
  const vendor = title.match(/\b(?:Meta|Apple|Google|Microsoft|Nvidia|Samsung|DJI|Amazon|TikTok|Huawei)\b/gi);
  const product = title.match(/\b(?:smart glasses|AI chips|smartphones|drones|electric vehicles|smartwatches)\b/gi);
  if (regions.length === 1 && vendor?.length === 1 && product?.length === 1 &&
      !/\b(?:may|could|propos\w*|consider\w*|appeal\w*|threaten\w*|future)\b/i.test(title) &&
      /\b(?:ban(?:s|ned)?|stop selling|halt sales|blocked)\b/i.test(title))
    return { kind:"sales-restriction", id:[vendor[0].toLowerCase(),product[0].toLowerCase(),regions[0][0]].join(":") };
  // A named athlete withdrawing from the same precisely named competition.
  // The surname must be present in the headline; the lead may supply the
  // first name. Exclude the competition itself as a possible person's name.
  const competition = title.match(/\b(?:Australian Open|French Open|US Open|Wimbledon)\b/i) || context.match(/\b(?:Australian Open|French Open|US Open|Wimbledon)\b/i);
  if (competition && /\b(?:withdraws?|to miss|will not make|decides against|pulled out)\b/i.test(title)) {
    const names = [...context.matchAll(/(?=\b(([A-Z][a-z]+) ([A-Z][a-z]+))\b)/g)]
      .filter(m=> !/^(?:Australian Open|French Open|United States|Boxing Day|New Zealand|Grand Slam)$/i.test(m[1]))
      .filter(m=> title.split(/[^A-Za-z]+/).includes(m[3]));
    if (names.length && new Set(names.map(m=>m[1])).size === 1)
      return { kind:"athlete-withdrawal", id:names[0][1].toLowerCase()+":"+competition[0].toLowerCase() };
  }
  return null;
}

function fingerprint(item) {
  const heading = words(item.title);
  const breach = breachReport(item.title || "", item.ts);
  // Related-story links and newsletter boilerplate commonly appear at
  // the tail of RSS summaries; compare the lead portion only.
  const blurb = words((item.desc || "").split(/(?:continue reading|read more|sign up for)/i)[0].slice(0, 200));
  return { breach, event: eventSignature(item.title || "", (item.desc || "").split(/(?:continue reading|read more|sign up for)/i)[0].slice(0, 200)), heading, blurb, kind: articleKind(item.title || ""), sequence: sequence(item.title), full: new Set([...heading, ...blurb]),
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
  const incident = sameBreach(a.breach, b.breach);
  if (incident === false || (incident === true && a.kind === "report")) return incident;
  if (a.event && b.event) {
    if(a.event.kind==="security-event" && b.event.kind==="security-event" &&
      (a.event.actor!==b.event.actor || (a.event.outcome&&b.event.outcome&&a.event.outcome!==b.event.outcome)))return false;
    if(a.event.kind==="security-event" && b.event.kind==="security-event" &&
      a.event.actor===b.event.actor && a.event.outcome==="prevented" && b.event.outcome==="prevented" &&
      a.heading.has("google") && b.heading.has("google"))return true;
    if(a.event.rate && b.event.rate && a.event.rate!==b.event.rate)return false;
    if (a.event.kind === "fusion-duration" && b.event.kind === "fusion-duration" && a.event.id !== b.event.id) return false;
    if ((a.event.blockLineup && b.event.kind === "cricket-lineup") ||
        (b.event.blockLineup && a.event.kind === "cricket-lineup")) return false;
    if (a.event.id && a.event.kind === b.event.kind && a.event.id === b.event.id) return true;
  }
  const h = intersection(a.heading, b.heading);
  // Shopping-campaign boilerplate is not product identity. Two affiliate
  // offers need independently shared product-title terms, not just a sale.
  if (a.kind === "offer") {
    const promoWords = /^(?:amazon|boxing|day|sale|price|deal|cent|percent|discount|best|selling|save|plummet|plummets|slash|slashes|offer|lowest|great|top|rated|currently|exceptional|only|retailer|off)$/;
    if (h.filter(w=>!promoWords.test(w)).length < 3) return false;
  }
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

export function clusterCategory(items, { includeRouting = false } = {}) {
  const valid = items.filter(isEditorialItem);
  // Deterministic order despite concurrent feed fetches. Every member must
  // match every other member; no seed-linkage or majority chaining.
  // Establish explicit single-victim disclosures before a less specific
  // bulletin can split mutually compatible sources into rival clusters.
  const order = valid.map(item => {
    const fp = fingerprint(item);
    const disclosure = fp.kind === "report" && fp.breach?.phase === "exposure" && fp.breach.victims.length === 1;
    return { item, fp, disclosure };
  }).sort((a, b) => Number(b.disclosure) - Number(a.disclosure) ||
      a.item.ts - b.item.ts || a.item.outlet.localeCompare(b.item.outlet) ||
      a.item.link.localeCompare(b.item.link));
  const groups = [];
  for (const entry of order) {
    const group = groups.find(g => g.every(other => match(entry.fp, other.fp)));
    if (group) group.push(entry);
    else groups.push([entry]);
  }

  const clusters = groups.map(group => {
    const g = group.map(entry => entry.item);
    return { g, breadth: new Set(g.map(x => publisherKey(x.outlet))).size, latest: Math.max(...g.map(x => x.ts)),
      feature: group.every(entry => entry.fp.kind === "feature") };
  }).sort((a, b) => Number(a.feature) - Number(b.feature) || b.breadth - a.breadth || b.latest - a.latest ||
    a.g[0].title.localeCompare(b.g[0].title));

  // Rank reports before secondary features, then corroborated coverage and
  // freshness. Never discard an editorial story just because a category is full.
  return clusters.map(c => {
    const byOutlet = new Map();
    for (const it of c.g.sort((a, b) => b.ts - a.ts)) {
      const publisher = publisherKey(it.outlet);
      if (!byOutlet.has(publisher)) byOutlet.set(publisher, it);
    }
    const srcs = [...byOutlet.values()];
    const leans = new Set(srcs.map(s => s.lean));
    // Prefer current reporting when an older source is a day behind.
    // Keep a small preference for local outlets among comparable reports.
    const leadScore = s => (s.lean==="centre"?2:0) +
      (/^(?:ABC|SBS|The Age|AFR)/.test(s.outlet)?1:0) +
      (/\b(?:AUD|A\$|Australian|Australia)\b/i.test(s.title)?1:0) -
      Math.min(5, Math.floor((c.latest - s.ts) / (6 * 3600000))) -
      (MBStory.kind(s)==="Commentary"?10:MBStory.kind(s)==="Analysis"?2:0) -
      (/\b(?:bombshell|shocking|stuns?|blasts?)\b/i.test(s.title)?2:0);
    const lead = [...srcs].sort((a,b)=>leadScore(b)-leadScore(a)||b.ts-a.ts)[0];
    // Routing belongs to the whole event, including duplicate publisher
    // entries that may have arrived from different sections. The display
    // still shows one article per independent outlet.
    const routing = includeRouting ? {
      categoryKeys: [...new Set(c.g.flatMap(x => x.categories || []))],
      nativeCategories: [...new Set(c.g.map(x => x.nativeCategory).filter(Boolean))],
      eventArticles: c.g.map(({ title, desc, link, ts }) => ({ title, desc, link, ts })),
    } : {};
    return {
      ...routing,
      id: -1, headline: lead.title, summary: lead.desc, ts: c.latest, leadTs:lead.ts, leadUrl:lead.link, kind:MBStory.kind(lead),
      img: lead.img || (srcs.find(s => s.img) || {}).img || null,
      divergent: null, left_view: null, right_view: null, common_ground: null,
      hasBothSides: leans.has("left") && leans.has("right"),
      sources: srcs.map(s => ({ outlet: s.outlet, lean: s.lean, title: s.title, desc: s.desc, link: s.link, ts:s.ts, kind:MBStory.kind(s) })),
    };
  });
}

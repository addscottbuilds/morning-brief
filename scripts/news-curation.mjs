import { publisherKey } from "./news-clustering.mjs";
// Curate the *daily brief*, not the feeds. Score independent story clusters
// after the precise matcher has run, and leave their actual source links alone.
const HOUR = 3600000;
export const NEWS_LOOKBACK_HOURS = 48;
const POLICY = {
  top: { target: 12, busyDay: 16, minimum: 4.5 },
  politics: { target: 7, busyDay: 9, minimum: 4 },
  tech: { target: 8, busyDay: 10, minimum: 4 },
  business: { target: 7, busyDay: 9, minimum: 4 },
  sports: { target: 7, busyDay: 9, minimum: 4 },
  entertainment: { target: 6, busyDay: 8, minimum: 4 },
};
const australia = /\b(?:australia(?:n|ns)?|aussies?|victoria(?:n)?|melbourne|sydney|nsw|queensland|brisbane|perth|adelaide|tasmania|canberra|hobart|federal mp|asx|rba|albanese|chalmers|coles|woolworths)\b/i;
const major = /\b(?:parliament|lower house|upper house|election|ceasefire|war|military action|border crossing|defence|peace deal|sanction|trade war|tariff|budget|tax|legislation|bill passes|law passes|court ruling|supreme court|appeal court|inflation|interest rate|central bank|gdp|economy|recession|outbreak|virus|epidemic|vaccine|earthquake|cyclone|flood|bushfire|evacuat\w*|blackout|cyber[- ]?attack|data breach|security breach|public transport|housing|climate|energy crisis|researchers?|scientists?|space mission|nasa|rocket launch|spacecraft|exoplanets?|research breakthrough|court (?:bans?|orders?|blocks?)|record high|record low|crash|recall|collapse|bankrupt\w*|acquisition|merger)\b/i;
const big = /\b(?:million|billion|trillion|historic|record[- ]breaking|first[- ]ever|world first|nationwide|national|largest|unprecedented|global|major|world cup|grand slam|championship)\b/i;
const sport = /\b(?:afl|bbl|big bash|cricket|boxing day test|test match|ashes|matildas|australian open|tennis|rugby|formula 1|f1|sydney[- ](?:to[- ])?hobart|sailing|boxing|cycling|golf|athletics|motorsport|darts|basketball|football|soccer|premier league|nfl|nba|olympic\w*|swans|chelsea|world cup|grand slam|championship)\b/i;
const sportsEvent = /\b(?:beat|beats|win|wins|won|victory|defeat\w*|record|final|champion\w*|qualif\w*|banned|ban|suspension|signs|re-signs|deal|transfer|return|injury|retire\w*|score[sd]?|knock(?:ed)? out|knockout|withdraw\w*|ruled out|surgery|confirmed starters?|squad|line[- ]?up|final xi|starting xi|test match|boxing day test|preview|fixture|appointed|outpoints|set to play|out of tour)\b/i;
const tech = /\b(?:ai|artificial intelligence|anthropic|openai|chatgpt|google|microsoft|apple|nvidia|jensen huang|amd|intel|spacex|meta (?:ai|smart glasses|quest)|smart glasses|smart thermostats?|gadgets?|datacent(?:er|re)s?|data cent(?:er|re)s?|exoplanets?|spacecraft|spaceflight|fcc|dji|electric cars?|evs|automotive technolog\w*|operating systems?|firmware|processors?|technology|technologies|digital fabrication|chip\w*|semiconductor\w*|robot\w*|engineering|satellit\w*|space\w*|science|research\w*|battery|electric vehicle|security|cyber\w*|privacy|software|linux|windows|smartphone\w*|comput\w*|quantum|energy|renewabl\w*|launch\w*)\b/i;
const business = /\b(?:asx|shares|stocks|markets?|wall st(?:reet)?|s&p|inflation|econom\w*|bank\w*|trade|tariff|rates?|investment|jobs|wages|sales|profits?|earnings|consumer|superannuation|retirement|property|housing|mortgage|renters?|retail|dollar|currenc\w*|oil|gas|energy|price[sd]?|budget|merger|acquisition|company|companies|business|industry|cyber\w*)\b/i;
const politics = /\b(?:government|minister|parliament|election|president|congress|senate|senator|policy|legislation|law|bill|budget|tax|council|party|court|judg\w*|vote\w*|diplomac\w*|trump|albanese|chalmers|wilson|defence|security|trade|tariff|immigration)\b/i;
const entertainment = /\b(?:film|movie|cinema|director|actor|actress|netflix|television|tv|anime|studio|disney|warner bros|series|streaming|oscar|award\w*|box office|release|premiere|season|cast|production)\b/i;
const entertainmentEvent = /\b(?:release date|release[sd]?|premiere\w*|renew\w*|cancel\w*|cast\w*|leav\w*|died|dies|death|acquisition|merger|budget|award\w*|oscar\w*|box office|sets?\s+\w+\s+date|announce\w*)\b/i;
const personalInterest = /\b(?:bbl|big bash|afl|cricket|swans|matildas|formula 1|f1|engineering|robotics?|semiconductor\w*|quantum|space mission|nasa|mechatron\w*|japan|anime|australian open|boxing day test|ashes|exoplanets?|spacecraft|nvidia|electric vehicles?)\b/i;
const lowSignal = /\b(?:goes viral|went viral|going viral|good looks|love life|secret life|relationship rumou?r|reveals? (?:her|his) (?:outfit|beauty|skin|hair)|wardrobe|alarm clock|sneakers?|red carpet look|body transformation|weight loss journey|gift guide|shopping guide|horoscope|loyalty offer|festivus report|unsettling discovery|generous christmas(?:time)? gift|swanky lifestyle|record vote-getter|cocktail|negroni|promo video previews|wordle|crossword|sudoku|quizz?es|clickbait|sponsored|advertorial)\b/i;
const filler = /\b(?:\d+\s+(?:best|worst|top|greatest|scariest|ways to|thoughtful digital gifts)|ranked (?:from|worst|best)|what to wear|how to (?:shop|dress|cook|make|watch and follow)|recipes?|photos of the day|in pictures|your guide to|everything you need to know|deal of the day|\$\d+ off|sale ends|subscription offer|buy one get one|percent off|% off|digital gifts|gift[s]? you can still|(?:best|biggest|top) (?:tech|gadgets|stories|sports photos|games|films) of (?:the year|20\d\d)|predictions (?:for|v)|christmas panto)\b/i;
const speculative = /\b(?:terrifying|mystery surrounds|secret new life|you won[’\']t believe|goes viral|shocking truth|jaw[- ]dropping reason)\b/i;
const sensational = /\b(?:shocking|shock|stunning|jaw[- ]dropping|bombshell|blasts|slams|scorched earth|shameless|furious|brutal|heartbroken|bizarre|outrage)\b/i;

// Category signals may occur in the article's opening description, not just
// its headline. Ignore appended related links and newsletter boilerplate.
function leadText(text) {
  return String(text || "").split(/(?:continue reading|read more|related (?:stories|articles)|sign up for|subscribe to)/i)[0].slice(0, 220);
}
const crossTopic = {
  // Use a narrower vocabulary for cross-feed routing than for scoring a
  // specialist feed. A mention of “security”, “research”, “company” or
  // “government” alone cannot reroute an article.
  tech: /\b(?:artificial intelligence|AI (?:model|agent|chip|system|research|tool|software|assistant|company|developers?)\w*|openai|chatgpt|anthropic|nvidia|semiconductor\w*|smart glasses|robot\w*|spacecraft|spaceflight|exoplanets?|satellite\w*|quantum comput\w*|cyber[- ]?(?:attack|security)|data breach|scientific (?:research|discovery)|electric vehicles?)\b/i,
  sports: /\b(?:afl|bbl|big bash|cricket|boxing day test|ashes|matildas|australian open|tennis|rugby|formula 1|sydney[- ](?:to[- ])?hobart|premier league|world cup|nba|olympic\w*)\b/i,
  politics: /\b(?:parliament|federal election|state election|legislation|prime minister|presidential election|government policy|senate|congress|cabinet|political party)\b/i,
  business: /\b(?:asx|stock market|interest rate\w*|central bank|inflation|housing market|housing crisis|mortgage\w*|earnings|company profits|bankruptcy|acquisition|merger|trade tariff\w*)\b/i,
  entertainment: /\b(?:box office|film premiere|movie premiere|netflix|anime|television series|oscar\w*|film director|movie cast|streaming series)\b/i,
};
export function routeArticle(item, nativeCategory) {
  // Retain the publisher's section as a candidate and send clearly topical
  // general-news stories to the matching tab. Ranking still decides inclusion.
  const categories = new Set([nativeCategory]);
  const title=String(item.title || ""), lead=leadText(item.desc);
  for (const [key, pattern] of Object.entries(crossTopic)) {
    if (pattern.test(title) || (pattern.test(lead) &&
        ({tech, sports:sport, politics, business, entertainment}[key]).test(title)))
      categories.add(key);
  }
  return [...categories];
}

function scoreStory(story, category, now) {
  const age = Math.max(0,(now - Number(story.ts))/HOUR);
  if (!Number.isFinite(age) || age > NEWS_LOOKBACK_HOURS) return null;
  const sources = Array.isArray(story.sources) ? story.sources : [];
  const breadth = new Set(sources.map(source => publisherKey(source.outlet)).filter(Boolean)).size || 1;
  const title = String(story.headline || "");
  // Lead summaries provide context; they do not change the source grouping.
  const headlines = [title, ...sources.map(s => String(s.title || ""))].join(" | ");
  const context = [headlines, leadText(story.summary), ...sources.map(s=>leadText(s.desc))].join(" | ");
  const local = australia.test(context);
  const notableObituary = /\b(?:death|died|dies|dead)\b/i.test(headlines) && /\b(?:actor|director|film|hollywood|author|writer|scientist|artist|singer|composer|prime minister)\b/i.test(headlines);
  const significant = major.test(headlines) || notableObituary || /\b(?:court (?:bans?|orders?|blocks?)|banned (?:in|from)|bans? (?:sale|sales)|data breach|security breach|research breakthrough|researchers discover|new study|spacecraft|exoplanets?)\b/i.test(context);
  const scale = big.test(headlines);
  const sportRelevant = sport.test(context) && sportsEvent.test(context);
  const isTech = tech.test(context);
  const isBusiness = business.test(context);
  const isPolitics = politics.test(context);
  const entertainmentRelevant = entertainment.test(context) && entertainmentEvent.test(context);
  const specialInterest = personalInterest.test(context);
  const soft = lowSignal.test(title);
  const evergreen = filler.test(title);
  const recent = age <= 8 ? 3 : age <= 16 ? 2.4 : age <= 24 ? 1.6 : age <= 36 ? 1.1 : 0.6;
  let relevance = {top: significant || local || scale, politics: isPolitics,
    tech: isTech, business: isBusiness, sports: sportRelevant, entertainment: entertainmentRelevant}[category];
  // Eligibility depends on substance and topical relevance, not outlet count.
  // Additional independent sources are a modest ranking bonus only.
  if (!relevance) return null;
  if (evergreen || (soft && !significant) || (speculative.test(title) && !significant)) return null;
  // Older material is useful on quiet days, but require a substantial story
  // or a clearly topical event; the selection phase only uses it as fallback.
  if (age > 36 && !(significant || scale || sportRelevant || entertainmentRelevant || specialInterest)) return null;
  let score = recent + 3;
  if (category === "sports" && sportRelevant) score += 0.8;
  if (significant) score += category === "top" || category === "politics" || category === "business" ? 2.8 : 1.2;
  if (local) score += category === "top" || category === "politics" || category === "business" || category === "sports" ? 1.8 : 0.6;
  if (scale) score += 0.7;
  if (specialInterest) score += category === "top" ? 0.6 : 1.0;
  if (sensational.test(title)) score -= 1.3;
  // A niche transfer or show announcement belongs in its own topic rather
  // than displacing major public-affairs headlines from Top.
  if (category === "top" && !significant && (sportRelevant || entertainmentRelevant)) score -= 1.5;
  if (category === "politics" && local) score += 1;
  if (category === "top" && !significant && /\b(?:human remains|murder|fatal crash)\b/i.test(title)) score -= 1.5;
  const theme = /\b(?:cyber[- ]?attack|data breach|security breach|hack\w*)\b/i.test(headlines) ? "cyber" :
    /\b(?:outbreak|virus|epidemic|vaccine)\b/i.test(headlines) ? "health" :
    /\b(?:inflation|interest rates?|economy|asx|stocks|trade war|tariff|dollar|gdp)\b/i.test(headlines) ? "economy" :
    /\b(?:war|ceasefire|military action|border crossing|sanctions)\b/i.test(headlines) ? "international" :
    sportRelevant ? "sport" : entertainmentRelevant || notableObituary ? "entertainment" :
    /\b(?:parliament|election|government|minister|policy|law|budget|legislation|court)\b/i.test(headlines) ? "politics" : "";
  // Selection can skip repeat angles without claiming they are the same
  // event or merging their sources. Use narrow, concrete fingerprints.
  let repeatKey = "";
  if (theme === "cyber" && /\b(?:government|agency|agencies|department)\b/i.test(headlines) &&
      /\b(?:offline|shut down)\b/i.test(headlines)) repeatKey = "government-offline-cyber";
  if (category === "business" && /\basx\b/i.test(title) &&
      /\b(?:opens?|closes?|to rise|to fall|higher|lower)\b/i.test(title)) repeatKey = "asx-market-session";
  // A lineup prediction and its confirmation should not consume two cards.
  // Do not suppress reports focused on a different injured/withdrawn player.
  if (category === "sports" && /\bboxing day(?: test| return)\b/i.test(headlines) &&
      /\bcummins\b/i.test(headlines) && /\bhazlewood\b/i.test(headlines) &&
      /\b(?:return|starters|changes|back|firm)\b/i.test(title) &&
      !/\b(?:ruled out|withdraws?|miss(?:es|ing)?)\b/i.test(title))
    repeatKey = "boxing-day-cummins-hazlewood-lineup";
  const names = notableObituary ? Array.from(title.matchAll(/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g), m => m[0].toLowerCase()) : [];
  return { story, quality: score, score: score + Math.min(2, breadth - 1) * 0.9, breadth, theme, repeatKey, names, critical: significant && scale && score >= 8 && age <= 36, age };
}

export function curateCategory(stories, category, now = Date.now()) {
  const policy = POLICY[category] || POLICY.top;
  const ranked = stories.map(s => scoreStory(s, category, now)).filter(Boolean)
    .filter(row => row.quality >= policy.minimum)
    .sort((a,b) => b.score - a.score || b.story.ts - a.story.ts || a.story.headline.localeCompare(b.story.headline));
  // Use a reading budget, not a requirement to fill it. On a busy news day,
  // allow additional major stories up to a larger safety ceiling.
  const selected = [];
  const remaining = ranked.filter(row => row.age <= 36);
  const older = ranked.filter(row => row.age > 36);
  const themeCounts = new Map();
  const alreadyCovered = row => selected.some(previous =>
    (row.repeatKey && row.repeatKey === previous.repeatKey) ||
    row.names.some(name => previous.names.includes(name)));
  while (remaining.length && selected.length < policy.target) {
    // Diversify the Top tab so a news cycle dominated by a single theme
    // doesn't hide different important developments. No sources are merged.
    if (category === "top") remaining.sort((a, b) => (b.score - (themeCounts.get(b.theme) || 0) * 1.35) -
      (a.score - (themeCounts.get(a.theme) || 0) * 1.35));
    const row = remaining.shift();
    if (alreadyCovered(row)) continue;
    selected.push(row);
    if (row.theme) themeCounts.set(row.theme, (themeCounts.get(row.theme) || 0) + 1);
  }
  // Only after exhausting worthwhile recent stories, make room for important
  // material from the preceding day. Never pad with low-signal material.
  for (const row of older) {
    if (selected.length >= policy.target) break;
    if (!alreadyCovered(row)) selected.push(row);
  }
  for (const row of remaining) {
    if (selected.length >= policy.busyDay) break;
    if (row.critical && !alreadyCovered(row)) selected.push(row);
  }
  return selected.map(row => row.story);
}

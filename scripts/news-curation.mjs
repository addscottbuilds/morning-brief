import { publisherKey, sameStory, canonicalLink } from "./news-clustering.mjs";
// Curate the *daily brief*, not the feeds. Score independent story clusters
// after the precise matcher has run, and leave their actual source links alone.
const HOUR = 3600000;
export const NEWS_LOOKBACK_HOURS = 48;
// A quieter positive-news desk can draw on recent meaningful developments
// from the past week, but only after exhausting the usual current pool.
export const GOOD_NEWS_LOOKBACK_HOURS = 7 * 24;
const POLICY = {
  top: { target: 12, busyDay: 16, minimum: 4.5 },
  politics: { target: 7, busyDay: 9, minimum: 4 },
  tech: { target: 8, busyDay: 10, minimum: 4 },
  business: { target: 7, busyDay: 9, minimum: 4 },
  good: { target: 7, busyDay: 9, minimum: 4 },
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
const filler = /\b(?:\d+\s+(?:best|worst|top|greatest|scariest|ways to|thoughtful digital gifts)|ranked (?:from|worst|best)|what to wear|how to (?:shop|dress|cook|make|watch and follow)|recipes?|photos of the (?:day|weekend|week|year)|in pictures|your guide to|everything you need to know|deal of the day|\$\d+ off|sale ends|subscription offer|buy one get one|percent off|% off|podcasts to get you|digital gifts|gift[s]? you can still|(?:best|biggest|top) (?:tech|gadgets|stories|sports photos|games|films) of (?:the year|20\d\d)|predictions (?:for|v)|christmas panto)\b/i;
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
  politics: /\b(?:parliament|federal election|state election|legislation|prime minister|presidential election|government policy|senate|congress|cabinet|political party)\b/i,
  business: /\b(?:asx|stock market|interest rate\w*|central bank|inflation|housing market|housing crisis|mortgage\w*|earnings|company profits|bankruptcy|acquisition|merger|trade tariff\w*)\b/i,
  entertainment: /\b(?:box office|film premiere|movie premiere|netflix|anime|television series|oscar\w*|film director|movie cast|streaming series)\b/i,
};
// Require a concrete positive development or remarkable achievement, not
// simply upbeat language. This is an uplifting desk, not the general news
// desk: even a successful rescue can be distressing when its subject is a
// frightening incident. Do not infer a cure from preliminary research or a
// future promise from a celebratory headline.
const positiveAction = /\b(?:sav(?:e[sd]?|ing) (?:wildlife|species|forests?|habitats?)|(?:famil(?:y|ies)|friends|siblings?|twins?|parents?|children|brothers?|sisters?|couple) [^|.!?]{0,45}reunit(?:e[sd]?|ion)|reunit(?:e[sd]?|ion) [^|.!?]{0,45}(?:famil(?:y|ies)|friends|siblings?|twins?|parents?|children|brothers?|sisters?)|(?:shelter|rescue) (?:dogs?|cats?|pets?) (?:finds?|found|gets?|got) (?:a |their )?(?:forever |new )?homes?|adopt(?:ed|ion) [^|.!?]{0,30}(?:shelter|rescue) (?:dogs?|cats?|pets?)|donat(?:e[sd]?|ion[s]?)|raised [£$€]|raises? [£$€]|food bank|toy drive|restor(?:ed|es|ation) (?:of )?(?:an? |the )?(?:native |historic |degraded )?(?:forests?|wetlands?|habitats?|rivers?|reefs?|ecosystems?|landmarks?|mosaics?|historic sites?|historic buildings?)|reintroduc\w*|reestablish\w*|re-establish\w*|return of (?:endangered|eurasian|native|wild)|reviv(?:ed|es|al of) (?:a |an |the )?(?:endangered|native|forest|river|habitat|species)|eradicat(?:ed|es) (?:malaria|polio|disease|smallpox)|(?:becomes?|became|first|\d+(?:st|nd|rd|th) nation|certified) [^|.!?]{0,45}eradicate (?:malaria|polio|disease|smallpox)|malaria[- ]free|disease[- ]free|eliminat(?:ed|es) (?:malaria|polio|disease|smallpox|pollution|emissions)|tuition[- ]free|free (?:school meals|education|healthcare)|access to (?:clean water|education|treatment)|clean water|captures? and stores?|collects? [\d.,]+\s*(?:bil\w*|million|gallons|tonnes|tons)|wildlife (?:returns?|thrives?|recover\w*)|(?:endangered|threatened) species (?:returns?|recover\w*|rebounds?)|poverty (?:falls?|drops?|declines?)|literacy (?:rises?|increas\w*)|(?:cancer|malaria|hiv|disease|child mortality|emissions|pollution|poverty) (?:rates? )?(?:fell|falls?|drops?|declin\w*|reduc\w*)|record[- ]breaking (?:clean energy|renewable energy|conservation)|first (?:successful|ever successful)|(?:researchers?|scientists?|engineers?|archaeologists?|astronomers?) (?:have )?(?:discover\w*|uncover\w*|developed|achiev\w*|demonstrat\w*)|(?:discover\w*|uncover\w*|unearthed) (?:an? |the )?(?:ancient|lost|new species|new planet|exoplanet|fossil|mosaic)|breakthrough (?:in|treatment|therapy)|(?:treatment|therapy|vaccine) (?:approved|successful|works|reduces?)|(?:largest|first|world's first) (?:solar|wind|renewable|clean energy)|(?:wind farm|solar farm) (?:opens?|starts?|begins?|powers?)|powers? [\d.,]+\s*(?:homes|million)|(?:(?:breaks?|smashes?|sets?|beats?|achieves?) [^|]{0,40}(?:world|olympic|paralympic) record|(?:becomes?|crowned|now (?:he|she)[’']s a) (?:the |a )?(?:world|olympic|paralympic) champion)|(?:in NICU|in the NICU|in hospital)[^|]{0,40}(?:home|together))\b/i;
const negativeGood = /\b(?:fails? to|failed to|unable to|did not|does not|no evidence|false claim|scam|hoax|fake|alleged(?:ly)?|warning|warns?|faces? (?:a |an )?(?:crisis|ban|collapse|bankruptcy|criminal charges)|(?:rescue|recovery|reintroduction) (?:efforts?|attempts?) (?:fail|underway|continues?)|(?:critics|experts) warn|threatens? to|could (?:be|help|save|cure)|might (?:be|help|save|cure)|plans? to|aims? to|hopes? to|promises? to|seeks? to|calls? for|good news in history|more good news from this week|weekly roundup|annual report|horoscope|year in review|best news of)\b/i;
const ordinarySports = /\b(?:match|fixture|lineup|transfer|injury|preview|scores?|results?|team wins|coach|league table|standings)\b/i;
// Evaluate the full available editorial excerpt (up to 400 chars from RSS),
// not appended publisher footer/related links. Otherwise a positive title
// can mask a later sentence describing an entirely distressing outcome.
function goodLead(text) {
  return String(text || "").split(/(?:continue reading|read more|related (?:stories|articles)|sign up for|subscribe to|\bthe post\b)/i)[0].slice(0, 400);
}
// Serious harm or trauma is a veto, not a score penalty. This also catches
// rescues from an accident/attack and a celebratory angle on a tragic event.
// The nouns of constructive subjects (malaria, cancer, conservation, storms)
// are not themselves disqualifiers; actual harm, danger or conflict is.
const distressingGood = /\b(?:kill(?:s|ed|ing|er|ers)?|murder\w*|homicide|manslaughter|dead|death[s]?|died|dies|fatal(?:ly|ities)?|deadly|shot (?:dead|and killed|at)|gunfire|mass shooting|school shooting|shooting attack|stab(?:bed|bing)|kidnap\w*|abduct\w*|missing (?:children|child|person|people)|disappear(?:ed|ance) in|hostage\w*|rape[sd]?|rapists?|sexual assault|domestic violence|abuse[sd]?|tortur\w*|terroris\w*|attack(?:s|ed|ing)?|violence|violent|crash(?:es|ed|ing)?|collision|sinking (?:ship|boat|ferry|vessel)|(?:ship|boat|ferry|vessel) (?:sank|sinks?|went down|capsiz\w*)|capsiz\w*|drown\w*|trapped|swarmed by|impending (?:danger|attack)|evacuat\w*|injur(?:y|ies|ed)|(?:natural|humanitarian) disaster|devastat\w*|horror|horrific|traged(?:y|ies)|tragic|victims?|human remains|body recovered|recovered (?:a |the )?body|(?:war|warfare|military (?:attack|strike|action)|air ?strike\w*|missile strike|bombing|strikes? on|armed conflict|protests?|riots?|political unrest)|(?:arrest(?:s|ed)?|criminal charges|theft|robbery|fraud|bankruptcy|scam|hoax|false claim|layoffs?|job cuts?|corruption|sexual misconduct|exploitation|harassment|bully(?:ing|ied)|discrimination|forced labour|forced labor))\b/i;
const adverseOutcome = /\b(?:alarming|no effective (?:treatment|cure)|(?:increas\w*|elevated|higher|greater) (?:risk|rates? of) (?:cancer|disease|malaria|illness|infection)|worsen\w*|(?:new|greater|heightened) threat|spread(?:ing)? of (?:a |the )?(?:disease|infection)|(?:disease|infection) spreads?|treatment fail\w*|(?:financial|humanitarian) crisis|sharp increase in (?:illness|poverty|pollution|emissions|unemployment))\b/i;
const nonUpliftingGood = /\b(?:power bills?|energy bills?|services? (?:being|to be) restored|outage|mobile user issue|price hikes?|postcode lottery|why we|why i|how i|opinion|manifesto|alarming|dangerous|disaster risk|cancer risk|health risk|disease risk|shopping|product review|lottery numbers|celebrity gossip|giveaway|discount)\b/i;
const celebrityOrCast = /\b(?:boyfriend|girlfriend|look loved[- ]up|red carpet|celebrity|paparazzi|co[- ]stars?|actors? reunite|actress(?:es)? reunite|reunite for (?:a |the )?(?:film|movie|series)|film (?:production|shooting)|now shooting|box office)\b/i;
function blockedGood(title, desc) {
  const headline = String(title || ""), lead = goodLead(desc);
  return negativeGood.test(headline) || filler.test(headline) ||
    distressingGood.test(headline) || distressingGood.test(lead) ||
    adverseOutcome.test(headline) || adverseOutcome.test(lead) ||
    nonUpliftingGood.test(headline) || celebrityOrCast.test(headline);
}
function positiveOutcome(title, desc) {
  const headline = String(title || ""), lead = goodLead(desc);
  if (blockedGood(headline, lead)) return false;
  // A metaphorical rescue in a cricket recap is not a human achievement.
  if ((sport.test(headline.replace(/olympic[- ]sized/gi, "")) || /\b(?:with (?:the )?bat|second test|first test|third test|fourth test|fifth test|test innings|wickets?)\b/i.test(headline)) && !/\b(?:world record|olympic record|paralympic record|(?:becomes?|crowned) (?:the |a )?(?:world|olympic|paralympic) champion|donat(?:e[sd]?|ion[s]?))\b/i.test(headline)) return false;
  // Prefer an explicit positive development. The lead can establish one if
  // the title describes the constructive subject rather than a problem.
  if (positiveAction.test(headline)) return true;
  if (/\b(?:crisis|risk|threat|cuts?|decline|loses?|banned|ban|outbreak|stolen|leaked|fails?|fears?)\b/i.test(headline) || ordinarySports.test(headline)) return false;
  return !negativeGood.test(lead) && positiveAction.test(lead) &&
    /\b(?:researchers?|scientists?|engineers?|volunteers?|community|students?|families|conservation|wildlife|hospital|treatment|restoration|clean energy|renewable|discovery|milestone|achievement)\b/i.test(headline);
}

function upliftingCluster(story, sources) {
  const articles = [{title: story.headline, desc: story.summary}, ...sources, ...(story.eventArticles || [])];
  // Reject the whole card if ANY matching report contains distressing content;
  // no positive publisher or hidden same-outlet member can launder bad news.
  return !articles.some(article => blockedGood(article.title, article.desc)) &&
    articles.some(article => positiveOutcome(article.title, article.desc));
}

export function routeArticle(item, nativeCategory) {
  // Retain ordinary native sections and route clearly topical stories. Good
  // News is opt-in on editorial evidence even for its dedicated feeds.
  const categories = new Set(["sports", "good"].includes(nativeCategory) ? [] : [nativeCategory]);
  const title=String(item.title || ""), lead=leadText(item.desc);
  for (const [key, pattern] of Object.entries(crossTopic)) {
    if (pattern.test(title) || (pattern.test(lead) &&
        ({tech, politics, business, entertainment}[key]).test(title)))
      categories.add(key);
  }
  if (positiveOutcome(title, item.desc)) categories.add("good");
  return [...categories];
}

function scoreStory(story, category, now) {
  const age = Math.max(0,(now - Number(story.ts))/HOUR);
  if (!Number.isFinite(age) || age > (category === "good" ? GOOD_NEWS_LOOKBACK_HOURS : NEWS_LOOKBACK_HOURS)) return null;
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
  const goodRelevant = category === "good" && upliftingCluster(story, sources);
  let relevance = {top: significant || local || scale, politics: isPolitics,
    tech: isTech, business: isBusiness, good: goodRelevant, entertainment: entertainmentRelevant}[category];
  // Eligibility depends on substance and topical relevance, not outlet count.
  // Additional independent sources are a modest ranking bonus only.
  if (!relevance) return null;
  if (evergreen || (soft && !significant && !(category === "good" && goodRelevant)) || (speculative.test(title) && !significant)) return null;
  // Older material is useful on quiet days, but require a substantial story
  // or a clearly topical event; the selection phase only uses it as fallback.
  if (age > 36 && !(significant || scale || sportRelevant || entertainmentRelevant || specialInterest || (category === "good" && goodRelevant))) return null;
  let score = recent + 3;
  if (category === "good" && goodRelevant) {
    score += 1.5;
    if (/\b(?:eradica\w*|malaria[- ]free|disease[- ]free|tuition[- ]free|clean water|(?:wind|solar) farm|renewable energy|donat\w*|conservation|endangered species)\b/i.test(headlines)) score += 1.2;
  }
  if (significant) score += category === "top" || category === "politics" || category === "business" ? 2.8 : 1.2;
  if (local) score += category === "top" || category === "politics" || category === "business" ? 1.8 : 0.6;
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
  const names = notableObituary ? Array.from(title.matchAll(/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g), m => m[0].toLowerCase()) : [];
  return { story, quality: score, score: score + Math.min(2, breadth - 1) * 0.9, breadth, theme, repeatKey, names, critical: significant && scale && score >= 8 && age <= 36, age };
}

export function curateCategory(stories, category, now = Date.now(), { exclude = () => false, initial = [], equivalent = () => false } = {}) {
  const policy = POLICY[category] || POLICY.top;
  const ranked = stories.filter(s => !exclude(s)).map(s => scoreStory(s, category, now)).filter(Boolean)
    .filter(row => row.quality >= policy.minimum)
    .sort((a,b) => b.score - a.score || b.story.ts - a.story.ts || a.story.headline.localeCompare(b.story.headline));
  // Use a reading budget, not a requirement to fill it. On a busy news day,
  // allow additional major stories up to a larger safety ceiling.
  const selected = initial.map(s => scoreStory(s, category, now)).filter(Boolean);
  const recentLimit = category === "good" ? 48 : 36;
  const remaining = ranked.filter(row => row.age <= recentLimit);
  const older = ranked.filter(row => row.age > recentLimit);
  const themeCounts = new Map();
  for (const row of selected) if (row.theme) themeCounts.set(row.theme, (themeCounts.get(row.theme) || 0) + 1);
  const alreadyCovered = row => selected.some(previous =>
    row.story === previous.story || equivalent(row.story, previous.story) ||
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

// A single global cluster is normally enough; a strict complete-link
// cluster may split where one report covers an event from two angles. Do
// not combine those groups (that risks false source attribution), but do
// avoid a second card when a source URL or a confirmed event overlaps.
function equivalentCard(a, b) {
  if (a === b) return true;
  return (a.eventArticles || a.sources || []).some(x => (b.eventArticles || b.sources || []).some(y =>
    (canonicalLink(x.link) && canonicalLink(x.link) === canonicalLink(y.link)) ||
    sameStory(x, y)));
}

export function curateEdition(clusters, categories, now = Date.now()) {
  const tabs = new Map(categories.map(c => [c.key, []]));
  const claimed = [];
  const candidates = key => clusters.filter(s => s.categoryKeys.includes(key));
  const matches = new WeakMap();
  const equivalent = (a, b) => {
    let row = matches.get(a);
    if (!row) matches.set(a, row = new WeakMap());
    if (!row.has(b)) row.set(b, equivalentCard(a,b));
    return row.get(b);
  };
  const allocate = (key, pool, initial = []) => {
    if (!tabs.has(key)) return;
    const selected = curateCategory(pool, key, now, {
      initial, equivalent,
      exclude: story => claimed.some(other => equivalent(story, other))
    });
    for (const story of selected) if (!initial.includes(story)) claimed.push(story);
    tabs.set(key, selected);
  };
  // Top always wins. Give explicitly positive outcomes a home before
  // specialist tabs. Then use subject/section evidence to prefer the most
  // natural specialist tab rather than letting a fixed tab order steal it.
  allocate("top", candidates("top"));
  allocate("good", candidates("good"));
  const specialist = categories.map(c => c.key).filter(k => k !== "top" && k !== "good");
  const preferred = new Map(specialist.map(k => [k, []]));
  for (const story of clusters) {
    if (claimed.some(other => equivalent(story, other))) continue;
    const choices = specialist.filter(k => story.categoryKeys.includes(k))
      .map(k => {
        const row = scoreStory(story, k, now);
        if (!row || row.quality < POLICY[k].minimum) return null;
        const native = story.nativeCategories.includes(k);
        const specific = crossTopic[k]?.test(story.headline);
        return { k, fit: row.quality + (native ? 3 : 0) + (specific ? 2 : 0) };
      }).filter(Boolean).sort((a,b) => b.fit - a.fit);
    if (choices.length) preferred.get(choices[0].k).push(story);
  }
  for (const key of specialist) allocate(key, preferred.get(key));
  // A tab that lost a duplicate gets the next relevant, unclaimed story
  // if one exists. Keep its already-selected stories and original budget.
  for (const key of specialist) allocate(key, candidates(key), tabs.get(key));
  let nextId = 0;
  return categories.map(c => ({
    ...c, stories: tabs.get(c.key).map(({categoryKeys, nativeCategories, eventArticles, ...story}) =>
      ({ ...story, id: nextId++ }))
  }));
}

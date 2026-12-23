// Curate the *daily brief*, not the feeds. Score independent story clusters
// after the precise matcher has run, and leave their actual source links alone.
const HOUR = 3600000;
const POLICY = {
  top: { target: 12, busyDay: 16, minimum: 4.5 },
  politics: { target: 7, busyDay: 9, minimum: 4 },
  tech: { target: 8, busyDay: 10, minimum: 4 },
  business: { target: 7, busyDay: 9, minimum: 4 },
  sports: { target: 7, busyDay: 9, minimum: 4.8 },
  entertainment: { target: 6, busyDay: 8, minimum: 4 },
};
const australia = /\b(?:australia(?:n|ns)?|aussie|victoria(?:n)?|melbourne|sydney|nsw|queensland|brisbane|perth|adelaide|tasmania|canberra|hobart|federal mp|asx|rba|albanese|chalmers|coles|woolworths)\b/i;
const major = /\b(?:parliament|lower house|upper house|election|ceasefire|war|military action|border crossing|defence|peace deal|sanction|trade war|tariff|budget|tax|legislation|bill passes|law passes|court ruling|supreme court|appeal court|inflation|interest rate|central bank|gdp|economy|recession|outbreak|virus|epidemic|vaccine|earthquake|cyclone|flood|bushfire|evacuat\w*|blackout|cyber[- ]?attack|data breach|security breach|public transport|housing|climate|energy crisis|researchers?|scientists?|space mission|nasa|rocket launch|record high|record low|crash|recall|collapse|bankrupt\w*|acquisition|merger)\b/i;
const big = /\b(?:million|billion|trillion|historic|record[- ]breaking|first[- ]ever|world first|nationwide|national|largest|unprecedented|global|major|world cup|grand slam|championship)\b/i;
const sport = /\b(?:afl|bbl|big bash|cricket|matildas|australian open|tennis|rugby|formula 1|f1|sydney[- ](?:to[- ])?hobart|basketball|football|soccer|premier league|nfl|nba|olympic\w*|swans|chelsea|world cup|grand slam|championship)\b/i;
const sportsEvent = /\b(?:beat|beats|win|wins|won|victory|defeat\w*|record|final|champion\w*|qualif\w*|banned|ban|suspension|signs|re-signs|deal|transfer|return|injury|retire\w*|score[sd]?)\b/i;
const tech = /\b(?:ai|artificial intelligence|anthropic|openai|chatgpt|google|microsoft|apple|nvidia|amd|intel|chip\w*|semiconductor\w*|robot\w*|engineering|satellit\w*|space\w*|science|research\w*|battery|electric vehicle|security|cyber\w*|privacy|software|linux|windows|smartphone\w*|comput\w*|quantum|energy|renewabl\w*|launch\w*)\b/i;
const business = /\b(?:asx|shares|stocks|markets?|wall st(?:reet)?|s&p|inflation|econom\w*|bank\w*|trade|tariff|rates?|investment|jobs|wages|sales|profits?|earnings|consumer|superannuation|retirement|property|housing|mortgage|renters?|retail|dollar|currenc\w*|oil|gas|energy|price[sd]?|budget|merger|acquisition|company|companies|business|industry|cyber\w*)\b/i;
const politics = /\b(?:government|minister|parliament|election|president|congress|senate|senator|policy|legislation|law|bill|budget|tax|council|party|court|judg\w*|vote\w*|diplomac\w*|trump|albanese|chalmers|wilson|defence|security|trade|tariff|immigration)\b/i;
const entertainment = /\b(?:film|movie|cinema|director|actor|actress|netflix|television|tv|anime|studio|disney|warner bros|series|streaming|oscar|award\w*|box office|release|premiere|season|cast|production)\b/i;
const entertainmentEvent = /\b(?:release date|release[sd]?|premiere\w*|renew\w*|cancel\w*|cast\w*|leav\w*|died|dies|death|acquisition|merger|budget|award\w*|oscar\w*|box office|sets?\s+\w+\s+date|announce\w*)\b/i;
const personalInterest = /\b(?:bbl|big bash|afl|cricket|swans|matildas|formula 1|f1|engineering|robotics?|semiconductor\w*|quantum|space mission|nasa|mechatron\w*|japan|anime|australian open)\b/i;
const lowSignal = /\b(?:goes viral|went viral|going viral|good looks|love life|secret life|relationship rumou?r|reveals? (?:her|his) (?:outfit|beauty|skin|hair)|wardrobe|alarm clock|sneakers?|red carpet look|body transformation|weight loss journey|gift guide|shopping guide|horoscope|loyalty offer|festivus report|unsettling discovery|generous christmas(?:time)? gift|swanky lifestyle|record vote-getter|promo video previews|wordle|crossword|sudoku|quizz?es|clickbait|sponsored|advertorial)\b/i;
const filler = /\b(?:\d+\s+(?:best|worst|top|greatest|scariest|ways to)|ranked (?:from|worst|best)|what to wear|how to (?:shop|dress|cook|make)|recipes?|photos of the day|in pictures|your guide to|everything you need to know|deal of the day|\$\d+ off|sale ends|subscription offer|buy one get one)\b/i;
const speculative = /\b(?:may reveal|terrifying|mystery surrounds|secret new life|you won[’\']t believe|goes viral|shocking truth|jaw[- ]dropping reason)\b/i;
const sensational = /\b(?:shocking|shock|stunning|jaw[- ]dropping|bombshell|blasts|slams|scorched earth|shameless|furious|brutal|heartbroken|bizarre|outrage)\b/i;

function scoreStory(story, category, now) {
  const age = Math.max(0,(now - Number(story.ts))/HOUR);
  if (!Number.isFinite(age) || age > 36) return null;
  const sources = Array.isArray(story.sources) ? story.sources : [];
  const breadth = new Set(sources.map(source => source.outlet).filter(Boolean)).size || 1;
  const title = String(story.headline || "");
  // Look at all source headlines for a corroborated story, but do not use
  // potentially unrelated links embedded in publisher descriptions.
  const headlines = [title, ...sources.map(s => String(s.title || ""))].join(" | ");
  const local = australia.test(headlines);
  const notableObituary = breadth >= 2 && /\b(?:death|died|dies|dead)\b/i.test(headlines) && /\b(?:actor|director|film|hollywood|author|writer|scientist|artist|singer|composer|prime minister)\b/i.test(headlines);
  const significant = major.test(headlines) || notableObituary;
  const scale = big.test(headlines);
  const sportRelevant = sport.test(headlines) && sportsEvent.test(headlines);
  const isTech = tech.test(headlines);
  const isBusiness = business.test(headlines);
  const isPolitics = politics.test(headlines);
  const entertainmentRelevant = entertainment.test(headlines) && entertainmentEvent.test(headlines);
  const specialInterest = personalInterest.test(headlines);
  const soft = lowSignal.test(title);
  const evergreen = filler.test(title);
  const recent = age <= 8 ? 3 : age <= 16 ? 2.4 : age <= 24 ? 1.4 : 0.3;
  let relevance = {top: significant || local || (breadth >= 2 && scale), politics: isPolitics,
    tech: isTech, business: isBusiness, sports: sportRelevant, entertainment: entertainmentRelevant}[category];
  // Meaningful breaking stories can have one source; no artificial demand
  // for political balance or multiple publishers before they are included.
  if (breadth === 1 && !relevance && !specialInterest) return null;
  if (breadth === 1 && speculative.test(title)) return null;
  if (age > 24 && !(breadth >= 2 && (significant || scale || relevance))) return null;
  if ((soft || evergreen) && !(significant && breadth >= 2 && !evergreen)) return null;
  let score = recent + Math.min(3, breadth - 1) * (category === "top" ? 2.2 : 1.6) + (relevance ? 2.5 : 0);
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
  const names = notableObituary ? Array.from(title.matchAll(/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g), m => m[0].toLowerCase()) : [];
  return { story, score, breadth, theme, repeatKey, names, critical: breadth >= 2 && significant && score >= 8, age };
}

export function curateCategory(stories, category, now = Date.now()) {
  const policy = POLICY[category] || POLICY.top;
  const ranked = stories.map(s => scoreStory(s, category, now)).filter(Boolean)
    .filter(row => row.score >= policy.minimum)
    .sort((a,b) => b.score - a.score || b.story.ts - a.story.ts || a.story.headline.localeCompare(b.story.headline));
  // Use a reading budget, not a requirement to fill it. On a busy news day,
  // allow additional major corroborated stories up to a larger safety ceiling.
  const selected = [];
  const remaining = [...ranked];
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
  for (const row of remaining) {
    if (selected.length >= policy.busyDay) break;
    if (row.critical && !alreadyCovered(row)) selected.push(row);
  }
  return selected.map(row => row.story);
}

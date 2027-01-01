import { publisherKey, sameStory, canonicalLink } from "./news-clustering.mjs";
import { breachReport, cyberTopic, roundupKeys } from "./news-incidents.mjs";
import { editorialEvidence } from "./news-editorial.mjs";
// Curate the *daily brief*, not the feeds. Score independent story clusters
// after the precise matcher has run, and leave their actual source links alone.
const HOUR = 3600000;
export const NEWS_LOOKBACK_HOURS = 48;
// A quieter positive-news desk can draw on recent meaningful developments
// from the past week, but only after exhausting the usual current pool.
export const GOOD_NEWS_LOOKBACK_HOURS = 7 * 24;
export const NEWS_CATEGORIES = [
  {key:"top",label:"Top"},{key:"politics",label:"Politics"},
  {key:"ai",label:"AI"},{key:"tech",label:"Tech"},
  {key:"business",label:"Business"},{key:"good",label:"Good News"},
];
const POLICY = {
  top: { target: 12, busyDay: 16, minimum: 4.5 },
  politics: { target: 7, busyDay: 9, minimum: 4 },
  ai: { target: 6, busyDay: 8, minimum: 4 },
  tech: { target: 8, busyDay: 10, minimum: 4 },
  business: { target: 7, busyDay: 9, minimum: 4 },
  good: { target: 7, busyDay: 9, minimum: 4 },
  entertainment: { target: 6, busyDay: 8, minimum: 4 },
};
const australia = /\b(?:australia(?:n|ns)?|aussies?|victoria(?:n)?|melbourne|sydney|nsw|queensland|brisbane|perth|adelaide|tasmania|canberra|hobart|federal mp|asx|rba|albanese|chalmers|coles|woolworths)\b/i;
const sport = /\b(?:afl|bbl|big bash|cricket|boxing day test|test match|ashes|matildas|australian open|tennis|rugby|formula 1|f1|sydney[- ](?:to[- ])?hobart|sailing|boxing|cycling|golf|athletics|motorsport|darts|basketball|football|soccer|premier league|nfl|nba|olympic\w*|swans|chelsea|world cup|grand slam|championship)\b/i;
const lowSignal = /\b(?:goes viral|went viral|going viral|good looks|love life|secret life|relationship rumou?r|reveals? (?:her|his) (?:outfit|beauty|skin|hair)|wardrobe|alarm clock|sneakers?|red carpet look|body transformation|weight loss journey|gift guide|shopping guide|horoscope|loyalty offer|festivus report|unsettling discovery|generous christmas(?:time)? gift|swanky lifestyle|record vote-getter|cocktail|negroni|promo video previews|wordle|crossword|sudoku|quizz?es|clickbait|sponsored|advertorial)\b/i;
const filler = /\b(?:\d+\s+(?:best|worst|top|greatest|scariest|ways to|thoughtful digital gifts)|ranked (?:from|worst|best)|what to wear|how to (?:shop|dress|cook|make|watch and follow)|recipes?|photos of the (?:day|weekend|week|year)|in pictures|your guide to|everything you need to know|deal of the day|\$\d+ off|sale ends|subscription offer|buy one get one|percent off|% off|podcasts to get you|digital gifts|gift[s]? you can still|(?:best|biggest|top) (?:tech|gadgets|stories|sports photos|games|films) of (?:the year|20\d\d)|predictions (?:for|v)|christmas panto)\b/i;
const evergreenTitle = title => filler.test(title) || (/\bas it happened\b/i.test(title) && /;/.test(title)) || /\b(?:the snoop:|screen awards \d{4}: best|year that was)\b/i.test(title);
const speculative = /\b(?:terrifying|mystery surrounds|secret new life|you won[’\']t believe|goes viral|shocking truth|jaw[- ]dropping reason)\b/i;
const sensational = /\b(?:shocking|shock|stunning|jaw[- ]dropping|bombshell|blasts|slams|scorched earth|shameless|furious|brutal|heartbroken|bizarre|outrage)\b/i;

// Category signals may occur in the article's opening description, not just
// its headline. Ignore appended related links and newsletter boilerplate.
function leadText(text) {
  return String(text || "").split(/(?:continue reading|read more|related (?:stories|articles)|sign up for|subscribe to)/i)[0].slice(0, 220);
}
// Require a concrete positive development or remarkable achievement, not
// simply upbeat language. This is an uplifting desk, not the general news
// desk: even a successful rescue can be distressing when its subject is a
// frightening incident. Do not infer a cure from preliminary research or a
// future promise from a celebratory headline.
const positiveAction = /\b(?:sav(?:e[sd]?|ing) (?:wildlife|species|forests?|habitats?)|(?:famil(?:y|ies)|friends|siblings?|twins?|parents?|children|brothers?|sisters?|couple) [^|.!?]{0,45}reunit(?:e[sd]?|ion)|reunit(?:e[sd]?|ion) [^|.!?]{0,45}(?:famil(?:y|ies)|friends|siblings?|twins?|parents?|children|brothers?|sisters?)|(?:shelter|rescue) (?:dogs?|cats?|pets?) (?:finds?|found|gets?|got) (?:a |their )?(?:forever |new )?homes?|adopt(?:ed|ion) [^|.!?]{0,30}(?:shelter|rescue) (?:dogs?|cats?|pets?)|donat(?:e[sd]?|ion[s]?)|raised [£$€]|raises? [£$€]|food bank|toy drive|restor(?:ed|es|ation) (?:of )?(?:an? |the )?(?:native |historic |degraded )?(?:forests?|wetlands?|habitats?|rivers?|reefs?|ecosystems?|landmarks?|mosaics?|historic sites?|historic buildings?)|reintroduc\w*|reestablish\w*|re-establish\w*|return of (?:endangered|eurasian|native|wild)|reviv(?:ed|es|al of) (?:a |an |the )?(?:endangered|native|forest|river|habitat|species)|eradicat(?:ed|es) (?:malaria|polio|disease|smallpox)|(?:becomes?|became|first|\d+(?:st|nd|rd|th) nation|certified) [^|.!?]{0,45}eradicate (?:malaria|polio|disease|smallpox)|malaria[- ]free|disease[- ]free|eliminat(?:ed|es) (?:malaria|polio|disease|smallpox|pollution|emissions)|tuition[- ]free|free (?:school meals|education|healthcare)|access to (?:clean water|education|treatment)|clean water|captures? and stores?|collects? [\d.,]+\s*(?:bil\w*|million|gallons|tonnes|tons)|wildlife (?:returns?|thrives?|recover\w*)|(?:endangered|threatened) species (?:returns?|recover\w*|rebounds?)|poverty (?:falls?|drops?|declines?)|literacy (?:rises?|increas\w*)|(?:cancer|malaria|hiv|disease|child mortality|emissions|pollution|poverty) (?:rates? )?(?:fell|falls?|drops?|declin\w*|reduc\w*)|record[- ]breaking (?:clean energy|renewable energy|conservation)|first (?:successful|ever successful)|(?:researchers?|scientists?|engineers?|archaeologists?|astronomers?) (?:have )?(?:discover\w*|uncover\w*|developed|achiev\w*|demonstrat\w*)|(?:discover\w*|uncover\w*|unearthed) (?:an? |the )?(?:ancient|lost|new species|new planet|exoplanet|fossil|mosaic)|breakthrough (?:in|treatment|therapy)|(?:treatment|therapy|vaccine) (?:approved|successful|works|reduces?)|(?:largest|first|world's first) (?:solar|wind|renewable|clean energy)|(?:wind farm|solar farm) (?:opens?|starts?|begins?|powers?)|powers? [\d.,]+\s*(?:homes|million)|(?:(?:breaks?|smashes?|sets?|beats?|achieves?) [^|]{0,40}(?:world|olympic|paralympic) record|(?:becomes?|crowned|now (?:he|she)[’']s a) (?:the |a )?(?:world|olympic|paralympic) champion)|incubators? (?:have )?saved [^|.!?]{0,35}(?:newborns|infants)|(?:ct scanner|medical imag\w*)[^|.!?]{0,45}(?:cuts?|reduces?) (?:patient )?radiation|volunteering[^|.!?]{0,45}(?:highest rate|record high|record levels?)|(?:community|volunteer) participation[^|.!?]{0,40}(?:record|rises?|increases?)|(?:spread joy|happiness project)[^|.!?]{0,35}|(?:deaf (?:children|families)[^|.!?]{0,80}|(?:santa|volunteers?) )signed back|(?:support|fundrais\w*) for children with disabilities|(?:collect\w*|picked? up|remov\w*) [^|.!?]{0,50}(?:plastic waste|plastic from (?:a |the )?coast|tonnes of plastic)|(?:in NICU|in the NICU|in hospital)[^|]{0,40}(?:home|together))\b/i;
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
  return negativeGood.test(headline) || filler.test(headline) || /\b(?:truth about|may reveal|could reveal|mystery of|could explain)\b/i.test(headline.replace(/['’“”"]/g, "")) ||
    distressingGood.test(headline) || distressingGood.test(lead) ||
    adverseOutcome.test(headline) || adverseOutcome.test(lead) ||
    nonUpliftingGood.test(headline) || celebrityOrCast.test(headline);
}
// Look for a delivered result in the same clause as its subject. The
// headline can name the project while its lead confirms completion.
function communityOutcome(headline, lead) {
  const report = headline + " | " + lead;
  if (/\b(?:hopes? to|aims? to|plans? to|seeks? to|could|may|might|expected to|on track to|set to|prepares? to|will|goal of|target of)\b/i.test(headline)) return false;
  const wildlife = /\b(?:bred|breeding|hatched|born|nesting|nested|returned)\b[^|.!?]{0,75}\bfirst time in (?:more than |over )?(?:a century|decades|[1-9]\d+ years)\b/i;
  if (wildlife.test(report) && /\b(?:wildlife|wildcats?|kittens?|birds?|chicks?|endangered|native species|reintroduced|conservation|in the wild)\b/i.test(report)) return true;
  if (/\bdeforestation\b[^|.!?]{0,85}\b(?:record low|lowest (?:level|rate)s? on record)\b/i.test(report)) return true;
  if (/\b(?:landowners?|farmers?)\b[^|.!?]{0,65}\b(?:committed|donated|protected)\b[^|.!?]{0,70}\b(?:conservation|protected areas?|wildlife habitats?)\b/i.test(lead)) return true;
  if (/\b(?:raised|raises|collected)\s+(?:(?:more than|over|nearly)\s+)?(?:[A-Z]{0,3}[$£€])[\d,.]+(?:\s*(?:million|thousand|[km]))?[^|.!?]{0,50}\b(?:for (?:a |the )?(?:charity|hospice|hospital|food bank|scholarships?)|for families in need)\b/i.test(headline)) return true;
  if (/\b(?:students?|pupils?|school|teen|volunteers?|community)\b/i.test(headline)) {
    if (/\b(?:restored|revived|reopened|rebuilt|brought|bring)\b[^|.!?]{0,50}\b(?:library|playground|organ|theatre|community centre|historic building)\b/i.test(lead) &&
        /\b(?:back to life|back into use|reopened|restored|rebuilt)\b/i.test(lead)) return true;
    if (/\b(?:project|experiment|prototype)\b[^|!?]{0,55}\b(?:completes?|completed|successfully finished)\b[^|.!?]{0,45}\b(?:voyage|journey|trip|mission|crossing)\b/i.test(headline)) return true;
  }
  return false;
}

function positiveOutcome(title, desc) {
  const headline = String(title || ""), lead = goodLead(desc);
  if (blockedGood(headline, lead)) return false;
  // A planned generation capacity is not a positive outcome until a
  // concrete installation, connection or operational milestone is reported.
  if (/\b(?:to power|will power|set to power|expected to power|aims? to power)\b/i.test(headline) &&
      !/\b(?:begins? generating|starts? generating|started generating|first power|first electricity|connected to (?:the )?grid|commissioned|operational|installation (?:complete|completed)|opened|starts? operations?)\b/i.test(headline+" "+lead)) return false;
  // A metaphorical rescue in a cricket recap is not a human achievement.
  if ((sport.test(headline.replace(/olympic[- ]sized/gi, "")) || /\b(?:with (?:the )?bat|second test|first test|third test|fourth test|fifth test|test innings|wickets?)\b/i.test(headline)) && !/\b(?:world record|olympic record|paralympic record|(?:becomes?|crowned) (?:the |a )?(?:world|olympic|paralympic) champion|donat(?:e[sd]?|ion[s]?))\b/i.test(headline)) return false;
  // Prefer an explicit positive development. The lead can establish one if
  // the title describes the constructive subject rather than a problem.
  if (/\b(?:debt (?:erased|forgiven|cancelled)|debt relief delivered|mandates? swift bricks|forgiven\b.{0,60}\bmedical debt)\b/i.test(headline))return true;
  if (positiveAction.test(headline) || communityOutcome(headline, lead)) return true;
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
  const e = editorialEvidence(title, lead);
  for (const [key, relevant] of Object.entries({
    ai: e.isAI, tech: e.isTech && !e.isAI, politics: e.isPolitical, business: e.isBusiness,
    entertainment: e.mediaNews
  })) if (relevant) categories.add(key);
  // Major specialist stories may deserve Top even if they did not enter a
  // general feed. Do not promote every product launch or small development.
  if (e.top && (e.safety || e.internationalImpact || (e.isLocal && (e.hasPolicy || e.macro || e.majorScience)) || e.landmark))
    categories.add("top");
  if (positiveOutcome(title, item.desc)) categories.add("good");
  return [...categories];
}

function scoreStory(story, category, now) {
  if(category==="good" && story.seenEarlier) return null;
  const age = Math.max(0,(now - Number(story.ts))/HOUR);
  if (!Number.isFinite(age) || age > (category === "good" ? GOOD_NEWS_LOOKBACK_HOURS : NEWS_LOOKBACK_HOURS)) return null;
  const sources = Array.isArray(story.sources) ? story.sources : [];
  const breadth = new Set(sources.map(source => publisherKey(source.outlet)).filter(Boolean)).size || 1;
  const title = String(story.headline || "");
  // Lead summaries provide context; they do not change the source grouping.
  const headlines = [title, ...sources.map(s => String(s.title || ""))].join(" | ");
  const lead = leadText(story.summary);
  // Three unrelated headlines in one bulletin are not specialist reporting.
  if(category!=="top" && title.split(/;\s+/).length>=3)return null;
  if (/\b(?:lottery jackpot|winning (?:lottery|powerball) numbers|betting picks?|NFL .{0,25}picks|sports betting tips)\b/i.test(title))return null;
  if (/\b(?:open and closed|store hours|holiday opening hours)\b/i.test(title) &&
      !australia.test(title+" "+lead))return null;
  const primary = editorialEvidence(title, lead);
  const otherReports = sources.map(s => editorialEvidence(s.title, leadText(s.desc)));
  const e = {...primary};
  // Subject/impact evidence can be reported better by another publisher.
  // Adverse quality flags remain tied to the headline actually shown.
  for (const key of ["isLocal","hasPolicy","majorPolicy","governmentAction","diplomacy","internationalImpact","macro","corp","isPolitical","isBusiness","isTech","directTech","scienceAdvance","measuredAdvance","majorScience","mediaNews","importantMedia","safety","publicImpact","landmarkSport","top","personal","landmark"]) {
    e[key] ||= otherReports.some(report=>report[key]);
  }
  const aiStory=primary.isAI || (!primary.scienceFirst && otherReports.some(report=>report.isAI));
  const local = e.isLocal;
  const significant = e.publicImpact || e.safety || e.majorPolicy || e.landmark;
  const scale = e.landmark;
  const notableObituary = /\b(?:death|died|dies|dead)\b/i.test(title) &&
    /\b(?:actor|director|film|hollywood|author|writer|scientist|artist|singer|composer|prime minister)\b/i.test(title) &&
    (breadth >= 2 || /\b(?:oscar[- ]winning|award[- ]winning|legendary|acclaimed|iconic|prime minister)\b/i.test(title));
  const goodRelevant = category === "good" && upliftingCluster(story, sources);
  // The mere presence of a brand, public figure, or technical keyword is
  // not a news event. Explicit commercial offers, lists and personal gossip
  // stop here; real consumer/industry policy coverage is not an offer.
  if (evergreenTitle(title) || (primary.isCommercial && !(e.personal && /\b(?:myki|public transport|government rebate)\b/i.test(title))) || primary.isEvergreen ||
      primary.gossip || primary.sponsorship || primary.personalAnecdote || primary.nonTechnicalHiring || (lowSignal.test(title) && category !== "good" && !e.publicImpact) ||
      (speculative.test(title) && !e.safety) || (/\b(?:uncovers?|reveals?) (?:the )?truth about\b/i.test(title.replace(/['’“”"]/g, "")) && !e.hasPolicy)) return null;
  const minorIncident = primary.minorIncident && !e.safety && !e.hasPolicy;
  const relevance = {
    top: (e.top && !minorIncident || notableObituary) && !primary.gossip && !primary.privateCommentary && !primary.promoReaction,
    politics: e.isPolitical && !minorIncident && !primary.gossip && !primary.privateCommentary && !primary.promoReaction &&
      !(/\b(?:minutes after|hours after|how [^|.!?]{0,55}unfolded)\b/i.test(title) && /\b(?:strikes?|planes|military|operation)\b/i.test(title)),
    ai: aiStory && e.isTech && !minorIncident && !primary.marketWrap && !primary.executiveScandal && !primary.labourImpact && !primary.privateCommentary && !primary.promoReaction && !primary.administrativeScience,
    tech: e.isTech && !aiStory && !minorIncident && !primary.marketWrap && !primary.executiveScandal && !primary.labourImpact && !primary.privateCommentary && !primary.promoReaction && !(primary.mediaNews && !e.majorScience &&
      !/\b(?:ai[- ]generated|ai (?:code|patent|model)|patent|cyber|security|technology|software|hardware)\b/i.test(title)) &&
      !(/\b(?:game|manga|anime)\b/i.test(title) && !/\b(?:patent|algorithm|compression|gpu|graphics|engine|ai[- ]generated|cyber|hack\w*|software|hardware)\b/i.test(title)),
    business: e.isBusiness && !minorIncident && !(primary.sportsOnly && !e.macro) && !primary.gossip,
    good: goodRelevant,
    entertainment: (e.mediaNews || notableObituary) && (!minorIncident || notableObituary)
  }[category];
  if (!relevance) return null;
  // Keep reader call-outs out of the news budget. A recent opinion column
  // can still accompany a matching report or appear in its specialist desk.
  if (/\b(?:share your (?:memories|experiences|stories|photos)|tell us (?:your|how|what|about)|we want to hear from you)\b/i.test(title)) return null;
  if (category === "top" && story.kind === "Commentary") return null;
  const recent = age <= 8 ? 2.5 : age <= 16 ? 2 : age <= 24 ? 1.4 : age <= 36 ? 0.8 : 0.3;
  let score = recent + 3;
  if (category === "top") {
    score += (e.safety ? 4.2 : 0) + (e.majorPolicy ? 2.6 : 0) +
      (e.internationalImpact ? 3.1 : 0) + (e.macro ? 2 : 0) +
      (e.majorScience ? 1.5 : 0) + (e.landmarkSport ? 1.2 : 0) +
      (e.landmark ? 1.4 : 0) + (e.personal ? 1.4 : 0) + (local ? 1.8 : 0);
    if (story.kind==="Analysis") score-=2;
    if (MBStory.directive(title+" "+lead)) score-=8;
    if (local && /\b(?:back online|resumes?|restored|takes? effect|comes? into force|launches?|discovery|trial results)\b/i.test(title))score+=3;
    if (local && /\b(?:cost|sales|customers)\b/i.test(title) && /\b(?:million|billion)\b/i.test(title+" "+lead))score+=2.5;
    if (primary.rhetoricOnly) score -= 2.5;
    if (/\b(?:major international ceasefire|peace agreement|national emergency)\b/i.test(title)) score += 1.3;
    if (e.safety && local && /\b(?:warning|danger|evacuat\w*|blackouts?|outages?|catastrophic|urgent)\b/i.test(title)) score += 1.8;
    if (/\b(?:outbreak|epidemic)\b/i.test(title) && /\b(?:infecting|cases|infections)\b/i.test(title)) score += 1.5;
    if (/\b(?:why|how|what if)\b/i.test(title) && !e.safety && !e.majorScience) score -= 0.7;
  } else if (category === "politics") {
    score += (e.hasPolicy ? 2.3 : 0) + (e.governmentAction ? 1.2 : 0) +
      (e.internationalImpact ? 1.4 : 0) + (local ? 2.2 : 0);
    if (primary.rhetoricOnly) score -= 2.8;
    if (/\b(?:family members|identical twins|personal passion|surprising passion|golf fraternity|christmas wishes|nightmare that may never end|secret investigative plan)\b/i.test(title)) score -= 2.5;
    if (e.majorPolicy) score += 0.5;
  } else if (category === "ai") {
    score += (e.directTech ? 2.1 : 0) + (e.majorScience ? 1.7 : 0) + (e.landmark ? 1.1 : 0);
    if (/\b(?:model|training|inference|research|released|security|privacy|vulnerab\w*|code stolen|chip|accelerator|benchmark|agent)\b/i.test(headlines)) score += 1;
    if (primary.rhetoricOnly || primary.forecastOnly) score -= 2.3;
  } else if (category === "tech") {
    score += (e.directTech ? 2 : 0) + (e.majorScience ? 2.5 : 0) +
      (e.landmark ? 1.1 : 0) + (local ? 0.5 : 0);
    if (/\b(?:engineering|robotics?|semiconductor\w*|quantum|spacewalk|spacecraft|exoplanets?|hydrogel|lasers?|battery|electric vehicles?|ct scanner)\b/i.test(headlines)) score += 1.2;
    if (e.scienceAdvance) score += 1.25;
    if (e.measuredAdvance) score += 1.1;
    if (primary.administrativeScience) score -= 2.8;
    if (primary.forecastOnly) score -= 2.5;
    if (primary.rhetoricOnly || /\b(?:called humans|insult|slur|apologiz\w*)\b/i.test(title)) score -= 2.3;
  } else if (category === "business") {
    score += (e.macro ? 2.6 : 0) + (e.corp ? 1.6 : 0) +
      (local ? 1.8 : 0) + (e.personal ? 1 : 0);
    if (primary.rhetoricOnly) score -= 2;
    if (/\b(?:asx|wall st(?:reet)?|s&p 500)\b/i.test(title) && !/\b(?:record|crash|plunge|surge)\b/i.test(title)) score -= 0.6;
  } else if (category === "good") {
    score += 1.5;
    if (/\b(?:eradica\w*|malaria[- ]free|disease[- ]free|tuition[- ]free|clean water|(?:wind|solar) farm|renewable energy|donat\w*|conservation|endangered species|radiation exposure|incubators?|volunteering)\b/i.test(headlines)) score += 1.4;
    if (e.landmark) score += 0.8;
    // Among the older fallback pool, do not lead with the oldest high-scale
    // story when equally meaningful newer developments are available.
    if (age > 48) score -= (age - 48) / 48;
  } else if (category === "entertainment") {
    score += e.importantMedia ? 2.2 : 0.6;
    if (primary.minorShow) score -= 1.6;
    if (/\b(?:rac(?:ial|ist) profiling|nightmare|personal feud|prison release|lawsuit|legal battle)\b/i.test(title) && !e.importantMedia) score -= 3;
    if (notableObituary) score += 0.8;
  }
  if (story.kind === "Commentary") score -= 1.5;
  if (sensational.test(title)) score -= 1.1;
  // Fallback is meaningful content, not older filler; soft budgets may be
  // short on quiet days. All categories retain eligible single-source news.
  if (age > 36 && category !== "good" && !(significant || e.isTech && e.directTech || e.isBusiness || e.isPolitical || e.importantMedia || notableObituary)) return null;
  const theme = category === "entertainment" ? (primary.anime ? "anime" : notableObituary ? "obituary" : /\b(?:box office|ratings|merger|acquisition|industry)\b/i.test(title) ? "industry" : /\b(?:netflix|tv|television|series|season|streaming)\b/i.test(title) ? "television" : "film") :
    category === "ai" ? (/\b(?:cyber|security|privacy|hack\w*|data breach|tracking)\b/i.test(headlines) ? "ai-security" : /\b(?:policy|regulation|law|copyright|congress|court)\b/i.test(headlines) ? "ai-policy" : /\b(?:chips?|accelerator|gpu|semiconductor|data cent(?:er|re)|infrastructure)\b/i.test(headlines) ? "ai-hardware" : /\b(?:model|agents?|chatbot|training|inference|benchmark|research)\b/i.test(headlines) ? "ai-research" : "ai-industry") :
    category === "tech" ? (cyberTopic.test(headlines) ? "cyber" : (primary.scienceAdvance && primary.scienceTopic ? primary.scienceTopic : (otherReports.find(report=>report.scienceAdvance && report.scienceTopic)?.scienceTopic || (/\b(?:nasa|spacecraft|spacewalk|satellite|exoplanet|spacex|iss|space station)\b/i.test(headlines) ? "space" : /\b(?:ai|artificial intelligence|openai|chatgpt|anthropic|nvidia|gemini)\b/i.test(headlines) ? "ai" : "technology")))) :
    category === "good" ? (/\b(?:malaria|health|ct scanner|incubator|treatment|medical|radiation)\b/i.test(headlines) ? "health" : /\b(?:wind|solar|water|otter|wildlife|conservation|plastic|river)\b/i.test(headlines) ? "environment" : /\b(?:donat|volunteer|famil|children|students|tuition|community|happiness)\w*\b/i.test(headlines) ? "community" : "achievement") :
    cyberTopic.test(headlines) ? "cyber" :
    e.safety ? "safety" : e.macro ? "economy" : e.internationalImpact ? "international" :
    e.hasPolicy || e.governmentAction ? "politics" : e.majorScience ? "science" : e.landmarkSport ? "sport" : "";
  // Selection can skip repeat angles without claiming they are the same
  // event or merging their sources. Use narrow, concrete fingerprints.
  let repeatKey = "";
  if (/\b(?:new year|202\d|january 1)\b/i.test(title) && /\b(?:what.s changing|major changes|new rules)\b/i.test(title) && australia.test(title))repeatKey="annual-australian-changes";
  if (theme === "cyber" && /\b(?:government|agency|agencies|department)\b/i.test(headlines) &&
      /\b(?:offline|shut down)\b/i.test(headlines)) repeatKey = "government-offline-cyber";
  if (category === "business" && /\basx\b/i.test(title) &&
      /\b(?:opens?|closes?|ris(?:e|es|ing)|falls?|higher|lower|edges?|jumps?|snaps?|slips?|delivers?|gathers?|rally|stocks|shares)\b/i.test(title)) repeatKey = "asx-market-session";
  const names = notableObituary ? Array.from(title.matchAll(/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g), m => m[0].toLowerCase()) : [];
  // Apply freshness after the quality gate. A well-reported exclusive
  // stays eligible even when it led yesterday. Do not demote active hazards.
  const activeHazard = e.safety && /\b(?:cyclone|bushfire|evacuation|flood|heatwave|blackout|outbreak|emergency warning|public safety)\b/i.test(title);
  const leadAge = Math.max(0, (now - (story.leadTs || story.ts)) / HOUR);
  let freshness = 0;
  if (category !== "good" && story.continuity === "repeat" && !activeHazard)
    freshness = -Math.min(3.5, leadAge / 5);
  if (category !== "good" && story.continuity === "developing") freshness = 1.5;
  return { story, quality: score, score: score + freshness + Math.min(2, breadth - 1) * 0.55, breadth, publisher:publisherKey((sources.find(s=>s.title===title)||sources[0])?.outlet), theme, repeatKey, names, critical: significant && (scale || /\b(?:major|national|emergency|international ceasefire)\b/i.test(title)) && score >= 8 && age <= 36, age };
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
  const diversity = {top:1.6,politics:1.8,tech:1.5,ai:1.4,business:1.1,good:0.8,entertainment:1.65}[category] || 0;
  const remaining = ranked.filter(row => row.age <= recentLimit);
  const older = ranked.filter(row => row.age > recentLimit);
  const themeCounts = new Map(), publisherCounts = new Map();
  const record=row=>{
    if(row.theme)themeCounts.set(row.theme,(themeCounts.get(row.theme)||0)+1);
    if(row.publisher)publisherCounts.set(row.publisher,(publisherCounts.get(row.publisher)||0)+1);
  };
  const adjusted=row=>row.score-(themeCounts.get(row.theme)||0)*diversity-((publisherCounts.get(row.publisher)||0)*(category==="tech"||category==="ai"?1.5:0.65));
  for (const row of selected) record(row);
  const alreadyCovered = row => selected.some(previous =>
    row.story === previous.story || equivalent(row.story, previous.story) ||
    (row.repeatKey && row.repeatKey === previous.repeatKey) ||
    row.names.some(name => previous.names.includes(name)));
  while (remaining.length && selected.length < policy.target) {
    // Soft diversity across all desks; the strongest events can still win.
    // No quotas for individual publishers and no forced filler.
    remaining.sort((a,b)=>adjusted(b)-adjusted(a));
    const row = remaining.shift();
    if (alreadyCovered(row)) continue;
    selected.push(row);
    record(row);
  }
  // Only after exhausting worthwhile recent stories, make room for important
  // material from the preceding day. Never pad with low-signal material.
  while (older.length && selected.length < policy.target) {
    older.sort((a,b)=>adjusted(b)-adjusted(a));
    const row=older.shift();
    if (!alreadyCovered(row)) { selected.push(row); record(row); }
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
const eventKeysCache = new WeakMap();
function editionEventKeys(story) {
  if (eventKeysCache.has(story)) return eventKeysCache.get(story);
  const keys = new Set();
  const articleList = [{title:story.headline,desc:story.summary},...(story.eventArticles||story.sources||[])];
  for (const article of articleList) {
    const h = String(article.title||""), lead=leadText(article.desc), text=h+" | "+lead;
    for (const key of roundupKeys(breachReport(h))) keys.add(key);
    if (/\b(?:cyclone|tropical storm)\b/i.test(h)) {
      for (const m of text.matchAll(/\b(?:[Cc]yclone|[Tt]ropical [Ss]torm) ([A-Z][a-z]{2,})\b/g)) {
        if (!/^(Warning|Watch|Alert|Season|Threat|Queensland|Australia|Develops|Downgraded)$/i.test(m[1]))
          keys.add("cyclone:"+m[1].toLowerCase());
      }
    }
    if (/\b(?:hack\w*|cyber[- ]?attack|data breach|security (?:breach|incident)|code theft|code stolen|offline|down for)\b/i.test(h)) {
      if (!/\banthropic\b/i.test(h) && /\bgoogle\b/i.test(text) && /\b(?:gemini|ai (?:models?|code)|code (?:theft|stolen)|losing key technology)\b/i.test(text) && !/^(?:ASX|Wall St|Stocks|Shares)\b/i.test(h))
        keys.add("breach:google-ai-code");
      if (/\bspringer nature\b/i.test(text)) keys.add("breach:springer-nature");
      if (/\b(?:government|agenc(?:y|ies))\b/i.test(text) && /\b(?:offline|shut down)\b/i.test(h) && australia.test(text))
        keys.add("breach:au-government-services-offline");
    }
    if (/\b(?:condemn\w*|condemnation|world leaders? (?:react|respond)|global (?:reaction|condemnation)|un (?:chief|security council|envoys?))\b/i.test(h) &&
        !/\b(?:travel ban|sanctions?|war powers|votes?|law|bill|impeach)\b/i.test(h)) {
      const targets = text.matchAll(/\b(?:[Ss]trikes?|[Aa]irstrikes?|[Mm]ilitary [Oo]peration) (?:on|against|in) ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/g);
      for (const target of targets) keys.add("diplomacy:strike-reaction:"+target[1].toLowerCase());
    }
    if (/\b(?:bushfire|fire danger)\b/i.test(h) && /\b(?:catastrophic|extreme|40c|heatwave)\b/i.test(h) &&
        /\b(?:warning|warn\w*|brace\w*|shelter|leav\w*)\b/i.test(h) &&
        /\b(?:victoria|south australia|multiple states|aussies|australia)\b/i.test(text))
      keys.add("safety:au-multistate-catastrophic-fire-warning");
    // Two national roundups of the same New Year rule changes cover the
    // same calendar event, but a specific state law or single policy is not
    // equivalent. Suppress duplicate cards, never merge source attribution.
    if (/\b(?:new year|january 1|1 january|202\d)\b/i.test(h) &&
        /\b(?:rules|laws|changes|shake[- ]?up)\b/i.test(h) &&
        /\b(?:major changes|big changes|new rules|every new law|what changes|what is changing|what’s changing|all the changes|changes coming)\b/i.test(h) &&
        /\b(?:australians?|aussies?|nationwide|across australia)\b/i.test(text) &&
        !/\b(?:queensland|victoria|nsw|new south wales|south australia|western australia|tasmania|act|northern territory)\b/i.test(h))
      keys.add("policy:au-national-new-year-roundup");
    if (/\btariff\w*\b/i.test(h) && /\b(?:australia\w*|aussie\w*)\b/i.test(text) && /\b(?:trump|us|united states|american)\b/i.test(text) &&
        !/\b(?:australia|australian government) (?:imposes?|hits?|announces?|raises?)\b/i.test(h)) {
      for (const commodity of ["lamb","beef","wine","steel","aluminium","dairy"]) {
        if (new RegExp("\\b"+commodity+"\\b","i").test(h)) keys.add("trade:us-au-tariff:"+commodity);
      }
    }
  }
  eventKeysCache.set(story,keys);
  return keys;
}
function equivalentCard(a, b) {
  if (a === b) return true;
  if (Math.abs(a.ts-b.ts) <= 48*HOUR && [...editionEventKeys(a)].some(key=>editionEventKeys(b).has(key))) return true;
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
        const direct = editorialEvidence(story.headline, "");
        const specific = {ai:direct.isAI,tech:direct.directTech&&!direct.isAI,politics:direct.majorPolicy||direct.governmentAction,business:direct.macro||direct.corp,entertainment:direct.mediaNews}[k];
        return { k, fit: row.quality + (native ? 1.3 : 0) + (specific ? 1.8 : 0) };
      }).filter(Boolean).sort((a,b) => b.fit - a.fit);
    if (choices.length) preferred.get(choices[0].k).push(story);
  }
  for (const key of specialist) allocate(key, preferred.get(key));
  // A tab that lost a duplicate gets the next relevant, unclaimed story
  // if one exists. Keep its already-selected stories and original budget.
  for (const key of specialist) allocate(key, candidates(key), tabs.get(key));
  // Show a dated catch-up list only on days with no new achievements.
  const good=tabs.get("good");
  if(good && !good.length){
    const prior=candidates("good").filter(s=>s.seenEarlier).map(s=>({...s,seenEarlier:false,catchUp:true}));
    const extra=curateCategory(prior,"good",now,{equivalent,exclude:s=>claimed.some(other=>equivalent(s,other))});
    good.push(...extra.slice(0,3));
  }
  let nextId = 0;
  return categories.map(c => ({
    ...c, stories: tabs.get(c.key).map(({categoryKeys, nativeCategories, eventArticles, continuity, ...story}) =>
      ({ ...story, id: nextId++ }))
  }));
}

// A topic is useful for spacing out stories. It is not on its own a reason
// to lead Top, or evidence that two publishers are covering the same event.
export const cyberTopic = /\b(?:cyber(?:security|crisis|[- ]?(?:attacks?|breach(?:es)?))?|(?:data|security|privacy) breach(?:es)?|ransomware|hack|hacked|hackers?|hacking|data theft)\b/i;
const intrusion = /\b(?:cyber[- ]?(?:security[- ]?)?(?:attacks?|breach(?:es)?)|(?:data|security|privacy) breach(?:es)?|ransomware|hack(?:ed|ers?|ing)?|data theft)\b/i;
const records = /\b(?:data|details|information|records?|credentials|accounts?|passwords?)\b/i;
const loss = /\b(?:stolen|stole|theft|taken|leak(?:s|ed)?|expos(?:ed|es)|accessed|compromised)\b/i;
const affected = /\b(?:customers?|users?|patients?|members?|personal|private|credit cards?)\b/i;
const unconfirmed = /\b(?:no (?:evidence|sign|customer|personal|data)|not (?:been )?(?:stolen|accessed|compromised|exposed)|denies|debunks?|prevented|blocked|thwarted|foils?|foiled|fended off|simulated|drill)\b/i;

export function cyberImpact(h, lead) {
  if (!cyberTopic.test(h) && !(records.test(h) && loss.test(h) && affected.test(h))) return false;
  const text = h + " " + lead;
  if (unconfirmed.test(h)) return false;
  if (/\b(?:offline|locked out|shuts? down|outage|disrupted|disruption|state of emergency|actively exploited|exploited in the wild)\b/i.test(h)) return true;
  // A prolonged outage or a confirmed intrusion on a widely used
  // service can be urgent before a customer loss count is known.
  if (/\b(?:down|unavailable) for (?:\d+|one|two|three|four|five|six|seven|several|many)?\s*(?:hours?|days?|weeks?)\b/i.test(h)) return true;
  if (/\b(?:breach(?:ed|es)?|compromised|hacked|disrupted)\b/i.test(h) &&
      /\b(?:critical (?:infrastructure|services|systems)|(?:used by|serving|affecting|impacting) (?:over |more than )?(?:\d+(?:\.\d+)? million|millions of))\b/i.test(h)) return true;
  if (!intrusion.test(text) && !(records.test(h) && loss.test(h) && affected.test(h))) return false;
  if (unconfirmed.test(lead)) return false;
  return (records.test(text) && loss.test(text) && (affected.test(text) || intrusion.test(h))) ||
    /\b(?:warn(?:s|ed|ing)? (?:issued )?(?:to )?(?:all )?(?:customers|users)|(?:customers|users) (?:urged|warned)|(?:millions|thousands) of (?:\w+ )?(?:customers|people|users|accounts)|\d[\d,]{3,} (?:customers|users|accounts|patients) (?:were |are )?(?:affected|hit|exposed))\b/i.test(text);
}

// Only use named subjects in the headline. Feed leads often mention a
// different retailer in the next sentence. Keep a small alias list for
// multi-brand roundups, and recognise new companies in explicit subject roles.
const names = /\b(?:Chemist Warehouse|Peter Alexander|Smiggle|mycar|FuelWatch|Woolworths|Woolies|Coles|Bunnings|CommSec|Electrolux|MyBudget|Qantas|Optus|Medibank|Telstra|Google|Anthropic|Microsoft|OpenAI)\b/gi;
function subjects(h) {
  const matches = h.match(names) || [];
  const subject = h.match(/^([A-Z][\w&-]+(?: [A-Z][\w&-]+){0,2})(?:['’]s)? (?:customers|patients|users|confirms|reveals|reports|says|discloses|suffers)\b/);
  if (subject && !subject[1].match(names) && !/^(?:The|More|Thousands|Millions|Australian|Major|Hackers|Data|Cyber|Company|Retailer|Bank|Hospital)\b/.test(subject[1]))
    matches.push(subject[1]);
  return [...new Set(matches.map(x => x.toLowerCase().replace(/^woolies$/, "woolworths")))];
}

export function breachReport(h, ts) {
  const exposure = loss.test(h) && records.test(h);
  if (!intrusion.test(h) && !(exposure && affected.test(h))) return null;
  const victims = subjects(h);
  if (!victims.length) return null;
  const phase = unconfirmed.test(h) ? "unconfirmed" :
    /\b(?:back online|reopens?|recovers?|resumes?|restor\w*)\b/i.test(h) ? "recovery" :
    /\b(?:costs?|sales|losses|lost revenue|profit\w*|shares)\b/i.test(h) ? "financial" :
    /\b(?:class action|lawsuit|sues?|fines?|fined|probe|investigat\w*|regulator|compensation|arrest\w*)\b/i.test(h) ? "followup" :
    /\b(?:another|second|separate|previous|earlier|unrelated|again|last year|new (?:cyber[- ]?attack|data breach))\b/i.test(h) ? "separate" :
    exposure || (affected.test(h) && /\bbreach\b/i.test(h)) ? "exposure" : "attack";
  const population = /\b(?:employees?|staff|workers?|payroll)\b/i.test(h) ? "staff" :
    /\b(?:customers?|shoppers?|patients?|users?|members?)\b/i.test(h) ? "customers" : "";
  return {victims, phase, population, ts};
}

// Only a close pair of explicit disclosures warrants merging sources.
// An ambiguous pair falls through to the normal text matcher.
export function sameBreach(a, b) {
  if (!a || !b) return;
  if (a.victims.length !== b.victims.length || !a.victims.every(v => b.victims.includes(v))) return false;
  if (a.phase !== b.phase || Math.abs(a.ts - b.ts) > 36 * 3600000) return false;
  if (a.population && b.population && a.population !== b.population) return false;
  if (a.victims.length === 1 && a.phase === "exposure" && Number.isFinite(a.ts) && Number.isFinite(b.ts)) return true;
}

// Reserve a single edition slot for substantially overlapping roundups,
// without attaching one report as corroboration for a different victim.
export function roundupKeys(report) {
  if (!report || !["attack","exposure"].includes(report.phase)) return [];
  const names = [...report.victims].sort();
  if (names.length < 2 || names.length > 3) return [];
  return names.flatMap((x,i) => names.slice(i+1).map(y => "roundup:" + x + ":" + y));
}

import {canonicalLink} from "./news-clustering.mjs";
import {breachReport, cyberTopic, roundupKeys} from "./news-incidents.mjs";

// The reader validates up to 500 UTF-16 units. Leave ordinary headlines
// intact and reserve the last character for an explicit truncation marker.
export function feedHeadline(text) {
  const h = text.trim();
  if (h.length <= 500) return h;
  const prefix = h.slice(0, 499);
  const boundary = prefix.lastIndexOf(" ");
  const body = boundary > 0 && h[499] !== " " ? prefix.slice(0, boundary) : prefix;
  return body.replace(/(?:\s(?:as|and|of|for|in|to|with|the|a|an)|[\s,;:—–-]|[\uD800-\uDBFF])+$/i, "") + "…";
}

const themes = {
  cyber: cyberTopic,
  conflict: /\b(?:ceasefire|warfare|airstrikes?|missile attacks?|invasion|military strikes?)\b/i,
  weather: /\b(?:cyclones?|bushfires?|floods?|flooding|heatwaves?|severe storms?)\b/i,
  economy: /\b(?:interest rates?|inflation|tariffs?|gdp|recession)\b/i
};

function signals(story) {
  const keys = new Set();
  if (story.eventId) keys.add("id:" + story.eventId);
  for (const {link} of story.sources || []) {
    const url = canonicalLink(link);
    if (url) keys.add("url:" + url);
  }
  const h = story.headline;
  const report = breachReport(h);
  if (report?.victims.length === 1) keys.add(report.phase + ":" + report.victims[0]);
  for (const key of roundupKeys(report)) keys.add(key);
  const normalized = h.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (normalized) keys.add("title:" + normalized);
  return {keys, words: new Set(normalized.split(" ").filter(w => w.length >= 4))};
}

// Review only. A near match or a major event dominating the day cannot
// block an edition. Keep publisher-controlled strings out of Actions output.
export function editorialChecks(categories) {
  const flags = [], prior = [];
  for (const {key, stories} of categories) {
    if (key === "top") {
      for (const [theme, pattern] of Object.entries(themes)) {
        const count = stories.filter(s => pattern.test(s.headline)).length;
        if (count >= 4 && count >= stories.length * 0.4)
          flags.push("Top concentration " + theme + " " + count + "/" + stories.length);
      }
    }
    stories.forEach((story, i) => {
      const {keys, words} = signals(story);
      const label = key.replace(/[^a-z]/g, "") + " #" + (i+1);
      for (const other of prior) {
        const shared = [...words].filter(w => other.words.has(w)).length;
        if ([...keys].some(k => other.keys.has(k)) ||
            (shared >= 5 && shared >= 0.7 * Math.max(words.size, other.words.size)))
          flags.push("Possible duplicate " + other.label + " / " + label);
      }
      prior.push({keys, words, label});
    });
  }
  return flags;
}

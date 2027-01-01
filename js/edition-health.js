// Use the same Sydney edition rules before writing and after publication.
(() => {
  const day = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
  });
  function inspect(data, now = Date.now()) {
    const stamp = data?.generatedAt;
    const preparedAt = typeof stamp === "string" && /(?:Z|[+-]\d\d:\d\d)$/i.test(stamp)
      ? Date.parse(stamp) : NaN;
    const invalid = reason => ({ state: "invalid", reason, preparedAt });
    if (!Number.isFinite(preparedAt)) return invalid("Missing or invalid preparation time");
    if (preparedAt > now) return invalid("Preparation time is in the future");
    if (!Array.isArray(data.markets?.items)) return invalid("Missing market snapshot");
    const version = data.version ?? 1;
    if (![1, 2].includes(version)) return invalid("Incompatible edition");
    const reading = story => typeof story?.headline === "string" && story.headline.trim().length > 0 && story.headline.length <= 500;
    const known = ["top","politics","ai","business","tech","good"];
    const source = s => {
      try { const u = new URL(s.link); return !!s.outlet && u.protocol==="https:" && !u.username && !u.password; }
      catch { return false; }
    };
    const readable = stories => Array.isArray(stories) && stories.some(reading);
    if (version === 2) {
      if (!Array.isArray(data.news?.categories) || !data.news.categories.every(c =>
        known.includes(c?.key) && Array.isArray(c.stories) && c.stories.length<=50 &&
        c.stories.every(s=>reading(s) && Number.isFinite(s.ts) && s.ts<=preparedAt+300000 &&
          Array.isArray(s.sources) && s.sources.length && s.sources.every(source)))) return invalid("Malformed news");
      if (!data.markets.items.every(q => q?.sym && (q.error || (Number.isFinite(q.price) && q.price>0)))) return invalid("Malformed quote");
    }
    const hasNews = Array.isArray(data.news?.categories)
      ? data.news.categories.some(category => (!category?.key || known.includes(category.key)) && readable(category?.stories))
      : readable(data.news?.stories);
    if (!hasNews) return invalid("No readable news headlines");
    return day.format(preparedAt) === day.format(now)
      ? { state: "current", reason: "Current Sydney edition", preparedAt }
      : { state: "previous", reason: "Previous Sydney edition", preparedAt };
  }
  function newer(saved, candidate, now = Date.now()) {
    const before = inspect(saved, now), next = inspect(candidate, now);
    if (next.state === "invalid") return before.state === "invalid" ? null : saved;
    return before.state === "invalid" || next.preparedAt > before.preparedAt ? candidate : saved;
  }
  globalThis.MorningBriefEdition = { inspect, newer };
})();

// Images are optional. Choose them only after ranking and allocating stories.
import Parser from "rss-parser";
import "../js/story-tools.js";

export function newsParser() {
  return new Parser({customFields: {item: [
    ["media:content", "media", {keepArray: true}],
    ["media:thumbnail", "thumb", {keepArray: true}],
    ["media:group", "mgroup", {keepArray: true}],
    ["media:credit", "photoCredit", {keepArray: true}],
  ]}});
}

function creditOf(node) {
  const raw = (node["media:credit"] || node.credit || node.photoCredit || [])[0];
  return String(raw?._ || (typeof raw === "string" ? raw : "")).replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ").trim().slice(0, 160);
}

function attributes(tag) {
  return Object.fromEntries(Array.from(tag.matchAll(/\s([\w-]+)\s*=\s*(["'])([\s\S]*?)\2/g),
    ([, name, , value]) => [name.toLowerCase(), value.replace(/&(?:amp|#0*38|#x0*26);/gi, "&")]));
}

export function feedPhotos(item, outlet) {
  const photos = [];
  function add(a, credit = "") {
    if (!a || (a.medium && a.medium !== "image") || (a.type && !/^image\/(?:jpeg|jpg|png|webp|avif)$/i.test(a.type))) return;
    const url = MBStory.safeImage(a.url);
    if (!url) return;
    const params = new URL(url).searchParams;
    const w = Number(a.width || params.get("width") || params.get("w")) || 0;
    const h = Number(a.height || params.get("height") || params.get("h")) || 0;
    if ((w && w < 80) || (h && h < 48)) return;
    photos.push({url, w, h, credit: credit || creditOf(item)});
  }
  const media = [...(item.media || []), ...(item.mgroup || []).flatMap(g => g["media:content"] || [])];
  for (const m of media) {
    add(m.$, creditOf(m));
    for (const t of m["media:thumbnail"] || []) add(t.$, creditOf(m));
  }
  for (const t of item.thumb || []) add(t.$, creditOf(t));
  if (item.enclosure?.type?.startsWith("image/")) add(item.enclosure);

  // Atom feeds put the lead figure in HTML. Never scan the article for
  // arbitrary embedded pictures, ad pixels, or other stories' illustrations.
  if (!photos.length && (outlet === "The Verge" || outlet === "The Conversation")) {
    const first = /^\s*<figure\b[^>]*>\s*(<img\b[^>]*>)/i.exec(item.content || "");
    if (first) {
      const a = attributes(first[1]);
      const url = MBStory.safeImage(a.src);
      if (outlet === "The Verge" && a["data-has-syndication-rights"] === "1" && url.startsWith("https://platform.theverge.com/")) {
        const src = new URL(url);
        src.searchParams.set("w", "720");
        add({...a, url: src.href});
      } else if (outlet === "The Conversation" && url.startsWith("https://images.theconversation.com/")) {
        add({...a, url});
      }
    }
  }
  return photos;
}

// Good News Network supplies no RSS artwork. Only consult the selected
// article's own head, with a hard limit on host, redirects, bytes and time.
async function goodNewsPhoto(link, request) {
  const response = await request(link, {redirect: "error", signal: AbortSignal.timeout(5000)});
  if (!response.body) return [];
  const reader = response.body.getReader();
  try {
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return [];
    const decoder = new TextDecoder();
    let head = "", remaining = 65536;
    while (remaining > 0 && !/<\/head>/i.test(head)) {
      const {value, done} = await reader.read();
      if (done) break;
      head += decoder.decode(value.subarray(0, remaining), {stream: true});
      remaining -= value.length;
    }
    for (const [tag] of head.split(/<\/head>/i)[0].matchAll(/<meta\s[^>]*>/gi)) {
      const a = attributes(tag);
      if (a.property !== "og:image") continue;
      const url = MBStory.safeImage(a.content);
      if (/^https:\/\/www\.goodnewsnetwork\.org\/wp-content\/uploads\/\d{4}\/\d{2}\/.+\.(?:jpe?g|png|webp)$/i.test(url))
        return [{url, w: 0, h: 0, credit: ""}];
    }
    return [];
  } finally {
    await reader.cancel();
  }
}

export async function attachPhotos(stories, photos, request = fetch) {
  const missing = stories.filter(s => s.sources.some(x => x.outlet === "Good News Network" && x.link === s.leadUrl)
    && /^https:\/\/www\.goodnewsnetwork\.org\/[a-z0-9-]+\/$/i.test(s.leadUrl)
    && !s.sources.some(x => photos.has(x.link)));
  // A full positive desk can contain more than three original reports.
  // Keep just three requests in flight and stop after two batches.
  for (let start = 0; start < Math.min(missing.length, 6); start += 3) {
    await Promise.allSettled(missing.slice(start, start + 3).map(async s => {
      photos.set(s.leadUrl, await goodNewsPhoto(s.leadUrl, request));
    }));
  }

  const seen = new Set();
  for (const story of stories) {
    // A different outlet is eligible only if the reader can see that report
    // in this event's source list. Retain just the chosen URL in the digest.
    const choices = story.sources.flatMap(source =>
      (photos.get(source.link) || []).filter(p => !seen.has(p.url)).map(p => ({...p, source})));
    const small = p => Boolean(p.w && p.w < 300);
    const secondary = p => p.source.link !== story.leadUrl;
    const squareOrTall = p => Boolean(p.w && p.h && p.h >= p.w);
    const best = choices.sort((a, b) =>
      small(a) - small(b) || secondary(a) - secondary(b) || squareOrTall(a) - squareOrTall(b)
      || Math.abs(a.w - 560) - Math.abs(b.w - 560))[0];
    if (!best) continue;
    for (const p of choices) if (p.source.link === best.source.link) seen.add(p.url);
    story.img = best.url;
    story.imgVia = best.source.outlet;
    if (best.credit) story.imgCredit = best.credit;
    if (best.w) story.imgWidth = best.w;
  }
}

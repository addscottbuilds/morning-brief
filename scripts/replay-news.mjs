// Replay one or more captured inputs without network requests or publishing.
// Usage: node scripts/replay-news.mjs /path/to/capture.json [...]
import {readFileSync} from "node:fs";
import {clusterCategory, canonicalLink} from "./news-clustering.mjs";
import {routeArticle, curateEdition} from "./news-curation.mjs";
const tabs = ["top","politics","tech","business","good","entertainment"].map(key=>({key,label:key}));
if (process.argv.length < 3) throw new Error("Pass at least one NEWS_REPLAY_FILE capture.");
for (const path of process.argv.slice(2)) {
  const {now,items,ok,failed} = JSON.parse(readFileSync(path,"utf8"));
  if (!Number.isFinite(now) || !Array.isArray(items)) throw new Error("Invalid news capture: "+path);
  const articles = items.map(item=>({...item,categories:routeArticle(item,item.nativeCategory)}));
  const clusters = clusterCategory(articles,{includeRouting:true});
  const edition = curateEdition(clusters,tabs,now);
  const seen = new Set();
  for (const category of edition) for (const story of category.stories) {
    const links = new Set(story.sources.map(x=>canonicalLink(x.link)).filter(Boolean));
    if ([...links].some(link=>seen.has(link))) throw new Error("Duplicate canonical source link in edition");
    for (const link of links) seen.add(link);
  }
  console.log(JSON.stringify({capture:path,generatedAt:new Date(now).toISOString(),candidates:articles.length,clusters:clusters.length,feedsOk:ok,feedsFailed:failed,categories:edition.map(c=>({key:c.key,count:c.stories.length,stories:c.stories.map(s=>({headline:s.headline,summary:s.summary,sources:s.sources.map(x=>({outlet:x.outlet,link:x.link}))}))}))},null,2));
}

import {createHash} from "node:crypto";
import {canonicalLink} from "./news-clustering.mjs";
const day=86400000;
const localDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"});
const digest=s=>createHash("sha256").update(s).digest("hex").slice(0,20);
const ids=s=>(s.sources||[]).map(x=>digest(canonicalLink(x.link)||x.link));
// Freeze the comparison at the start of the Melbourne day. Ranking against
// the last hourly output would alternate two sets of otherwise equal stories.
// Only hashes of source links and fact tokens cross into the next build.
export function rankingBaseline(previous, now) {
  const date = localDate.format(now);
  const cached = previous?.news?.rankingBaseline;
  if (cached?.date === date && cached.reports && cached.asOf <= now && now - cached.asOf < 2 * day) return cached;
  const prior = Date.parse(previous?.generatedAt);
  const reports = {};
  if (!(prior <= now && now - prior < 2 * day)) return {date, asOf: now, reports};
  for (const category of previous.news?.categories || []) {
    if (category.key === "good") continue;
    for (const story of category.stories || []) {
      const links = ids(story);
      for (const [i, link] of links.entries()) {
        const facts = MBStory.facts({headline: story.sources[i].title || story.headline});
        reports[link] = [story.eventId || links[0], facts ? digest(facts) : ""];
      }
    }
  }
  return {date, asOf: prior, reports: Object.fromEntries(Object.entries(reports).slice(0, 160))};
}

export function history(clusters,previous,now,baseline=rankingBaseline(previous,now)) {
  const known=new Map();
  const prior=Date.parse(previous?.generatedAt);
  for (const [id,stamp] of Object.entries(previous?.news?.positiveHistory||{}))
    if(stamp<=now && now-stamp<7*day)known.set(id,stamp);
  const earlier=new Map();
  for(const c of previous?.news?.categories||[])for(const s of c.stories||[]){
    for(const id of ids(s)){
      earlier.set(id,s.eventId||ids(s)[0]);
      if(c.key==="good" && !s.catchUp && prior<=now && now-prior<7*day && !known.has(id)) known.set(id,prior);
    }
  }
  const owners = new Map();
  for(const s of clusters){
    const links=ids(s);
    const priorReports = links.map(id => baseline.reports[id]).filter(Array.isArray);
    // When several old cards coalesce, prefer the ID of the displayed
    // lead. Conversely, a split must not give two cards one read state.
    const lead = links[s.sources?.findIndex(x => x.link === s.leadUrl)];
    s.eventId=earlier.get(lead)||links.map(id=>earlier.get(id)).find(Boolean)||priorReports[0]?.[0]||links[0];
    const owner = owners.get(s.eventId);
    if (owner && !links.some(id => owner.links.includes(id))) {
      if (links.includes(s.eventId)) owner.story.eventId = owner.links[0];
      else s.eventId = links[0];
    }
    owners.set(s.eventId, {story:s, links});
    if (priorReports.length) {
      const facts = MBStory.facts(s);
      const fingerprint = facts && digest(facts);
      // A different publisher, timestamp or reworded title alone is not
      // evidence of progress. Only boost a newer lead with changed facts.
      const updated = s.leadTs > baseline.asOf && facts &&
        !priorReports.some(([, oldFacts]) => oldFacts === fingerprint);
      s.continuity = updated ? "developing" : "repeat";
    }
    if(links.some(id=>known.has(id)&&localDate.format(known.get(id))!==localDate.format(now)))s.seenEarlier=true;
  }
  return categories=>{
    for(const s of categories.find(c=>c.key==="good")?.stories||[])
      if(!s.catchUp)for(const id of ids(s))if(!known.has(id))known.set(id,now);
    return Object.fromEntries([...known].slice(-160));
  };
}
export function resolveSection({ok,items,previous,successAt,now,days}){
  if(ok)return {items,state:items.length?"ready":"empty",successAt:new Date(now).toISOString()};
  const age=now-Date.parse(successAt);
  if(Array.isArray(previous)&&previous.length && age>=0 && age<days*day)
    return {items:previous,state:"saved",successAt};
  return {items:[],state:"unavailable",successAt:null};
}
export async function pooled(input,limit,task) {
  const output=new Array(input.length);
  let next=0;
  async function worker(){
    while(next<input.length){const index=next++;output[index]=await task(input[index],index);}
  }
  await Promise.all(Array.from({length:Math.min(limit,input.length)},worker));
  return output;
}
export function stopReason(error){
  const m=String(error?.message||"").match(/HTTP (\d{3})/);
  return m?"http-"+m[1]:/abort|timeout/i.test(error?.name)?"timeout":/served HTML/i.test(error?.message)?"blocked":"network-or-parse";
}

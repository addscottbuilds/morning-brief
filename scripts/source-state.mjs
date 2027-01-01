import {createHash} from "node:crypto";
import {canonicalLink} from "./news-clustering.mjs";
const day=86400000;
const localDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"});
const digest=s=>createHash("sha256").update(s).digest("hex").slice(0,20);
const ids=s=>(s.sources||[]).map(x=>digest(canonicalLink(x.link)||x.link));
export function history(clusters,previous,now) {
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
  for(const s of clusters){
    const links=ids(s);
    s.eventId=links.map(id=>earlier.get(id)).find(Boolean)||links[0];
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

import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import "../js/banks.js";
import "../js/edition-health.js";
import "../js/story-tools.js";
import {history,resolveSection,pooled} from "../scripts/source-state.mjs";
import {sameStory} from "../scripts/news-clustering.mjs";
import {curateCategory,curateEdition,NEWS_CATEGORIES} from "../scripts/news-curation.mjs";
import {verifySite} from "../scripts/verify-shell.mjs";

const root="https://reader.example/brief/";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const now=Date.parse("2027-01-01T02:00:00Z"), day=86400000;
const story=(headline,id="1")=>({headline,ts:now-3000,sources:[{link:root+id,outlet:"Example",title:headline,ts:now-3000}]});
const edition=stamp=>({version:2,generatedAt:new Date(stamp).toISOString(),markets:{items:[]},
  news:{categories:[{key:"top",stories:[story("Australian parliament passes housing bill")]}]}});
test("empty markets with one exclusive are valid, retired desks, malformed links and unsupported versions are not",()=>{
  const d=edition(now);
  assert.equal(MorningBriefEdition.inspect(d,now).state,"current");
  for(const change of [x=>x.version=8,x=>x.news.categories[0].key="movies",x=>x.news.categories[0].stories=[],
    x=>x.news.categories[0].stories[0].sources[0].link="data:,title",x=>x.markets.items.push({sym:"A",price:-2})]){
    const bad=structuredClone(d);change(bad);
    assert.equal(MorningBriefEdition.inspect(bad,now).state,"invalid");
    assert.equal(MorningBriefEdition.newer(d,bad,now),d);
  }
  assert.equal(MorningBriefEdition.newer(d,edition(now+1),now),d);
});
test("out-of-order digest responses, failed cache writes and offline fetch retain the newest issue",async()=>{
  let disk=null,quota=false;
  const cache={match:async()=>disk&&Response.json(disk),put:async(_,r)=>{if(quota)throw Error("quota");disk=await r.json();}};
  const pending=new Map();
  const scope=vm.createContext({URL,Response,AbortSignal,Promise,MorningBriefEdition,MBBanks,importScripts(){},
    caches:{open:async()=>cache,keys:async()=>[]},self:{registration:{scope:root},addEventListener(){}},
    fetch:key=>new Promise(resolve=>pending.set(key,resolve))});
  vm.runInContext(read("sw.js"),scope);
  const a=scope.latestDigest("a"),b=scope.latestDigest("b");
  const first=edition(now), second=edition(now+3000);
  // Use frozen historic dates, even in checkouts before the fixture day.
  first.generatedAt=new Date(Date.now()-10000).toISOString();
  second.generatedAt=new Date(Date.now()-5000).toISOString();
  for(const d of [first,second])d.news.categories[0].stories[0].ts=Date.parse(first.generatedAt);
  pending.get("b")(Response.json(second));
  assert.deepEqual(await (await b).json(),second);
  pending.get("a")(Response.json(first));
  assert.deepEqual(await (await a).json(),second);
  assert.deepEqual(disk,second);
  quota=true;
  const newer={...second,generatedAt:new Date(Date.now()-2000).toISOString()};
  const c=scope.latestDigest("c"); pending.get("c")(Response.json(newer));await c;
  const offline=scope.latestDigest("offline");pending.get("offline")(Response.error());
  assert.deepEqual(await (await offline).json(),newer);
  assert.deepEqual(disk,second);
});
test("a blocked storage getter still allows session writes, removal and safe list reads",()=>{
  const window={get localStorage(){throw Error("blocked");}};
  vm.runInNewContext(read("js/storage.js"),{window,document:{getElementById:()=>null}});
  assert.equal(window.MBStore.setItem("x","[2]"),false);
  assert.equal(window.MBStore.list("x")[0],2);
  window.MBStore.removeItem("x");
  assert.equal(window.MBStore.getItem("x"),null);
});
test("the archive stays frozen and the next 90 grids have distinct word sets",()=>{
  const b=JSON.parse(read("data/crosswords.json"));
  assert.equal(MBBanks.crossword(b,176),106);
  const before=Array.from({length:267},(_,i)=>MBBanks.crossword(b,i));
  const sets=before.slice(177).map(i=>{
    const rows=b.puzzles[i].rows;return [...rows,...rows.map((_,k)=>rows.map(r=>r[k]).join(""))].sort().join(",");
  });
  assert.equal(new Set(sets).size,90);
  b.nextOrder.push(0);
  assert.deepEqual(before,before.map((_,i)=>MBBanks.crossword(b,i)));
  b.nextOrder.push(9999);
  assert.equal(MBBanks.valid("/crosswords.json",b),false);
  assert.equal(MBBanks.valid("/words.json",{answers:["alone"],allowed:["alarm"]}),false);
  assert.equal(MBBanks.valid("/connections.json",{puzzles:[{groups:[]}]}),false);
});
test("deals expire at local midnight and links have no credentials",()=>{
  const offer={title:"Test",link:root+"991266",expiresAt:"2027-01-02T00:00:00+11:00"};
  const midnight=Date.parse("2027-01-01T13:00:00Z");
  assert.ok(MBStory.visibleDeal(offer,midnight-1));
  assert.equal(MBStory.visibleDeal(offer,midnight),false);
  assert.equal(MBStory.visibleDeal({...offer,link:"https://user@example.org"},now),false);
  assert.equal(MBStory.safeURL("javascript:alert(1)"),"");
  assert.ok(MBStory.directive("Evacuate now"));
  assert.equal(MBStory.kind({title:"Research group tests a prototype pump"}),"Lab or prototype");
});
test("successful empty sections clear immediately, failure does not restart the retention clock",()=>{
  for(const days of [2,7]){
    const input={ok:false,previous:[1],items:[],now,days,successAt:new Date(now-days*day+1).toISOString()};
    assert.equal(resolveSection(input).state,"saved");
    assert.equal(resolveSection({...input,now:now+1}).state,"unavailable");
    assert.equal(resolveSection({...input,ok:true}).state,"empty");
    assert.equal(resolveSection({...input,successAt:null}).state,"unavailable");
  }
});
test("a syndicated update keeps event identity and old Good News does not count as a new achievement",()=>{
  const old=story("Habitat restored");old.eventId="original";
  const updated=story("Restored habitat attracts wildlife");
  updated.sources.unshift({...updated.sources[0],link:root+"other"});
  const record=history([updated],{generatedAt:new Date(now-day).toISOString(),news:{categories:[{key:"good",stories:[old]}]}},now);
  assert.equal(updated.eventId,"original");assert.ok(updated.seenEarlier);
  assert.deepEqual(Object.values(record([])),[now-day]);
});
test("major vehicle policy pairs agree but separate breaches and consequences stay distinct",()=>{
  for(const [a,b,expected] of [
    ["Trump raises US auto tariffs on Canada","US hikes Canadian car tariffs",true],
    ["US bans Chinese vehicles","Trump approves ban on Chinese cars",true],
    ["Google confirms model code stolen","Anthropic CEO says hack prevented after Google code theft",false],
    ["Anthropic hack prevented after Google code theft","Anthropic foils hacking attempt after Google code stolen",true],
    ["Woolworths hack cost millions in lost sales","Woolworths website restored after cyber attack",false],
    ["Coles confirms data stolen in hack","Woolworths confirms data stolen in hack",false]
  ])for(const [title,other] of [[a,b],[b,a]])assert.equal(sameStory({title},{title:other}),expected,title);
});
test("US service lists, bets and mixed newsletters do not displace single-source Australian reporting",()=>{
  const major=story("Australian parliament passes emergency energy legislation");
  const junk=["US holiday opening hours for shops","NFL weekly betting picks","Winning Powerball numbers"].map((x,i)=>story(x,String(i+2)));
  for(const input of [[major,...junk],[...junk,major]])assert.deepEqual(curateCategory(input,"top",now),[major]);
  assert.equal(curateCategory([story("Weekend gossip; data centre boom; health shifts")],"tech",now).length,0);
  const sample=["Major changes for Aussies in 2027 under new rules","New year, new rules for Australians from January 1"].map((h,i)=>({
    ...story(h,String(i)),categoryKeys:[i?"politics":"top"],nativeCategories:[i?"politics":"top"]}));
  assert.ok(curateEdition(sample,NEWS_CATEGORIES,now).flatMap(c=>c.stories).length<=1);
});
test("a bounded pool preserves input order under uneven response times",async()=>{
  let live=0,peak=0;
  const xs=await pooled([5,2,3,1],2,async x=>{peak=Math.max(peak,++live);await new Promise(r=>setTimeout(r,x));live--;return x;});
  assert.deepEqual(xs,[5,2,3,1]);assert.equal(peak,2);
});
test("public verification waits for matching shell bytes and a readable edition",async()=>{
  let stale=true;
  const stamp=JSON.stringify(edition(now).news);
  const data=JSON.stringify({generatedAt:new Date(Date.now()-60000).toISOString(),markets:{items:[]},news:JSON.parse(stamp)});
  await verifySite(root,{read:async url=>url.pathname.endsWith("data.json")?data:"site",
    request:async url=>new Response(url.pathname.endsWith("data.json")?data:stale?"waiting":"site"),
    pause:async()=>{stale=false;}});
  assert.equal(stale,false);
});


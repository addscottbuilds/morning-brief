import test from "node:test";
import assert from "node:assert/strict";
import {curateCategory, routeArticle} from "../scripts/news-curation.mjs";

const now = Date.parse("2026-12-23T20:12:00Z");
let id=0;
const story = (headline, {age=1, outlets=1, summary="Publisher excerpt"}={}) => ({
  id:id++,headline,ts:now-age*3600000,summary,
  sources:Array.from({length:outlets},(_,i)=>({outlet:"Outlet "+i,title:headline,desc:summary,link:"https://example.com/"+id+"/"+i}))
});
const titles = stories => stories.map(story=>story.headline);
test("selects significant recent single-publisher and corroborated coverage rather than viral and ad filler",()=>{
  const major=story("Australian parliament passes emergency energy legislation");
  const multi=story("National electricity blackout disrupts Melbourne and Sydney",{outlets:3});
  const viral=story("Welsh priest goes viral for his good looks after Christmas service",{outlets:3});
  const filler=story("10 best gifts you can buy before Christmas");
  const stale=story("RBA interest rate ruling yesterday", {age:49});
  const selected=curateCategory([viral,major,multi,filler,stale],"top",now);
  assert.deepEqual(new Set(selected),new Set([major,multi]));
  assert.equal(selected[0],multi);
});
test("keeps important reporting from yesterday irrespective of outlet count, never beyond 48 hours",()=>{
  const major=story("Major international ceasefire agreement announced",{age:31,outlets:3});
  const small=story("New Australian housing policy proposal",{age:29});
  const stale=story("National blackout",{age:49,outlets:4});
  assert.deepEqual(curateCategory([major,small,stale],"top",now),[major,small]);
});
test("quiet editions aren't filled with unrelated articles",()=>{
  const stories=[story("Guitar lessons for beginners"),story("Welsh priest goes viral"),story("The new NASA space mission launches",{age:3})];
  assert.equal(curateCategory(stories,"tech",now).length,1);
});
test("large input is curtailed, with a slightly larger budget on a major-news day",()=>{
  const ordinary=Array.from({length:300},(_,i)=>story("Australian government housing proposal "+i));
  const normal=curateCategory(ordinary,"top",now);
  assert.ok(normal.length<=12 && normal.length>0);
  const significant=Array.from({length:40},(_,i)=>story("Major Australian parliament legislation "+i,{outlets:3}));
  const busy=curateCategory(significant,"top",now);
  assert.equal(busy.length,16);
  assert.ok(curateCategory(significant,"politics",now).length<=9);
});
test("repeat angles on the same selected obituary or agency shutdown do not take extra cards",()=>{
  const obit=story("Acclaimed director Clint Eastwood has died",{outlets:3});
  const tribute=story("Hollywood remembers Clint Eastwood after death",{outlets:2});
  const cyber=story("Government services go offline over cyber attack risk",{outlets:2});
  const repeat=story("Cyberattack fears force government agencies offline",{outlets:1});
  const another=story("Researchers discover a new virus vaccine");
  const selected=curateCategory([obit,tribute,cyber,repeat,another],"top",now);
  assert.deepEqual(new Set(selected),new Set([obit,cyber,another]));
});
test("source details stay untouched and a substantive cricket result outranks a niche comment",()=>{
  const significant=story("BBL record broken as Melbourne Stars win championship",{outlets:2});
  const comment=story("Coach happy with rookie despite mistakes",{outlets:1});
  const selected=curateCategory([comment,significant],"sports",now);
  assert.deepEqual(selected,[significant]);
  assert.equal(selected[0].sources.length,2);
});

test("Boxing Day: relevant single-source stories survive headline-only and 24-hour traps",()=>{
  const stories=[
    story("Jensen Huang and the dark side of the founder myth",{age:7,summary:"Nvidia's CEO discusses the culture around AI firms."}),
    story("A spacecraft looked back at Earth to see how to spot oceans on exoplanets",{age:28,summary:"Astronomers used a spacecraft's observations to develop techniques for studying planets."}),
    story("Meta employees knew AI answers might drive traffic away from publishers",{age:30}),
    story("Sale of Meta smart glasses banned in Netherlands",{age:27}),
    story("I tried a $300 Negroni and unfortunately it’s very good",{age:6,summary:"A cocktail tasting, not a technology story."}),
    story("Here are 25 thoughtful digital gifts you can still pick up before Christmas",{age:30,summary:"Shopping deals on technology."}),
  ];
  assert.deepEqual(new Set(curateCategory(stories,"tech",now)),new Set(stories.slice(0,4)));
});
test("Boxing Day: sport names and meaningful match developments can be provided by the lead",()=>{
  const team=story("Pat Cummins and Josh Hazlewood confirmed starters as Aussies make four changes for Boxing Day Test",{age:20,summary:"The two bowlers are in Australia's cricket XI."});
  const bbl=story("Matt Hennig helps Renegades to victory over Hurricanes",{age:21,summary:"A Big Bash League cricket win for Melbourne."});
  const gossip=story("Sport's biggest stories ranked from worst to best",{age:1,summary:"A ranking of cricket and tennis stories."});
  assert.deepEqual(new Set(curateCategory([team,bbl,gossip],"sports",now)),new Set([team,bbl]));
});
test("source count alone cannot determine age, relevance or filler eligibility",()=>{
  const title="Sale of Meta smart glasses banned in Netherlands";
  for(const age of [5,27,40]) for(const outlets of [1,3]) assert.equal(curateCategory([story(title,{age,outlets})],"tech",now).length,1);
  for(const outlets of [1,3]) {
    assert.equal(curateCategory([story("A pub's Christmas cocktail",{outlets})],"tech",now).length,0);
    assert.equal(curateCategory([story("10 best smartphones of the year",{outlets})],"tech",now).length,0);
  }
});
test("48-hour fallback never displaces a full budget of current stories",()=>{
  const fresh=Array.from({length:8},(_,i)=>story("AI research discovers new result "+i,{age:5}));
  const older=story("National space mission announced",{age:42,outlets:3});
  assert.deepEqual(new Set(curateCategory([...fresh,older],"tech",now)),new Set(fresh));
  assert.ok(curateCategory([older],"tech",now).includes(older));
});
test("clear general-news technology or sport belongs in topical tabs; incidental references should not reroute",()=>{
  assert.deepEqual(routeArticle({title:"AI models solve a new research problem",desc:"Research advance"},"top"),["top","tech"]);
  assert.deepEqual(routeArticle({title:"Australia confirms Boxing Day Test lineup",desc:"New cricket team"},"top"),["top","sports"]);
  assert.deepEqual(routeArticle({title:"An Australian scientist discusses a family holiday",desc:"Related articles: AI models announced"},"top"),["top"]);
  assert.deepEqual(routeArticle({title:"Family explores a new cafe",desc:"A relative works in AI research"},"top"),["top"]);
});
test("single-source significant news can extend the busy-day budget",()=>{
  const stories=Array.from({length:25},(_,i)=>story("Major international ceasefire agreement announced "+i));
  assert.equal(curateCategory(stories,"top",now).length,16);
});
test("the prediction and confirmation of the same lineup do not use two cards",()=>{
  const a=story("Pat Cummins and Josh Hazlewood confirmed starters as Aussies make four changes for Boxing Day Test",{age:8,summary:"Australian cricket lineup confirmed."});
  const b=story("Clues dropped as Pat Cummins and Josh Hazlewood firm for Boxing Day return",{age:27,summary:"The cricket squad was expected to return."});
  assert.deepEqual(curateCategory([a,b],"sports",now),[a]);
});

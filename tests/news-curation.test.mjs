import test from "node:test";
import assert from "node:assert/strict";
import {curateCategory} from "../scripts/news-curation.mjs";

const now = Date.parse("2026-12-23T20:12:00Z");
let id=0;
const story = (headline, {age=1, outlets=1}={}) => ({
  id:id++,headline,ts:now-age*3600000,summary:"Publisher excerpt",
  sources:Array.from({length:outlets},(_,i)=>({outlet:"Outlet "+i,title:headline,link:"https://example.com/"+id+"/"+i}))
});
const titles = stories => stories.map(story=>story.headline);
test("selects significant recent single-publisher and corroborated coverage rather than viral and ad filler",()=>{
  const major=story("Australian parliament passes emergency energy legislation");
  const multi=story("National electricity blackout disrupts Melbourne and Sydney",{outlets:3});
  const viral=story("Welsh priest goes viral for his good looks after Christmas service",{outlets:3});
  const filler=story("10 best gifts you can buy before Christmas");
  const stale=story("RBA interest rate ruling yesterday", {age:33});
  const selected=curateCategory([viral,major,multi,filler,stale],"top",now);
  assert.deepEqual(new Set(selected),new Set([major,multi]));
  assert.equal(selected[0],multi);
});
test("keeps a major corroborated event from yesterday, not old ordinary or stale reporting",()=>{
  const major=story("Major international ceasefire agreement announced",{age:31,outlets:3});
  const small=story("New Australian housing policy proposal",{age:29});
  const stale=story("National blackout",{age:37,outlets:4});
  assert.deepEqual(curateCategory([major,small,stale],"top",now),[major]);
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

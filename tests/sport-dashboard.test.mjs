import test from "node:test";
import assert from "node:assert/strict";
import "../js/sport-dashboard.js";
const api=globalThis.MorningBriefSportDashboard;
const now=Date.parse("2026-12-31T00:00:00Z");
const league=(key,type="match")=>({key,type,label:key});
const cricket=(id,date,status,summary="")=>({id,date,status,summary,competitors:[{displayName:"Sydney Sixers",abbreviation:"SS",score:"145/5"},{displayName:"Sydney Thunder",abbreviation:"ST",score:"147/4"}]});
const match=(id,date,state,description="")=>({id,date,status:{type:{state,description}},competitions:[{competitors:[{team:{shortDisplayName:"Arsenal",abbreviation:"ARS"},score:"2"},{team:{shortDisplayName:"Chelsea",abbreviation:"CHE"},score:"1"}]}]});
test("all sports get a compact card, including off-season or unavailable leagues",()=>{
 const boards=[{lg:league("afl"),events:[]},{lg:league("bbl","cricket"),events:[cricket("b1","2026-12-30T11:00Z","post"),cricket("b2","2026-12-31T08:00Z","pre")]},{lg:league("epl"),events:[],incomplete:true}];
 const {cards,agenda}=api.summarize(boards,now,"Australia/Sydney");
 assert.equal(cards.length,3);assert.equal(cards[0].next,null);assert.equal(cards[2].incomplete,true);assert.equal(cards[1].latest.result,"SS 145/5 · ST 147/4");assert.equal(cards[1].next.title,"SS v ST");assert.equal(agenda.length,1);
});
test("today is local time, preceding finals are not upcoming, cancelled games never show as next",()=>{
 const e=[match("late","2026-12-31T14:00Z","pre"),match("early","2026-12-31T08:00Z","pre"),match("old","2026-12-30T10:00Z","pre"),match("cancel","2026-12-31T01:00Z","pre","Cancelled"),match("final","2026-12-30T08:00Z","post")];
 const {cards,agenda}=api.summarize([{lg:league("epl"),events:e}],now,"Australia/Sydney");
 assert.equal(cards[0].next.id,"early");assert.equal(cards[0].latest.id,"final");assert.deepEqual(agenda.map(e=>e.id),["early"]);
});
test("a live event started yesterday remains live and is prioritised",()=>{
 const {cards,agenda}=api.summarize([{lg:league("cricket","cricket"),events:[cricket("live","2026-12-30T02:00Z","in"),cricket("future","2026-12-31T10:00Z","pre")]}],now,"Australia/Sydney");
 assert.equal(cards[0].live.length,1);assert.equal(agenda[0].id,"live");
});
test("F1 uses the race competition, not practice state or date",()=>{
 const lg=league("f1","race");
 const e={id:"race",name:"Australian Grand Prix",date:"2026-12-29T00:00Z",competitions:[{type:{text:"Practice"},date:"2026-12-29T00:00Z",status:{type:{state:"post"}}},{type:{text:"Race"},date:"2026-12-31T03:00Z",status:{type:{state:"pre"}}}]};
 assert.equal(api.normalize(e,lg).state,"pre");assert.equal(api.normalize(e,lg).time,Date.parse("2026-12-31T03:00Z"));
});
test("favourites match team IDs and Sydney aliases without inventing unavailable matches",()=>{
 const b={lg:league("afl"),events:[{id:"swans",date:"2026-12-31T10:00Z",status:{type:{state:"pre"}},competitions:[{competitors:[{team:{id:"42",shortDisplayName:"Sydney",abbreviation:"SYD"}},{team:{id:"43",shortDisplayName:"Collingwood",abbreviation:"COL"}}]}]}]};
 assert.equal(api.favoriteGames(b,{id:"SYD",name:"Sydney Swans"},now)[0].id,"swans");
 assert.equal(api.favoriteGames(b,{id:"43",name:"Collingwood"},now)[0].id,"swans");
 assert.deepEqual(api.favoriteGames(b,{id:"99",name:"Other"},now),[]);
 assert.equal(api.teamsForBoard(b).length,2);
});
test("soccer packed agenda does not push BBL or a different sport out of overview",()=>{
 const agenda=[...Array.from({length:8},(_,i)=>({key:"epl",id:"e"+i})),{key:"bbl",id:"b1"},{key:"cricket",id:"c1"}];
 assert.deepEqual(api.compactAgenda(agenda).map(e=>e.id),["e0","e1","b1","c1"]);
});
test("a scheduled fixture ignores provider placeholder scores while a final preserves winner",()=>{
  const lg=league("epl"), fixture=match("next","2027-01-02T03:00Z","pre");
  assert.equal(api.normalize(fixture,lg).result,"");
  assert.deepEqual(api.normalize(fixture,lg).teams.map(t=>t.score),["",""]);
  const final=match("done","2026-12-30T11:00Z","post");
  final.competitions[0].competitors[0].winner=true;
  assert.equal(api.normalize(final,lg).teams[0].winner,true);
  assert.equal(api.normalize(final,lg).teams[0].score,"2");
});

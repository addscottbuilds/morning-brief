import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { editorialEvidence } from "../scripts/news-editorial.mjs";
import { clusterCategory } from "../scripts/news-clustering.mjs";
import { curateCategory, curateEdition, routeArticle, NEWS_CATEGORIES } from "../scripts/news-curation.mjs";
import { history, rankingBaseline } from "../scripts/source-state.mjs";

const now = Date.parse("2027-01-01T19:16:00Z"), hour = 3600000;
const article = (title, key, age = 6, desc = "") => ({
  title, desc, ts: now - age*hour, outlet: "Agency "+key, lean: "centre",
  link: "https://example.org/"+key, nativeCategory:"top",
  categories: routeArticle({title,desc},"top"),
});
const cluster = items => clusterCategory(items,{includeRouting:true});
const previous = stories => ({generatedAt:new Date(now-13*hour).toISOString(),
  news:{categories:[{key:"top",stories}]}});

test("sports metaphors and police reports do not establish geopolitics or public policy", () => {
  const football = editorialEvidence("Inside BYU’s Atlanta invasion: Family, football, a Waffle House and a dream of taking down Georgia");
  assert.ok(!football.top && !football.internationalImpact);
  assert.ok(!editorialEvidence("Football fans start their invasion of Atlanta").internationalImpact);
  assert.ok(editorialEvidence("Parliament approves major police reforms").isPolitical);
  const chase = editorialEvidence("Person dead and major police hunt underway following incident in WA");
  assert.ok(!chase.top && !chase.isPolitical);
  assert.ok(editorialEvidence("Major policies on housing introduced in parliament").isPolitical);
  assert.ok(editorialEvidence("New policy on federal housing announced").isPolitical);
  assert.ok(editorialEvidence("Troops cross the border in military invasion").internationalImpact);
});

test("employment rulings, travel and genuine technical developments go to the right desks", () => {
  const ruling = "Pimlico Plumbers used workaround to avoid classing engineers as workers, tribunal finds";
  const evidence = editorialEvidence(ruling);
  assert.ok(evidence.isBusiness && !evidence.isTech && !evidence.majorScience);
  const travel = "Britons’ holiday plans clouded by Iran war, AI and climate crisis";
  assert.ok(!editorialEvidence(travel,"Travel firms report a drop in bookings as war, AI and prices concern travellers").isAI);
  assert.ok(editorialEvidence("Engineers test new semiconductor laser with 20% more power").isTech);
  assert.ok(editorialEvidence("China proposes law to curb runaway AI models").isAI);
  assert.ok(!curateCategory(cluster([article("The iPhone is turning 20: share your memories","memories")]),"tech",now).length);
});

test("a publisher’s opinion label survives selection and cannot displace straight reporting in Top", () => {
  const opinion=article("Canada imposes major tariffs on US cars","opinion/trade");
  assert.equal(MBStory.kind(opinion),"Commentary");
  assert.equal(curateCategory(cluster([opinion]),"top",now).length,0);
  const report={...opinion,outlet:"Local news",link:"https://local.example/news/trade",ts:now-7*hour};
  assert.equal(cluster([opinion,report])[0].leadUrl,report.link);
  assert.equal(MBStory.kind({...report,link:"https://local.example/news?next=/opinion/trade"}),"");
});

test("recent, completed community achievements qualify without admitting plans or trauma", () => {
  const rows=[
    ["Wildcats breeding for the first time in a century",""],
    ["Student leads repairs on a historic instrument","A student has helped bring a church organ back to life."],
    ["Band raises more than $500,000 for charity",""],
    ["Deforestation in two ecosystems slows to lowest level on record",""],
    ["Middle school project completes 197-day trip",""],
    ["Landowners protect threatened species","Farmers committed their properties to conservation."],
  ];
  for (const [title,desc] of rows) assert.ok(routeArticle({title,desc},"good").includes("good"),title);
  for (const title of ["Students hope to raise $500,000 for charity","Student project aims to complete a voyage",
    "Wildcats breeding for the first time in a century after fatal crash","Deforestation could reach a record low"])
    assert.ok(!routeArticle({title},"good").includes("good"),title);
});

test("only changed facts on a newer lead qualify as a development, even across reruns", () => {
  const old = article("Australian parliament passed housing bill for 500 homes","bill",18);
  const prior = previous(cluster([old]));
  const baseline = rankingBaseline(prior,now);
  const check = (item, expected) => {
    const stories=cluster([item]);
    history(stories,prior,now,baseline);
    assert.equal(stories[0].continuity,expected);
    assert.equal(curateCategory(stories,"top",now).length,1);
    const selected = curateEdition(stories,NEWS_CATEGORIES,now)[0].stories[0];
    assert.ok(selected && !("continuity" in selected));
  };
  assert.equal(MBStory.facts({headline:"Approved for 1,200 homes in 2027"}),MBStory.facts({headline:"1200 homes approved"}));
  check(old,"repeat");
  check({...old, title:"Housing bill for 500 homes passed by Australian parliament",ts:now-hour},"repeat");
  check({...old, title:"Australian parliament passed housing bill for 700 homes",ts:now-hour},"developing");
  check({...old, title:"Australian parliament passed housing bill for 700 homes",ts:now-19*hour},"repeat");
  const rerun = {generatedAt:new Date(now).toISOString(),news:{categories:[],rankingBaseline:baseline}};
  assert.deepEqual(rankingBaseline(rerun,now+hour),baseline);
  assert.deepEqual(rankingBaseline(rerun,now+24*hour).reports,{});
  assert.ok(!JSON.stringify(baseline).includes("example.org"));
});

test("ranking changes order without excluding exclusives or demoting current hazards", () => {
  const story=cluster([article("Australian parliament passes new housing laws","housing",17)])[0];
  const again={...story,continuity:"repeat"}, changed={...story,continuity:"developing"};
  assert.deepEqual(curateCategory([again,story,changed],"top",now),[changed,story,again]);
  const cyclone=cluster([article("Cyclone warning for Queensland","storm",17)])[0];
  const ongoing={...cyclone,continuity:"repeat"};
  assert.equal(curateCategory([ongoing,cyclone],"top",now)[0],ongoing);
});

test("the reader does not mark unchanged cards from the previous brief New", () => {
  const code=readFileSync(new URL("../js/reading.js",import.meta.url),"utf8");
  const el=()=>({replaceChildren(){},append(){}});
  const context={MBStory,document:{getElementById:el,createElement:el},
    window:{},MBStore:{list:key=>key==="mb_last_brief"?[["same",""]]:[],setItem(){}}};
  vm.runInNewContext(code,context);
  const stories=["same","fresh"].map((eventId,id)=>({id,eventId,headline:"A news event"}));
  assert.deepEqual([...context.window.MBReading.prepare([{key:"top",stories}])],[1]);
});

test("Good News separates the quiet-day fallback from new achievements", () => {
  const old=article("Hospital volunteers raised $400,000 for charity","old",42);
  const fresh=article("Band raises $500,000 for charity","new",2);
  const choose=items=>{
    const stories=cluster(items);
    stories.find(s=>s.leadUrl===old.link).seenEarlier=true;
    return curateEdition(stories,NEWS_CATEGORIES,now).find(c=>c.key==="good").stories;
  };
  assert.equal(choose([old])[0].catchUp,true);
  assert.deepEqual(choose([fresh,old]).map(x=>x.leadUrl),[fresh.link]);
});

test("a day-old lead gives way to fresh reporting while a column stays secondary", () => {
  const title="Australian government passes new housing laws for 500 homes";
  const earlier={...article(title,"earlier",28),outlet:"ABC News"};
  const newer=article(title,"newer",1);
  const column={...article(title,"opinion/follow",0),outlet:"AFR"};
  const reports=cluster([earlier,newer,column]);
  assert.equal(reports.length,1);
  assert.equal(reports[0].leadUrl,newer.link);
  assert.equal(reports[0].sources.length,3);
});

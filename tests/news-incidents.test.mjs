import test from "node:test";
import assert from "node:assert/strict";
import {clusterCategory, sameStory} from "../scripts/news-clustering.mjs";
import {curateEdition, NEWS_CATEGORIES, routeArticle} from "../scripts/news-curation.mjs";
import {editorialEvidence} from "../scripts/news-editorial.mjs";
import {editorialChecks, feedHeadline} from "../scripts/news-quality.mjs";
import {history} from "../scripts/source-state.mjs";

const now = Date.parse("2027-01-02T09:00:00+11:00");
const hour = 3600000;
const sbs = "Chemist Warehouse says customer data stolen in cyber attack, shuts down website";
const afr = "Chemist Warehouse customers hit by cybersecurity breach";
const mail = "Chemist Warehouse pulls website offline 'until further notice' after the personal details of 4,300 customers are accessed in data breach - as a string of household name retailers face a fresh wave of cyber-attacks";
const abc = "Data stolen as cyber breaches impact mycar, Peter Alexander and Smiggle";
const seven = "Smiggle, Mycar, and WA’s FuelWatch targeted in concerning cyberattacks";
const peter = "Peter Alexander reveals customer information taken during cyber breach";

function article(title, outlet, nativeCategory="top", ts=now-hour) {
  const item = {title, outlet, nativeCategory, ts, lean:"centre", desc:"",
    link:"https://example.org/" + encodeURIComponent(outlet)};
  return {...item, categories:routeArticle(item, nativeCategory)};
}
const group = items => clusterCategory(items,{includeRouting:true});
const edition = groups => curateEdition(groups, NEWS_CATEGORIES, now);
const cards = categories => categories.flatMap(c=>c.stories);

test("2 January 08:00 and 09:00 disclosures keep three publishers on one card regardless of desk or order",()=>{
  for (const [desk, headline] of [["top",mail.slice(0,200)],["tech",mail.slice(0,200)],["tech",mail]]) {
    const reports = [
      article(sbs,"SBS News","top",1798789183000),
      article(afr,"AFR",desk,1798780210000),
      article(headline,"Daily Mail Australia","tech",1798791975000)
    ];
    for (const items of [reports,[...reports].reverse()]) {
      const groups = group(items);
      assert.equal(groups.length,1);
      const output = edition(groups);
      assert.equal(cards(output).length,1);
      assert.deepEqual(new Set(output[0].stories[0].sources.map(a=>a.link)),new Set(items.map(a=>a.link)));
      assert.deepEqual(editorialChecks(output),[]);
    }
    // Even independently clustered feeds cannot take two slots.
    assert.equal(cards(edition(reports.flatMap(item => group([item])))).length,1);
  }
});

test("a partial early bulletin cannot split the five mutually matching disclosure reports",()=>{
  const reports = [
    article("Cyberattack latest: Chemist Warehouse shuts website, confirms sensitive customer data stolen in latest cyberbreach","7News","top",1798772431000),
    article(afr,"AFR","business",1798780210000),
    article("Chemist Warehouse says customer data stolen in cyber-attack as it shuts down website","Guardian AU Business","business",1798786696000),
    article(sbs,"SBS News","top",1798789183000),
    article(mail,"Daily Mail Australia","top",1798791975000)
  ];
  // Synthetic bulletin with partial lexical overlap. It should neither
  // partition an established incident nor count as a confirming source.
  const early = article("Chemist Warehouse shuts website after thousands of customers affected","Bulletin","top",1798772400000);
  early.desc = "The website has been replaced with a landing page that includes the message: ‘we’ll be back’.";
  for (const input of [[early,...reports],[early,...reports].reverse()]) {
    const output = cards(edition(group(input)));
    assert.equal(output.length,1);
    assert.deepEqual(new Set(output[0].sources.map(x=>x.outlet)),new Set(reports.map(x=>x.outlet)));
  }
});

test("a matching outlet name cannot merge unrelated victims or later outcomes",()=>{
  const a = article(sbs,"SBS");
  for (const title of [
    sbs.replace("Chemist Warehouse","Peter Alexander"),
    sbs.replace("customer","staff"),
    "Chemist Warehouse says customer data stolen in a second cyber attack",
    "Chemist Warehouse website restored after customer data stolen in cyber attack",
    "Chemist Warehouse reports lost sales after customer data stolen in cyber attack",
    "Regulator investigates Chemist Warehouse after customer data stolen in cyber attack",
    "Chemist Warehouse denies customer data stolen in cyber attack",
    "Chemist Warehouse confirms hack prevented before customer data stolen",
    "Chemist Warehouse cuts prices for 4,300 customers",
  ]) {
    const b = article(title,"ABC");
    assert.equal(sameStory(a,b),false,title);
    assert.equal(sameStory(b,a),false,title);
  }
  assert.equal(sameStory(a,article(afr,"AFR","tech",now-40*hour)),false);
  const other = [sbs,afr].map((h,i)=>article(h.replace("Chemist Warehouse","Example Health"),"Outlet"+i));
  assert.equal(group(other).length,1);
});

test("overlapping retail roundups compete for space without joining sources or linking unrelated victims",()=>{
  const items = [article(abc,"ABC Business"), article(seven,"7News"), article(peter,"Other")];
  const groups = group(items);
  assert.equal(groups.length,3);
  const selected = cards(edition(groups)).filter(s=>[abc,seven].includes(s.headline));
  assert.equal(selected.length,1);
  assert.equal(selected[0].sources.length,1);
  const fuel = article("FuelWatch says customer data stolen in cyber attack","Local");
  assert.equal(group([...items,fuel]).length,4);
  assert.ok(cards(edition(group([fuel,items[0]]))).some(s=>s.headline===fuel.title));
});

test("the safety boost needs harm, disruption, actionable warnings or scale",()=>{
  for (const title of ["Company updates cybersecurity handbook","New software patch fixes a cybersecurity bug",
    "Top cyber spy agency issues rare AI threat warning to business",
    "Retailer denies customer data stolen in cyber attack","Cybersecurity training on data breach prevention"]) {
    const e = editorialEvidence(title);
    assert.equal(e.safety,false,title);
    assert.equal(e.top,false,title);
  }
  for(const title of [sbs,peter,abc,"Government services go offline over cyber attack risk",
    "Cyberattack warning issued to customers","Hospital software flaw actively exploited in cyber attacks",
    "Queensland on alert as tropical low threatens to become cyclone"])
    assert.equal(editorialEvidence(title).safety,true,title);
  assert.ok(editorialEvidence(afr,"The pharmacy giant said 4300 customers were affected.").safety);
  assert.equal(cards(edition(group([article(sbs,"SBS")]))).length,1);
});

test("documented scale and sustained service failures count before a loss estimate is available",()=>{
  for (const h of [
    "Google suffers cyberattack as hackers breach system used by 130 million Americans",
    "Big scientific publisher down for five days due to cybersecurity incident",
    "Hospital systems unavailable for hours after ransomware attack",
    "Hackers breach critical infrastructure"
  ]) assert.ok(editorialEvidence(h).safety,h);
  for (const h of [
    "Google adds cybersecurity training to system used by 130 million Americans",
    "Publisher plans cybersecurity workshops for five days",
    "Hackers prevented from breaching critical infrastructure"
  ]) assert.equal(editorialEvidence(h).safety,false,h);
});

test("normal news titles keep the closing words and oversized input ends cleanly",()=>{
  assert.equal(feedHeadline(mail),mail);
  assert.equal(feedHeadline("x".repeat(500)).length,500);
  assert.equal(feedHeadline("x".repeat(490)+" as a wave of cyber-attacks"),"x".repeat(490)+"…");
  assert.equal(feedHeadline("x".repeat(485)+" as a wave of cyber-attacks"),"x".repeat(485)+" as a wave…");
  const long = feedHeadline("😀".repeat(300));
  assert.ok(long.length<=500 && long.endsWith("…") && long.isWellFormed());
});

test("cross-tab and concentration checks give safe, non-mutating warnings",()=>{
  const rows = [
    {key:"top",stories:[sbs,abc,seven,"Third cyber attack on ::error:: banks"].map(headline=>({headline}))},
    {key:"tech",stories:[{headline:afr}]}];
  const original=structuredClone(rows);
  const issues=editorialChecks(rows);
  assert.ok(issues.includes("Top concentration cyber 4/4"));
  assert.ok(issues.includes("Possible duplicate top #1 / tech #1"));
  assert.ok(issues.includes("Possible duplicate top #2 / top #3"));
  assert.ok(issues.every(x=>!x.includes("::")));
  assert.deepEqual(original,rows);
  const clean=rows[0].stories.slice(0,2);
  assert.deepEqual(editorialChecks([{key:"top",stories:clean}]),[]);
  const link="https://example.org/report";
  assert.equal(editorialChecks([{key:"top",stories:clean.map((s,i)=>({...s,sources:[{link:link+"?utm_source="+i}]}))}]).length,1);
});

test("joining reports preserves the lead's old ID and splitting an old group separates read states",()=>{
  const a = article(sbs,"SBS News"), b = article(afr,"AFR","tech",now);
  const original = [a,b].map((item,i)=>({...group([item])[0],eventId:"old"+i}));
  const previous = {generatedAt:new Date(now-hour).toISOString(),news:{categories:[{key:"top",stories:original}]}};
  const combined = group([a,b]);
  history(combined,previous,now);
  assert.equal(combined[0].eventId,combined[0].leadUrl===a.link?"old0":"old1");
  const x=article(abc,"ABC Business"), y=article(peter,"7News");
  const old = group([x])[0];
  history([old],{},now);
  old.sources.push(y);
  previous.news.categories[0].stories=[old];
  for (const pair of [[x,y],[y,x]]) {
    const split=pair.map(s=>group([s])[0]);
    history(split,previous,now);
    assert.notEqual(split[0].eventId,split[1].eventId);
    assert.equal(split.find(s=>s.headline===abc).eventId,old.eventId);
  }
});

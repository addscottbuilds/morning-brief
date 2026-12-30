import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clusterCategory, sameStory, publisherKey } from "../scripts/news-clustering.mjs";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/news-regression-2026-12-24.json", import.meta.url)));
const titles = group => group.sources.map(source => source.title);
const pair = (a,b) => sameStory(a,b);
const separate = items => {
  const stories = clusterCategory(items);
  assert.equal(stories.length, items.length);
  assert.ok(stories.every(s => s.sources.length === 1 && !s.hasBothSides));
};

test("Dec 24: the priest, Russell Brand and Christmas social media story are not the same event", () => separate(fixture.top[0]));
test("Dec 24: separate Sydney-Hobart features, and unrelated policy announcements from the same meeting", () => {
  separate(fixture.top[2]);
  separate(fixture.top[3]);
});
test("Dec 24: the same movie name does not establish the same story; trailers aren't sufficient either", () => {
  separate(fixture.entertainment[0]);
  separate(fixture.entertainment[1]);
});
test("Dec 24: morning and previous-session market reports remain separate", () => separate(fixture.business[0]));
test("Dec 24: genuine coverage across publishers remains joined", () => {
  for (const items of [fixture.top[1], fixture.tech[0], fixture.business[1], fixture.sports[1], fixture.entertainment[2]]) {
    const stories = clusterCategory(items);
    assert.equal(stories.length, 1, items.map(x => x.title).join(" | "));
    assert.equal(stories[0].sources.length, items.length);
    assert.deepEqual(new Set(titles(stories[0])), new Set(items.map(x => x.title)));
  }
});
test("Dec 24: distinct tennis story is excluded from the genuine doping story", () => {
  const stories = clusterCategory(fixture.sports[0]);
  assert.equal(stories.length, 2);
  assert.ok(stories.some(s => s.sources.length === 2 && s.sources.every(x => /doping/.test(x.title))));
});
const article = (i, title, desc = "", extra = {}) => ({
  title, desc, outlet: "Publisher " + i, lean: i % 2 ? "left" : "right",
  link: "https://example.com/" + i, ts: 100 + i, ...extra,
});
test("complete linkage rejects a bridge that overlaps two different events", () => {
  const a = article(0, "New coastal rail station opens at Bayside with electric trains", "Bayside station opens for passengers after years of construction.");
  const b = article(1, "Electric trains at Bayside station open as coastal rail station welcomes passengers; rival airport rail station opens", "Bayside station welcomes passengers and airport rail station opens for travellers.");
  const c = article(2, "Rival airport rail station opens to travellers", "Airport rail station opens for travellers at the terminal.");
  assert.ok(pair(a,b));
  assert.ok(pair(b,c));
  assert.equal(pair(a,c), false);
  const groups = clusterCategory([a,b,c]);
  assert.equal(groups.length, 2);
  assert.ok(groups.every(g => g.sources.length < 3));
  assert.deepEqual(clusterCategory([c,b,a]), groups);
});
test("retains all fresh editorial stories, including single-publisher reporting past the old limits", () => {
  const items = Array.from({length: 80}, (_, i) => article(i, "Discovery " + String(i) + " — unique subject " + String.fromCharCode(0x400+i), "",
    { outlet: "One publisher" }));
  // Different article URLs/titles and no supporting event overlap.
  const stories = clusterCategory(items);
  assert.equal(stories.length, 80);
  assert.equal(stories[0].ts, 179);
  assert.equal(stories.at(-1).ts, 100);
});
test("canonical duplicates merge and retain only the latest article per outlet", () => {
  const a = article(1, "Regional council approves library redesign", "A new library is approved.", { link: "https://www.example.com/library?utm_source=rss" });
  const b = {...a, title:"New library approved by council", ts: 999, link: "https://example.com/library?utm_source=homepage"};
  assert.equal(clusterCategory([a,b]).length,1);
  assert.equal(clusterCategory([a,b])[0].sources[0].title,b.title);
});
test("clearly labelled advertising and missing article links are not news", () => {
  const stories = clusterCategory([article(1,"Sponsored: Shop our offers"),article(2,"A genuine new research result"),article(3,"Missing link","",{link:""}),article(4,"Advertorial - Buy this now")]);
  assert.equal(stories.length,1);
  assert.equal(stories[0].headline,"A genuine new research result");
});
test("same person plus related headlines appended to a listicle must not merge", () => {
  separate([
    article(1, "Hollywood remembers extraordinary Clint Eastwood after death aged 96", "Arnold Schwarzenegger is among the stars paying tribute to the acclaimed actor and director."),
    article(2, "Clint Eastwood's 10 best movies, from Dirty Harry to Unforgiven", "The late Hollywood icon acted in and directed memorable action films. Clint Eastwood dies aged 96. Arnold Schwarzenegger leads tributes."),
  ]);
});
test("publisher news surfaces before secondary features without removing either", () => {
  const s=clusterCategory([article(4,"10 best movies of the year"),article(1,"Regional council adopts climate plan")]);
  assert.equal(s.length,2);
  assert.equal(s[0].headline,"Regional council adopts climate plan");
});

test("Boxing Day: identical publisher articles routed from multiple feeds count once",()=>{
  const a=article(1,"Sale of Meta smart glasses banned in Netherlands","Meta said it would appeal.",{outlet:"BBC Tech"});
  const b={...a,outlet:"BBC World",link:"https://example.com/bbc-duplicate"};
  const c=article(2,"Dutch court bans sale of Meta smart glasses over personal privacy concerns","The Dutch court ruled on the sale of the product.",{outlet:"Guardian Tech"});
  const d=article(3,"Meta ordered to stop selling smart glasses in the Netherlands","A Dutch court ordered the company to halt sales.",{outlet:"The Verge"});
  const e=article(4,"Smart glasses privacy concerns rise after Netherlands survey","Meta glasses featured in the survey.");
  const groups=clusterCategory([a,b,c,d,e]);
  assert.equal(groups.length,2);
  assert.equal(groups.find(g=>g.sources.length>1).sources.length,3);
});
test("Boxing Day: same competition withdrawal matches, unrelated team selection remains separate",()=>{
  const a=article(1,"Former world No.4 Jack Draper withdraws from Australian Open","The 25-year-old was set to return from injury.");
  const b=article(2,"Jack Draper to miss Australian Open as he continues recovery from arm injury","Jack Draper will miss the upcoming Australian Open.");
  const c=article(3,"Draper will not make injury comeback in Australia","Jack Draper decides against making a January comeback from injury at Australian Open.");
  assert.equal(clusterCategory([a,b,c]).length,1);
  const injury=article(4,"Matt Renshaw ruled out of Boxing Day Test as Cummins and Hazlewood near return","Renshaw will miss the Test due to injury.");
  const lineup=article(5,"Pat Cummins and Josh Hazlewood confirmed starters as Aussies make four changes for Boxing Day Test","Captain Pat Cummins and Josh Hazlewood confirmed starters.");
  assert.equal(sameStory(injury,lineup),false);
});
test("same Christmas address and AI warning joins, unrelated royal event does not",()=>{
  const a=article(1,"King Charles warns of artificial intelligence dangers in historic Christmas address","The message warned of AI risks.");
  const b=article(2,"King’s Christmas address warns against letting white heat of AI eclipse light of humanity","The address discussed AI.");
  const c=article(3,"King Charles visits children after Christmas address","The visit took place at a hospital.");
  assert.equal(sameStory(a,b),true);
  assert.equal(sameStory(a,c),false);
});

test("Queensland's first cyclone of the season is one event, not two news cards",()=>{
  const a={ title:"First cyclone of the season heads for Queensland as Victoria and SA brace for catastrophic bushfire danger",desc:"Queenslanders are bracing for their first cyclone of the season.",link:"https://example.com/guardian",outlet:"Guardian Australia",lean:"left",ts:Date.now() };
  const b={ title:"Residents warned as Australia's first cyclone of the season develops",desc:"Cyclone Owen is expected to impact the far north Queensland coast on Sunday and Monday.",link:"https://example.com/sbs",outlet:"SBS News",lean:"centre",ts:Date.now() };
  const c={ title:"Fire crews prepare for catastrophic bushfire danger in Victoria and SA",desc:"Fire risks are forecast across South Australia and Victoria.",link:"https://example.com/abc",outlet:"ABC News",lean:"centre",ts:Date.now() };
  assert.equal(clusterCategory([a,b]).length,1);
  assert.equal(clusterCategory([a,b,c]).length,2);
});

test("Dec 30: unrelated products in same retailer holiday sale do not merge",()=>{
  const a=article(1,"Price plummets on exceptional Ninja Luxe Cafe Premier Espresso Machine in Amazon Boxing Day sale","Top rated Ninja machine at a discount in the Amazon sale.");
  const b=article(2,"Best-selling robot vacuum is currently on sale with 76 per cent off in Amazon Australia's HUGE Boxing Day sale","The top-rated robot vacuum is available at a deep discount.");
  assert.equal(sameStory(a,b),false);
  assert.equal(clusterCategory([a,b]).length,2);
  const recall=article(3,"Ninja Luxe Cafe espresso machine recalled over overheating risk","The manufacturer advised users to check the recall notice.");
  assert.equal(sameStory(a,recall),false);
});
test("same withdrawn Anthropic fraud-prevention test matches across headline variants, not unrelated security fixes",()=>{
  const a=article(1,"Anthropic pulls hidden tracking code after user backlash","The tool, described as a fraud prevention test, gathered details including users’ security settings and covertly sent that information back to Anthropic.");
  const b=article(2,"Anthropic turns off cybersecurity test after AI scanned users’ desktops","Independent researchers discovered Umber Finch tool was quietly collecting information from some Claude accounts. Anthropic turned off a fraud-prevention test from Claude Desktop.");
  const c=article(3,"Anthropic disables experimental safety feature","A new safety filter was withdrawn after problems with accuracy.");
  assert.equal(sameStory(a,b),true);
  assert.equal(sameStory(a,c),false);
  const d=article(4,"Anthropic pulls hidden Claude Desktop device check after privacy backlash","The controversy erupted after a pseudonymous developer published the module’s technical analysis on GitHub.");
  assert.equal(sameStory(a,d),true);
  assert.equal(sameStory(b,d),true);
  assert.equal(clusterCategory([a,b,c,d]).length,2);
});
test("Science X sister publications and specialist feed sections are not additional independent publishers",()=>{
  assert.equal(publisherKey("Phys.org Physics"),publisherKey("Phys.org Space"));
  assert.equal(publisherKey("Phys.org Physics"),publisherKey("Tech Xplore Robotics"));
  assert.equal(publisherKey("Tech Xplore Energy"),publisherKey("Tech Xplore Materials"));
  assert.notEqual(publisherKey("Tech Xplore Energy"),publisherKey("IEEE Spectrum"));
});
test("specific fusion facility milestone groups distinct source wording without mixing experiments",()=>{
 const a=article(1,"China’s SWORD plasma device boosts particle flux 10× for fusion reactor testing","The facility tests candidate materials.");
 const b=article(2,"China's Plasma Device Advances Material Testing for artificial sun","The SWORD device achieved a tenfold increase in particle flux.");
 const c=article(3,"China's HH70 sets new fusion plasma duration record","The experimental tokamak sustained plasma for 19,835 seconds.");
 const d=article(4,"HH70 sustains plasma for 11,339 seconds","The earlier experiment sustained superhot plasma for over three hours.");
 assert.equal(sameStory(a,b),true);
 assert.equal(sameStory(a,c),false);
 assert.equal(sameStory(c,d),false);
});

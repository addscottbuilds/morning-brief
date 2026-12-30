import test from "node:test";
import assert from "node:assert/strict";
import {curateCategory, routeArticle, curateEdition, GOOD_NEWS_LOOKBACK_HOURS, NEWS_CATEGORIES} from "../scripts/news-curation.mjs";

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
  const selected=curateCategory([comment,significant],"top",now);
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
  assert.deepEqual(new Set(curateCategory(stories,"tech",now)),new Set([stories[1],stories[3]]));
  assert.deepEqual(new Set(curateCategory(stories,"ai",now)),new Set([stories[0],stories[2]]));
});
test("Boxing Day: ordinary sport reporting does not become Good News",()=>{
  const team=story("Pat Cummins and Josh Hazlewood confirmed starters as Aussies make four changes for Boxing Day Test",{age:20,summary:"The two bowlers are in Australia's cricket XI."});
  const bbl=story("Matt Hennig helps Renegades to victory over Hurricanes",{age:21,summary:"A Big Bash League cricket win for Melbourne."});
  const gossip=story("Sport's biggest stories ranked from worst to best",{age:1,summary:"A ranking of cricket and tennis stories."});
  assert.deepEqual(curateCategory([team,bbl,gossip],"good",now),[]);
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
  const fresh=Array.from({length:8},(_,i)=>story("Engineers develop new thermal cooling system "+i,{age:5}));
  const older=story("National space mission announced",{age:42,outlets:3});
  assert.deepEqual(new Set(curateCategory([...fresh,older],"tech",now)),new Set(fresh));
  assert.ok(curateCategory([older],"tech",now).includes(older));
});
test("clear general-news technology belongs in a topical tab; ordinary sport and incidental references should not reroute",()=>{
  assert.deepEqual(routeArticle({title:"AI models solve a new research problem",desc:"Research advance"},"top"),["top","ai"]);
  assert.deepEqual(routeArticle({title:"Australia confirms Boxing Day Test lineup",desc:"New cricket team"},"top"),["top"]);
  assert.deepEqual(routeArticle({title:"An Australian scientist discusses a family holiday",desc:"Related articles: AI models announced"},"top"),["top"]);
  assert.deepEqual(routeArticle({title:"Family explores a new cafe",desc:"A relative works in AI research"},"top"),["top"]);
});
test("single-source significant news can extend the busy-day budget",()=>{
  const stories=Array.from({length:25},(_,i)=>story("Major international ceasefire agreement announced "+i));
  assert.equal(curateCategory(stories,"top",now).length,16);
});

import {clusterCategory} from "../scripts/news-clustering.mjs";
const tabs = NEWS_CATEGORIES;
function article(title, nativeCategory, desc="", {outlet="ABC News",link,age=1}={}) {
  return { title, desc, nativeCategory, categories:routeArticle({title,desc},nativeCategory), outlet,
    lean:"centre", link:link||"https://example.com/"+id++, ts:now-age*3600000 };
}
const edition = items => curateEdition(clusterCategory(items,{includeRouting:true}),tabs,now);
const tab = (e,k) => e.find(c=>c.key===k).stories;
test("global grouping: Top wins, keeps sources from all sections, Tech backfills",()=>{
  const top=article("Australia announces national cyber security legislation","top","Federal parliament passes new cybersecurity rules.",{link:"https://example.com/law?utm_source=top"});
  const same=article(top.title,"tech",top.desc,{link:"https://example.com/law?utm_source=tech",outlet:"ABC News"});
  const other=article("Australia announces national cyber security legislation","politics",top.desc,{outlet:"BBC World"});
  // Use deliberately distinct titles for separate stories.
  const fresh=[
    "Nvidia introduces compact AI accelerator",
    "Apple releases iPhone security patch",
    "Google unveils on-device language model",
    "Engineers test battery cooling systems",
    "Quantum computer corrects errors",
    "Spacecraft flies past distant comet",
    "Intel manufactures new semiconductor",
    "Robotic gripper handles fragile objects",
  ].map((title,i)=>article(title,"tech","Engineering research "+i,{outlet:"Ars Technica"}));
  const e=edition([top,same,other,...fresh]);
  const selected=tab(e,"top").find(s=>s.headline===top.title);
  assert.ok(selected);
  assert.equal(selected.sources.length,2);
  assert.equal(tab(e,"tech").length,6);
  assert.equal(tab(e,"ai").length,2);
  assert.ok(!tab(e,"tech").some(s=>s.headline===top.title));
  assert.ok(!tab(e,"politics").some(s=>s.headline===top.title));
  assert.equal(new Set(e.flatMap(c=>c.stories.map(s=>s.id))).size,e.flatMap(c=>c.stories).length);
  assert.ok(!("categoryKeys" in selected));
});
test("an event outside Top goes to one best fitting specialist tab, preserving the other tab's replacement",()=>{
  const chip=article("Nvidia's new AI chip increases company earnings","tech","Sales and company profits increased.");
  const same=article(chip.title,"business",chip.desc,{outlet:"Fox Business",link:chip.link});
  const business=article("Central bank cuts interest rates","business","Mortgage rates fall.");
  const e=edition([chip,same,business]);
  assert.equal(e.flatMap(c=>c.stories).filter(s=>s.headline===chip.title).length,1);
  assert.ok(tab(e,"business").some(s=>s.headline===business.title));
});
test("Good News focuses on concrete accomplishments, rejects ordinary sports, bad news and evergreen fluff",()=>{
  const good=[
    story("Bhutan becomes 48th nation to eradicate malaria"),
    story("Shelter dogs find new homes"),
    story("Scientists uncover ancient mosaic floor in Greece"),
    story("Wisconsin students can attend university tuition-free"),
    story("Teen donates 20,000 winter items to families"),
    story("L.A. Collects 3.3Bil Gallons of Water During Recent Storms–Equal to 5,000 Olympic-sized Pools"),
    story("Largest wind farm starts powering one million homes",{age:70}),
  ];
  const no=[
    story("Good News in History, December 27"),
    story("Annual report: Reasons to be Cheerful"),
    story("Doctors warn new cancer treatment could fail"),
    story("Scientists discover alarming new cancer risk"),
    story("Cricket team wins match in comfortable victory"),
    story("Gus Atkinson rescues England with bat in second Test",{summary:"The cricket team recovered from a deficit."}),
    story("Vinyl revival: UK record sales rise 10%"),
    story("Telstra services being restored after mobile user issue"),
    story("Government promises to restore forests"),
    story("Police recovered a body from river"),
    story("Seven-time snooker world champion faces bankruptcy threat"),
    story("The postcode lottery behind Australia’s summer power bills",{summary:"Some households could save hundreds."}),
    story("Colorado authorities arrest man over murder",{summary:"Investigators recovered evidence."}),
    story("Why we built a 40ft garden in the shape of a vulva",{summary:"The garden aims to save wildlife."}),
    story("Rescue workers fail to save motorists"),
    story("Volunteers rescue motorists from a frozen lake"),
    story("Bhutan eradicates malaria",{age:GOOD_NEWS_LOOKBACK_HOURS+1}),
  ];
  assert.deepEqual(new Set(curateCategory([...no,...good],"good",now)),new Set(good));
});
test("Good News can be discovered in a mainstream feed and Top still takes precedence",()=>{
  const top=article("Australian scientists discover ancient fossil","top","Researchers uncover a fossil.");
  const positive=article("Volunteers donate winter coats to families","top","A community toy drive delivered supplies.");
  const independent=article("Students can attend university tuition-free","good","New financial aid extends to more families.");
  const e=edition([top,positive,independent]);
  assert.ok(tab(e,"top").some(s=>s.headline===top.title));
  assert.ok(!tab(e,"good").some(s=>s.headline===top.title));
  assert.ok(tab(e,"good").some(s=>s.headline===positive.title));
  assert.ok(tab(e,"good").some(s=>s.headline===independent.title));
  assert.ok(!e.some(c=>c.key==="sports"));
});
test("Good News quiet-day fallback cannot displace seven recent relevant events",()=>{
  const recent=Array.from({length:7},(_,i)=>story("Volunteers donate winter coats to families "+i));
  const older=story("Scientists uncover ancient mosaic floor",{age:72,outlets:3});
  assert.deepEqual(new Set(curateCategory([...recent,older],"good",now)),new Set(recent));
  assert.ok(curateCategory([older],"good",now).includes(older));
});

test("separate complete-link groups with a matching article cannot take two tabs",()=>{
  const a=article("Bunnings cyberattack much larger than first thought as warning issued to customers","top","Bunnings faces an expanded data breach.",{link:"https://example.com/bunnings?utm_source=top"});
  const b=article(a.title,"tech",a.desc,{outlet:"BBC Tech",link:"https://example.com/bunnings?utm_source=tech"});
  const other=article("NASA spacecraft captures first images of comet","tech","Spacecraft research.");
  // Simulate a strict group split (a broader article in each cluster may
  // preclude merging all members), even though a canonical source overlaps.
  const clusters=[...clusterCategory([a],{includeRouting:true}),...clusterCategory([b],{includeRouting:true}),...clusterCategory([other],{includeRouting:true})];
  const e=curateEdition(clusters,tabs,now);
  assert.ok(tab(e,"top").some(s=>s.headline===a.title));
  assert.deepEqual(titles(tab(e,"tech")),[other.title]);
});

test("December 30: positive words cannot override distressing primary news, even in Good News Network",()=>{
  const bad=[
    story("Girl killed by family weeks after police rescued her from kidnappers",{summary:"Police previously rescued the girl."}),
    story("They Helped Save Hundreds of Lives on Sinking Ferry and Were Last to Be Rescued",{summary:"Coast guard members recognised for bravery."}),
    story("Woman and Her Dog Rescued by Neighbor After Getting Swarmed by Coyotes",{summary:"The motorist prevented a coyote attack."}),
    story("Frankston father reunites with Melbourne medical team after horror motorbike crash"),
    story("Couple’s Back-Road Whim Leads Them to Save Motorists Crashed in a Frozen Lake"),
    story("Minutes after US strikes on Havana, network-funded protest gathers"),
    story("Actor and actress reunite for body horror film"),
    story("Celebrity and boyfriend look loved-up after spending first Christmas together"),
    story("Scientists discover a new factor in a disease",{summary:"The results reveal alarming new cancer risk and no effective treatment."}),
    story("Family reunites with daughter",{summary:"The family initially celebrated the reunion, but the girl was then killed."}),
    story("Volunteers donate winter coats to families",{summary:"Volunteers gathered in the community and generously collected a large number of items over several months. ".repeat(2)+"The story centres on a fatal crash."}),
  ];
  assert.deepEqual(curateCategory(bad,"good",now),[]);
  for(const s of bad) {
    assert.ok(!routeArticle({title:s.headline,desc:s.summary},"good").includes("good"),s.headline);
  }
});
test("Good News permits uplifting achievements and ordinary joy, not just stories from dedicated outlets",()=>{
  const positive=[
    story("Real-life Scenes of Love Actually: Families Reunite in Airport, Coming Home for Christmas",{summary:"Heartwarming photos capture families coming home; scenes were shot in London."}),
    story("Buddhist Kingdom Becomes 48th Nation to Eradicate Malaria",{summary:"WHO certified Bhutan as malaria-free after decades of work."}),
    story("Largest Wind Farm in the World Starts Powering 1 Million UK Homes",{summary:"The first turbines are now generating clean power."}),
    story("Wisconsin Families Earning $100k or Less Can Send Students to University in Madison Tuition-Free"),
    story("Scientists uncover ancient mosaic floor in Greece"),
    story("Gold Coast police officer smashes second pull-up world record"),
    story("Shelter cats find new homes"),
  ];
  assert.deepEqual(new Set(curateCategory(positive,"good",now)),new Set(positive));
  for(const s of positive) assert.ok(routeArticle({title:s.headline,desc:s.summary},"top").includes("good"),s.headline);
});
test("No positive publisher can override distressing content in other or hidden same-publisher reports",()=>{
  const positive=story("Volunteers donate supplies to families",{summary:"A generous donation to community families."});
  const mixed={...positive,sources:[...positive.sources,{outlet:"Another",title:"Volunteers donate supplies following fatal crash",desc:"Families receive supplies."}]};
  const hidden={...positive,eventArticles:[{title:positive.headline,desc:positive.summary},{title:"Volunteers donate supplies following fatal crash",desc:"Families receive supplies."}]};
  assert.deepEqual(curateCategory([mixed,hidden],"good",now),[]);
  assert.deepEqual(curateCategory([positive],"good",now),[positive]);
});
test("A distressing story is not deleted from appropriate general news tabs",()=>{
  const article=story("National highway closed after fatal crash, widespread transport disruption");
  assert.equal(curateCategory([article],"good",now).length,0);
  assert.equal(curateCategory([article],"top",now).length,1);
});

test("Top values public impact rather than isolated accident or celebrity headlines",()=>{
  const large=[story("Victoria and South Australia brace for catastrophic bushfire danger",{summary:"State emergency services issue public warnings to thousands of residents."}),story("Australian households face rising electricity bills as new rules take effect"),story("Parliament passes national housing policy reform")];
  const weak=[story("Melbourne driver dies in single-car crash"),story("Celebrity shares final photo of father before his death"),story("ASX edges higher as markets open")];
  assert.deepEqual(new Set(curateCategory([...weak,...large],"top",now)),new Set(large));
});
test("Politics requires government action or public-policy substance rather than legal or politician gossip",()=>{
  const positive=[story("Parliament passes legislation to reform housing policy"),story("Serbia's student-led movement declares victory in presidential election"),story("Foreign minister announces new travel ban")];
  const negative=[story("Golfer's club fight lands it in Supreme Court"),story("Congress member trades politics for Cameo"),story("Electric truck fleet grounded, shares plunge after charging station fire")];
  assert.deepEqual(new Set(curateCategory([...positive,...negative],"politics",now)),new Set(positive));
});
test("Tech favours engineering, science and meaningful AI/security developments without shopping or incidental AI",()=>{
  const positive=[story("Scientists turned fish cells into lasers"),story("Engineers develop hydrogel packaging to protect fragile goods"),story("Astronauts restore cooling to International Space Station"),story("Anthropic turns off cybersecurity test after AI scanned users’ desktops"),story("New AI tool spots heart inflammation years before symptoms")];
  const negative=[story("Amazon slashes 57 per cent off steam mop in Boxing Day sale"),story("Band members reconciled with the help of ChatGPT"),story("Military strikes put key energy shipping routes at risk"),story("New smartphone game ends service in February"),story("A celebrity's boyfriend discusses AI at a restaurant")];
  assert.deepEqual(new Set(curateCategory([...positive,...negative],"tech",now)),new Set(positive.slice(0,3)));
  assert.deepEqual(new Set(curateCategory([...positive,...negative],"ai",now)),new Set(positive.slice(3)));
});
test("Business admits concrete industry, household and macro developments, not celebrity bankruptcy or personal anecdotes",()=>{
  const positive=[story("Australian steel tariffs rise after government review"),story("Lithium producer caps year of asset sales with $97m tax bill"),story("Flat Boxing Day sales signal weaker consumer spending"),story("Central bank cuts interest rates")];
  const negative=[story("Snooker champion's wild life drives him to bankruptcy"),story("I took up swimming. Here's how it could help fix me and the economy"),story("Actor shares relationship news after filming")];
  assert.deepEqual(new Set(curateCategory([...positive,...negative],"business",now)),new Set(positive));
});
test("Business chooses one ASX market-session card, with distinct corporate news retained",()=>{
  const a=story("ASX snaps rally as property stocks slump",{age:1}), b=story("ASX edges higher as defensive stocks lead",{age:2}), c=story("Australian lithium producer reports $97m tax bill",{age:1});
  const got=curateCategory([a,b,c],"business",now);
  assert.equal(got.filter(s=>s.headline.startsWith("ASX")).length,1);
  assert.ok(got.includes(c));
});
test("Good News recovers fresh measurable benefits without relaxing the distress veto",()=>{
  const positive=[story("New low-cost incubators have saved thousands of newborns in 37 countries",{summary:"Portable incubators improve care in low-income hospitals."}),story("New commercial CT scanner design cuts patient radiation exposure by 90%"),story("Volunteering in America surges to highest rate on record"),story("Seoul sees return of Eurasian otters after 30 years of absence")];
  const negative=[story("Scientists uncover 'truth' about an ancient celestial mystery"),story("Family donates supplies following a fatal crash"),story("Celebrity looks loved-up after Christmas reunion")];
  assert.deepEqual(new Set(curateCategory([...positive,...negative],"good",now)),new Set(positive));
});
test("Entertainment prioritises substantive releases, franchise seasons, and film/TV industry results",()=>{
  const important=[story("Hollywood box office passes $10bn as new films sell out"),story("Harry Potter TV series debuts to record 46 million viewers"),story("Bridgerton season 5 sets premiere date on Netflix"),story("Blue Box anime gets 3rd season"),story("Studio announces new movie adaptation"),story("Broadway box office reaches major milestone")];
  const minor=[story("Psyren anime video unveils new ending song"),story("Celebrity shares final photo of dad after his death"),story("Actor's boyfriend looks loved-up on red carpet"),story("Screen Awards 2026: Best Anime Movies")];
  const got=curateCategory([...important,...minor],"entertainment",now);
  assert.deepEqual(new Set(got),new Set(important));
});
test("Named cyclone update is not a second card but distinct storms remain separate",()=>{
  const a=article("Cyclone Owen warning intensifies for far north Queensland","top","Weather warning for tropical Cyclone Owen.");
  const b=article("Brisbane braces as downgraded FNQ cyclone threatens flash flooding","top","The storm that would become Cyclone Owen may bring heavy rain.");
  const c=article("Cyclone Hazel warning for far north Queensland","top","Tropical Cyclone Hazel brings dangerous weather.");
  const clusters=[a,b,c].flatMap(x=>clusterCategory([x],{includeRouting:true}));
  const got=tab(curateEdition(clusters,tabs,now),"top");
  assert.equal(got.length,2);
  assert.ok(got.some(s=>s.headline===c.title));
});
test("Specific AI-code breach is not duplicated across Top and Tech; unrelated technology stories backfill",()=>{
  const a=article("Google suffers cyberattack affecting a national system","top","Google lost key technology associated with Gemini AI models.");
  const b=article("Google says Gemini AI code stolen by hackers in potential world first","tech","A leading AI company reported code theft.");
  const c=article("Scientists turned fish cells into lasers","tech","The researchers developed a new light-emitting technique.");
  const clusters=[a,b,c].flatMap(x=>clusterCategory([x],{includeRouting:true}));
  const e=curateEdition(clusters,tabs,now);
  const breach=e.flatMap(x=>x.stories).filter(s=>s.headline.includes("Google"));
  assert.equal(breach.length,1);
  assert.ok(e.flatMap(x=>x.stories).some(s=>s.headline===c.title));
});

test("Dec 30–31: topical mentions do not admit ranked fiction, athlete commentary or celebrity gossip",()=>{
  const bad=[
    story("8 Alien Invasion Books Better Than The War Of The Worlds"),
    story("5 Cyberpunk Series On Prime Video Better Than Blade Runner 2099"),
    story("Dan Dakich lays into Warriors coach Steve Kerr, others for criticizing President Trump's Cuba strikes"),
    story("How Jensen Huang’s affair sparked a Chinese fashion craze",{summary:"The Nvidia CEO's affair inspired a fashion tutorial."}),
    story("The year AI hacked it all"),
    story("Trump as Christ and a robot kicking a child: seven dumb AI moments in 2026"),
    story("AI giant Anthropic offers up to $295K for job preparing rapid-response to critics",{summary:"A Washington communications job preparing responses."}),
    story("I left Australia after two years in 'survival mode'. Here's what I wish someone had warned me about - from cost of living to visas"),
    story("Australian supermarket takes cheeky swipe at major chains amid cybersecurity attacks"),
  ];
  for(const cat of ["top","tech","ai","politics"]) assert.deepEqual(curateCategory(bad,cat,now),[],cat);
  const controls=[
    story("Anthropic pulls hidden tracking code after user backlash",{summary:"The tool covertly sent user security settings back to Anthropic."}),
    story("Scientists tested a new AI model to detect heart inflammation"),
    story("Prime minister condemns military action in a UN security council meeting"),
    story("New Australian housing policy proposal"),
  ];
  assert.ok(curateCategory(controls,"ai",now).includes(controls[0]));
  assert.ok(curateCategory(controls,"ai",now).includes(controls[1]));
  assert.ok(curateCategory(controls,"top",now).includes(controls[2]));
  assert.ok(curateCategory(controls,"top",now).includes(controls[3]));
});
test("Dec 30: routine stock wrap belongs in Business, product-sale ads do not become Tech",()=>{
  const market=story("Stocks edge lower on renewed AI trade concerns, rising geopolitical tensions",{summary:"AI-related stocks were under pressure."});
  const offers=[story("Price plummets on exceptional Ninja Luxe Cafe Premier Espresso Machine in Amazon Boxing Day sale"),
    story("Best-selling robot vacuum is currently on sale with 76 per cent off in Amazon Australia's HUGE Boxing Day sale")];
  assert.deepEqual(curateCategory([market,...offers],"tech",now),[]);
  assert.deepEqual(curateCategory([market,...offers],"top",now),[]);
  assert.ok(curateCategory([market,...offers],"business",now).includes(market));
  const genuine=story("Myki loophole allows thousands of Victorians to lock in half-price travel for 2027");
  assert.ok(curateCategory([genuine],"top",now).includes(genuine));
});
test("Dec 31: sports scoreboard recaps are not major public news, championship and world-record results remain",()=>{
  const weak=[story("Thunder pulls off breathtaking catch in massive BBL win over Scorchers"),
    story("Freak catch and ‘dumbest cricket’ help Sydney Thunder sink the Scorchers in Perth",{summary:"A regular Big Bash match in Perth."})];
  const major=story("BBL record broken as Melbourne Stars win championship");
  assert.deepEqual(curateCategory([...weak,major],"top",now),[major]);
});
test("national New Year changes roundup appears once, regional rules remain independent",()=>{
  const a=article("New year, new rules: The big changes coming for Australians in 2027","top");
  const b=article("The big January 1 shake-up: Every new law, fee hike and payment boost explained","politics","Australians will face changes from January 1.");
  const c=article("New laws and other changes affecting Queenslanders from January 1","top","Queensland introduces state-specific laws.");
  const e=curateEdition([a,b,c].flatMap(x=>clusterCategory([x],{includeRouting:true})),tabs,now);
  const got=e.flatMap(x=>x.stories);
  assert.equal(got.filter(s=>s.headline===a.title||s.headline===b.title).length,1);
  assert.ok(got.some(s=>s.headline===c.title));
});
test("actual research outranks a forecast and crowd criticism is not governmental policy",()=>{
  const future=story("AI will bring magical medical advances in 2027 but humans run risk of losing control, says expert");
  const progress=story("Scientists tested a new AI model to detect heart inflammation");
  const comment=story("‘Hypocrisy’ and ‘double standard’ of ‘No Kings’ and Free Palestine crowd called out by voters");
  const survey=story("New poll shows voters support a national housing policy");
  const tech=curateCategory([future,progress],"ai",now);
  assert.equal(tech[0],progress);
  assert.ok(!curateCategory([comment],"politics",now).length);
  assert.ok(curateCategory([survey],"politics",now).length);
});
test("AI executive scandal and labour-market report don't pad the technology desk",()=>{
  const scandal=story("Meta AI boss apologises for using slur and calling humans stupid in leaked audio");
  const jobs=story("UK jobs being devoured by AI, says boss of recruitment firm Reed",{summary:"Job advertisements fell sharply over four years."});
  const engineering=story("Engineers develop AI model that reduces labour costs in a factory");
  assert.deepEqual(curateCategory([scandal,jobs,engineering],"ai",now),[engineering]);
  assert.deepEqual(curateCategory([scandal,jobs,engineering],"tech",now),[]);
  assert.ok(curateCategory([jobs],"business",now).includes(jobs));
});

test("Dec 30 SWORD fusion testing is a real engineering development, not a claim of electricity generation",()=>{
  const fusion=story("China’s 49,600-pound SWORD plasma device boosts particle flux 10× for fusion reactor testing",{summary:"The institute reported a tenfold increase in particle flux for testing plasma-facing materials in future fusion reactors."});
  const robotic=story("Robot fingertips can sense a sticky note's weight and tighten their grip as a glass fills",{summary:"Engineers demonstrated a new compliant tactile sensor in a real gripping test."});
  const material=story("Gold electrodes stretch to triple their original length with barely any change in resistance",{summary:"In experiments the researchers demonstrated a stretchable conductive electrode."});
  const entertainment=story("5 science fiction movies featuring fusion reactors better than Star Wars");
  const speculative=story("Fusion reactor could power homes one day",{summary:"A company hopes to construct a plant eventually."});
  const result=curateCategory([fusion,robotic,material,entertainment,speculative],"tech",now);
  assert.ok(result.includes(fusion));
  assert.ok(result.includes(robotic));
  assert.ok(result.includes(material));
  assert.ok(!result.includes(entertainment));
  assert.ok(!result.includes(speculative));
  assert.ok(routeArticle({title:fusion.headline,desc:fusion.summary},"tech").includes("tech"));
});
test("a narrow, fresh engineering result holds its own in a heavy AI news pool, without adding a quota",()=>{
  const fusion=story("SWORD plasma device boosts particle flux 10× for fusion reactor testing",{summary:"Researchers report the test platform achieved a tenfold increase in particle flux."});
  const energy=story("Particle-packing design boosts the performance of solid-state batteries",{summary:"Scientists demonstrated improved capacity in laboratory tests."});
  const materials=story("Gold electrodes stretch to triple their original length",{summary:"Engineers demonstrated conductivity even while stretching electrodes."});
  const space=story("NASA builds new heat shield for a spacecraft mission");
  const ai=Array.from({length:30},(_,i)=>story("OpenAI launches AI model feature "+i,{outlets:2}));
  const selected=curateCategory([...ai,fusion,energy,materials,space],"tech",now);
  assert.ok(selected.includes(fusion));
  assert.ok(selected.includes(energy));
  assert.ok(selected.includes(materials));
  assert.ok(selected.includes(space));
  assert.ok(selected.length<=10);
  assert.ok(!selected.some(s=>ai.includes(s)));
  assert.ok(curateCategory([...ai,fusion,energy,materials,space],"ai",now).every(s=>ai.includes(s)));
});
test("engineering outlook lists, retail hype and institutional announcements are not experiments",()=>{
  const features=[story("11 Engineering Milestones to Expect in 2027",{summary:"A list of projected future milestones."}),story("Fusion reactor shopping deals for hobbyists"),story("New quantum technology leader appointed at university")];
  assert.ok(!curateCategory(features,"tech",now).includes(features[0]));
});

test("future wind-farm power estimates are distinct from a connected operational milestone in Good News",()=>{
 const planned=story("Giant 1.1 GW offshore wind farm with 72 turbines to power 1.4 million Scottish homes",{summary:"The wind farm is located off Scotland's east coast."});
 const actual=story("New offshore wind farm starts powering 1 million homes",{summary:"The project has been connected to the grid and started generating power."});
 assert.ok(!curateCategory([planned],"good",now).length);
 assert.ok(curateCategory([actual],"good",now).includes(actual));
});
test("sponsored feed articles don't become engineering breakthroughs",()=>{
 const sponsor=story("AI Speeds Up Fab Investigations, but Engineers Still Determine the Root Cause",{summary:"This article is brought to you by Spotfire. Learn about their product."});
 assert.ok(!curateCategory([sponsor],"tech",now).length);
});

test("AI and engineering desks are separate, with no Entertainment news category",()=>{
  assert.deepEqual(NEWS_CATEGORIES.map(c=>c.key),["top","politics","ai","tech","business","good"]);
  const ai=story("Google unveils an on-device language model",{summary:"The new AI model is designed to run on mobile hardware."});
  const research=story("AI-assisted robot gripper handles delicate microelectronic components",{summary:"Engineers demonstrated a compliant gripper in a prototype test."});
  const energy=story("SWORD plasma device boosts particle flux 10× for fusion reactor testing");
  const space=story("NASA builds new heat shield for a spacecraft mission");
  assert.ok(curateCategory([ai,research,energy,space],"ai",now).includes(ai));
  assert.ok(!curateCategory([ai,research,energy,space],"tech",now).includes(ai));
  assert.deepEqual(new Set(curateCategory([ai,research,energy,space],"tech",now)),new Set([research,energy,space]));
  assert.deepEqual(routeArticle({title:"AI models solve a new research problem",desc:"Research advance"},"top"),["top","ai"]);
});
test("core AI source still compares multiple reports but cannot also fill the engineering tab",()=>{
  const a=article("Anthropic launches new AI model for complex reasoning","tech","The company released a new model.",{outlet:"Ars Technica"});
  const b=article(a.title,"ai",a.desc,{outlet:"BBC Tech"});
  const engineering=article("New battery cooling system tested in laboratory","tech","A laboratory prototype improved temperature regulation.");
  const movie=article("Netflix unveils a new television series","entertainment","The franchise is renewed.");
  const e=edition([a,b,engineering,movie]);
  assert.equal(tab(e,"ai").length,1);
  assert.equal(tab(e,"ai")[0].sources.length,2);
  assert.ok(!tab(e,"tech").some(s=>s.headline===a.title));
  assert.ok(tab(e,"tech").some(s=>s.headline===engineering.title));
  assert.ok(!e.some(c=>c.key==="entertainment"));
});

// Exercise the actual Pages artifact. Only the loopback server receives requests.
import {chromium} from "playwright-core";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {extname} from "node:path";
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png"};
const prefix="/morning-brief/";
const server=createServer(async (req,res)=>{
  const url=new URL(req.url,"http://localhost");
  const path=url.pathname.slice(prefix.length)||"index.html";
  try{
    if(!url.pathname.startsWith(prefix)||!/^[-\w./]+$/.test(path)||path.includes(".."))throw Error();
    const data=await readFile(new URL("../_site/"+path,import.meta.url));
    res.writeHead(200,{"Content-Type":types[extname(path)],"Cache-Control":"no-cache"});res.end(data);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port+prefix;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/chromium",args:["--no-sandbox","--disable-background-networking"]});
try {
for(const width of [390,320,375,430,1024]){
  const denied=width===375;
  const ctx=await browser.newContext({viewport:{width,height:width===320?568:844},colorScheme:width===320||width===430?"dark":"light",
    isMobile:width<500,hasTouch:true,locale:"en-AU",timezoneId:"Australia/Melbourne",reducedMotion:"reduce"});
  const imageRequests=[];
  await ctx.route("**/*",r=>{
    const url=r.request().url();
    if(url.startsWith(base))return r.continue();
    if(r.request().resourceType()==="image" && url.includes("/publication/fixture-")){
      imageRequests.push([url,r.request().headers().referer]);
      if(url.includes("fixture-missing") || url.includes("imwidth="))return r.fulfill({status:404,body:""});
      return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="700" height="400"/>'});
    }
    if(url.startsWith("https://api.open-meteo.com/") && width!==320){
      const zone="Australia/Melbourne";
      const today=new Intl.DateTimeFormat("en-CA",{timeZone:zone,dateStyle:"short"}).format(new Date());
      const times=Array.from({length:48},(_,i)=>new Date(Date.parse(today)+i*3600000).toISOString().slice(0,16));
      const local=new Intl.DateTimeFormat("en-GB",{timeZone:zone,timeStyle:"short"}).format(new Date());
      const offset=Math.round((Date.parse(today+"T"+local+"Z")-Date.now())/3600000)*3600;
      return r.fulfill({json:{
        timezone:zone,utc_offset_seconds:offset,
        current:{time:today+"T"+local,temperature_2m:22,apparent_temperature:21,wind_speed_10m:10,weather_code:1},
        daily:{time:[today],temperature_2m_max:[26],temperature_2m_min:[14],precipitation_probability_max:[90],uv_index_max:[5],weather_code:[2]},
        hourly:{time:times,temperature_2m:times.map((_,i)=>20+Math.cos(i)*3),precipitation_probability:times.map((_,i)=>i===0?90:5)}
      }});
    }
    return r.abort();
  });
  if(denied)await ctx.addInitScript(()=>{Object.defineProperty(window,"localStorage",{get(){throw new DOMException("disabled","SecurityError");}});});
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.log(e.stack?.slice(0,500));});
  page.setDefaultTimeout(6500);
  const shot=async name=>{
    const overflow=await page.evaluate(()=>[document.documentElement,document.querySelector("dialog[open]")||document.querySelector(".page:not([hidden])")].filter(Boolean).map(e=>e.scrollWidth-e.clientWidth));
    if(process.env.PREVIEW)await page.screenshot({path:"../"+name+width+".png"});
    if(overflow.some(w=>w>2))errors.push(name+" overflow "+overflow.join(","));
  };
  const click=s=>page.locator(s).first().click();
  if(width===430){
    // Simulate a device upgrading with a previous local copy and no active worker.
    await page.goto(base+"data/data.json");
    await page.evaluate(async base=>{
      const cache=await caches.open("morning-brief-v57");
      await cache.put(base+"js/config.js", new Response('window.MB_CONFIG = { deadlines: [ { title: "Migration fixture", deadline: "2027-01-10" } ], };'));
      await cache.put(base+"data/data.json",Response.json({generatedAt:"2026-08-01T00:00:00Z",news:{stories:[{headline:"Earlier"}]},markets:{items:[]}}));
    },base);
  }
  const start=Date.now();
  await page.goto(base+"?reader=1#today");
  await page.waitForURL(/edition-v34\.html\?reader=1/);
  await page.waitForFunction(()=>document.querySelector("#source-digest")?.dataset.state!=="loading" && window.MB_DAY_KEY);
  console.log(width,"ready",Date.now()-start,"ms",await page.locator("#source-digest").innerText());
  if(width!==320){
    await page.waitForFunction(()=>document.querySelector("#source-weather").dataset.state==="ready");
    assert.equal(await page.locator("#hourly-table tbody tr").count(),24);
  }
  if(denied){
    await page.locator("#save-warning").waitFor();
    await click("#save-warning button");
  }
  await shot("today");
  assert.equal(await page.locator("#news-list .news-article-image[src]").count(),0);
  await click('[data-page="0"]');
  await page.locator("#news-list article").first().waitFor();
  await shot("news");
  await click(".news-headline-button");
  assert.ok(await page.locator("#news-list details[open]").count());
  for (const tab of await page.locator("#news-tabs button").all())await tab.click();
  if(width===390){
    // An unavailable thumbnail retries the original once. A failed original
    // must leave the headline, disclosure and full text width intact.
    await page.evaluate(()=>{
      const list=document.querySelector("#news-list");
      const stories=["available","missing"].map((name,id)=>({
        id,headline:"Photo "+name,imgVia:"Fixture",imgCredit:"News desk",
        img:"https://images.7news.com.au/publication/fixture-"+name+".jpg",
        sources:[{outlet:"Fixture",link:"https://example.org/"+name,title:name}]
      }));
      MorningBriefNews.render({list,category:{key:"photos",stories}});
      list.scrollIntoView({block:"start"});
    });
    const photo=page.locator("#news-list .has-feature img.is-loaded");
    await photo.waitFor();
    assert.equal(await photo.getAttribute("referrerpolicy"),"no-referrer");
    assert.ok(await photo.evaluate(e=>e.width>300 && e.getBoundingClientRect().top>e.nextElementSibling.getBoundingClientRect().top));
    await page.waitForSelector("#news-list article:last-child .news-article-body:not(.has-image)");
    assert.equal(imageRequests.length,4);
    assert.ok(imageRequests.every(([,referrer])=>!referrer));
    await photo.click();
    await page.locator("#news-list details[open] .news-image-credit").waitFor();
    await click("#news-list article:last-child .news-headline-button");
    assert.equal(await page.locator("#news-list details[open]").count(),2);
    await click("#news-tabs button");
  }
  await click('[data-page="2"]');
  await shot("games");
  for(const key of ["wordle","xword","conn"]){
    await click('[data-edition-game="'+key+'"]');
    await page.locator("#"+key+"-game").waitFor();
    if(key==="xword"){
      await click("#xword-game [data-k=a]");
      assert.equal(await page.locator(".x-letter").first().innerText(),"A");
    }
    if(key==="conn"){
      assert.equal(await page.locator(".c-tile").count(),16);
      await click(".c-tile");
    }
    if(key==="wordle")await click("#wordle-game [data-k=e]");
    await shot(key);
    await click(".game-edition-back");
  }
  await click("#open-more");
  await shot("more");
  for(const topic of ["deadlines","focus","markets","sport","releases","wotd"]){
    await click('#sheet-more [data-more-section="'+topic+'-section"]');
    if(topic==="deadlines"){
      if(width===430){
        await page.locator("#import-reminders").waitFor();
        await click("#import-reminders summary");
        assert.ok((await page.locator("#old-reminders").textContent()).includes("Migration fixture"));
        await click("#import-reminders button:last-of-type");
        await page.waitForFunction(async()=>!(await caches.has("mb-local-migration")));
      }
      await click("#new-reminder");
      await page.fill("#reminder-title","Test local reminder");
      await click("#reminder-form summary");
      await page.fill("#reminder-goal","-25");
      await click("#reminder-form [type=submit]");
      assert.equal(await page.locator(".reminder-row").count(),0);
      await page.fill("#reminder-goal","$1,250.50");
      await click("#reminder-form [type=submit]");
      await page.locator(".reminder-row").first().waitFor();
    }
    await shot(topic);
    await click("#back-to-more");
  }
  for(const topic of ["settings","deals","data-status"]){
    await click("#more-"+topic);await shot(topic);
    await click("dialog[open] .return-more");
  }
  await click("#sheet-more .sheet-close");
  if(width===390){
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    await ctx.setOffline(true);
    await page.goto(base);
    await page.waitForSelector("#news-list article",{state:"attached"});
    assert.ok(await page.evaluate(()=>window.MB_DAYNUM>0));
    await page.goto(base+"edition-v34.html");
    await page.waitForSelector("#news-list article",{state:"attached"});
    await click('[data-page="2"]');
    await click('[data-edition-game="xword"]');
    await page.waitForFunction(()=>document.querySelector(".x-letter")?.textContent==="A");
    assert.equal(await page.locator(".c-tile.sel").count(),1);
    assert.equal(await page.locator(".w-cell").first().textContent().then(s=>s.toLowerCase()),"e");
    await ctx.setOffline(false);
    await click("#open-more");
    await click('#sheet-more [data-more-section="deadlines-section"]');
    assert.equal(await page.locator(".reminder-row").count(),1);
  }
  if(width===390){
    const second=await ctx.newPage();
    await second.goto(base+"edition-v34.html");
    await second.waitForSelector("#news-list article",{state:"attached"});
    await second.click("#open-more");
    await second.click('#sheet-more [data-more-section="deadlines-section"]');
    await second.locator(".reminder-row input").check();
    await page.waitForFunction(()=>document.querySelector(".reminder-row input")?.checked);
    await second.close();
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
}
} finally { await browser.close();server.close(); }


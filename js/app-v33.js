// Morning Brief core: header, weather (GPS), markets + news (data.json),
// countdowns, and the focus checklist. Games live in wordle.js / crossword.js.
(function () {
  "use strict";
  const CFG = window.MB_CONFIG;
  const $ = id => document.getElementById(id);

  // ----------------------------------------------------------------- pager --
  // Three-page swipe layout: 0 = news (left), 1 = overview, 2 = games (right)
  const pages = [...document.querySelectorAll(".page")];
  let curPage = 1;
  function goTo(i, smooth = true, focus = true, section = "") {
    curPage = i;
    pages.forEach((p,n) => { p.hidden = n !== i; p.inert = n !== i; });
    document.querySelectorAll(".app-nav a").forEach(a => {
      const current = Number(a.dataset.page) === i && (section ? a.dataset.section === section : !a.dataset.section);
      if (current) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current");
    });
    if (focus) {
      history.replaceState(null,"",section ? "#"+section : ["#news","#today","#games"][i]);
      const target = section ? $(section) : pages[i].querySelector("h1");
      target.tabIndex = -1; target.focus({preventScroll:true});
      target.scrollIntoView({block:"start",behavior:smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth":"instant"});
    }
  }
  document.querySelectorAll(".app-nav a").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();goTo(Number(a.dataset.page),true,true,a.dataset.section);}));
  $("goto-news").addEventListener("click",()=>goTo(0));
  $("goto-games").addEventListener("click",()=>goTo(2));
  const startRoute = location.hash;
  const startSection = ["#markets","#markets-section"].includes(startRoute) ? "markets-section" : "";
  goTo(startRoute === "#news" ? 0 : startRoute === "#games" ? 2 : 1,false,false,startSection);
  document.querySelector(".skip-link").addEventListener("click",e=>{e.preventDefault();goTo(curPage,false);});
  // Named destinations work without gestures; a deliberate side swipe is a shortcut.
  let swipeStart = null;
  $("pager").addEventListener("touchstart",e=>{
    const point=e.touches[0];
    swipeStart=e.touches.length===1 && point.clientX>20 && point.clientX<innerWidth-20 && !e.target.closest("button,a,input,textarea,summary,[role=button],.x-grid,.c-grid") ? point : null;
  },{passive:true});
  $("pager").addEventListener("touchcancel",()=>{swipeStart=null;},{passive:true});
  $("pager").addEventListener("touchend",e=>{
    const start=swipeStart;swipeStart=null;
    if(!start||document.querySelector("dialog[open]"))return;
    const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    if(Math.abs(dx)>85&&Math.abs(dx)>1.7*Math.abs(dy)){
      const next=curPage+(dx<0?1:-1);if(next>=0&&next<pages.length)goTo(next,false);
    }
  },{passive:true});


  let openSheetId = null, sheetOpener = null;
  function openSheet(id) {
    const previous = openSheetId && $(openSheetId);
    if (!previous) sheetOpener = document.activeElement;
    openSheetId = id;
    if (previous) previous.close();
    $(id).showModal();
  }
  function closeSheet() { if (openSheetId) $(openSheetId).close(); }
  function leaveSheet(page) {
    sheetOpener = null;
    closeSheet();
    goTo(page);
  }
  document.querySelectorAll("dialog.sheet").forEach(d=>{
    d.addEventListener("close",()=>{if(openSheetId!==d.id)return;openSheetId=null;if(sheetOpener?.isConnected)sheetOpener.focus();});
    d.addEventListener("click",e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();});
  });
  document.querySelectorAll(".sheet-close").forEach(b=>b.addEventListener("click",closeSheet));
  $("open-deals").addEventListener("click",()=>openSheet("sheet-deals"));
  $("open-settings").addEventListener("click",()=>openSheet("sheet-settings"));
  $("open-more").addEventListener("click",()=>openSheet("sheet-more"));
  $("more-deals").addEventListener("click",()=>openSheet("sheet-deals"));
  $("more-settings").addEventListener("click",()=>openSheet("sheet-settings"));
  $("more-games").addEventListener("click", () => leaveSheet(2));

  const defaultOrder=["weather-section","focus-section","news-overview-section","markets-section","sport-section","wotd-section","deadlines-section","cg-section"];
  const sectionNames=["Weather","Your focus","News","Markets","Sport","Word of the day","Time-sensitive","Commonwealth Games"];
  let sectionOrder;
  try {sectionOrder=JSON.parse(localStorage.getItem("mb_section_order_v1"));} catch {}
  if(!Array.isArray(sectionOrder)||sectionOrder.length!==defaultOrder.length||new Set(sectionOrder).size!==defaultOrder.length||sectionOrder.some(id=>!defaultOrder.includes(id)))sectionOrder=[...defaultOrder];
  function applyOrder() {
    const parent=$("page-main").querySelector(".wrap"),footer=parent.querySelector("footer");
    sectionOrder.forEach(id=>parent.insertBefore($(id),footer));
    $("section-order").innerHTML=sectionOrder.map((id,i)=>'<li><span>'+sectionNames[defaultOrder.indexOf(id)]+'</span><button data-move="-1" data-section="'+id+'" aria-label="Move '+sectionNames[defaultOrder.indexOf(id)]+' up" '+(i===0?'disabled':'')+'>Up</button><button data-move="1" data-section="'+id+'" aria-label="Move '+sectionNames[defaultOrder.indexOf(id)]+' down" '+(i===sectionOrder.length-1?'disabled':'')+'>Down</button></li>').join("");
  }
  function saveOrder(){try{localStorage.setItem("mb_section_order_v1",JSON.stringify(sectionOrder));$("order-feedback").textContent="Section order saved on this device.";}catch{$("order-feedback").textContent="Order changed in this tab only; device storage could not save it.";}applyOrder();}
  $("section-order").addEventListener("click",e=>{
    const b=e.target.closest("[data-move]");if(!b)return;
    const from=sectionOrder.indexOf(b.dataset.section),to=from+Number(b.dataset.move);if(to<0||to>=sectionOrder.length)return;
    [sectionOrder[from],sectionOrder[to]]=[sectionOrder[to],sectionOrder[from]];saveOrder();
    const rowButtons = [...$("section-order").querySelectorAll("button:not(:disabled)")]
      .filter(button => button.dataset.section === b.dataset.section);
    (rowButtons.find(button => button.dataset.move === b.dataset.move) || rowButtons[0])?.focus();
  });
  $("reset-order").addEventListener("click",()=>{sectionOrder=[...defaultOrder];saveOrder();});
  applyOrder();
  function checkTime(v){return new Intl.DateTimeFormat("en-AU",{weekday:"short",hour:"numeric",minute:"2-digit"}).format(new Date(v));}
  function health(id,text){const el=$(id);el.hidden=!text;el.querySelector("span").textContent=text;}
  document.querySelectorAll("[data-retry]").forEach(button => button.addEventListener("click", async () => {
    const kind = button.dataset.retry;
    const keyboardFocus = button.matches(":focus-visible");
    const buttons = document.querySelectorAll('[data-retry="' + kind + '"]');
    for (const retry of buttons) {
      retry.disabled = true;
      retry.textContent = "Checking…";
    }
    try {
      await ({ digest: loadData, weather: () => loadWeather(false), sport: loadSports })[kind]();
    } finally {
      for (const retry of buttons) {
        retry.disabled = false;
        retry.textContent = "Try again";
      }
      const page = button.closest(".page");
      if (keyboardFocus && !page?.hidden && !document.querySelector("dialog[open]") && document.activeElement === document.body) {
        const target = button.parentElement.hidden ? page?.querySelector("h1") : button;
        if (target) {
          if (target !== button) target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
      }
    }
  }));
  let weatherCheckedAt="",sportsCheckedAt="",lastData=null;
  // ---------------------------------------------------------------- header --
  const now = new Date();
  $("date-line").textContent = now.toLocaleDateString("en-AU", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  // shared day number for games + rotations
  window.MB_DAYNUM = Math.max(0, Math.round(
    (startOfDay(now) - startOfDay(new Date(CFG.gameEpoch + "T00:00:00"))) / 86400000
  ));
  function startOfDay(d) { const c = new Date(d); c.setHours(0, 0, 0, 0); return +c; }

  // iOS keeps a home-screen app alive in the background for days, so a page
  // opened last night would come back with yesterday's date, data and puzzle
  // (a tapped notification only refocuses it). Reload on return if the day
  // has changed or it's been away over an hour; game progress lives in
  // localStorage, so nothing is lost.
  const loadedDay = now.toDateString();
  let hiddenAt = null;
  const staleOnReturn = () => new Date().toDateString() !== loadedDay ||
    (hiddenAt != null && Date.now() - hiddenAt > 3600000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (staleOnReturn()) location.reload();
  });
  window.addEventListener("pageshow", e => { if (e.persisted && staleOnReturn()) location.reload(); });

  // --------------------------------------------------------------- weather --
  const WMO = {
    0: ["Clear sky", "☀"], 1: ["Mostly clear", "🌤"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁"],
    45: ["Foggy", "🌫"], 48: ["Icy fog", "🌫"], 51: ["Light drizzle", "🌦"], 53: ["Drizzle", "🌦"],
    55: ["Heavy drizzle", "🌧"], 61: ["Light rain", "🌦"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"],
    66: ["Freezing rain", "🌧"], 67: ["Freezing rain", "🌧"], 71: ["Light snow", "🌨"], 73: ["Snow", "🌨"],
    75: ["Heavy snow", "🌨"], 77: ["Snow grains", "🌨"], 80: ["Light showers", "🌦"], 81: ["Showers", "🌧"],
    82: ["Heavy showers", "🌧"], 85: ["Snow showers", "🌨"], 86: ["Snow showers", "🌨"],
    95: ["Thunderstorm", "⛈"], 96: ["Storm with hail", "⛈"], 99: ["Storm with hail", "⛈"],
  };

  // Cache-first location so iOS doesn't prompt on every open: the saved fix
  // is used silently; GPS is only requested on first run, when the fix is
  // over a week old, or when the location name is tapped.
  const LOC_MAX_AGE = 7 * 24 * 3600 * 1000;
  function getLocation(force) {
    return new Promise(resolve => {
      const cached = safeParse(localStorage.getItem("mb_loc"));
      const fresh = cached && cached.at && Date.now() - cached.at < LOC_MAX_AGE;
      if (cached && fresh && !force) return resolve(cached);
      if (!("geolocation" in navigator)) return resolve(cached || CFG.fallback);
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: null, at: Date.now() }),
        () => resolve(cached || CFG.fallback),
        { timeout: 8000, maximumAge: 15 * 60 * 1000 }
      );
    });
  }

  async function placeName(lat, lon) {
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
      const j = await r.json();
      return j.locality || j.city || j.principalSubdivision || "Your location";
    } catch { return "Your location"; }
  }

  async function loadWeather(force) {
    const loc = await getLocation(force);
    if (!loc.name) loc.name = await placeName(loc.lat, loc.lon);
    if (!loc.at) loc.at = Date.now();
    localStorage.setItem("mb_loc", JSON.stringify(loc));
    $("wx-loc").textContent = "· " + loc.name + " ⌖";

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
      `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset` +
      `&hourly=temperature_2m,precipitation_probability&forecast_days=1&timezone=auto`;
    let w;
    try { const response = await fetch(url); if (!response.ok) throw new Error("Forecast request failed"); w = await response.json(); if (!w.current || !w.daily || !Array.isArray(w.hourly?.temperature_2m)) throw new Error("Forecast is incomplete"); }
    catch {
      health("weather-health", weatherCheckedAt ? "Weather could not refresh. Showing the forecast checked " + checkTime(weatherCheckedAt) + "." : "Weather could not load. Check your connection and try again."); if (!weatherCheckedAt) $("wx-desc").textContent = "Forecast unavailable.";
      return;
    }

    weatherCheckedAt = new Date().toISOString(); health("weather-health", "");
    $("weather-stamp").textContent = "Open-Meteo · Checked " + checkTime(weatherCheckedAt) + (w.current.time ? " · Observation " + w.current.time.replace("T", " ") + " " + (w.timezone_abbreviation || "") : "");
    $("hourly-table").innerHTML = '<table><caption>Today’s hourly forecast</caption><thead><tr><th>Time</th><th>Temperature</th><th>Rain chance</th></tr></thead><tbody>' + w.hourly.temperature_2m.slice(0,24).map((t,i) => `<tr><td>${esc((w.hourly.time?.[i] || "").split("T")[1] || i + ":00")}</td><td>${round1(t)}°C</td><td>${w.hourly.precipitation_probability?.[i] == null ? "Unknown" : w.hourly.precipitation_probability[i] + "%"}</td></tr>`).join("") + '</tbody></table>';
    const cur = w.current, day = w.daily;
    const [desc] = WMO[cur.weather_code] || ["", ""];
    const rain = day.precipitation_probability_max[0];
    const tips = [];
    tips.push(`Feels like ${round1(cur.apparent_temperature)}°.`);
    tips.push(rain >= 40 ? `${rain}% chance of rain — take a jacket or umbrella.` : "Dry day — no umbrella.");
    const max = day.temperature_2m_max[0];
    if (cur.temperature_2m <= 8) tips.push(`Cold start; ${Math.round(max)}° later.`);
    else if (max >= 30) tips.push(`Heating up to ${Math.round(max)}°.`);
    else tips.push(`Top of ${Math.round(max)}°.`);
    if (day.uv_index_max[0] >= 6) tips.push(`UV ${Math.round(day.uv_index_max[0])} — sunscreen if you're out.`);

    $("wx-temp").textContent = round1(cur.temperature_2m) + "°";
    $("wx-desc").innerHTML = `<strong>${desc}.</strong> ${tips.join(" ")}`;
    $("strip-now").textContent = round1(cur.temperature_2m) + "°";
    $("strip-top").textContent = Math.round(max) + "°";

    // hourly sparkline
    const temps = w.hourly.temperature_2m.slice(0, 24);
    const lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(1, hi - lo);
    const pts = temps.map((t, i) => {
      const x = (i * 580) / (temps.length - 1);
      const y = 60 - ((t - lo) / span) * 50;
      return [x, y];
    });
    const maxIdx = temps.indexOf(hi);
    $("wx-spark").innerHTML =
      `<line x1="0" y1="60" x2="580" y2="60" stroke="#243040" stroke-width="1"/>` +
      `<polyline fill="none" stroke="#f2a65a" stroke-width="2" stroke-linejoin="round" points="${pts.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ")}"/>` +
      `<circle cx="${pts[maxIdx][0].toFixed(1)}" cy="${pts[maxIdx][1].toFixed(1)}" r="3" fill="#f2a65a"/>`;

    // hourly rain-chance bars: each bar = one hour, height = 0–100% chance,
    // with 50%/100% gridlines and the day's peak called out in the caption
    const probs = (w.hourly.precipitation_probability || []).slice(0, 24);
    if (probs.length) {
      $("rain-wrap").hidden = false;
      const peak = Math.max(...probs);
      if (peak >= 10) {
        const peakHour = probs.indexOf(peak);
        const hLabel = peakHour === 0 ? "12am" : peakHour < 12 ? `${peakHour}am` : peakHour === 12 ? "12pm" : `${peakHour - 12}pm`;
        $("rain-lbl").textContent = `Rain chance by hour · peaks ${peak}% around ${hLabel}`;
      } else {
        $("rain-lbl").textContent = "Rain chance by hour · staying dry";
      }
      const bw = 580 / probs.length;
      const grid =
        `<line x1="0" y1="2" x2="580" y2="2" stroke="#243040" stroke-width="1" stroke-dasharray="3 4"/>` +
        `<text x="3" y="11" font-size="8.5" fill="#8a97a6">100%</text>` +
        `<line x1="0" y1="22" x2="580" y2="22" stroke="#243040" stroke-width="1" stroke-dasharray="3 4"/>` +
        `<text x="3" y="31" font-size="8.5" fill="#8a97a6">50%</text>`;
      $("wx-rain").innerHTML = grid + probs.map((p, i) => {
        const h = Math.max(1.5, (p / 100) * 40);
        const strong = p >= 40;
        return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(42 - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${strong ? "#7aa2d6" : "#3d5471"}"/>`;
      }).join("") + `<line x1="0" y1="42.5" x2="580" y2="42.5" stroke="#243040" stroke-width="1"/>`;
    }

    const fmtT = iso => new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
    $("wx-meta").innerHTML =
      `<span>Low <b>${round1(day.temperature_2m_min[0])}°</b></span>` +
      `<span>Rain <b>${rain}%</b></span>` +
      `<span>UV <b>${Math.round(day.uv_index_max[0])}</b></span>` +
      `<span>Sunrise <b>${fmtT(day.sunrise[0])}</b></span>` +
      `<span>Sunset <b>${fmtT(day.sunset[0])}</b></span>`;
  }

  // ------------------------------------------------------- markets & news --
  let digestCheck;
  function loadData() {
    digestCheck ??= fetchDigest().finally(() => { digestCheck = null; });
    return digestCheck;
  }

  async function fetchDigest() {
    let d, savedResponse = false;
    try {
      const response = await fetch("data/data.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("Digest request failed");
      savedResponse = response.headers.get("X-Morning-Cache") === "saved";
      d = await response.json();
      if (!Number.isFinite(Date.parse(d?.generatedAt)) || !Array.isArray(d.markets?.items)
        || (!Array.isArray(d.news?.categories) && !Array.isArray(d.news?.stories))) {
        throw new Error("Invalid digest");
      }
      lastData = d;
    }
    catch {
      for(const id of ["digest-health","news-health"])health(id,lastData?"The latest digest could not be checked. Showing the last loaded version; your focus list is unchanged.":"The digest could not load. Check your connection and try again.");
      if(!lastData){$("mkt-body").innerHTML='<tr><td colspan="3">Market data unavailable.</td></tr>';$("news-list").textContent="News digest unavailable.";$("news-overview").textContent="News digest unavailable.";}
      return;
    }

    const age = Date.now() - Date.parse(d.generatedAt);
    const ageH = Math.round(age / 3600000);
    const updatedText =
      `Digest prepared ${new Date(d.generatedAt).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" })}` +
      (ageH > 26 ? ` — ${ageH}h old, refresh may have failed` : "");
    $("updated-line").textContent = updatedText;
    $("news-updated-line").textContent = updatedText;
    $("markets-stamp").textContent="Yahoo Finance · Prepared "+checkTime(d.generatedAt)+". Quotes may describe an earlier market session.";
    const warning=savedResponse?"A network check failed. Showing a saved digest prepared "+checkTime(d.generatedAt)+".":ageH>26?"This digest is over a day old. It may not include the latest news or prices.":"";
    for(const id of ["digest-health","news-health"])health(id,warning);

    releasesData = d.releases || null;
    // each section renders independently: one bad field must not leave the
    // rest of the page stuck on its loading text
    const sections = [
      ["markets", () => renderMarkets(d.markets)],
      ["news", () => renderNews(d.news)],
      ["wotd", () => renderWotd(d.wotd)],
      ["commGames", () => renderCommGames(d.commGames)],
      ["deals", () => renderDeals(d.deals)],
    ];
    for (const [name, render] of sections) {
      try { render(); } catch (e) { console.error(`render ${name} failed:`, e); }
    }
  }

  function renderDeals(deals) {
    if (!deals || !deals.length) return;
    $("deals-list").innerHTML = deals.map(dl => {
      const ageH = dl.ts ? (Date.now() - dl.ts) / 3600000 : null;
      const age = ageH == null ? null :
        ageH < 1 ? "just posted" : ageH < 48 ? `${Math.round(ageH)}h ago` : `${Math.round(ageH / 24)}d ago`;
      const meta = [dl.category, age, dl.neg ? `${dl.neg}↓` : null].filter(Boolean).join(" · ");
      return `<a class="deal" href="${esc(dl.link)}" target="_blank" rel="noopener">` +
        `<span class="deal-votes">+${dl.votes}</span>` +
        `<span class="deal-main"><span class="deal-t">${esc(dl.title)}</span>` +
        (meta ? `<span class="deal-meta">${esc(meta)}</span>` : "") + `</span></a>`;
    }).join("");
  }

  function renderCommGames(cg) {
    if (!cg) return; // games over (or feature absent) — section stays hidden
    if (Date.now() > Date.parse(cg.end) + 4 * 86400000) return;
    $("cg-section").hidden = false;

    if (cg.medals && cg.medals.length) {
      const aus = cg.medals.find(m => m.code === "AUS");
      $("cg-sub").textContent = aus ? `· AUS ${ordinal(aus.rank)}` : "· medal tally";
      $("cg-medals").hidden = false;
      $("cg-medals").innerHTML = `<table class="cg-table">
        <thead><tr><th></th><th>Nation</th><th class="r m-g">G</th><th class="r m-s">S</th><th class="r m-b">B</th><th class="r">Tot</th></tr></thead>
        <tbody>` + cg.medals.map(m =>
          `<tr${m.code === "AUS" ? ' class="aus"' : ""}><td class="r">${m.rank}</td><td>${esc(m.country)}</td>` +
          `<td class="r m-g">${m.g}</td><td class="r m-s">${m.s}</td><td class="r m-b">${m.b}</td><td class="r"><b>${m.total}</b></td></tr>`
        ).join("") + `</tbody></table>`;
    } else {
      const days = Math.ceil((Date.parse(cg.start + "T00:00:00") - Date.now()) / 86400000);
      const startTxt = new Date(cg.start + "T00:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "long" });
      $("cg-sub").textContent = days > 0 ? `· ${cg.host} · starts ${startTxt} — in ${days} day${days === 1 ? "" : "s"}` : `· ${cg.host} · under way`;
    }

    // upcoming: Glasgow's next two competition days (their evening sessions
    // land in Melbourne's morning, so "today" here is tonight/overnight)
    $("cg-upcoming").innerHTML = (cg.upcoming || []).map((d, i) => {
      const dt = new Date(d.date + "T12:00:00");
      const label = (i === 0 ? "Today in Glasgow — " : "Tomorrow — ") +
        dt.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "long" });
      const finals = d.finals.length
        ? `<div class="cg-finals">🥇 ${d.finals.map(f => `${esc(f.sport)}${f.golds > 1 ? ` ×${f.golds}` : ""}`).join(" · ")}</div>`
        : "";
      const comp = d.competing.length
        ? `<div class="cg-comp">Also on: ${d.competing.map(esc).join(", ")}</div>`
        : "";
      return `<div class="cg-day"><div class="cg-day-h">${esc(label)}</div>${finals}${comp}</div>`;
    }).join("");
  }

  function renderWotd(w) {
    if (!w || !w.word) return;
    $("wotd-section").hidden = false;
    $("wotd-word").textContent = w.word;
    $("wotd-phon").textContent = w.phonetic || "";
    $("wotd-pos").textContent = w.pos || "";
    $("wotd-def").textContent = w.def;
    if (w.example) {
      $("wotd-ex").hidden = false;
      $("wotd-ex").textContent = "“" + w.example + "”";
    }
    const btn = $("wotd-audio");
    btn.hidden = false;
    const clip = w.audio ? new Audio(w.audio) : null;
    let broken = !clip;
    if (clip) {
      clip.preload = "auto";
      clip.addEventListener("error", () => { broken = true; });
    }
    const speak = () => {
      // no recording (or it failed to load) — the device voice still works,
      // including offline
      try {
        const u = new SpeechSynthesisUtterance(w.word);
        u.lang = "en-AU";
        u.rate = 0.85;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      } catch { /* no speech support either */ }
    };
    btn.onclick = () => {
      if (broken) { speak(); return; }
      clip.currentTime = 0;
      clip.play().catch(() => { broken = true; speak(); });
    };
  }

  function fmtPrice(i) {
    if (i.fmt === "index") return Math.round(i.price).toLocaleString();
    if (i.fmt === "fx") return i.price.toFixed(4);
    return "$" + i.price.toFixed(2);
  }

  function renderMarkets(m) {
    if (!m || !m.items || !m.items.length) {
      $("mkt-body").innerHTML = `<tr><td colspan="3" class="muted-cell">Prices unavailable in today's refresh.</td></tr>`;
      return;
    }
    $("mkt-body").innerHTML = m.items.map(i => {
      const chg = i.chgPct == null ? "" :
        `<td class="r ${i.chgPct >= 0 ? "chg-up" : "chg-down"}">${i.chgPct >= 0 ? "+" : "−"}${Math.abs(i.chgPct).toFixed(1)}%</td>`;
      return `<tr><td>${i.label}<span class="name">${i.name}</span></td><td class="r">${fmtPrice(i)}</td>${chg || '<td class="r">–</td>'}</tr>`;
    }).join("");
    const asx = m.items.find(i => i.sym === "^AXJO");
    if (asx && asx.chgPct != null) {
      const el = $("strip-asx");
      el.textContent = `${asx.chgPct >= 0 ? "+" : "−"}${Math.abs(asx.chgPct).toFixed(1)}%`;
      el.className = "num " + (asx.chgPct >= 0 ? "chg-up" : "chg-down");
    }
    if (m.note) {
      $("mkt-note").hidden = false;
      $("mkt-note").innerHTML = `<b>Buy-plan note:</b> ${esc(m.note)}`;
    }
    if (m.movers && m.movers.length) {
      $("mkt-movers").hidden = false;
      $("mkt-movers").innerHTML = `<div class="movers-h">Big movers</div>` + m.movers.map(x => {
        const up = x.chgPct >= 0;
        const price = x.currency === "USD" ? `US$${x.price.toFixed(2)}` : `$${x.price.toFixed(2)}`;
        return `<div class="mover"><span class="mv-name">${esc(x.name)} <span class="mv-mkt">${esc(x.market)}</span></span>` +
          `<span class="mv-price">${price}</span>` +
          `<span class="${up ? "chg-up" : "chg-down"} mv-chg">${up ? "+" : "−"}${Math.abs(x.chgPct).toFixed(1)}%</span></div>`;
      }).join("");
    }
  }

  let newsData = null;
  let newsFresh = new Set(); // story ids first seen on this open
  let releasesData = null;

  const REL_GROUPS = [["Movies", "movies"], ["Shows", "shows"], ["Anime", "anime"]];

  function releasesHtml() {
    if (!releasesData) return "";
    const groups = REL_GROUPS.filter(([, key]) => releasesData[key] && releasesData[key].length);
    if (!groups.length) return "";
    return `<div class="rel-board">` + groups.map(([label, key]) =>
      `<div class="rel-group"><h4>${label}</h4>` +
      releasesData[key].map((r, i) =>
        `<div class="rel-row" data-rel="${key}-${i}" role="button" tabindex="0" aria-expanded="false" aria-label="Show synopsis">` +
        `<span class="rel-name">${esc(r.title)}${r.year ? ` <span class="rel-year">${esc(r.year)}</span>` : ""}</span>` +
        `<span class="rel-score">${r.rating != null ? "★ " + r.rating.toFixed(1) : "—"}</span></div>`
      ).join("") + `</div>`
    ).join("") + `<div class="rel-src">Ratings: IMDb (movies, shows) · AniList (anime) · Tap a title for the synopsis</div></div>`;
  }

  function bindReleaseDetails() {
    document.querySelectorAll(".rel-row[data-rel]").forEach(el => {
      el.addEventListener("click", () => {
        const next = el.nextElementSibling;
        if (next && next.classList.contains("rel-detail")) { next.remove(); el.setAttribute("aria-expanded", "false"); return; }
        el.setAttribute("aria-expanded", "true");
        document.querySelectorAll(".rel-detail").forEach(d => {d.previousElementSibling?.setAttribute("aria-expanded","false");d.remove();});
        const [key, i] = el.dataset.rel.split("-");
        const r = releasesData && releasesData[key] && releasesData[key][Number(i)];
        if (!r) return;
        const div = document.createElement("div");
        div.className = "rel-detail";
        div.innerHTML =
          (r.genres && r.genres.length ? `<div class="chips">${r.genres.map(g => `<span>${esc(g)}</span>`).join("")}</div>` : "") +
          `<div class="rel-ov">${r.overview ? esc(r.overview) : `<span style="color:var(--muted)">No synopsis available.</span>`}</div>`;
        el.after(div);
      });
    });
  }

  function renderNews(n) {
    // tolerate the pre-tabs data shape from a cached data.json
    if (n && n.stories && !n.categories) {
      n = { ...n, categories: [{ key: "top", label: "Top", stories: n.stories }] };
    }
    if (!n || !n.categories || !n.categories.length) {
      $("news-list").innerHTML = `<div class="muted-cell">No stories in today's digest.</div>`;
      return;
    }
    newsData = n;
    $("news-mode").textContent = n.mode === "llm" ? "· generated digest" : "· cross-spectrum digest";

    // stories not present last time the app was opened get a NEW pill; the
    // seen list persists on-device (capped so it never grows unbounded)
    // a story counts as seen if ANY of its outlets' links was seen, so a new
    // outlet joining a known story doesn't make it look new again
    const fps = s => { const l = (s.sources || []).map(x => x.link).filter(Boolean); return l.length ? l : [s.headline]; };
    const all = n.categories.flatMap(c => c.stories);
    const seen = new Set(safeParse(localStorage.getItem("mb_news_seen")) || []);
    newsFresh = new Set(seen.size ? all.filter(s => !fps(s).some(f => seen.has(f))).map(s => s.id) : []);
    localStorage.setItem("mb_news_seen", JSON.stringify([...new Set([...seen, ...all.flatMap(fps)])].slice(-1500)));

    const tabs = $("news-tabs");
    const keys = n.categories.map(c => c.key);
    const saved = localStorage.getItem("mb_news_tab");
    const activeKey = keys.includes(saved) ? saved : keys[0];
    tabs.innerHTML = "";
    for (const c of n.categories) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(c.key === activeKey));
      b.textContent = c.label;
      b.classList.toggle("active", c.key === activeKey);
      b.addEventListener("click", () => {
        localStorage.setItem("mb_news_tab", c.key);
        tabs.querySelectorAll("button").forEach(x => { x.classList.toggle("active", x === b); x.setAttribute("aria-pressed", String(x === b)); });
        renderStories(c.key);
      });
      tabs.appendChild(b);
    }
    renderStories(activeKey);
    renderNewsOverview(n);
  }

  function timeAgo(ts) {
    if (!ts) return "";
    const h = (Date.now() - ts) / 3600000;
    if (h < 1) return `${Math.max(1, Math.round(h * 60))}m ago`;
    if (h < 24) return `${Math.round(h)}h ago`;
    return `${Math.round(h / 24)}d ago`;
  }

  function newPill(s) {
    return newsFresh.has(s.id) ? `<span class="new-pill">NEW</span> ` : "";
  }

  function renderNewsOverview(n) {
    const topCat = n.categories.find(c => c.key === "top") || n.categories[0];
    const box = $("news-overview");
    if (!topCat || !topCat.stories.length) {
      box.innerHTML = `<div class="muted-cell">No headlines yet.</div>`;
      return;
    }
    box.innerHTML = topCat.stories.slice(0, 4).map(s => {
      const meta = [`${s.sources.length} outlet${s.sources.length === 1 ? "" : "s"}`,
        timeAgo(s.ts) || null,
        s.divergent ? `<span class="split-flag">narrative split</span>` : null].filter(Boolean).join(" · ");
      return `<div class="mini-story${s.img ? " has-img" : ""}" role="button" tabindex="0">` +
        (s.img ? `<img class="mini-img" src="${esc(s.img)}" alt="" loading="lazy" onerror="this.remove()">` : "") +
        `<h3>${newPill(s)}${esc(s.headline)}</h3><div class="src">${meta}</div></div>`;
    }).join("");
    box.querySelectorAll(".mini-story").forEach(el => {
      el.addEventListener("click", () => goTo(0));
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goTo(0); } });
    });
  }

  function renderStories(key) {
    const cat = newsData.categories.find(c => c.key === key);
    const stories = cat ? cat.stories : [];
    if (!stories.length) {
      $("news-list").innerHTML = `<div class="muted-cell">No ${cat ? cat.label.toLowerCase() : ""} stories today.</div>`;
      return;
    }
    const n = newsData;
    const prefix = key === "entertainment" ? releasesHtml() : "";
    const bindAfter = key === "entertainment";
    $("news-list").innerHTML = prefix + stories.map(s => {
      const outlets = s.sources.map(x =>
        `<a href="${esc(x.link)}" target="_blank" rel="noopener"><span class="lean-dot lean-${x.lean}"></span>${esc(x.outlet)}</a>`
      ).join(" ");

      let extra = "";
      if (s.divergent) {
        extra = `<div class="split">
          <div class="tag">Narrative split</div>
          <div class="view left"><b>Left-leaning outlets:</b> ${esc(s.left_view || "")}</div>
          <div class="view right"><b>Right-leaning outlets:</b> ${esc(s.right_view || "")}</div>
          ${s.common_ground ? `<div class="view common"><b>Both agree:</b> ${esc(s.common_ground)}</div>` : ""}
        </div>`;
      } else if (s.hasBothSides && n.mode !== "llm") {
        const items = s.sources
          .filter(x => x.lean !== "centre")
          .map(x => `<div class="cmp-item"><span class="lean-dot lean-${x.lean}"></span><b>${esc(x.outlet)}:</b> ${esc(x.title)}</div>`)
          .join("");
        extra = `<details class="compare"><summary>Compare source coverage</summary>${items}</details>`;
      }

      const age = timeAgo(s.ts);
      return `<div class="story">
        ${s.img ? `<img class="story-img" src="${esc(s.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
        <h2>${newPill(s)}${esc(s.headline)}</h2>
        ${s.summary ? `<div class="evidence-label">${n.mode === "llm" ? "Generated summary · read the linked reporting" : "Source snippet · may be incomplete"}</div><div class="sum">${esc(s.summary)}</div>` : ""}
        ${extra}
        <div class="outlets">${outlets}${age ? `<span class="story-age">${age}</span>` : ""}</div>
      </div>`;
    }).join("");
    if (bindAfter) bindReleaseDetails();
  }

  // ---------------------------------------------------------------- sport --
  // Config-driven leagues from ESPN's public scoreboard API. Each league
  // fetches its own window of results + fixtures; empty leagues hide.
  // Tapping a match expands scorers / quarter scores / odds / ladder spots.
  const sportEvents = new Map();       // event id -> { e, lg }
  const standingsCache = new Map();    // league key -> Map(team id -> rank)

  function ordinal(n) {
    const s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  async function leagueRanks(lg) {
    if (!lg.standings) return null;
    if (standingsCache.has(lg.key)) return standingsCache.get(lg.key);
    try {
      const d = await (await fetch(`https://site.api.espn.com/apis/v2/sports/${lg.path}/standings`)).json();
      const entries = (d.children && d.children[0] && d.children[0].standings && d.children[0].standings.entries) ||
        (d.standings && d.standings.entries) || [];
      const map = new Map();
      for (const en of entries) {
        const rank = (en.stats || []).find(s => s.name === "rank" || s.type === "rank");
        if (en.team && rank) map.set(String(en.team.id), Number(rank.displayValue || rank.value));
      }
      standingsCache.set(lg.key, map);
      return map;
    } catch { return null; }
  }

  async function buildMatchDetail(e, lg) {
    if (lg.type === "cricket") return cricketDetail(e); // header-feed event — everything's inline
    const comp = (e.competitions || [])[0] || {};
    const cs = comp.competitors || [];
    const home = cs.find(c => c.homeAway === "home") || cs[0] || {};
    const away = cs.find(c => c.homeAway === "away") || cs[1] || {};
    const state = e.status && e.status.type ? e.status.type.state : "pre";
    const parts = [];

    // soccer: goal-by-goal from match details
    const goals = (comp.details || []).filter(d => d.scoringPlay);
    if (goals.length) {
      const side = id => (String(id) === String(home.team && home.team.id) ? "home" : "away");
      const fmt = d => {
        const t = (d.type && d.type.text) || "";
        const mark = /penalty/i.test(t) ? " (pen)" : /own goal/i.test(t) ? " (og)" : "";
        const who = (d.athletesInvolved && d.athletesInvolved[0] && d.athletesInvolved[0].displayName) || "?";
        return `${(d.clock && d.clock.displayValue) || ""} ${esc(who)}${mark}`;
      };
      const h = goals.filter(g => g.team && side(g.team.id) === "home").map(fmt).join("<br>");
      const a = goals.filter(g => g.team && side(g.team.id) === "away").map(fmt).join("<br>");
      parts.push(`<div class="goals"><div>${h || "—"}</div><div class="away">${a || "—"}</div></div>`);
      // half-time score inferred from goal clocks
      if (state !== "pre") {
        const ht = s => goals.filter(g => g.team && side(g.team.id) === s && parseInt(g.clock && g.clock.displayValue) <= 45).length;
        parts.push(`<div><b>HT</b> ${ht("home")}–${ht("away")}</div>`);
      }
    }

    // AFL (and similar): running score by quarter
    const hls = home.linescores || [], als = away.linescores || [];
    if (hls.length >= 2 && als.length >= 2) {
      const cum = ls => ls.reduce((acc, l) => { acc.push((acc[acc.length - 1] || 0) + (l.value || 0)); return acc; }, []);
      const hc = cum(hls), ac = cum(als);
      const names = ["Q1", "HT", "3QT", "FT"];
      parts.push(`<div><b>By quarter:</b> ` + hc.map((v, i) => `${names[i] || "Q" + (i + 1)} ${v}–${ac[i]}`).join(" · ") + `</div>`);
    }

    // stat leaders (AFL provides goals + disposals)
    const leaderLine = t => {
      const ls = (t.leaders || []).slice(0, 2).map(l => {
        const top = l.leaders && l.leaders[0];
        return top ? `${l.name}: ${esc(top.athlete ? top.athlete.shortName || top.athlete.displayName : "?")} ${esc(top.displayValue)}` : null;
      }).filter(Boolean);
      return ls.length ? `<div><b>${esc(t.team ? t.team.abbreviation : "")}</b> — ${ls.join(", ")}</div>` : "";
    };
    if ((home.leaders || []).length || (away.leaders || []).length) {
      parts.push(leaderLine(home) + leaderLine(away));
    }

    // odds (usually on upcoming games)
    const odds = (comp.odds || [])[0];
    if (odds && odds.details) {
      parts.push(`<div><b>Odds:</b> ${esc(odds.details)}${odds.overUnder ? ` · O/U ${esc(odds.overUnder)}` : ""}</div>`);
    }

    // ladder positions
    const ranks = await leagueRanks(lg);
    if (ranks && home.team && away.team) {
      const hr = ranks.get(String(home.team.id)), ar = ranks.get(String(away.team.id));
      if (hr && ar) parts.push(`<div><b>Ladder:</b> ${esc(home.team.abbreviation)} ${ordinal(hr)} · ${esc(away.team.abbreviation)} ${ordinal(ar)}</div>`);
    }

    if (state === "pre" && comp.venue && comp.venue.fullName) {
      parts.push(`<div><b>Venue:</b> ${esc(comp.venue.fullName)}</div>`);
    }

    return parts.filter(Boolean).join("") || `<div>No extra detail available for this one.</div>`;
  }

  function matchRow(e) {
    const comp = (e.competitions || [])[0] || {};
    const cs = comp.competitors || [];
    const home = cs.find(c => c.homeAway === "home") || cs[0] || {};
    const away = cs.find(c => c.homeAway === "away") || cs[1] || {};
    const state = e.status && e.status.type ? e.status.type.state : "pre"; // pre | in | post
    const note = comp.notes && comp.notes[0] && comp.notes[0].headline || "";

    const team = (t, side) => {
      const logo = t.team && t.team.logo ? `<img src="${esc(t.team.logo)}" alt="" loading="lazy">` : "";
      const winner = state === "post" && t.winner ? " wc-winner" : "";
      return `<span class="wc-team ${side}${winner}">${side === "home" ? logo : ""}<span class="nm">${esc(t.team ? t.team.shortDisplayName : "?")}</span>${side === "away" ? logo : ""}</span>`;
    };

    let mid;
    if (state === "post") {
      mid = `<span class="wc-mid"><span class="wc-score">${esc(home.score ?? "")}–${esc(away.score ?? "")}</span><span class="wc-when">${esc(e.status.type.shortDetail || "FT")}</span></span>`;
    } else if (state === "in") {
      mid = `<span class="wc-mid"><span class="wc-score live">${esc(home.score ?? "")}–${esc(away.score ?? "")}</span><span class="wc-when live">${esc(e.status.displayClock || "LIVE")}</span></span>`;
    } else {
      const when = new Date(e.date).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" });
      mid = `<span class="wc-mid"><span class="wc-score" style="color:var(--muted)">v</span><span class="wc-when">${esc(when)}</span></span>`;
    }

    const noteRow = note ? `<span class="wc-when" style="grid-column:1/-1;text-align:center">${esc(note)}</span>` : "";
    return `<button type="button" class="wc-match" data-eid="${esc(e.id)}" aria-expanded="false" aria-label="Show match details">${team(home, "home")}${mid}${team(away, "away")}${noteRow}</button>`;
  }

  // Cricket comes from ESPN's cricket header feed (site.web.api — the main
  // site API has no cricket). Scores are innings strings ("290 & 81/3"), so
  // rows stack the two teams instead of using the home–away grid.
  const CRICKET_NATIONS = ["Australia", "England", "India", "Pakistan", "South Africa", "New Zealand", "Sri Lanka", "West Indies", "Bangladesh", "Afghanistan", "Zimbabwe", "Ireland"];

  function cricketRow(e, league) {
    const state = e.status; // "pre" | "in" | "post"
    const team = c => {
      const win = state === "post" && c.winner ? " wc-winner" : "";
      return `<span class="ckt-team${win}"><span class="nm">${esc(c.displayName || "?")}</span><span class="ckt-score">${esc(c.score || "")}</span></span>`;
    };
    const stat = state === "pre"
      ? new Date(e.date).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" })
      : (e.summary || (state === "in" ? "Live" : "Result"));
    return `<button type="button" class="wc-match ckt" data-eid="${esc(e.id)}" aria-expanded="false" aria-label="Show match details">` +
      (e.competitors || []).slice(0, 2).map(team).join("") +
      `<span class="ckt-status"><span class="ckt-league">${esc(league)}</span><span class="ckt-state${state === "in" ? " live" : ""}">${esc(stat)}</span></span></button>`;
  }

  function cricketDetail(e) {
    const parts = [];
    if (e.name) parts.push(`<div><b>Match:</b> ${esc(e.name)}</div>`);
    for (const c of e.competitors || []) {
      if (c.score) parts.push(`<div><b>${esc(c.displayName)}:</b> ${esc(c.score)}${c.winner ? " — won" : ""}</div>`);
    }
    if (e.summary) parts.push(`<div><b>Status:</b> ${esc(e.summary)}</div>`);
    const loc = typeof e.location === "string" ? e.location : (e.location && (e.location.fullName || e.location.name)) || "";
    if (loc) parts.push(`<div><b>Venue:</b> ${esc(loc)}</div>`);
    parts.push(`<div><b>Start:</b> ${esc(new Date(e.date).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}</div>`);
    return parts.join("") || `<div>No extra detail available for this one.</div>`;
  }

  // An F1 "event" is the whole weekend: competitions[] holds FP1 through the
  // Race, and ESPN flags the event Final once practice ends. Every race-level
  // field (state, start time, podium) must come from the Race session itself.
  function raceComp(e) {
    const comps = e.competitions || [];
    return comps.find(c => c.type && /^race$/i.test(c.type.abbreviation || c.type.text || "")) ||
      comps[comps.length - 1] || {};
  }
  function raceState(e) {
    const c = raceComp(e);
    return c.status && c.status.type ? c.status.type.state : "pre";
  }

  // ESPN race names carry title sponsors and there's no clean field. Strip
  // the known ones (from the 2026 calendar); an unknown sponsor just shows
  // the full name, which is long but never wrong.
  const F1_SPONSORS = /^(Qatar Airways|Singapore Airlines|Etihad Airways|Gulf Air|MSC Cruises|Moët & Chandon|Tag Heuer|Crypto\.com|Heineken|Aramco|Lenovo|Pirelli|STC|AWS)\s+/i;

  function raceRow(e) {
    const race = raceComp(e);
    const state = raceState(e);
    const name = (e.name || e.shortName || "").replace(F1_SPONSORS, "");
    const start = race.date || e.date;
    if (state === "post") {
      const podium = (race.competitors || [])
        .filter(c => c.order >= 1 && c.order <= 3)
        .sort((a, b) => a.order - b.order)
        .map(c => `${c.order}. ${esc(c.athlete ? (c.athlete.shortName || c.athlete.displayName) : "?")}`)
        .join(" · ");
      return `<div class="wc-match race"><div class="race-name wc-winner">${esc(name)}</div><div class="race-detail">${podium || "Finished"}</div></div>`;
    }
    const when = new Date(start).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    const days = Math.round((startOfDay(start) - startOfDay(Date.now())) / 86400000); // calendar days, DST-safe
    const rel = state === "in" ? "" : days === 0 ? " · today" : days === 1 ? " · tomorrow" : days > 1 ? ` · in ${days} days` : "";
    return `<div class="wc-match race"><div class="race-name">${esc(name)}</div><div class="race-detail">${esc(when)}${rel}${state === "in" ? ` · <span class="chg-up">LIVE</span>` : ""}</div></div>`;
  }

  // ESPN answers dates=YYYYMMDD-YYYYMMDD with HTTP 400 for team sports since
  // Sept 2026; month queries (dates=YYYYMM) still work. Fetch every month the
  // window touches (padded a day for timezone edges), merge, and let the
  // caller filter to the exact window.
  async function espnWindow(path, from, to, timeout = 0) {
    const lo = new Date(from.getTime() - 86400000), hi = new Date(to.getTime() + 86400000);
    const months = [];
    for (let y = lo.getUTCFullYear(), m = lo.getUTCMonth();
      y < hi.getUTCFullYear() || (y === hi.getUTCFullYear() && m <= hi.getUTCMonth());
      m === 11 ? (y++, m = 0) : m++) {
      months.push(`${y}${String(m + 1).padStart(2, "0")}`);
    }
    const pages = await Promise.all(months.map(async ym => {
      const controller = timeout ? new AbortController() : null;
      const abort = controller ? setTimeout(() => controller.abort(), timeout) : null;
      try {
        const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${ym}`, controller ? { signal: controller.signal } : undefined);
        if (!r.ok) return null;
        const { events } = await r.json();
        return Array.isArray(events) ? events : null;
      } catch { return null; } finally { if (abort !== null) clearTimeout(abort); }
    }));
    const byId = new Map();
    for (const page of pages) for (const event of page || []) byId.set(String(event.id), event);
    return { events: [...byId.values()], incomplete: pages.includes(null) };
  }

  async function loadSports() {
    let anyLive = false, failed = 0;
    const checkedEvents = new Map();

    // Australia matches always; Ashes / World Cups by name; plus
    // any international between two full-member nations so the section has
    // life when Australia is between series.
    async function cricketBlock(lg) {
      const response = await fetch("https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket&lang=en&region=au");
      if (!response.ok) throw new Error("Cricket scores unavailable");
      const data = await response.json();
      const leagues = data?.sports?.[0]?.leagues;
      if (!Array.isArray(leagues)) throw new Error("Invalid cricket scores");
      const evs = [];
      await bbl; // only use generic BBL results if the dedicated feed had none
      for (const l of leagues) {
        if (bblAvailable && MorningBriefBbl.isLeague(l)) continue; // shown in its dedicated block
        for (const e of l.events || []) evs.push({ e, league: l.name || "" });
      }
      const isAus = t => /^Australia( Women| A)?$/.test(t);
      const isNation = t => CRICKET_NATIONS.some(n => t === n || t === n + " Women");
      const marquee = /big bash|bbl|ashes|world cup|champions trophy/i;
      const picked = evs.filter(({ e, league }) => {
        const teams = (e.competitors || []).map(c => c.displayName || "");
        return teams.some(isAus) || marquee.test(league + " " + (e.name || "")) ||
          (teams.length >= 2 && teams.every(isNation));
      }).sort((a, b) => Date.parse(a.e.date) - Date.parse(b.e.date));
      if (!picked.length) return "";
      if (picked.some(x => x.e.status === "in")) anyLive = true;
      const post = picked.filter(x => x.e.status === "post").slice(-(lg.results || 3));
      const rest = picked.filter(x => x.e.status !== "post").slice(0, lg.upcoming || 3);
      const rows = [...post, ...rest].map(({ e, league }) => {
        checkedEvents.set(String(e.id), { e, lg });
        return cricketRow(e, league);
      });
      return `<div class="sport-league"><div class="sport-lg-label">${esc(lg.label)}</div><div class="wc-list">${rows.join("")}</div></div>`;
    }

    async function bblBlock() {
      const label = "Big Bash League (BBL)";
      const lg = { key: "bbl", label, type: "cricket" };
      const shell = html => `<div class="sport-league"><div class="sport-lg-label">${label}</div>${html}</div>`;
      const noData = '<div class="muted-cell">BBL scores and fixtures are temporarily unavailable.</div>';
      try {
        const { results, upcoming, incomplete } = await MorningBriefBbl.load(espnWindow);
        if (!results.length && !upcoming.length) return incomplete ? shell(noData) : "";
        bblAvailable = true;
        const rows = (events, title) => events.length ? `<div class="sport-lg-label">${title}</div><div class="wc-list">${events.map(e => {
          checkedEvents.set(e.id, { e, lg });
          return cricketRow(e, "BBL");
        }).join("")}</div>` : "";
        return shell(rows(results, "Recent results") + rows(upcoming, "Upcoming games") +
          (incomplete && (results.length < 2 || upcoming.length < 2) ? '<div class="muted-cell">Some BBL matches may be unavailable.</div>' : ""));
      } catch {
        return shell(noData);
      }
    }

    let bblAvailable = false;
    const bbl = bblBlock();
    const blocks = await Promise.all((CFG.sports || []).map(async lg => {
      if (lg.type === "cricket") {
        try {
          return await cricketBlock(lg);
        } catch {
          failed++;
          return "";
        }
      }
      const from = new Date(Date.now() - lg.pastH * 3600 * 1000);
      const to = new Date(Date.now() + lg.futureD * 86400 * 1000);
      const { events: all, incomplete } = await espnWindow(lg.path, from, to);
      if (incomplete) failed++;
      const isRace = lg.type === "race";
      const when = e => Date.parse(isRace ? (raceComp(e).date || e.date) : e.date);
      const state = isRace ? raceState : e => (e.status && e.status.type ? e.status.type.state : "pre");
      const events = all
        .filter(e => state(e) === "in" || (when(e) >= +from && when(e) <= +to))
        .sort((a, b) => when(a) - when(b));
      if (!events.length) return "";
      if (events.some(e => state(e) === "in")) anyLive = true;

      let rows;
      if (lg.type === "race") {
        const past = events.filter(e => state(e) === "post").slice(-1);
        const next = events.filter(e => state(e) !== "post").slice(0, 1);
        rows = [...past, ...next].map(raceRow);
      } else {
        const results = events.filter(e => state(e) === "post").slice(-(lg.results || 3));
        const rest = events.filter(e => state(e) !== "post").slice(0, lg.upcoming || 4);
        rows = [...results, ...rest].map(ev => {
          checkedEvents.set(String(ev.id), { e: ev, lg });
          return matchRow(ev);
        });
      }
      if (!rows.length) return "";
      return `<div class="sport-league"><div class="sport-lg-label">${esc(lg.label)}</div><div class="wc-list">${rows.join("")}</div></div>`;
    }));

    const html = [...blocks, await bbl].filter(Boolean).join("");
    $("sport-section").hidden=false;
    if (failed) {
      const message = failed === 1 ? "One league check was incomplete." : failed + " league checks were incomplete.";
      health("sport-health", message + " " + (sportsCheckedAt ? "Keeping results checked " + checkTime(sportsCheckedAt) + "." : "Some scores may be unavailable. Try again."));
      if (sportsCheckedAt) {
        $("sport-live").textContent = "";
        return;
      }
    }
    else {sportsCheckedAt=new Date().toISOString();health("sport-health","");}
    $("sport-stamp").textContent=sportsCheckedAt?"ESPN · Checked "+checkTime(sportsCheckedAt):"ESPN · Incomplete source check";
    $("sport-live").textContent = anyLive ? "· live" : "";
    sportEvents.clear();
    for (const [id, event] of checkedEvents) sportEvents.set(id, event);
    if (!html) {
      $("sport-list").textContent = failed ? "Scores unavailable." : "No matches in the configured window.";
      return;
    }
    $("sport-list").innerHTML = html;

    // tap a match to expand its detail panel (one open at a time)
    $("sport-list").querySelectorAll(".wc-match[data-eid]").forEach(el => {
      el.addEventListener("click", async () => {
        const next = el.nextElementSibling;
        if (next && next.classList.contains("wc-detail")) { next.remove(); el.setAttribute("aria-expanded", "false"); return; }
        el.setAttribute("aria-expanded", "true");
        $("sport-list").querySelectorAll(".wc-detail").forEach(d => {d.previousElementSibling?.setAttribute("aria-expanded","false");d.remove();});
        const reg = sportEvents.get(el.dataset.eid);
        if (!reg) return;
        const div = document.createElement("div");
        div.className = "wc-detail";
        div.innerHTML = `<div>Loading…</div>`;
        el.after(div);
        div.innerHTML = await buildMatchDetail(reg.e, reg.lg);
      });
    });
  }

  // ------------------------------------------------------------ deadlines --
  function daysUntil(iso) {
    return Math.round((startOfDay(new Date(iso + "T00:00:00")) - startOfDay(new Date())) / 86400000); // round: DST days are 23/25h
  }

  function renderDeadlines() {
    const wrap = $("deadline-list");
    wrap.innerHTML = "";
    let stripSet = false;
    for (const d of CFG.deadlines) {
      const days = d.deadline ? daysUntil(d.deadline) : null;
      if (days != null && days < -30) continue; // long past — drop
      if (d.hideUntilDays && days != null && days > d.hideUntilDays) continue;

      const item = document.createElement("div");
      item.className = "item";
      const badge = d.badge || (days != null ? (days >= 0 ? `${days} days left` : "overdue") : "");
      let inner = `<div class="head"><div class="title">${esc(d.title)}</div><div class="days">${esc(badge)}</div></div>`;

      if (d.progressKey && d.target) {
        const spent = parseFloat(localStorage.getItem(d.progressKey) || "0") || 0;
        const pct = Math.min(100, Math.round((spent / d.target) * 100));
        inner += `<div class="bar"><div style="width:${pct}%"></div></div>`;
        inner += `<div class="sub">${esc(d.sub || "")}</div>`;
        inner += `<div class="spent-edit">Progress: <button data-key="${d.progressKey}" data-target="${d.target}">$${spent.toLocaleString()} of $${d.target.toLocaleString()} (${pct}%) — tap to update</button></div>`;
      } else if (d.sub) {
        inner += `<div class="sub">${esc(d.sub)}</div>`;
      }
      item.innerHTML = inner;
      wrap.appendChild(item);

      if (!stripSet && days != null && days >= 0) {
        $("strip-days").textContent = days;
        $("strip-days-lbl").textContent = d.stripLabel || "days left";
        stripSet = true;
      }
    }
    $("strip-days").parentElement.hidden = !stripSet; // no live countdown: drop the cell
    wrap.querySelectorAll(".spent-edit button").forEach(btn => {
      btn.addEventListener("click", () => {
        const cur = localStorage.getItem(btn.dataset.key) || "0";
        const v = prompt("Total so far ($):", cur);
        if (v === null) return;
        const n = parseFloat(v.replace(/[^0-9.]/g, ""));
        if (!isNaN(n) && n >= 0) { localStorage.setItem(btn.dataset.key, String(n)); renderDeadlines(); }
      });
    });
  }

  // ---------------------------------------------------------------- focus --
  function focusLoad() { return safeParse(localStorage.getItem("mb_focus")) || []; }
  function focusSave(items) { localStorage.setItem("mb_focus", JSON.stringify(items)); }
  function renderFocus() {
    const list = $("focus-list");
    const items = focusLoad();
    list.innerHTML = "";
    if (!items.length) {
      list.innerHTML = `<div class="focus-row"><span style="color:var(--muted)">Nothing yet — add the one thing today needs.</span></div>`;
      return;
    }
    items.forEach((it, i) => {
      const row = document.createElement("div");
      row.className = "focus-row" + (it.done ? " done" : "");
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = !!it.done;
      cb.setAttribute("aria-label", "Mark done: " + it.text);
      cb.addEventListener("change", () => { items[i].done = cb.checked; focusSave(items); renderFocus(); });
      const span = document.createElement("span");
      span.textContent = it.text;
      const del = document.createElement("button");
      del.className = "del"; del.textContent = "×";
      del.setAttribute("aria-label", "Remove: " + it.text);
      del.addEventListener("click", () => { items.splice(i, 1); focusSave(items); renderFocus(); });
      row.append(cb, span, del);
      list.appendChild(row);
    });
  }
  function focusAdd() {
    const input = $("focus-input");
    const t = input.value.trim();
    if (!t) return;
    const items = focusLoad();
    items.push({ text: t, done: false });
    focusSave(items);
    input.value = "";
    renderFocus();
  }
  $("focus-btn").addEventListener("click", focusAdd);
  $("focus-input").addEventListener("keydown", e => { if (e.key === "Enter") focusAdd(); });

  // ---------------------------------------------------------------- utils --
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function round1(n) { return Math.round(n * 10) / 10; }
  function safeParse(s) { try { return JSON.parse(s); } catch { return null; } }

  // -------------------------------------------------------- notifications --
  function b64ToUint8(s) {
    const pad = "=".repeat((4 - (s.length % 4)) % 4);
    const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
  }

  async function enablePush() {
    const note = $("push-note");
    note.hidden = false;
    if (!("Notification" in window) || !("PushManager" in window)) {
      note.textContent = "Notifications need the app installed via Add to Home Screen (iOS 16.4+). Open the installed app and try again.";
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { note.textContent = "Permission not granted — you can allow notifications in Settings later."; return; }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToUint8(CFG.vapidPublicKey),
        });
      }
      const json = JSON.stringify(sub.toJSON());
      let copied = false;
      try { await navigator.clipboard.writeText(json); copied = true; } catch { /* clipboard blocked */ }
      localStorage.setItem("mb_push_enabled", "1");
      $("push-btn").textContent = "🔔 Notification key copied — tap to copy again";
      note.textContent = (copied ? "Subscription copied to your clipboard. " : "Copy this and ") +
        "Paste it to Claude (or into the repo secret PUSH_SUBSCRIPTION) to finish setup." +
        (copied ? "" : " " + json);
    } catch (e) {
      note.textContent = "Couldn't subscribe: " + e.message;
    }
  }
  $("push-btn").addEventListener("click", enablePush);
  if (localStorage.getItem("mb_push_enabled")) {
    $("push-btn").textContent = "🔔 Morning notification set up — tap to re-copy the key";
  }

  // ------------------------------------------------------------ game tabs --
  const GAME_PANES = { wordle: "wordle-game", xword: "xword-game", conn: "conn-game" };
  const gameTabs = document.querySelectorAll("#game-tabs button");
  function showGame(g) {
    if (!GAME_PANES[g]) g = "wordle";
    for (const [k, id] of Object.entries(GAME_PANES)) $(id).hidden = k !== g;
    gameTabs.forEach(b => { b.classList.toggle("active", b.dataset.g === g); b.setAttribute("aria-pressed", String(b.dataset.g === g)); });
    localStorage.setItem("mb_game_tab", g);
  }
  gameTabs.forEach(button => button.addEventListener("click", () => {
    const game = button.dataset.g;
    showGame(game);
    if (game === "wordle" || game === "xword") $(GAME_PANES[game]).focus({ preventScroll: true });
  }));
  showGame(localStorage.getItem("mb_game_tab") || "wordle");

  document.addEventListener("keydown",e=>{const el=e.target.closest(".rel-row[data-rel]");if(el&&(e.key==="Enter"||e.key===" ")){e.preventDefault();el.click();}});
  // ----------------------------------------------------------------- init --
  $("games-date-line").textContent =
    `Puzzle #${(window.MB_DAYNUM || 0) + 1} · new puzzles daily`;
  $("wx-loc").addEventListener("click", () => {
    $("wx-loc").textContent = "· updating…";
    loadWeather(true);
  });
  $("set-loc").addEventListener("click", () => {
    leaveSheet(1);
    $("wx-loc").textContent = "· updating…";
    loadWeather(true);
  });
  renderDeadlines();
  renderFocus();
  const initialContent = [loadWeather(), loadData(), loadSports()];
  if (startSection) {
    const stop = new AbortController();
    for (const type of ["keydown","pointerdown","wheel","touchstart"]) {
      window.addEventListener(type,()=>stop.abort(),{once:true,passive:true,signal:stop.signal});
    }
    const place = () => {
      if (!stop.signal.aborted && document.querySelector(".app-nav a[aria-current]")?.dataset.section === startSection) {
        $(startSection).scrollIntoView({block:"start",behavior:"instant"});
      }
    };
    window.addEventListener("load",place,{once:true,signal:stop.signal});
    Promise.allSettled(initialContent).then(() => { place(); stop.abort(); });
  }
})();

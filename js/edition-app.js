// Morning Brief core: header, weather (GPS), markets + news (data.json),
// countdowns, and the focus checklist. Games live in wordle.js / crossword.js.
(function () {
  "use strict";
  const CFG = window.MB_CONFIG;
  const $ = id => document.getElementById(id);

  // The phone uses native scroll snapping. Each page keeps its vertical position.
  const pager = $("pager");
  const pages = [...pager.querySelectorAll(".page")];
  const links = [...document.querySelectorAll(".app-nav a")];
  const backToTodayStory = $("back-to-today-story");
  const phoneLayout = matchMedia("(max-width: 760px), (max-width: 950px) and (pointer: coarse)");
  const routes = ["#news", "#today", "#games"];
  let curPage = 1;
  let swipeTimer;

  function showPage(index) {
    curPage = index;
    if (index !== 0) backToTodayStory.hidden = true;
    pages.forEach((page, i) => {
      page.hidden = !phoneLayout.matches && i !== index;
      page.inert = i !== index;
    });
    window.MorningBriefNews?.watchImages();
    for (const link of links) {
      const selected = Number(link.dataset.page) === index;
      if (selected) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }

  function alignPager() {
    clearTimeout(swipeTimer);
    if (phoneLayout.matches) pager.scrollLeft = curPage * pager.clientWidth;
  }

  function routeHeading(index) {
    if (index === 2 && window.MBGamesRedesign) return window.MBGamesRedesign.focusTarget() || pages[index].querySelector("h1");
    return pages[index].querySelector("h1");
  }

  function focusPage(target, pointer = false) {
    target.tabIndex = -1;
    target.toggleAttribute("data-pointer-focus", pointer);
    target.focus({ preventScroll: true });
  }
  pager.addEventListener("focusout", event => event.target.removeAttribute("data-pointer-focus"));

  const desktopScroll = new Map();

  function focusVisiblePage(index, pointer) {
    const heading = routeHeading(index);
    const title = heading.getBoundingClientRect();
    const pane = phoneLayout.matches ? pages[index].getBoundingClientRect() : { top: 0, bottom: innerHeight };
    if (title.top >= pane.top && title.bottom <= pane.bottom) focusPage(heading, pointer);
    else links.find(link => link.getAttribute("aria-current") === "page")?.focus({ preventScroll: true });
  }

  function goTo(index, { focus = true, keepPlace = false, pointer = false } = {}) {
    const switching = index !== curPage;
    if (switching && !phoneLayout.matches) desktopScroll.set(curPage, window.scrollY);
    showPage(index);
    alignPager();
    if (!focus) return;

    history.replaceState(null, "", routes[index]);

    const restorePlace = keepPlace && switching;
    if (!phoneLayout.matches) window.scrollTo({ top: restorePlace ? desktopScroll.get(index) || 0 : 0, behavior: "instant" });
    else if (!restorePlace) pages[index].scrollTo({ top: 0, behavior: "instant" });
    focusVisiblePage(index, pointer);
  }

  function settleSwipe() {
    if (!phoneLayout.matches || !pager.clientWidth) return;
    const index = Math.min(pages.length - 1, Math.max(0, Math.round(pager.scrollLeft / pager.clientWidth)));
    if (index === curPage) return;
    const focusWasOnOldPage = pages[curPage].contains(document.activeElement);
    showPage(index);
    history.replaceState(null, "", routes[index]);
    if (focusWasOnOldPage) focusVisiblePage(index, true);
  }

  pager.addEventListener("scroll", () => {
    clearTimeout(swipeTimer);
    swipeTimer = setTimeout(settleSwipe, 140);
  }, { passive: true });
  pager.addEventListener("scrollend", () => {
    clearTimeout(swipeTimer);
    settleSwipe();
  });
  phoneLayout.addEventListener("change", () => {
    showPage(curPage);
    alignPager();
  });
  window.addEventListener("resize", alignPager);

  for (const link of links) {
    link.addEventListener("click", event => {
      event.preventDefault();
      backToTodayStory.hidden = true;
      goTo(Number(link.dataset.page), { keepPlace: true, pointer: event.detail > 0 });
    });
  }
  const startPage = routes.indexOf(location.hash);
  goTo(startPage < 0 ? 1 : startPage, { focus: false });
  document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    focusPage(routeHeading(curPage));
    if (phoneLayout.matches) pages[curPage].scrollTop = 0;
    else window.scrollTo({ top: 0, behavior: "instant" });
  });

  let openSheetId = null, sheetOpener = null;
  function openSheet(id, trigger = document.activeElement) {
    const previous = openSheetId && $(openSheetId);
    if (!previous) sheetOpener = trigger;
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
    d.addEventListener("close",()=>{
      if (d.id === "sheet-section" && !d.open) $("section-bank").append(...$("section-content").children);
      if(openSheetId!==d.id || d.open)return;
      openSheetId=null;
      if (d.id === "sheet-section" && secondaryRoute()) history.replaceState(null, "", routes[curPage]);
      if (sheetOpener?.isConnected && !sheetOpener.closest("[hidden]")) sheetOpener.focus();
      else if (["today-deadline", "today-focus"].includes(sheetOpener?.id)) nextUpTarget().focus();
      else if (sheetOpener?.id === "today-word-link") $("today-news-edition").focus();
    });
    d.addEventListener("click",e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet();});
  });
  document.querySelectorAll(".sheet-close").forEach(b=>b.addEventListener("click",closeSheet));
  $("open-more").addEventListener("click", event => openSheet("sheet-more", event.currentTarget));
  $("more-deals").addEventListener("click",()=>openSheet("sheet-deals"));
  $("more-settings").addEventListener("click",()=>openSheet("sheet-settings"));
  $("more-data-status").addEventListener("click", () => openSheet("sheet-data-status"));
  for (const button of document.querySelectorAll(".return-more")) button.onclick=()=>{
    openSheet("sheet-more"); $(button.dataset.ref)?.focus();
  };
  const bar=$("sheet-section").querySelector(".sheet-head");
  if(window.ResizeObserver)new ResizeObserver(()=>{
    if(bar.offsetHeight)$("sheet-section").style.setProperty("--bar-height",bar.offsetHeight+"px");
  }).observe(bar);
  let activeSection = "";
  $("back-to-more").addEventListener("click", () => {
    if (secondaryRoute()) history.replaceState(null, "", routes[curPage]);
    openSheet("sheet-more");
    $("sheet-more").querySelector('[data-more-section="' + activeSection + '"]:not([hidden])')?.focus();
  });
  const secondarySections = {
    "markets-section": "Markets", "sport-section": "Sport", "deadlines-section": "Coming up",
    "focus-section": "Your focus", "wotd-section": "Word of the Day", "releases-section": "Recently Released",
  };
  function secondaryRoute() {
    const id = location.hash === "#markets" ? "markets-section" : location.hash.slice(1);
    return Object.hasOwn(secondarySections, id) ? id : "";
  }
  function openSection(id, trigger = $("open-more")) {
    activeSection = id;
    $("section-bank").append(...$("section-content").children);
    $("section-content").append($(id));
    $("more-section-title").textContent = secondarySections[id];
    if (id === "markets-section" && $("market-detail").tagName === "DETAILS") $("market-detail").open = true;
    if (id === "sport-section" && $("sport-detail").tagName === "DETAILS") $("sport-detail").open = true;
    if (id === "focus-section") $("focus-section").querySelector("details").open = true;
    if (id === "deadlines-section") renderDeadlines();
    openSheet("sheet-section", trigger);
  }
  document.querySelectorAll("[data-more-section]").forEach(button =>
    button.addEventListener("click", () => openSection(button.dataset.moreSection, button)));
  $("section-bank").append(...Object.keys(secondarySections).map($));

  const defaultOrder=["weather-section","news-overview-section","focus-section","markets-section","sport-section","wotd-section","deadlines-section","releases-section"];
  const todayShortcuts={"markets-section":"today-markets","sport-section":"today-sport","releases-section":"today-releases"};
  const summaryControl=$("show-today-summaries");
  let sectionOrder;
  try { sectionOrder=JSON.parse(MBStore.getItem("mb_section_order_v1")); } catch {}
  if(Array.isArray(sectionOrder))sectionOrder=sectionOrder.filter(k=>k!=="cg-section");
  summaryControl.checked = true;
  try { summaryControl.checked = MBStore.getItem("mb_today_summaries_v1") !== "false"; } catch {}
  if(Array.isArray(sectionOrder)&&sectionOrder.length===defaultOrder.length-1&&!sectionOrder.includes("releases-section")&&new Set(sectionOrder).size===sectionOrder.length&&sectionOrder.every(id=>defaultOrder.includes(id)))sectionOrder.push("releases-section");
  if(!Array.isArray(sectionOrder)||sectionOrder.length!==defaultOrder.length||new Set(sectionOrder).size!==defaultOrder.length||sectionOrder.some(id=>!defaultOrder.includes(id)))sectionOrder=[...defaultOrder];
  function todayOrder() {
    return summaryControl.checked ? sectionOrder.filter(id => Object.hasOwn(todayShortcuts,id)) : [];
  }
  function applyOrder() {
    const ordered=todayOrder();
    $("today-extras").hidden=!summaryControl.checked;
    $("today-extras").append(...ordered.map(id=>$(todayShortcuts[id])));
    $("section-order").hidden=!ordered.length;
    $("reset-order").hidden=!ordered.length;
    $("section-order").innerHTML=ordered.map((id,i)=>'<li><span>'+secondarySections[id]+'</span><button data-move="-1" data-section="'+id+'" aria-label="Move '+secondarySections[id]+' up" '+(i===0?'disabled':'')+'>Up</button><button data-move="1" data-section="'+id+'" aria-label="Move '+secondarySections[id]+' down" '+(i===ordered.length-1?'disabled':'')+'>Down</button></li>').join("");
  }
  function saveOrder(){try{MBStore.setItem("mb_section_order_v1",JSON.stringify(sectionOrder));$("order-feedback").textContent="Section order saved on this device.";}catch{$("order-feedback").textContent="Order changed in this tab only; device storage could not save it.";}applyOrder();}
  $("section-order").addEventListener("click",e=>{
    const b=e.target.closest("[data-move]");if(!b)return;
    const ordered=todayOrder();
    const other=ordered[ordered.indexOf(b.dataset.section)+Number(b.dataset.move)];
    if(!other)return;
    const from=sectionOrder.indexOf(b.dataset.section),to=sectionOrder.indexOf(other);
    [sectionOrder[from],sectionOrder[to]]=[sectionOrder[to],sectionOrder[from]];saveOrder();
    const rowButtons = [...$("section-order").querySelectorAll("button:not(:disabled)")]
      .filter(button => button.dataset.section === b.dataset.section);
    (rowButtons.find(button => button.dataset.move === b.dataset.move) || rowButtons[0])?.focus();
  });
  summaryControl.addEventListener("change",()=>{
    try {MBStore.setItem("mb_today_summaries_v1",String(summaryControl.checked));$("order-feedback").textContent="Today summaries saved on this device.";}
    catch {$("order-feedback").textContent="Summary preference changed in this tab.";}
    applyOrder();
  });
  $("reset-order").addEventListener("click",()=>{sectionOrder=[...defaultOrder];saveOrder();});
  applyOrder();
  function syncTodaySummaries() {
    for (const [name, glance] of [["markets","market-glance"],["sport","sport-glance"]]) {
      const source=$("source-"+name);
      const fallback = name === "sport"
        ? (source.dataset.state === "unavailable" ? "Scores unavailable" : "Checking scores…")
        : (source.dataset.state === "unavailable" ? "Snapshot unavailable" : "Checking the snapshot…");
      const summary = $(glance).hidden ? fallback : $(glance).textContent;
      const qualifier = source.dataset.state === "saved" ? (name === "sport" ? "Saved results" : "Saved snapshot")
        : source.dataset.state === "previous" ? "Previous edition" : "";
      $("today-"+name).querySelector("span").textContent = [summary, qualifier].filter(Boolean).join("\n");
    }
  }
  const summaryObserver=new MutationObserver(syncTodaySummaries);
  for (const id of ["market-glance","sport-glance","source-markets","source-sport"]) {
    summaryObserver.observe($(id),{childList:true,attributes:true,attributeFilter:["hidden","data-state"]});
  }
  syncTodaySummaries();
  if (secondaryRoute()) openSection(secondaryRoute());
  function checkTime(v){return new Intl.DateTimeFormat("en-AU",{weekday:"short",hour:"numeric",minute:"2-digit"}).format(new Date(v));}
  const editionDate = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
  const editionTime = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit",
  });
  function health(id, text) {
    const element = $(id);
    element.hidden = !text;
    element.querySelector("span").textContent = text;
  }
  function sourceStatus(name, state, text) {
    const row = $("source-" + name);
    row.dataset.state = state;
    row.textContent = text;
  }
  document.querySelectorAll("[data-retry]").forEach(button => button.addEventListener("click", async event => {
    const kind = button.dataset.retry;
    const keyboardFocus = button.matches(":focus-visible") ||
      (event.detail === 0 && document.activeElement === button);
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
      const dialog = button.closest("dialog");
      const active = document.activeElement;
      if (keyboardFocus && !page?.inert && (dialog ? dialog.open : !document.querySelector("dialog[open]")) &&
          (active === document.body || active === button)) {
        const heading = page?.querySelector("h1") || dialog?.querySelector(".sheet-head h2");
        const target = button.closest("[hidden]") ? (kind === "weather" ? $("wx-loc") : heading) : button;
        if (target) {
          if (target === heading) target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
      }
    }
  }));
  let sportsCheckedAt="",lastData=null, digestWasSaved=false;
  // ---------------------------------------------------------------- header --
  const now = new Date();
  let displayedEditionDay = editionDate.format(now);
  const localDate = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne", weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  $("date-line").textContent = localDate.format(now);

  const calendar=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"});
  const loadedDay=calendar.format(now);
  window.MB_DAYNUM=Math.max(0,Math.round((Date.parse(loadedDay)-Date.parse(CFG.gameEpoch))/86400000));
  // Retain legacy saved-game keys, independent of the device timezone.
  window.MB_DAY_KEY=new Date(loadedDay+"T12:00:00").toDateString();
  function startOfDay(d) { const c = new Date(d); c.setHours(0, 0, 0, 0); return +c; }

  // Never reload under a player or an open editor after iOS suspends the app.
  let lastAwake=Date.now();
  function resume(){
    if(document.hidden){lastAwake=Date.now();return;}
    const changed=calendar.format(Date.now())!==loadedDay;
    if(changed)$("next-puzzle").hidden=false;
    if(navigator.onLine && Date.now()-lastAwake>300000){
      loadData(); loadSports(); if(!locationChange)loadWeather();
    }
    lastAwake=Date.now();
  }
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("pageshow",e=>{if(e.persisted)resume();});

  // --------------------------------------------------------------- weather --
  const WMO = {
    0: ["Clear sky", "☀"], 1: ["Mostly clear", "🌤"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁"],
    45: ["Foggy", "🌫"], 48: ["Icy fog", "🌫"], 51: ["Light drizzle", "🌦"], 53: ["Drizzle", "🌦"],
    55: ["Heavy drizzle", "🌧"], 56: ["Light freezing drizzle", "🌧"], 57: ["Heavy freezing drizzle", "🌧"],
    61: ["Light rain", "🌦"], 63: ["Rain", "🌧"], 65: ["Heavy rain", "🌧"],
    66: ["Freezing rain", "🌧"], 67: ["Freezing rain", "🌧"], 71: ["Light snow", "🌨"], 73: ["Snow", "🌨"],
    75: ["Heavy snow", "🌨"], 77: ["Snow grains", "🌨"], 80: ["Light showers", "🌦"], 81: ["Showers", "🌧"],
    82: ["Heavy showers", "🌧"], 85: ["Snow showers", "🌨"], 86: ["Snow showers", "🌨"],
    95: ["Thunderstorm", "⛈"], 96: ["Storm with hail", "⛈"], 97: ["Heavy thunderstorm", "⛈"], 99: ["Storm with hail", "⛈"],
  };

  const WEATHER_SNAPSHOT = "mb_weather_snapshot_v1";
  const weatherCheckedTime = new Intl.DateTimeFormat("en-AU", {
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
  const forecastDate = new Intl.DateTimeFormat("en-AU", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  let weatherReport, weatherRequest, weatherRetryLocation, locationChange;

  function usableWeather(weather) {
    if (!Number.isFinite(weather?.current?.temperature_2m) ||
        !Number.isFinite(weather.daily?.temperature_2m_max?.[0]) ||
        !Array.isArray(weather.hourly?.temperature_2m)) return false;
    const { hourly } = weather;
    if (hourly.time != null && (!Array.isArray(hourly.time) ||
        hourly.time.some(time => time != null && typeof time !== "string"))) return false;
    const { hasTemperature, hasRain } = forecastSeries(hourly);
    return hasTemperature || hasRain;
  }

  function restoreWeather() {
    let saved;
    try { saved = safeParse(MBStore.getItem(WEATHER_SNAPSHOT)); } catch { return; }
    if (!usableWeather(saved?.weather) || !Number.isFinite(Date.parse(saved.checkedAt)) ||
        !Number.isFinite(saved.location?.lat) || !Number.isFinite(saved.location?.lon) ||
        (saved.location.name != null && typeof saved.location.name !== "string")) return;
    if(saved.location.source==="device"){
      saved.location.lat=Number(saved.location.lat.toFixed(2));
      saved.location.lon=Number(saved.location.lon.toFixed(2));
      MBStore.setItem(WEATHER_SNAPSHOT,JSON.stringify(saved));
    }
    weatherReport = saved;
    setWeatherLocation(saved.location);
    renderWeather(saved, "saved");
  }

  function getLocation(force) {
    let cached;
    try { cached = safeParse(MBStore.getItem("mb_loc")); } catch {}
    const valid = Number.isFinite(cached?.lat) && Number.isFinite(cached?.lon);
    const fallback = valid
      ? { ...cached, source: cached.source === "default" ? "default" : "saved" }
      : { ...CFG.fallback, source: "default", at: Date.now() };
    if (!force || !navigator.geolocation) return Promise.resolve(fallback);

    return new Promise(resolve => {
      try {
        navigator.geolocation.getCurrentPosition(
          pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: null, at: Date.now(), source: "device" }),
          () => resolve(fallback),
          { timeout: 8000, maximumAge: 15 * 60 * 1000 }
        );
      } catch { resolve(fallback); }
    });
  }

  async function placeName(loc, signal) {
    const lookup = new AbortController();
    const abort = () => lookup.abort();
    signal.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, 2500);
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${loc.lat}&longitude=${loc.lon}&localityLanguage=en`, { signal: lookup.signal });
      if (!r.ok) return null;
      const j = await r.json();
      return j.locality || j.city || j.principalSubdivision || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    }
  }

  function saveWeatherLocation(loc) {
    try { MBStore.setItem("mb_loc", JSON.stringify(loc)); } catch {}
  }

  function setWeatherLocation(loc) {
    const label = (loc.name || "Your location") + (loc.source === "default" ? " (default)" : "");
    $("wx-loc").textContent = label;
    $("wx-loc").setAttribute("aria-label", "Update weather location. Showing " + label);
  }

  function weatherStatus(state, message, quiet = false) {
    const loading = state === "loading";
    hourlyDetails.hidden=!weatherReport;
    $("wx-advice").hidden=!weatherReport && state==="unavailable" && navigator.onLine;
    const noSavedForecast = !navigator.onLine && state === "unavailable" && !weatherReport;
    const banner = quiet || loading || !navigator.onLine ? "" : message;
    health("weather-health", banner);
    $("weather-health").querySelector("button").hidden = loading;
    sourceStatus("weather", state, message);
    const note = $("wx-saved-note");
    const stamp = $("wx-saved-stamp");
    note.hidden = !noSavedForecast && (!weatherReport || state === "ready");
    $("wx-saved-retry").hidden = !navigator.onLine || state !== "saved" || Boolean(banner);
    if (noSavedForecast) {
      $("wx-advice").textContent = "No saved forecast";
      stamp.textContent = "Open Morning Brief online to save a forecast.";
    } else if (!note.hidden) {
      stamp.textContent = "Checked " + weatherCheckedTime.format(new Date(weatherReport.checkedAt));
    }
    if (!weatherReport) {
      $("weather-stamp").textContent = loading ? "Checking the hourly forecast…" : "";
      $("chart-unavailable").hidden = loading;
    }
    if (state !== "ready") $("weather-priority").hidden = true;
    if (weatherReport) updateWeatherAdvice(weatherReport.weather);
    updateWeatherMarker();
  }

  async function loadWeather(force = false) {
    weatherRequest?.abort();
    const request = new AbortController();
    weatherRequest = request;
    const { signal } = request;
    weatherStatus("loading", "Checking the forecast…");

    const loc = !force && weatherRetryLocation ? weatherRetryLocation : await getLocation(force);
    if (weatherRequest !== request) return;

    loc.lat=Number(loc.lat.toFixed(2)); loc.lon=Number(loc.lon.toFixed(2));
    const lookup = loc.name || (force && loc.source==="device" ? placeName(loc, signal) : "Saved location");
    if (!weatherReport) setWeatherLocation(loc);
    weatherStatus("loading", "Checking the forecast for " + (loc.name || "your location") + "…");
    const timeout = setTimeout(() => request.abort(), 7000);
    let weather = null;
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
        `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset` +
        `&hourly=temperature_2m,precipitation_probability&forecast_days=2&timezone=auto`;
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error("Forecast request failed");
      const data = await response.json();
      if (!usableWeather(data)) throw new Error("Forecast is incomplete");
      weather = data;
    } catch {
      // Keep the last complete report below.
    } finally {
      clearTimeout(timeout);
    }

    const resolvedName = await lookup;
    if (weatherRequest !== request) return;
    loc.name = resolvedName;
    // A temporary GPS failure must not make the default look like a recent fix.
    if (weather || loc.source === "device") saveWeatherLocation(loc);
    if (!weather) {
      weatherRetryLocation = loc;
      const unavailable = "Forecast unavailable for " + (loc.name || "your location") + ".";
      if (weatherReport) {
        const { location, checkedAt } = weatherReport;
        const samePlace = location.lat === loc.lat && location.lon === loc.lon;
        const retained = samePlace ? "Showing the forecast checked " : "Showing the forecast for " + (location.name || "the last location") + ", checked ";
        weatherStatus("saved", unavailable + " " + retained + checkTime(checkedAt) + ".");
      } else {
        setWeatherLocation(loc);
        $("wx-advice").textContent = "Forecast unavailable";
        weatherStatus("unavailable", unavailable);
      }
      return;
    }

    weatherRetryLocation = null;
    const checkedAt = new Date().toISOString();
    weatherReport = { location: loc, checkedAt, weather };
    try { MBStore.setItem(WEATHER_SNAPSHOT, JSON.stringify(weatherReport)); } catch {}
    setWeatherLocation(loc);
    renderWeather(weatherReport, navigator.onLine ? "ready" : "saved");
  }

  MBPreferences.places(place=>{
    weatherRequest?.abort();
    weatherReport=weatherRetryLocation=null;
    MBStore.removeItem(WEATHER_SNAPSHOT);
    MBStore.removeItem("mb_loc");
    if(place)saveWeatherLocation(place);
    loadWeather();
  });
  async function updateWeatherLocation() {
    const change = loadWeather(true);
    locationChange = change;
    try { await change; }
    finally { if (locationChange === change) locationChange = null; }
  }

  function renderWeather({ location, checkedAt, weather: w }, state) {
    const modelTime = typeof w.current.time === "string"
      ? (w.current.time.replace("T", " ") + " " + (w.timezone_abbreviation || "")).trim()
      : "";
    const place = location.source === "default" ? "Default location: "
      : location.source === "saved" ? "Saved location: " : "";
    const checked = place + (location.name || "Your location") + ". Checked " + checkTime(checkedAt) +
      (modelTime ? ". Model estimate at " + modelTime + "." : ".");
    $("weather-stamp").textContent = "Open-Meteo. " + checked;
    $("hourly-table").innerHTML = '<table><caption>Hourly forecast</caption><thead><tr><th>Time</th><th>Temperature</th><th>Rain chance</th></tr></thead><tbody>' + w.hourly.temperature_2m.slice(0,forecastHours(w.hourly)).map((t,i) => `<tr><td>${esc((w.hourly.time?.[i] || "").split("T")[1] || i + ":00")}</td><td>${Number.isFinite(t) ? round1(t) + "°C" : "Unavailable"}</td><td>${Number.isFinite(w.hourly.precipitation_probability?.[i]) ? w.hourly.precipitation_probability[i] + "%" : "Unavailable"}</td></tr>`).join("") + '</tbody></table>';
    hourlyDetails.querySelector(".hourly-values").hidden = false;
    const cur = w.current, day = w.daily;
    const [desc] = WMO[cur.weather_code] || ["Current conditions"];
    const dailyCondition = WMO[day.weather_code?.[0]];
    const dayIcon = $("weather-day-icon");
    dayIcon.textContent = dailyCondition?.[1] || "";
    dayIcon.setAttribute("aria-label", dailyCondition ? "Daily forecast: " + dailyCondition[0] : "");
    dayIcon.hidden = !dailyCondition;
    const uv = day.uv_index_max?.[0];

    $("wx-desc").textContent = Number.isFinite(cur.apparent_temperature)
      ? desc + ". Feels like " + Math.round(cur.apparent_temperature) + "°." : desc;

    renderWeatherCharts(w);
    weatherStatus(state, checked, true);

    const formatHour = value => {
      const local = typeof value === "string" ? value.split("T")[1] : "";
      if (!local) return "";
      const [hour, minute] = local.split(":").map(Number);
      return (hour % 12 || 12) + ":" + String(minute).padStart(2, "0") + (hour < 12 ? " am" : " pm");
    };
    const sunrise = formatHour(day.sunrise?.[0]);
    const sunset = formatHour(day.sunset?.[0]);
    $("weather-observations").innerHTML =
      (Number.isFinite(uv) ? `<span>UV <b>${Math.round(uv)}</b></span>` : "") +
      (sunrise ? `<span>Sunrise <b>${esc(sunrise)}</b></span>` : "") +
      (sunset ? `<span>Sunset <b>${esc(sunset)}</b></span>` : "");
  }

  const WEATHER_HOUR = 3600000;
  const WEATHER_WIDTH = 580;
  const forecastTime = new Intl.DateTimeFormat("en-AU", {
    hour: "numeric", minute: "2-digit", timeZone: "UTC",
  });
  let weatherTimeline;
  const hourlyDetails = document.querySelector(".hourly-details");
  const weatherMetrics = [...hourlyDetails.querySelectorAll("[data-metric]")];
  let preferredMetric = "rain";
  let chartAvailable = { rain: false, temperature: false };
  function selectMetric() {
    const selected = chartAvailable[preferredMetric] ? preferredMetric : weatherMetrics.find(button => chartAvailable[button.dataset.metric])?.dataset.metric;
    for (const button of weatherMetrics) {
      const metric = button.dataset.metric;
      button.disabled = !chartAvailable[metric];
      button.setAttribute("aria-pressed", String(metric === selected));
      $(metric + "-wrap").hidden = metric !== selected;
    }
    $("chart-unavailable").hidden = Boolean(selected) || !weatherReport;
  }
  for (const button of weatherMetrics) button.addEventListener("click", () => {
    preferredMetric = button.dataset.metric;
    selectMetric();
    updateWeatherMarker();
  });
  selectMetric();

  function updateWeatherAdvice({ current, daily, hourly, utc_offset_seconds }) {
    const clock = weatherTimeline;
    const currentTime = typeof current.time === "string" ? current.time : "";
    const forecastDay = daily.time?.[0] || currentTime.slice(0, 10) || hourly.time?.[0]?.slice(0, 10);
    const date = Date.parse(forecastDay + "T00:00:00Z");
    const dateLabel = Number.isFinite(date) ? forecastDate.format(date) : "";
    const localNow = Date.now() + utc_offset_seconds * 1000;
    const sameDay = Number.isFinite(utc_offset_seconds) && Math.abs(utc_offset_seconds) <= 86400 && new Date(localNow).toISOString().slice(0, 10) === forecastDay;
    const state = $("source-weather").dataset.state;
    const fresh = sameDay && state === "ready" && navigator.onLine;
    const saved = state === "saved" || (state === "loading" && Boolean(weatherReport));
    const estimateTime = Date.parse(currentTime + "Z");
    const reference = fresh ? localNow : saved ? estimateTime : NaN;
    const hours = clock ? (reference - clock.start) / WEATHER_HOUR : NaN;
    const day = forecastHours(hourly) * WEATHER_HOUR;
    const inRange = reference >= date && reference < date + day && hours >= 0 && hours < clock.duration / WEATHER_HOUR;
    // Each rain value covers the hour ending at its timestamp. Ignore hours
    // that have already ended, even when they set the whole day's peak.
    const start = inRange ? Math.floor(hours) + 1 : 0;
    const midnight = date + day;
    const end = inRange ? (midnight - clock.start) / WEATHER_HOUR : -1;
    const chances = inRange && Array.isArray(hourly.precipitation_probability)
      ? hourly.precipitation_probability.slice(start, end + 1) : [];
    const valid = chances.flatMap((chance, i) => {
      const time = Date.parse(hourly.time?.[start + i] + "Z");
      return time === clock.start + (start + i) * WEATHER_HOUR &&
        Number.isFinite(chance) && chance >= 0 && chance <= 100 ? [{chance, time, i}] : [];
    });
    const complete = valid.length > 0 && valid.length === end - start + 1;
    const rain = valid.length ? Math.max(...valid.map(hour => hour.chance)) : null;
    const firstRain = valid.find(hour => hour.chance >= 40);
    const warmest = inRange ? Math.max(current.temperature_2m, ...hourly.temperature_2m.slice(start, end).filter(Number.isFinite)) : null;
    let advice = sameDay ? "Today’s forecast" : "Forecast needs a fresh check";
    if (firstRain) advice = firstRain.i === 0 ? "Rain chance in the next hour" : "Rain chance rises by " + forecastTimeLabel(firstRain.time);
    else if (rain >= 25) advice = "A shower is possible";
    else if (warmest >= 30) advice = "Hot conditions ahead";
    else if (inRange && current.temperature_2m <= 8) advice = "Cold conditions";
    else if (complete) advice = "Low rain chance ahead";
    const dry = fresh && complete && rain === 0 && warmest < 30 && current.temperature_2m > 8;
    if (dry) {
      advice = localNow < midnight - 6 * WEATHER_HOUR ? "Dry through this evening" : "Dry for the rest of today";
    }
    const estimateAge = localNow - estimateTime;
    renderDayline(current, hourly, {
      date, reference, estimateTime, firstRain, fresh,
      currentReading: fresh && estimateAge >= 0 && estimateAge < WEATHER_HOUR,
    });
    $("wx-meta").hidden = !sameDay && !(saved && dateLabel);
    if (saved) advice = dateLabel && !sameDay ? "Saved forecast for " + dateLabel : "Saved forecast";
    else if (!fresh && sameDay) advice = "Last checked forecast";
    const caption = $("hourly-table").querySelector("caption");
    const captionText = dateLabel ? "Hourly forecast for " + dateLabel : "Hourly forecast";
    if (caption && caption.textContent !== captionText) caption.textContent = captionText;
    const adviceLine = $("wx-advice");
    if (adviceLine.textContent !== advice) adviceLine.textContent = advice;
    const priority = $("weather-priority");
    const urgent = firstRain?.i === 0 && firstRain.chance >= 60 && fresh;
    if (urgent) {
      const text = firstRain.chance + "% rain chance by " + forecastTime.format(firstRain.time) +
        " in " + (weatherReport?.location.name || "your area") + ". Take an umbrella if you are heading out.";
      if (priority.textContent !== text) priority.textContent = text;
    }
    priority.hidden = !urgent;

    const min = daily.temperature_2m_min?.[0];

    const details = `<span>High <b>${Math.round(daily.temperature_2m_max[0])}°</b></span>` +
      (Number.isFinite(min) ? `<span>Low <b>${Math.round(min)}°</b></span>` : "");
    if ($("wx-meta").innerHTML !== details) $("wx-meta").innerHTML = details;
  }

  function forecastTimeLabel(time) {
    return forecastTime.format(time).replace(":00", "");
  }

  function renderDayline(current, hourly, { date, reference, estimateTime, firstRain, fresh, currentReading }) {
    const list = $("weather-dayline");
    const end = date + 24 * WEATHER_HOUR;
    const temperatures = Array.isArray(hourly.time) ? hourly.time.flatMap((stamp, index) => {
      const time = Date.parse(stamp + "Z");
      const value = hourly.temperature_2m[index];
      return time > reference && time >= date && time < end && Number.isFinite(value) ? [{time, value, index}] : [];
    }) : [];
    const peak = temperatures.reduce((highest, point) => !highest || point.value > highest.value ? point : highest, null);
    const evening = temperatures.find(point => point.time === date + 20 * WEATHER_HOUR);
    const events = [];
    const rainLabel = fresh ? "Rain chance" : "Saved rain chance";
    if (firstRain) events.push({time: firstRain.time, value: firstRain.chance + "%", note: rainLabel});
    else if (peak) events.push({time: peak.time, value: Math.round(peak.value) + "°", note: fresh ? "Warmest ahead" : "Forecast peak"});
    if (evening && !events.some(event => event.time === evening.time)) {
      const chance = hourly.precipitation_probability?.[evening.index];
      events.push(Number.isFinite(chance) && chance >= 25 && chance <= 100
        ? {time: evening.time, value: chance + "%", note: rainLabel}
        : {time: evening.time, value: Math.round(evening.value) + "°", note: fresh ? "Evening" : "Evening forecast"});
    }
    events.sort((left, right) => left.time - right.time);
    const reading = currentReading ? "Now" : Number.isFinite(estimateTime) ? forecastTimeLabel(estimateTime) : "Last reading";
    const note = currentReading ? WMO[current.weather_code]?.[0] || "Temperature" : "Last reading";
    const readingClass = currentReading ? ' class="weather-current"' : "";
    const row = (label, value, description, attributes = "") =>
      `<li${attributes}><strong>${esc(label)}</strong><span class="period-temp">${esc(value)}</span><small>${esc(description)}</small></li>`;
    const hasReading = Number.isFinite(current.temperature_2m);
    const html = (hasReading ? row(reading, Math.round(current.temperature_2m) + "°", note, readingClass) : "") +
      events.map(event => row(forecastTimeLabel(event.time), event.value, event.note)).join("");
    if (list.innerHTML !== html) list.innerHTML = html;
    list.hidden = !html;
  }

  function updateWeatherMarker() {
    const clock = weatherTimeline;
    const localNow = clock ? Date.now() + clock.offset * 1000 : NaN;
    const fraction = clock ? (localNow - clock.start) / clock.duration : NaN;
    const inRange = fraction >= 0 && fraction < 1 && $("source-weather").dataset.state === "ready" && navigator.onLine;
    for (const marker of hourlyDetails.querySelectorAll(".weather-now")) {
      marker.hidden = !inRange;
      if (inRange) {
        marker.style.setProperty("--weather-now", (fraction * 100).toFixed(2) + "%");
        marker.firstElementChild.textContent = "Now " + forecastTime.format(localNow);
      }
      const chart = marker.previousElementSibling;
      chart.setAttribute("aria-label", (chart.dataset.description || chart.getAttribute("aria-label")) +
        (inRange ? ". Current local time " + forecastTime.format(localNow) : ""));
    }
  }

  hourlyDetails.addEventListener("toggle", () => {
    if (hourlyDetails.open) updateWeatherMarker();
  });
  function updateClockLabels() {
    if (document.hidden) return;
    const date = localDate.format(Date.now());
    if ($("date-line").textContent !== date) {
      $("date-line").textContent = date;
      renderDeadlines();
      updateTodayFocus(focusLoad());
    }
    if (weatherReport) {
      if ($("source-weather").dataset.state === "ready" && Date.now() - Date.parse(weatherReport.checkedAt) >= WEATHER_HOUR) {
        weatherStatus("saved", "Forecast checked " + checkTime(weatherReport.checkedAt) + ". Conditions may have changed.", true);
      } else {
        updateWeatherAdvice(weatherReport.weather);
        if (hourlyDetails.open) updateWeatherMarker();
      }
    }
    if (calendar.format(Date.now())!==loadedDay)$("next-puzzle").hidden=false;
    if (lastData && editionDate.format(Date.now()) !== displayedEditionDay) {
      renderDigestStatus(lastData, digestWasSaved);
    }
  }
  setInterval(updateClockLabels, 60_000);
  document.addEventListener("visibilitychange", updateClockLabels);

  function forecastHours(hourly) {
    const date=hourly.time?.[0]?.slice(0,10);
    if(!date)return 24;
    const next=hourly.time.findIndex(t=>t && t.slice(0,10)!==date);
    return next>=0?Math.min(25,next):Math.min(25,hourly.time.length);
  }
  function forecastSeries(hourly) {
    const hours=forecastHours(hourly);
    const temps = hourly.temperature_2m.slice(0, hours);
    const rain = Array.isArray(hourly.precipitation_probability) ? hourly.precipitation_probability.slice(0, hours) : [];
    return { temps, rain, hasTemperature: temps.length >= 2 && temps.every(Number.isFinite),
      hasRain: rain.length > 0 && rain.every(chance => Number.isFinite(chance) && chance >= 0 && chance <= 100) };
  }

  function renderWeatherCharts(weather) {
    const { hourly, utc_offset_seconds: offset } = weather;
    const { temps, rain, hasTemperature, hasRain } = forecastSeries(hourly);
    const count = Math.max(temps.length, rain.length);
    // Open-Meteo timestamps use the forecast location's fixed UTC offset.
    const times = Array.isArray(hourly.time) ? hourly.time.slice(0, count).map(time => Date.parse(time + "Z")) : [];
    const start = times[0];
    const duration = count * WEATHER_HOUR;
    const hasTimes = times.length === count && Number.isFinite(start) &&
      times.every((time, i) => time === start + i * WEATHER_HOUR);
    weatherTimeline = hasTimes && Number.isFinite(offset) ? { start, duration, offset } : null;

    for (const axis of hourlyDetails.querySelectorAll("[data-weather-axis]")) {
      axis.replaceChildren();
      if (!hasTimes) continue;
      for (const position of [0, 0.5, 1]) {
        const tick = document.createElement("span");
        tick.textContent = forecastTime.format(start + duration * position);
        axis.append(tick);
      }
    }

    const spark = $("wx-spark");
    spark.dataset.description = "Hourly temperature";
    if (hasTemperature) {
      const low = Math.min(...temps);
      const high = Math.max(...temps);
      const span = Math.max(1, high - low);
      const points = temps.map((temperature, i) => [
        (i / count) * WEATHER_WIDTH,
        59 - ((temperature - low) / span) * 47,
      ]);
      const highIndex = temps.indexOf(high);
      const [peakX, y] = points[highIndex];
      const x = Math.max(4, peakX);
      const highLabel = "High " + round1(high) + "°C" +
        (hasTimes ? " at " + forecastTime.format(times[highIndex]) : "");
      $("temperature-lbl").textContent = "Hourly temperature · " + highLabel;
      spark.dataset.description += ". " + highLabel;
      spark.innerHTML =
        '<line x1="0" y1="59" x2="580" y2="59" class="weather-grid"/>' +
        `<polyline fill="none" stroke="var(--edition-accent)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" points="${points.map(point => point.map(value => value.toFixed(1)).join(",")).join(" ")}"/>` +
        `<path class="weather-peak" d="M ${x} ${y - 4} l 4 4 l -4 4 l -4 -4 z"/>`;
    }

    const rainGraph = $("wx-rain");
    rainGraph.dataset.description = "Hourly rain chance";
    if (hasRain) {
      const peak = Math.max(...rain);
      const peakLabel = "Day peak " + peak + "%" +
        (hasTimes ? " at " + forecastTime.format(times[rain.indexOf(peak)]) : "");
      $("rain-lbl").textContent = "Hourly rain chance · " + peakLabel;
      rainGraph.dataset.description += ". " + peakLabel;
      const width = WEATHER_WIDTH / count;
      rainGraph.innerHTML =
        '<path class="weather-grid" stroke-dasharray="3 4" d="M0 2h580 M0 22h580"/>' +
        rain.map((chance, i) => {
          const height = Math.max(1.5, (chance / 100) * 40);
          return `<rect x="${(i * width + 1).toFixed(1)}" y="${(42 - height).toFixed(1)}" width="${(width - 2).toFixed(1)}" height="${height.toFixed(1)}" rx="1.5" fill="${chance >= 40 ? "var(--edition-accent)" : "var(--sky-stroke)"}"/>`;
        }).join("") + '<path class="weather-grid" d="M0 42.5h580"/>' +
        '<text x="4" y="11" font-size="9" fill="var(--ink-soft)">100%</text><text x="4" y="31" font-size="9" fill="var(--ink-soft)">50%</text>';
    }
    chartAvailable = { rain: hasRain, temperature: hasTemperature };
    selectMetric();
    updateWeatherMarker();
  }

  // ------------------------------------------------------- markets & news --
  async function showSavedEdition() {
    if (lastData || !window.caches) return;
    const versions=(await caches.keys()).filter(k=>/^morning-brief-v\d+$/.test(k));
    const candidates=await Promise.all(versions.map(async key=>{
      try{return await (await (await caches.open(key)).match("data/data.json"))?.json();}catch{return null;}
    }));
    const best=candidates.reduce((a,b)=>MorningBriefEdition.newer(a,b),null);
    if(best && !lastData)await fetchDigest(Response.json(best));
  }
  let digestCheck;
  function loadData() {
    digestCheck ??= fetchDigest().finally(() => { digestCheck = null; });
    return digestCheck;
  }

  async function fetchDigest(savedCopy) {
    let d, savedResponse = false, retainedInMemory = false;
    try {
      const response = savedCopy || await fetch("data/data.json", { cache: "no-cache", signal: AbortSignal.timeout(7500) });
      if (!response.ok) throw new Error("Digest request failed");
      savedResponse = !!savedCopy || response.headers.get("X-Morning-Cache") === "saved";
      d = await response.json();
      if (MorningBriefEdition.inspect(d).state==="invalid") throw new Error("Invalid digest");
      if (lastData && MorningBriefEdition.newer(lastData,d) === lastData) {
        if (!savedCopy && lastData.generatedAt===d.generatedAt) {
          digestWasSaved = savedResponse;
          renderDigestStatus(lastData,savedResponse);
        }
        return;
      }
      lastData = d;
    }
    catch {
      if (savedCopy) return;
      if (!lastData) {
        const message = "The digest is unavailable. Check your connection and try again.";
        for (const id of ["digest-health", "news-health"]) health(id, message);
        sourceStatus("digest", "unavailable", message);
        sourceStatus("markets", "unavailable", "No market snapshot available.");
        sourceStatus("deals", "unavailable", "No deals available.");
        $("news-updated-line").textContent = "Digest unavailable";
        $("today-news-edition").textContent = "News unavailable";
        $("markets-stamp").textContent = "Market snapshot unavailable";
        $("mkt-body").innerHTML = '<p class="muted-cell">Market data unavailable.</p>';
        if ($("market-pulse")) $("market-pulse").hidden = true;
        $("deals-list").textContent = "Deals are unavailable until the digest loads.";
        renderTodayStory(null);renderWotd(null);renderReleases(null);
        window.MorningBriefNews?.showUnavailable({ list: $("news-list"), status: $("news-results-status") });
        return;
      }
      d = lastData;
      savedResponse = true;
      retainedInMemory = true;
    }

    digestWasSaved = savedResponse;
    renderDigestStatus(d, savedResponse);
    if (retainedInMemory) return;
    // each section renders independently: one bad field must not leave the
    // rest of the page stuck on its loading text
    const sections = [
      ["markets", () => renderMarkets(d.markets)],
      ["news", () => renderNews(d.news)],
      ["releases", () => renderReleases(d.releases)],
      ["wotd", () => renderWotd(d.wotd)],
      ["deals", () => renderDeals(d.deals)],
    ];
    for (const [name, render] of sections) {
      try { render(); } catch (e) { console.error(`render ${name} failed:`, e); }
    }
  }

  function renderDigestStatus(d, savedResponse) {
    savedResponse ||= !navigator.onLine;
    const generated = new Date(d.generatedAt);
    const current = new Date();
    displayedEditionDay = editionDate.format(current);
    const generatedDay = editionDate.format(generated);
    const sameDay = generatedDay === displayedEditionDay;
    const previousEdition = !sameDay && generated <= current;
    const time = editionTime.format(generated);
    const prepared = (sameDay ? "today" : generatedDay) + " at " + time + " Sydney time";
    const digestState = savedResponse ? "saved" : previousEdition ? "previous" : "ready";
    const label = savedResponse ? (navigator.onLine ? "Saved edition" : "Saved offline")
      : previousEdition ? "Previous edition" : sameDay ? "Today’s edition" : "Edition";
    const updatedText = label + " · " + (sameDay ? "" : generatedDay + ", ") + time;
    $("news-updated-line").textContent = updatedText;
    $("today-news-edition").textContent = !savedResponse && sameDay ? "News updated at " + time : updatedText;
    const reusedWord = d.wotd?.carried === true;
    $("today-word-edition").textContent = reusedWord ? "Word from a previous edition" : updatedText;
    $("today-word-edition").hidden = !reusedWord && !savedResponse && sameDay;
    const marketLabel = savedResponse ? "Saved snapshot from " : previousEdition ? "Previous snapshot from " : "Snapshot published ";
    $("markets-stamp").textContent = marketLabel + prepared + ". Quotes may be from an earlier trading session.";
    const warning = savedResponse ? "Showing the saved edition from " + prepared + "."
      : previousEdition ? "Today’s edition hasn’t arrived yet. Showing the previous edition." : "";
    for (const id of ["digest-health", "news-health"]) health(id, navigator.onLine ? warning : "");
    sourceStatus("digest", digestState, savedResponse ? warning : "Prepared " + prepared + ".");
    if (d.markets.items.some(item => Number.isFinite(item?.price))) {
      sourceStatus("markets", digestState, $("markets-stamp").textContent);
    } else {
      sourceStatus("markets", "unavailable", "No prices were published in this edition.");
    }
    const ok=Array.isArray(d.news.sourcesOk)?d.news.sourcesOk:[],failed=Array.isArray(d.news.sourcesFailed)?d.news.sourcesFailed:[];
    $("source-feeds").textContent=ok.length+" of "+(ok.length+failed.length)+" feeds checked"+
      (failed.length?". Unavailable · "+failed.join(", "):"");
    const cov=d.markets.coverage;
    $("source-movers").textContent=cov?cov.checked+" of "+cov.total+" symbols checked · "+cov.threshold+"% threshold":"Coverage unknown";
    const groups=["movies","shows","anime"],r=d.releases;
    const picks=groups.flatMap(key=>Array.isArray(r?.[key])?r[key].filter(Boolean):[]);
    const rows=picks.flatMap(x=>x.ratings||[]);
    const states=Object.entries(r?.ratingChecks||{}).map(([k,v])=>k+" · "+Object.entries(v||{}).map(([s,n])=>n+" "+s).join(", ")).join(". ");
    $("source-ratings").textContent=groups.map((k,i)=>["Movie","TV","Anime"][i]+" · "+(d.sections?.["releases."+k]?.state||"unknown")).join(" / ")+
      ". "+picks.filter(x=>x.ratings?.length).length+" of "+picks.length+" titles rated, "+rows.filter(x=>x.type==="Critics").length+" critic scores. "+
      states+(r?.ratingProviders?.omdb==="not configured"?". OMDb not connected.":"");
    const retainedDeals = d.carried?.deals;
    if (["empty","unavailable"].includes(d.sections?.deals?.state)){
      const empty=d.sections.deals.state==="empty";
      sourceStatus("deals",empty?"empty":"unavailable",empty?"No offers passed the latest check.":"Offers could not be checked.");
      return;
    }
    if (retainedDeals && Number.isFinite(Date.parse(retainedDeals))) {
      sourceStatus("deals", "saved", "Showing the last available offers. Last successful check " + checkTime(retainedDeals) + ".");
    } else {
      const dealLabel = savedResponse ? "Included with the saved edition from " : "Included with the edition from ";
      sourceStatus("deals", digestState, dealLabel + prepared + ".");
    }

  }

  function renderDeals(deals) {
    const list = $("deals-list");
    const offers = Array.isArray(deals) ? deals.filter(deal => MBStory.visibleDeal(deal)) : [];
    if (!offers.length) {
      list.textContent = "No offers in this edition. Check again after the next refresh.";
      if(lastData?.sections?.deals?.state!=="unavailable")sourceStatus("deals", "empty", "No current offers in this edition.");
      return;
    }
    list.innerHTML = offers.map(dl => {
      const ageH = dl.ts ? (Date.now() - dl.ts) / 3600000 : null;
      const age = ageH == null ? null :
        ageH < 1 ? "just posted" : ageH < 48 ? `${Math.round(ageH)}h ago` : `${Math.round(ageH / 24)}d ago`;
      const expiry = dl.expiresAt?"Ends "+new Date(dl.expiresAt).toLocaleString("en-AU",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}):"Expiry unknown";
      const meta = [dl.category, age, expiry, /cashback/i.test(dl.title)?"Cashback · check cap":null,dl.neg ? `${dl.neg}↓` : null].filter(Boolean).join(" · ");
      const votes = Number.isFinite(dl.votes) ? `<span class="deal-votes">${dl.votes-(dl.neg||0)} net</span>` : "";
      return `<a class="deal" href="${esc(safeWebURL(dl.link))}" target="_blank" rel="noopener noreferrer">` + votes +
        `<span class="deal-main"><span class="deal-t">${esc(dl.title)}</span>` +
        (meta ? `<span class="deal-meta">${esc(meta)}</span>` : "") + `</span></a>`;
    }).join("");
  }

  function renderWotd(w) {
    const available = typeof w?.word === "string" && w.word.trim();
    if (!available && $("today-word").contains(document.activeElement)) $("today-news-edition").focus();
    $("today-word").hidden = $("wotd-section").hidden = !available;
    if (!available) return;
    const word = $("today-word-value");
    if (word) {
      word.textContent = w.word;
      $("today-word-phon").textContent = w.phonetic || "";
      $("today-word-phon").hidden = !w.phonetic;
      $("today-word-definition").textContent = w.def || "";
      const pos = $("today-word-pos"), example = $("today-word-example");
      if (pos) {
        pos.textContent = w.pos || "";
        pos.hidden = !w.pos;
      }
      if (example) {
        example.textContent = w.example ? "“" + w.example + "”" : "";
        example.hidden = !w.example;
      }
    } else {
      // An older document may finish loading after the new worker takes over.
      $("today-word-link").querySelector("strong").textContent = w.word;
      $("today-word-link").querySelector("small").textContent = w.def || "Open word details";
    }
    $("wotd-word").textContent = w.word;
    $("wotd-phon").textContent = w.phonetic || "";
    $("wotd-pos").textContent = w.pos || "";
    $("wotd-def").textContent = w.def;
    $("wotd-ex").hidden = !w.example;
    $("wotd-ex").textContent = w.example ? "“" + w.example + "”" : "";
    for (const [id, value] of [
      ["wotd-synonyms", Array.isArray(w.synonyms) ? w.synonyms.filter(s => typeof s === "string" && s.trim()).join(", ") : ""],
      ["wotd-origin", typeof w.origin === "string" ? w.origin : ""],
    ]) {
      const row = $(id);
      if (row) {
        row.hidden = !value;
        row.querySelector("span").textContent = value;
      }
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
    const quotes = Array.isArray(m?.items) ? m.items.filter(item => Number.isFinite(item?.price)) : [];
    $("mkt-note").hidden = true;
    $("mkt-movers").hidden = true;
    const glance = $("market-glance");
    glance.hidden = true;
    const pulse = $("market-pulse");
    if (!quotes.length) {
      if (pulse) pulse.hidden = true;
      $("mkt-body").innerHTML = '<p class="muted-cell">No prices in this snapshot.</p>';
      sourceStatus("markets", "unavailable", "No prices were published in this edition.");
      return;
    }
    const lead = quotes.find(item => item.sym === "^AXJO") || quotes[0];
    const currency = quotes.find(item => item.fmt === "fx" && item !== lead);
    const change = value => Number.isFinite(value) ? (value < -.005 ? "−" : value > .005 ? "+" : "") + Math.abs(value).toFixed(2) + "%" : "—";
    const changeClass = value => !Number.isFinite(value) || Math.abs(value) < .005 ? "" : value > 0 ? "chg-up" : "chg-down";
    const quoteTime = q => {
      const stamp=Date.parse(q.tradingDate);
      return Number.isFinite(stamp)?[new Date(stamp).toLocaleDateString("en-AU",{dateStyle:"medium",timeZone:"UTC"}),q.currency,
        q.fmt==="aud"?(q.session==="regular"?"Trading":"Outside session"):""].filter(Boolean).join(" · "):"";
    };
    glance.textContent = [lead, currency].filter(Boolean).map(q => q.label + " " + fmtPrice(q) + (Number.isFinite(q.chgPct) ? " · " + change(q.chgPct) : "")).join("\n");
    glance.hidden = false;
    if (pulse) {
      const wanted = [["^AXJO","ASX 200"],["^GSPC","S&P 500"],["^IXIC","Nasdaq"],["AUDUSD=X","AUD/USD"]];
      pulse.hidden = false;
      pulse.innerHTML = wanted.map(([symbol,label]) => {
        const q=quotes.find(x=>x.sym===symbol);
        if(!q) return `<div class="pulse-card"><span class="pulse-label">${esc(label)}</span><strong>—</strong><small>Unavailable in this edition</small></div>`;
        const hours=q.session==="regular"?"Regular hours at update":q.session==="outside"?"Outside regular hours":"";
        return `<div class="pulse-card"><span class="pulse-label">${esc(label)}</span><span class="pulse-value"><strong>${fmtPrice(q)}</strong><span class="${changeClass(q.chgPct)} pulse-change">${change(q.chgPct)}</span></span>${quoteTime(q)?`<small>Quote: ${esc(quoteTime(q))}</small>`:""}${hours&&q.fmt!=="fx"?`<small>${hours}</small>`:""}</div>`;
      }).join("");
    }
    if ($("mkt-body").tagName === "TBODY") {
      $("mkt-body").innerHTML = quotes.map(q=>`<tr><td>${esc(q.label)}<span class="name">${esc(q.name)}</span></td><td class="r">${fmtPrice(q)}</td><td class="r ${changeClass(q.chgPct)}">${change(q.chgPct)}</td></tr>`).join("");
      return;
    }
    const spark = q => {
      const pts=Array.isArray(q.history)?q.history.filter(x=>Number.isFinite(x.price)&&Number.isFinite(Date.parse(x.date))):[];
      if(pts.length<2)return '<span class="market-history-missing">30d chart unavailable</span>';
      const span=Date.parse(pts.at(-1).date)-Date.parse(pts[0].date);
      if(span<=0)return '';
      const lo=Math.min(...pts.map(x=>x.price)),hi=Math.max(...pts.map(x=>x.price));
      const coords=pts.map(x=>`${(2+116*(Date.parse(x.date)-Date.parse(pts[0].date))/span).toFixed(1)},${(hi>lo?30-28*(x.price-lo)/(hi-lo):16).toFixed(1)}`).join(" ");
      const dir=pts.at(-1).price>=pts[0].price?"chg-up":"chg-down";
      return `<div class="market-spark"><svg viewBox="0 0 120 32" role="img" aria-label="Price trend over past 30 calendar days, from ${esc(pts[0].date)} to ${esc(pts.at(-1).date)}" class="${dir}" preserveAspectRatio="none"><polyline points="${coords}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg><small>30 days</small></div>`;
    };
    const range = q => {
      if(!Number.isFinite(q.low52)||!Number.isFinite(q.high52)||q.high52<=q.low52)return "";
      const pos=Math.max(0,Math.min(100,(q.price-q.low52)/(q.high52-q.low52)*100));
      const format=price=>fmtPrice({...q,price});
      return `<div class="market-range"><div class="range-heading"><span>52-week range</span><span>${format(q.low52)} – ${format(q.high52)}</span></div><div class="range-track" role="img" aria-label="Current price ${format(q.price)}, 52 week range ${format(q.low52)} to ${format(q.high52)}"><span style="left:${pos.toFixed(2)}%"></span></div></div>`;
    };
    const etfs=quotes.filter(q=>q.fmt==="aud");
    $("mkt-body").innerHTML = etfs.length?etfs.map(q=>`<article class="market-watch-card"><div class="market-watch-top"><div><strong>${esc(q.label)}</strong><small>${esc(q.name)}</small></div><div class="market-price"><strong>${fmtPrice(q)}</strong><span class="${changeClass(q.chgPct)}">${change(q.chgPct)} session</span></div></div><div class="market-trends">${spark(q)}<dl class="market-returns">${[["1W",q.weekPct],["1M",q.monthPct],[String(q.tradingDate||"").slice(0,4)===new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Australia/Sydney"}).format(new Date())?"YTD":(/^\d{4}-/.test(q.tradingDate)?q.tradingDate.slice(0,4):"Year"),q.ytdPct]].map(([label,v])=>`<div><dt>${label}</dt><dd class="${changeClass(v)}">${change(v)}</dd></div>`).join("")}</dl></div>${range(q)}${quoteTime(q)?`<small class="market-quote-time">Quote: ${esc(quoteTime(q))}</small>`:""}</article>`).join(""):'<p class="muted-cell">No ETF prices in this snapshot.</p>';
    if (m.note) {
      $("mkt-note").hidden = false;
      $("mkt-note").innerHTML = `<b>Price context:</b> ${esc(m.note.replace(/ — the deepest discount on the watchlist\.?/, "."))}`;
    }
    const movers = Array.isArray(m.movers) ? m.movers.filter(item => Number.isFinite(item?.price) && Number.isFinite(item?.chgPct)) : [];
    $("mkt-movers").hidden = false;
    $("mkt-movers").innerHTML = '<h3 class="dashboard-heading">Big movers</h3><p class="dashboard-caption">'+esc($("source-movers").textContent)+'</p>' + (movers.length?movers.map(x => {
      const price = x.currency === "USD" ? `US$${x.price.toFixed(2)}` : `$${x.price.toFixed(2)}`;
      return `<div class="mover"><span class="mv-name">${esc(x.name)} <span class="mv-mkt">${esc(x.market)}</span></span><span class="mv-price">${price}</span><span class="${changeClass(x.chgPct)} mv-chg">${change(x.chgPct)}</span></div>`;
    }).join(""):'<p class="muted-cell">No qualifying moves among checked symbols.</p>');
  }

  let newsData = null, priorTopic=null;
  let newsFresh = new Set(); // story ids first seen on this open
  function renderReleases(releases) {
    const board=$("release-board"),shortcut=$("today-releases");
    const visible=board?window.MorningBriefNews?.renderReleaseBoard({list:board,releases}):{};
    if(shortcut){
      const labels=[["movies","movies"],["shows","TV series"],["anime","anime"]];
      const counts=labels.flatMap(([key,label])=>visible?.[key]?[visible[key]+" "+label]:[]);
      shortcut.querySelector("span").textContent=counts.length?counts.join(" · "):"Movies, TV and anime";
    }
  }

  function renderNews(n) {
    // tolerate the pre-tabs data shape from a cached data.json
    if (Array.isArray(n?.stories) && !Array.isArray(n.categories)) {
      n = { ...n, categories: [{ key: "top", label: "Top", stories: n.stories }] };
    }
    // A cached old edition may still contain the retired Entertainment news
    // tab. Release catalogues are independent of that tab and render below.
    if(Array.isArray(n?.categories))n={...n,categories:n.categories.filter(c=>["top","politics","ai","tech","business","good"].includes(c?.key))};
    const top = Array.isArray(n?.categories) ? n.categories.find(category => category?.key === "top") : null;
    const directive=s=>s.directive||MBStory.directive(s.headline+" "+(s.summary||""));
    if(top)top.stories=(Array.isArray(top.stories)?top.stories:[]).filter(s=>s?.headline)
      .sort((a,b)=>Number(directive(a))-Number(directive(b)));
    const lead=top?.stories.find(s=>!directive(s));
    renderTodayStory(lead, n?.mode);
    const tabs = $("news-tabs");
    if (!Array.isArray(n?.categories) || !n.categories.length) {
      newsData = null;
      backToTodayStory.hidden = true;
      tabs.replaceChildren();
      tabs.hidden = true;
      $("news-mode").textContent = "";
      window.MorningBriefNews?.render({list: $("news-list"), status: $("news-results-status"), category: null});
      return;
    }
    newsData = n;
    tabs.hidden = false;
    $("news-mode").textContent = n.mode === "llm" ? "Generated summaries" : "Original reporting and source links";

    newsFresh=MBReading.prepare(n.categories,(topic,id)=>{
      priorTopic=$("news-list").dataset.newsTopic;
      selectNewsTopic(topic);goTo(0);backToTodayStory.hidden=false;
      MorningBriefNews.openStory(id);
    });

    const focusedTopic = tabs.contains(document.activeElement) ? document.activeElement.dataset.category : "";
    const keys = n.categories.map(c => c.key);
    const saved = MBStore.getItem("mb_news_tab");
    const activeKey = !backToTodayStory.hidden && lead ? "top" : keys.includes(saved) ? saved : keys[0];
    tabs.innerHTML = "";
    for (const c of n.categories) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.category = c.key;
      b.setAttribute("aria-pressed", String(c.key === activeKey));
      b.textContent = c.label;
      b.classList.toggle("active", c.key === activeKey);
      b.addEventListener("click", () => {
        MBStore.setItem("mb_news_tab", c.key);
        backToTodayStory.hidden = true;
        selectNewsTopic(c.key);
      });
      tabs.appendChild(b);
    }
    if (focusedTopic) [...tabs.children].find(button => button.dataset.category === focusedTopic)?.focus({ preventScroll: true });
    renderStories(activeKey);
  }

  function renderTodayStory(story, mode) {
    const link = $("today-story-link");
    const summary = $("today-story-summary");
    const kind = $("today-story-kind");
    const sources = $("today-story-sources");
    if (!story && document.activeElement === link) $("today-news-edition").focus();
    $("today-top-story").hidden = !story;
    link.textContent = story?.headline || "";
    window.MorningBriefNews?.renderImage?.($("today-story-heading"), story);
    window.MorningBriefNews?.watchImages();
    summary.textContent = typeof story?.summary === "string" ? story.summary.trim() : "";
    summary.hidden = !summary.textContent;
    kind.textContent = summary.hidden ? "" : window.MorningBriefNews?.summaryAttribution?.(story, mode) || "";
    kind.hidden = !kind.textContent;
    const count = Array.isArray(story?.sources) ? story.sources.filter(source => source && typeof source === "object").length : 0;
    sources.hidden = !count;
    const primary=MBStory.primary(story);
    const date=story?.leadTs||story?.ts;
    sources.textContent = [primary?.outlet,story?.kind||primary?.kind,date?new Date(date).toLocaleString("en-AU",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}):""].filter(Boolean).join(" · ");
    if (!story) backToTodayStory.hidden = true;
  }

  function selectNewsTopic(key) {
    $("news-tabs").querySelectorAll("button").forEach(button => {
      const selected = button.dataset.category === key;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    renderStories(key);
  }

  $("today-news-edition").addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goTo(0, { pointer: event.detail > 0 });
  });
  $("today-story-link").addEventListener("click", event => {
    const pointer = event.detail > 0;
    priorTopic=$("news-list").dataset.newsTopic;
    selectNewsTopic("top");
    goTo(0, { pointer });
    backToTodayStory.hidden = false;
    const heading = $("news-list").querySelector(".news-headline");
    if (heading) focusPage(heading, pointer);
    backToTodayStory.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
  });
  backToTodayStory.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goTo(1, { keepPlace: true, pointer: event.detail > 0 });
    if(priorTopic && newsData?.categories.some(c=>c.key===priorTopic))selectNewsTopic(priorTopic);
    priorTopic=null;backToTodayStory.hidden=true;
    const story = $("today-story-link");
    if (story.offsetWidth) story.focus();
  });

  function renderStories(key) {
    window.MorningBriefNews?.render({
      list: $("news-list"),
      status: $("news-results-status"),
      category: newsData.categories.find(category => category.key === key),
      mode: newsData.mode,
      newIds: newsFresh,
    });
    MBReading.watch();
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
      const d = await (await fetch(`https://site.api.espn.com/apis/v2/sports/${lg.path}/standings`,{signal:AbortSignal.timeout(7000)})).json();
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
      const logoURL = safeWebURL(t.team?.logo);
      const logo = logoURL ? `<img src="${esc(logoURL)}" alt="" loading="lazy">` : "";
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
    return `<button type="button" class="wc-match" data-eid="${esc(e.id)}" aria-expanded="false">${team(home, "home")}${mid}${team(away, "away")}${noteRow}</button>`;
  }

  // Cricket comes from ESPN's cricket header feed (site.web.api — the main
  // site API has no cricket). Scores are innings strings ("290 & 81/3"), so
  // rows stack the two teams instead of using the home–away grid.
  const CRICKET_NATIONS = ["Australia", "England", "India", "Pakistan", "South Africa", "New Zealand", "Sri Lanka", "West Indies", "Bangladesh", "Afghanistan", "Zimbabwe", "Ireland"];

  function cricketRow(e, league) {
    const state = e.status; // "pre" | "in" | "post"
    const team = c => {
      const win = state === "post" && c.winner ? " wc-winner" : "";
      const full=state==="pre"?"":String(c.score||"");
      const i=full.indexOf(" (");
      const score=i<0?full:full.slice(0,i);
      const detail=i<0?"":full.slice(i+1).replace(/^\(|\)$/g,"");
      return `<span class="ckt-team${win}"><span class="nm">${esc(c.displayName || "?")}</span><span class="ckt-score">${esc(score)}</span>${detail?`<small class="ckt-score-detail">${esc(detail)}</small>`:""}</span>`;
    };
    const stat = state === "pre"
      ? new Date(e.date).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" })
      : (e.summary || (state === "in" ? "Live" : "Result"));
    return `<button type="button" class="wc-match ckt" data-eid="${esc(e.id)}" aria-expanded="false">` +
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


  let sportBoards = [], sportSelection = "overview";
  let sportFavorites={afl:{id:"SYD",name:"Sydney Swans"}};
  try{const saved=safeParse(MBStore.getItem("mb_sport_favorites_v1"));if(saved&&typeof saved==="object"&&!Array.isArray(saved))sportFavorites=saved;}catch{}
  function renderSportFavorites(){
    const list=$("sport-favorites");if(!list)return;
    const favorites=sportBoards.flatMap(b=>{
      const favorite=sportFavorites[b.lg.key];
      if(!favorite?.name)return [];
      const game=MorningBriefSportDashboard.favoriteGames(b,favorite)[0];
      return game?[{b,favorite,game}]:[];
    });
    list.hidden=!favorites.length;
    list.innerHTML=favorites.length?'<h3 class="dashboard-heading">My teams</h3>'+favorites.map(({b,favorite,game})=>`<button type="button" class="sport-agenda-row" data-sport-key="${esc(b.lg.key)}"><span><small>${esc(sportLabel(b.lg.key))} · ${esc(favorite.name)}</small><strong>${game?esc(game.result||game.title):"No matches in checked window"}</strong></span><span>${game?.state==="in"?'<b class="chg-up">LIVE</b>':game?.state==="pre"?esc(sportWhen(game.time)):game?"Final":""} ›</span></button>`).join(""):"";
    list.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>showSport(b.dataset.sportKey,true)));
  }
  function favoritePicker(board){
    if(board.lg.type==="race")return;
    const teams=MorningBriefSportDashboard.teamsForBoard(board);
    const roster=[{"id": "1", "name": "Fremantle"}, {"id": "2", "name": "Melbourne"}, {"id": "3", "name": "West Coast Eagles"}, {"id": "4", "name": "Sydney Swans"}, {"id": "5", "name": "North Melbourne"}, {"id": "6", "name": "Western Bulldogs"}, {"id": "7", "name": "Port Adelaide"}, {"id": "8", "name": "GWS GIANTS"}, {"id": "9", "name": "Carlton"}, {"id": "10", "name": "Gold Coast SUNS"}, {"id": "11", "name": "Brisbane Lions"}, {"id": "12", "name": "Richmond"}, {"id": "13", "name": "Hawthorn"}, {"id": "14", "name": "Geelong Cats"}, {"id": "15", "name": "Adelaide Crows"}, {"id": "16", "name": "Essendon"}, {"id": "17", "name": "Collingwood"}, {"id": "18", "name": "St Kilda"}];
    if(board.lg.key==="afl"){
      for(const team of roster) if(!teams.some(x=>x.id===team.id))teams.push(team);
      teams.sort((a,b)=>a.name.localeCompare(b.name));
      if(sportFavorites.afl?.id==="SYD")sportFavorites.afl={id:"4",name:"Sydney Swans"};
    }
    const current=sportFavorites[board.lg.key];
    const wrap=document.createElement("label");wrap.className="sport-favorite-picker";
    const title=document.createElement("span");title.textContent="Follow team";
    const control=document.createElement("select");control.append(new Option("No favourite team",""));
    for(const t of teams)control.append(new Option(t.name,t.id));
    if(current?.id&&!teams.some(t=>t.id===current.id))control.append(new Option(current.name+" (not in current window)",current.id));
    control.value=current?.id||"";
    control.addEventListener("change",()=>{
      if(!control.value)delete sportFavorites[board.lg.key];
      else{const team=teams.find(t=>t.id===control.value);if(team)sportFavorites[board.lg.key]=team;}
      try{MBStore.setItem("mb_sport_favorites_v1",JSON.stringify(sportFavorites));}catch{}
      renderSportFavorites();
    });
    wrap.append(title,control);$("sport-list").querySelector("h3")?.after(wrap);
  }
  const sportLabel = key => ({afl:"AFL",epl:"EPL",cricket:"Cricket",bbl:"BBL",f1:"F1"})[key] || key;
  const sportWhen = time => new Date(time).toLocaleString("en-AU",{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
  function sportCompactTime(time,now=Date.now()){
    const value=new Date(time),today=new Date(now),tomorrow=new Date(now);
    tomorrow.setDate(today.getDate()+1);
    const dayKey=d=>[d.getFullYear(),d.getMonth(),d.getDate()].join("-");
    const day=dayKey(value)===dayKey(today)?"Today":dayKey(value)===dayKey(tomorrow)?"Tomorrow":value.toLocaleDateString("en-AU",{weekday:"short",day:"numeric",month:"short"});
    const clock=value.toLocaleTimeString("en-AU",{hour:"numeric",minute:"2-digit"});
    return {day,clock};
  }
  function sportScoreMarkup(item){
    if(item.teams?.length===2&&item.teams.every(t=>t.score!=="")){
      return `<span class="sport-score-pair">${item.teams.map(t=>`<span class="sport-score-line${item.state==="post"&&t.winner?" sport-score-winner":""}"><span title="${esc(t.name)}">${esc(t.short)}</span><strong>${esc(t.score)}</strong></span>`).join("")}</span>`;
    }
    return `<strong class="sport-result-text">${esc(item.result||item.title)}</strong>`;
  }
  function sportInlineEvent(item){
    if(item.state!=="pre"&&item.teams?.length===2&&item.teams.every(t=>t.score!==""))return `<span class="sport-inline-score">${item.teams.map(t=>`<span>${esc(t.short)} ${esc(t.score)}</span>`).join('<span class="score-separator" aria-hidden="true">·</span>')}</span>`;
    return `<strong>${esc(item.result||item.title)}</strong>`;
  }
  function bindSportDetails() {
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
        div.innerHTML = "<div>Loading…</div>";
        el.after(div);
        const result = await buildMatchDetail(reg.e, reg.lg);
        if(div.isConnected)div.innerHTML=result;
      });
    });
  }
  function showSport(key,focus=false) {
    sportSelection = key==="overview"||sportBoards.some(b=>b.lg.key===key)?key:"overview";
    const overview = sportSelection==="overview";
    $("sport-overview").hidden=!overview;
    $("sport-list").hidden=overview;
    for(const button of $("sport-nav").querySelectorAll("button")){
      const active=button.dataset.sportKey===sportSelection;
      button.setAttribute("aria-pressed",String(active));
      if(active&&focus)button.focus({preventScroll:true});
    }
    if(!overview){
      const b=sportBoards.find(b=>b.lg.key===sportSelection);
      $("sport-list").innerHTML=`<h3 class="dashboard-heading">${esc(b.lg.label)}</h3>${b.html||`<p class="muted-cell">${b.incomplete?"Scores unavailable from the source.":"No results or fixtures in the checked window."}</p>`}`;
      if(b.incomplete&&b.html)$("sport-list").insertAdjacentHTML("beforeend",'<p class="muted-cell">Some results may be unavailable.</p>');
      if(b.saved)$("sport-list").insertAdjacentHTML("afterbegin",'<p class="dashboard-caption">Saved · '+esc(checkTime(b.checked))+'</p>');
      if(b.lg.key==="cricket")$("sport-list").insertAdjacentHTML("beforeend",'<a href="https://www.cricket.com.au/matches" target="_blank" rel="noopener noreferrer">Selected matches · Full Australian schedule ↗</a>');
      favoritePicker(b);
      bindSportDetails();
    }else {$("sport-list").replaceChildren();renderSportFavorites();}
    if(focus)$("sport-section").scrollIntoView({block:"start",behavior:"instant"});
  }
  function renderSportsDashboard(boards){
    sportBoards=boards;
    const {cards,agenda}=MorningBriefSportDashboard.summarize(boards.map(b=>b.saved?{...b,events:[]}:b));
    const previous=document.activeElement?.dataset?.sportKey;
    $("sport-nav").innerHTML=[{key:"overview",label:"Overview"},...cards].map(({key,label})=>`<button type="button" data-sport-key="${esc(key)}" aria-pressed="false">${esc(key==="overview"?label:sportLabel(key))}</button>`).join("");
    $("sport-nav").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>showSport(b.dataset.sportKey,true)));
    const result=(item,kind)=>{
      if(!item)return "";
      const isNext=item.state==="pre";
      const when=isNext?sportCompactTime(item.time):null;
      return `<span class="sport-card-event"><small>${kind}</small>${isNext?`<strong class="sport-result-text">${esc(item.title)}</strong><span class="sport-next-time"><span>${esc(when.day)}</span><span class="sport-score-clock">${esc(when.clock)}</span></span>`:sportScoreMarkup(item)}</span>`;
    };
    const activeCard=c=>!!(c.latest||c.live.length||c.next);
    const overviewCard=c=>{
      const saved=boards.find(b=>b.lg.key===c.key)?.saved;
      const live=saved?null:c.live[0], current=live||c.latest;
      const title=`<span class="sport-card-title"><strong>${esc(sportLabel(c.key))}</strong><span class="sport-card-meta">${live?`<span class="sport-live-badge">Live${c.live.length>1?" · "+c.live.length:""}</span>`:""}<span aria-hidden="true">›</span></span></span>`;
      if(!activeCard(c)||saved)return `<button type="button" class="sport-card sport-card-idle" data-sport-key="${esc(c.key)}" title="View ${esc(c.label)} scores and fixtures">${title}<span class="sport-card-empty">${saved?"Saved · open for details":c.incomplete?"Source unavailable":"No games in view"}</span></button>`;
      return `<button type="button" class="sport-card sport-card-active" data-sport-key="${esc(c.key)}" title="View ${esc(c.label)} scores and fixtures">${title}<span class="sport-card-body${current&&c.next?"":" sport-card-single"}">${result(current,live?"Live score":"Latest result")}${result(c.next,"Next fixture")}</span>${c.incomplete?'<small class="sport-partial">Partial results</small>':""}</button>`;
    };
    const active=cards.filter(activeCard),idle=cards.filter(c=>!activeCard(c));
    $("sport-grid").innerHTML=active.map(overviewCard).join("")+(idle.length?`<div class="sport-idle-row">${idle.map(overviewCard).join("")}</div>`:"");
    $("sport-grid").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>showSport(b.dataset.sportKey,true)));
    const today=MorningBriefSportDashboard.compactAgenda(agenda);
    $("sport-today").innerHTML='<h3 class="dashboard-heading">On today · local time</h3>'+(today.length?today.map(e=>`<button type="button" class="sport-agenda-row" data-sport-key="${esc(e.key)}"><span><small>${esc(sportLabel(e.key))}</small>${sportInlineEvent(e)}</span><span>${e.state==="in"?'<b class="chg-up">LIVE</b>':esc(new Date(e.time).toLocaleTimeString("en-AU",{hour:"numeric",minute:"2-digit"}))} ›</span></button>`).join("")+(agenda.length>today.length?'<p class="dashboard-caption">'+(agenda.length-today.length)+' more games in the individual league views.</p>':""):'<p class="dashboard-caption">'+(boards.every(b=>b.incomplete)?'Today’s schedule could not be verified.':boards.some(b=>b.incomplete)?'No confirmed games today in available schedules.':'No live or upcoming games today in the checked schedules.')+'</p>');
    $("sport-today").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>showSport(b.dataset.sportKey,true)));
    showSport(sportSelection);
    if(previous&&document.activeElement===document.body)$("sport-nav").querySelector('[aria-pressed="true"]')?.focus();
  }
  const leagueCache=new Map();
  let sportRequest=0;
  async function loadSports() {
    const seq=++sportRequest;
    let anyLive = false;
    const checkedEvents = new Map();
    const makeBoard=(lg,events=[],html="",incomplete=false)=>({lg,events,html,incomplete});
    const rows=(events,heading,render,lg)=>events.length?`<h4 class="sport-group-heading">${heading}</h4><div class="wc-list">${events.map(e=>{
      checkedEvents.set(String(e.id),{e,lg});return render(e);
    }).join("")}</div>`:"";
    const now=Date.now();
    if(!window.MorningBriefSportDashboard){health("sport-health","Updating sports layout. Reopen the edition to load the new dashboard.");return;}
    const bblLg={key:"bbl",label:"Big Bash League (BBL)",type:"cricket"};
    let bblAvailable=false;
    const bbl=(async()=>{
      try{
        const {results,upcoming,live=[],incomplete}=await MorningBriefBbl.load(espnWindow,now);
        const all=[...results,...live,...upcoming];
        if(all.length)bblAvailable=true;
        if(live.length)anyLive=true;
        const html=rows(live,"Live",e=>cricketRow(e,"BBL"),bblLg)+rows(results,"Recent results",e=>cricketRow(e,"BBL"),bblLg)+rows(upcoming,"Upcoming games",e=>cricketRow(e,"BBL"),bblLg);
        return makeBoard(bblLg,all,html,incomplete);
      }catch{return makeBoard(bblLg,[],"",true);}
    })();
    async function cricketBlock(lg){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),10000);
      let response;
      try{response=await fetch("https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket&lang=en&region=au",{signal:controller.signal});}
      finally{clearTimeout(timer);}
      if(!response.ok)throw new Error("Cricket scores unavailable");
      const leagues=(await response.json())?.sports?.[0]?.leagues;
      if(!Array.isArray(leagues))throw new Error("Invalid cricket scores");
      await bbl;
      const evs=leagues.filter(l=>!(bblAvailable&&MorningBriefBbl.isLeague(l))).flatMap(l=>(l.events||[]).map(e=>({e,league:l.name||""})));
      const isAus=t=>/^Australia( Women| A)?$/.test(t);
      const isNation=t=>CRICKET_NATIONS.some(n=>t===n||t===n+" Women");
      const marquee=/big bash|bbl|ashes|world cup|champions trophy/i;
      const picked=evs.filter(({e,league})=>{
        const teams=(e.competitors||[]).map(c=>c.displayName||"");
        return MorningBriefSportDashboard.normalize(e,lg)&&(teams.some(isAus)||marquee.test(league+" "+(e.name||""))||(teams.length>=2&&teams.every(isNation)));
      }).sort((a,b)=>Date.parse(a.e.date)-Date.parse(b.e.date));
      const labels=new Map(picked.map(({e,league})=>[String(e.id),league]));
      const all=picked.map(x=>x.e);
      const live=all.filter(e=>e.status==="in");
      const post=all.filter(e=>e.status==="post").slice(-(lg.results||3)).reverse();
      const pre=all.filter(e=>e.status==="pre"&&Date.parse(e.date)>=now).slice(0,lg.upcoming||3);
      if(live.length)anyLive=true;
      const render=e=>cricketRow(e,labels.get(String(e.id))||lg.label);
      return makeBoard(lg,all,rows(live,"Live",render,lg)+rows(post,"Recent results",render,lg)+rows(pre,"Upcoming games",render,lg));
    }
    const blocks=await Promise.all((CFG.sports||[]).map(async lg=>{
      try{
        if(lg.type==="cricket")return await cricketBlock(lg);
        const from=new Date(now-lg.pastH*3600000),to=new Date(now+lg.futureD*86400000);
        const {events:all,incomplete}=await espnWindow(lg.path,from,to,10000);
        const isRace=lg.type==="race";
        const when=e=>Date.parse(isRace?(raceComp(e).date||e.date):e.date);
        const state=e=>isRace?raceState(e):e.status?.type?.state;
        const events=all.filter(e=>MorningBriefSportDashboard.normalize(e,lg)&&(state(e)==="in"||(when(e)>=+from&&when(e)<=+to))).sort((a,b)=>when(a)-when(b));
        const live=events.filter(e=>state(e)==="in");
        if(live.length)anyLive=true;
        const post=events.filter(e=>state(e)==="post").slice(-(isRace?1:lg.results||3)).reverse();
        const pre=events.filter(e=>state(e)==="pre"&&when(e)>=now).slice(0,isRace?1:lg.upcoming||4);
        const render=isRace?raceRow:matchRow;
        const html=rows(live,"Live",render,lg)+rows(post,"Recent results",render,lg)+rows(pre,"Upcoming games",render,lg);
        return makeBoard(lg,events,html,incomplete);
      }catch{return makeBoard(lg,[],"",true);}
    }));
    const bblBoard=await bbl;
    const boards=[...blocks,bblBoard].sort((a,b)=>["afl","bbl","cricket","epl","f1"].indexOf(a.lg.key)-["afl","bbl","cricket","epl","f1"].indexOf(b.lg.key));
    if(seq!==sportRequest)return;
    for (const board of boards) {
      const key=board.lg.key;
      if (!board.incomplete) {
        board.checked=new Date().toISOString();
        leagueCache.set(key,{board:{...board},details:[...checkedEvents].filter(([,v])=>v.lg.key===key)});
      } else if(leagueCache.has(key)) {
        const old=leagueCache.get(key);
        Object.assign(board,old.board,{incomplete:true,saved:true});
        for(const [id,event] of old.details)checkedEvents.set(id,event);
      }
    }
    const failed=boards.filter(b=>b.incomplete).length;
    $("sport-section").hidden=false;
    if(failed){
      const message=failed===1?"One league check was incomplete.":failed+" league checks were incomplete.";
      const saved=boards.some(b=>b.saved);
      const none=failed===boards.length&&!boards.some(b=>b.events?.length);
      health("sport-health",none?"Scores unavailable.":message+(saved?" Saved results are dated.":" Available leagues are shown."));
      sourceStatus("sport",none?"unavailable":saved?"saved":"partial",message);
      $("sport-glance").hidden=none;
    }else{
      $("sport-glance").hidden=false;
      sportsCheckedAt=new Date().toISOString();
      health("sport-health","");
      sourceStatus("sport","ready","Checked "+checkTime(sportsCheckedAt)+".");
    }
    const clocks=boards.map(b=>sportLabel(b.lg.key)+" "+(b.saved?"saved ":"")+(b.checked?checkTime(b.checked):b.events?.length?"partial":"unavailable")).join(" · ");
    $("source-sport").textContent=clocks;
    $("sport-stamp").textContent=failed?"ESPN · Partial results":"ESPN · Checked "+checkTime(sportsCheckedAt);
    $("sport-live").textContent=anyLive?"Live":"";
    sportEvents.clear();
    for(const [id,event] of checkedEvents)sportEvents.set(id,event);
    $("sport-detail").hidden=false;
    const {cards}=MorningBriefSportDashboard.summarize(boards,now);
    const summaries=cards.filter(c=>!boards.find(b=>b.lg.key===c.key)?.saved && (c.live.length||c.latest||c.next)).slice(0,3).map(c=>{
      const e=c.live[0]||c.latest||c.next;
      return sportLabel(c.key)+" · "+(e.result||e.title)+(e.state==="pre"?" (next)":e.state==="in"?" (live)":" (final)");
    });
    $("sport-glance").textContent=summaries.length?summaries.join("\n"):failed?"Some scores unavailable.":"No matches in this period.";
    if($("sport-nav"))renderSportsDashboard(boards);
    else {
      $("sport-list").innerHTML=boards.map(b=>b.html?`<div class="sport-league"><div class="sport-lg-label">${esc(b.lg.label)}</div>${b.html}</div>`:"").join("");
      bindSportDetails();
    }
  }

  // ------------------------------------------------------------ deadlines --
  function daysUntil(iso) {
    return Math.round((Date.parse(iso)-Date.parse(calendar.format(Date.now())))/86400000); // round: DST days are 23/25h
  }

  function nextUpTarget() {
    return [$("today-deadline"), $("today-focus")].find(button => !button.hidden) || $("today-news-edition");
  }

  function updateNextUp(items = focusLoad()) {
    const dueNow = CFG.deadlines.filter(entry => !entry.done && entry.deadline && daysUntil(entry.deadline) === 0);
    const due=dueNow[0];
    const day = localDate.format(Date.now());
    const chosen = items.find(item => !item.done && item.today === day);
    const deadline = $("today-deadline");
    const focus = $("today-focus");
    const previous = document.activeElement;
    if (due) deadline.querySelector("strong").textContent = dueNow.length>1 ? dueNow.length+" due · "+due.title : due.title;
    deadline.hidden = !due;
    if (chosen) focus.querySelector("strong").textContent = chosen.text;
    focus.hidden = !chosen;
    $("next-up").hidden = deadline.hidden && focus.hidden;
    if ((previous === deadline || previous === focus) && previous.hidden) nextUpTarget().focus();
  }

  const renderDeadlines = MBPlanner.setup({ daysUntil, onChange(items) {
    CFG.deadlines = items;
    updateNextUp();
  }});
  let removedFocus=null;
  function focusLoad() {
    try {
      const items = safeParse(MBStore.getItem("mb_focus"));
      if (!Array.isArray(items)) return [];
      const safe=items.filter(x=>typeof x?.text==="string");
      if(safe.some(x=>!x.id)){
        for(const item of safe)if(!item.id)item.id=crypto.randomUUID();
        MBStore.setItem("mb_focus",JSON.stringify(safe));
      }
      return safe;
    } catch {
      return [];
    }
  }
  function focusSave(items) {
    try {
      MBStore.setItem("mb_focus", JSON.stringify(items));
      return true;
    } catch {
      setFocusFeedback("Couldn’t save. Check your browser storage and try again.");
      return false;
    }
  }
  function setFocusFeedback(text) {
    const feedback = $("focus-feedback");
    feedback.textContent = text;
    feedback.hidden = !text;
  }
  function updateFocusCount(items) {
    const completed = items.filter(item => item.done).length;
    $("focus-count").textContent = items.length ? completed + " of " + items.length + " done" : "";
    $("focus-preview").textContent = items.find(item => !item.done)?.text ||
      (items.length ? "All items done · Open focus list" : "Open your focus list");
    updateTodayFocus(items);
  }
  function updateTodayFocus(items) {
    const day = localDate.format(Date.now());
    const chosen = items.findIndex(item => !item.done && item.today === day);
    const select = $("focus-today-select");
    const options = items.flatMap((item, index) => item.done ? [] : [new Option(item.text, item.id)]);
    select.replaceChildren(new Option("No focus selected", ""), ...options);
    select.value = chosen < 0 ? "" : items[chosen].id;
    $("focus-today-choice").hidden = !options.length;
    updateNextUp(items);
  }
  $("focus-today-select").addEventListener("change", event => {
    const select = event.currentTarget;
    const items = focusLoad();
    const chosen = items.findIndex(x=>x.id===select.value);
    const current = items[chosen];
    if (chosen >= 0 && (!current || current.done || current.text !== select.selectedOptions[0].textContent)) {
      renderFocus();
      return;
    }
    const day = localDate.format(Date.now());
    for (const item of items) if (item.today === day) delete item.today;
    if (current) current.today = day;
    const saved = focusSave(items);
    renderFocus();
    if (saved) setFocusFeedback(current ? "Focus set for today." : "Today’s focus cleared.");
  });
  function renderFocus() {
    const list = $("focus-list");
    const items = focusLoad();
    list.replaceChildren();
    updateFocusCount(items);
    if (!items.length) {
      list.innerHTML = '<p class="focus-empty">Pick one thing to make time for today.</p>';
      return;
    }
    items.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "focus-row" + (item.done ? " done" : "");
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(item.done);
      const text = document.createElement("span");
      text.textContent = item.text;
      label.append(checkbox, text);
      checkbox.addEventListener("change", () => {
        const fresh=focusLoad();
        if(JSON.stringify(items)!==JSON.stringify(fresh))return renderFocus();
        const wasDone = Boolean(item.done);
        const wasToday = item.today;
        item.done = checkbox.checked;
        if (item.done) delete item.today;
        if (!focusSave(items)) {
          checkbox.checked = wasDone;
          item.done = wasDone;
          if (wasToday) item.today = wasToday;
          return;
        }
        row.classList.toggle("done", item.done);
        updateFocusCount(items);
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "del";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove " + item.text);
      remove.addEventListener("click", () => {
        const latest = focusLoad();
        const pos=latest.findIndex(x=>x.id===item.id);
        if(pos<0)return renderFocus();
        const [deleted] = latest.splice(pos, 1);
        if (!deleted || !focusSave(latest)) return;
        removedFocus = { item: deleted, index:pos };
        $("focus-undo").hidden = false;
        renderFocus();
        setFocusFeedback("Focus item removed.");
        $("focus-undo").focus();
        $("focus-undo").scrollIntoView({ block: "nearest", behavior: "instant" });
      });
      const edit=document.createElement("button");edit.type="button";edit.textContent="Edit";
      edit.className="edition-link";edit.setAttribute("aria-label","Edit "+item.text);
      edit.onclick=()=>{
        const input=document.createElement("input");input.value=item.text;input.maxLength=140;
        input.setAttribute("aria-label","Edit focus");input.className="focus-editor";
        label.replaceWith(input);input.focus();edit.textContent="Save";
        edit.onclick=()=>{
          const current=focusLoad(),match=current.find(x=>x.id===item.id);
          if(!match||match.text!==item.text)return renderFocus();
          if(!input.value.trim())return input.focus();
          match.text=input.value.trim();focusSave(current);renderFocus();$("focus-input").focus();
        };
        input.onkeydown=e=>{if(e.key==="Enter")edit.click();if(e.key==="Escape"){e.preventDefault();renderFocus();}};
      };
      row.append(label, edit, remove);
      list.append(row);
    });
  }
  $("focus-form").addEventListener("submit", event => {
    event.preventDefault();
    const input = $("focus-input");
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    const items = focusLoad();
    items.push({ id:crypto.randomUUID(),text, done: false });
    if (!focusSave(items)) return;
    input.value = "";
    renderFocus();
    setFocusFeedback("Focus item added.");
    input.focus({ preventScroll: true });
  });
  $("focus-undo").addEventListener("click", () => {
    if (!removedFocus) return;
    const items = focusLoad();
    const restored = { ...removedFocus.item };
    if (restored.today && items.some(item => !item.done && item.today === restored.today)) delete restored.today;
    items.splice(removedFocus.index, 0, restored);
    if (!focusSave(items)) return;
    removedFocus = null;
    $("focus-undo").hidden = true;
    renderFocus();
    setFocusFeedback("Focus item restored.");
    $("focus-input").focus({ preventScroll: true });
  });

  // ---------------------------------------------------------------- utils --
  function safeWebURL(value){return MBStory.safeURL(value);}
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
      MBPreferences.showSubscription(sub);
    } catch { note.textContent="Couldn’t subscribe. Check notification permissions and try again."; }
  }
  $("push-btn").addEventListener("click",enablePush);

  // ------------------------------------------------------------ game tabs --
  const GAME_PANES = { wordle: "wordle-game", xword: "xword-game", conn: "conn-game" };
  const gameTabs = document.querySelectorAll("#game-tabs button");
  function showGame(g) {
    if (!GAME_PANES[g]) g = "wordle";
    for (const [k, id] of Object.entries(GAME_PANES)) $(id).hidden = k !== g;
    gameTabs.forEach(b => { b.classList.toggle("active", b.dataset.g === g); b.setAttribute("aria-pressed", String(b.dataset.g === g)); });
    MBStore.setItem("mb_game_tab", g);
  }
  gameTabs.forEach(button => button.addEventListener("click", () => {
    const game = button.dataset.g;
    showGame(game);
    if (game === "wordle" || game === "xword") $(GAME_PANES[game]).focus({ preventScroll: true });
  }));
  showGame(MBStore.getItem("mb_game_tab") || "wordle");

  // ----------------------------------------------------------------- init --
  $("games-date-line").textContent =
    `Puzzle #${(window.MB_DAYNUM || 0) + 1} · new puzzles daily`;
  $("next-puzzle").onclick=()=>location.reload();
  $("wx-loc").addEventListener("click", updateWeatherLocation);
  $("set-loc").addEventListener("click", () => {
    leaveSheet(1);
    updateWeatherLocation();
  });
  renderDeadlines();
  renderFocus();
  window.addEventListener("storage", event => {
    if (event.key === "mb_focus") renderFocus();
  });
  let announcement=0;
  async function showAnnouncedIssue(stamp,open){
    const seq=++announcement;
    const expected=Date.parse(stamp);
    await loadData();
    if(seq!==announcement)return;
    if(Number.isFinite(expected) && !(Date.parse(lastData?.generatedAt)>=expected) && navigator.onLine){
      await new Promise(resolve=>setTimeout(resolve,1200));
      if(seq!==announcement)return;
      await loadData();
    }
    if(seq!==announcement)return;
    const ready=lastData && (!Number.isFinite(expected)||Date.parse(lastData.generatedAt)>=expected);
    const button=$("brief-ready");
    button.textContent=ready?"Brief ready · Open Today →":"New edition pending · Try again";
    button.onclick=()=>{
      if(!ready)return showAnnouncedIssue(stamp,true);
      button.hidden=true;goTo(1);
    };
    button.hidden=!!ready && (!open || (curPage!==2 && !openSheetId));
    if(open && button.hidden)goTo(1);
  }
  navigator.serviceWorker?.addEventListener("message", e=>{
    if(e.data?.type==="brief-ready")showAnnouncedIssue(e.data.edition,true);
  });
  const offlineTags = document.querySelectorAll(".offline-tag");
  function showConnection(announceOnline = false) {
    const offline = !navigator.onLine;
    for (const tag of offlineTags) tag.hidden = !offline;
    $("connection-announcement").textContent = offline ? "Offline" : announceOnline ? "Back online" : "";
    if (!offline) return;
    if (lastData) renderDigestStatus(lastData, digestWasSaved);
    if (weatherReport) weatherStatus("saved", "Showing the saved forecast.", true);
    else {
      if ($("source-weather").dataset.state === "loading") $("wx-loc").textContent = "Weather location";
      weatherStatus("unavailable", "Open the forecast online to save a copy.");
    }
  }
  window.addEventListener("offline", () => showConnection());
  window.addEventListener("online", async () => {
    showConnection(true);
    loadSports();
    if (!locationChange) loadWeather();
    await digestCheck;
    if (navigator.onLine) loadData();
  });
  $("check-all").onclick=async e=>{
    const btn=e.currentTarget;btn.disabled=true;btn.textContent="Checking…";
    await Promise.allSettled([loadData(),loadSports(),loadWeather()]);
    btn.disabled=false;btn.textContent="Check again";
  };
  setInterval(()=>{
    if(document.hidden)return;
    if(lastData?.deals?.some(d=>d.expiresAt&&Date.parse(d.expiresAt)<=Date.now())&&!$("deals-list").contains(document.activeElement))renderDeals(lastData.deals);
    if(navigator.onLine&&$("sheet-section").open&&activeSection==="sport-section"&&$("sport-live").textContent&&!$("sport-list").contains(document.activeElement))loadSports();
  },60000);
  const launch=new URL(location.href);
  const issue=launch.searchParams.get("edition");
  if(issue){
    launch.searchParams.delete("edition");
    history.replaceState(null,"",launch.href);
  }
  showSavedEdition().catch(()=>{});
  restoreWeather();
  showConnection();
  if (navigator.onLine) loadWeather();
  if(issue)showAnnouncedIssue(issue,false);else loadData();
  loadSports();
})();

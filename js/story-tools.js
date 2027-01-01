// Plain-data helpers shared by the reader and the scheduled builder.
(() => {
  function safeURL(value) {
    if(typeof value!=="string" || value.length>2048)return "";
    try{
      const u=new URL(value);
      return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";
    }catch{return "";}
  }
  // Only request artwork from the image hosts used by our news feeds.
  const photoHosts = new Set([
    "i.guim.co.uk", "assets.crikey.com.au", "static.ffx.io", "live-production.wcms.abc-cdn.net.au",
    "assets.sbs.com.au", "ichef.bbci.co.uk", "images.7news.com.au", "i.dailymail.com", "i.dailymail.co.uk",
    "a57.foxnews.com", "static.foxbusiness.com", "images.theconversation.com", "cdn.arstechnica.net",
    "platform.theverge.com", "cms.interestingengineering.com", "spectrum.ieee.org", "scx1.b-cdn.net",
    "news.mit.edu", "d2pn8kiwq2w21t.cloudfront.net", "cdn.prod.website-files.com",
    "www.goodnewsnetwork.org", "reasonstobecheerful.world",
  ]);
  function safeImage(value) {
    const url = safeURL(value);
    if (!url || url.length > 2048) return "";
    const { hostname, pathname, port } = new URL(url);
    if (port || !photoHosts.has(hostname) ||
        /\.(?:gif|svg|mp[34]|webm|m3u8|html?)$/i.test(pathname) ||
        /(?:^|[\/_-])(?:logo|avatar|placeholder|spacer|1x1)(?:[.\/_-]|$)/i.test(pathname) ||
        // "Tracking" and "Pixel" can describe the story. Block tracking
        // paths, pixel files and named beacons without rejecting subjects.
        /\/(?:tracking|pixel|beacon)(?:[.\/_-]|$)/i.test(pathname) ||
        /[-_](?:tracking|pixel|beacon)(?:\.|$)|[-_]tracking[-_]pixel\b/i.test(pathname)) return "";
    return url;
  }
  // Use the publishers' own responsive sizes for otherwise large assets.
  // Leave unfamiliar URL shapes and signed query strings intact.
  function photoSize(original, wide) {
    const url = safeImage(original);
    if (/^https:\/\/images\.7news\.com\.au\/publication\/[\w/-]+\.(?:jpe?g|png)$/i.test(url))
      return url + "?imwidth=" + (wide ? 640 : 320) + "&impolicy=sevennews_v2";
    if (!wide && /^https:\/\/a57\.foxnews\.com\/static\.foxnews\.com\/foxnews\.com\/content\/uploads\/\d{4}\/\d\d\/\d+\/\d+\/[^/?]+\?ve=1&tl=1$/.test(url))
      return url.replace(/\/\d+\/\d+\/(?=[^/]+$)/, "/343/192/");
    return url;
  }
  function directive(text){
    return /\b(?:too late to leave|take shelter|leave (?:now|immediately)|evacuat(?:e|ion order|ion warning)|seek shelter|shelter in place|emergency warning|stay indoors|move to higher ground|boil water (?:alert|notice)|do not (?:travel|drink|leave)|all clear issued)\b/i.test(text);
  }
  function kind(s){
    const text=s.title||"";
    if(s.lean==="institutional")return "Research institution";
    if (/^https:\/\/[^/]+\/(?:[^/?#]+\/)*(?:opinion|commentisfree|editorials?|commentary)(?:\/|$)/i.test(s.link || "")) return "Commentary";
    if(/\b(?:opinion|commentary|editorial|my view)\b|^why (?:I|we)\b|\bis getting .+ wrong\b/i.test(text))return "Commentary";
    if(/\b(?:analysis|explained|explainer)\b|^(?:can |why |how |what )/i.test(text))return "Analysis";
    if(/\b(?:could|potential|may enable|theoretical)\b/i.test(text)&&/\b(?:fusion|battery|batteries|prototype|researchers?|scientists?)\b/i.test(text))return "Proposed application";
    if(/\b(?:prototype|laboratory test|lab tests?)\b/i.test(text))return "Lab or prototype";
    if(/\b(?:warns?|claims?|says|alleges?)\b/i.test(text))return "Attributed claim";
    return "";
  }
  function key(s){
    const raw=s.eventId||s.sources?.[0]?.link||s.headline;
    return String(raw).replace(/[?#].*$/,"");
  }
  function primary(s){
    return s?.sources?.find(x=>x.link===s.leadUrl || x.title===s.headline)||s?.sources?.[0];
  }
  function facts(s) {
    // Ignore reordered phrases, thousands separators and calendar years.
    const h = String(s.headline || "").toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1");
    const tokens = h.match(/\b(?:approved|cancelled|confirmed|reopened|restored|recalled|suspended|resigned|elected|overturned|lifted|passed|rejected|released|signed)\b|\d+(?:\.\d+)?(?:%| million| billion| km| mw)?/g) || [];
    return [...new Set(tokens.filter(x => !/^20\d\d$/.test(x)))].sort().join(" ");
  }
  function visibleDeal(d,now=Date.now()){
    return !!d?.title && !!safeURL(d.link) && (!d.expiresAt || Date.parse(d.expiresAt)>now);
  }
  globalThis.MBStory={kind,key,primary,directive,safeURL,safeImage,photoSize,facts,visibleDeal};
})();

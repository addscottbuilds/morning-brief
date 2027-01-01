// Plain-data helpers shared by the reader and the scheduled builder.
(() => {
  function safeURL(value) {
    if(typeof value!=="string" || value.length>2048)return "";
    try{
      const u=new URL(value);
      return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";
    }catch{return "";}
  }
  function directive(text){
    return /\b(?:too late to leave|take shelter|leave (?:now|immediately)|evacuat(?:e|ion order|ion warning)|seek shelter|shelter in place|emergency warning|stay indoors|move to higher ground|boil water (?:alert|notice)|do not (?:travel|drink|leave)|all clear issued)\b/i.test(text);
  }
  function kind(s){
    const text=s.title||"";
    if(s.lean==="institutional")return "Research institution";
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
  function facts(s){
    const h=s.headline||"";
    return (h.match(/\b(?:approved|cancelled|confirmed|reopened|restored|recalled|suspended|resigned|elected|overturned|lifted|passed|rejected|released|signed)\b|\d+(?:\.\d+)?(?:%| million| billion| km| MW)?/gi)||[]).join(" ").toLowerCase();
  }
  function visibleDeal(d,now=Date.now()){
    return !!d?.title && !!safeURL(d.link) && (!d.expiresAt || Date.parse(d.expiresAt)>now);
  }
  globalThis.MBStory={kind,key,primary,directive,safeURL,facts,visibleDeal};
})();

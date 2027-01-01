// Device-only reading memory. Loading a tab never marks its cards as read.
(() => {
  const $=id=>document.getElementById(id);
  const opened=new Set(MBStore.list("mb_opened_v2"));
  const shown=new Set(MBStore.list("mb_seen_v2"));
  const baseline=new Map(MBStore.list("mb_last_brief").filter(x=>Array.isArray(x)&&x.length===2));
  const startSeen=new Set(shown);
  const remember=(set,name,k)=>{
    if(!k||set.has(k))return;
    set.add(k);MBStore.setItem(name,JSON.stringify([...set].slice(-750)));
  };
  const observer=window.IntersectionObserver?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting&&e.intersectionRatio>=.4&&!e.target.closest("[inert],[hidden]"))
      remember(shown,"mb_seen_v2",e.target.dataset.readKey);
  },{threshold:[0,.4]}):null;
  function watch(){
    observer?.disconnect();
    for(const card of $("news-list").querySelectorAll("article[data-read-key]")){
      observer?.observe(card);
      card.querySelector("details")?.addEventListener("toggle",e=>{
        if(!e.target.open)return;
        remember(opened,"mb_opened_v2",card.dataset.readKey);
        card.querySelector(".news-story-new")?.remove();
      });
    }
  }
  function prepare(categories,select) {
    const all=categories.flatMap(c=>c.stories.filter(s=>!s.catchUp).map(s=>({s,topic:c.key,k:MBStory.key(s),facts:MBStory.facts(s)})));
    const changes=baseline.size?all.filter(({s,k,facts})=>!s.directive && !MBStory.directive(s.headline) &&
      (!baseline.has(k)|| (facts && facts!==MBStory.facts({headline:baseline.get(k)})))).slice(0,3):[];
    const drawer=$("since-last");
    drawer.hidden=!changes.length;
    const links=$("change-list");links.replaceChildren();
    for(const {s,topic,k} of changes){
      const btn=document.createElement("button");
      btn.textContent=(baseline.has(k)?"Updated · ":"")+s.headline;
      btn.onclick=()=>select(topic,s.id);links.append(btn);
    }
    if(all.length)MBStore.setItem("mb_last_brief",JSON.stringify(all.map(row=>[row.k,row.facts])));
    return new Set(all.filter(({k})=>baseline.size && !baseline.has(k) && !startSeen.has(k) && !opened.has(k)).map(x=>x.s.id));
  }
  $("clear-reading").onclick=()=>{
    for(const name of ["mb_news_seen","mb_last_brief","mb_opened_v2","mb_seen_v2"])MBStore.removeItem(name);
    for(const set of [opened,shown,baseline,startSeen])set.clear();
    $("since-last").hidden=true;
    $("news-list").querySelectorAll(".news-story-new").forEach(n=>n.remove());
    $("clear-reading").textContent="Reading history cleared";
  };
  window.MBReading={watch,prepare};
})();

// Compact overview model; retain full league scorecards separately. Never
// invent scores or mark a fixture live just because its start has passed.
(() => {
  const validStates=new Set(["pre","in","post"]);
  const race=e=>(e.competitions||[]).find(c=>/^race$/i.test(c.type?.abbreviation||c.type?.text||""));
  const day=(time,zone)=>new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",...(zone?{timeZone:zone}:{})}).format(time);
  function normalize(e,lg) {
    const c=lg.type==="race"?race(e):e.competitions?.[0];
    const state=lg.type==="cricket"?e.status:lg.type==="race"?c?.status?.type?.state:e.status?.type?.state;
    const time=Date.parse(lg.type==="race"?(c?.date||e.date):e.date);
    if(!e.id||!validStates.has(state)||!Number.isFinite(time))return null;
    const statusText=lg.type==="cricket"?e.summary:(c?.status?.type?.description||e.status?.type?.description||"");
    if(state==="pre"&&/cancel|abandon|postpon/i.test(statusText))return null;
    if(lg.type==="race") {
      if(!c)return null;
      const name=e.shortName||e.name||"Grand Prix";
      const winner=(c.competitors||[]).find(x=>Number(x.order)===1);
      return {id:String(e.id),key:lg.key,label:lg.label,time,state,title:name,result:winner?(winner.athlete?.shortName||winner.athlete?.displayName||""):"",teams:[]};
    }
    const competitors=lg.type==="cricket"?e.competitors:c?.competitors;
    const teams=(competitors||[]).slice(0,2).map(t=>{
      const name=t.team?.shortDisplayName||t.team?.displayName||t.displayName||t.team?.name||t.abbreviation;
      const short=t.team?.abbreviation||t.abbreviation||name;
      const value=t.score;
      const score=state!=="pre"&&(typeof value==="string"||typeof value==="number")?String(value).split(" (")[0]:"";
      return {name,short,score,winner:t.winner===true||t.winner==="true",id:String(t.team?.id||t.id||short)};
    });
    if(teams.length!==2||teams.some(t=>!t.name))return null;
    const result=state==="pre"?"":teams.every(t=>t.score!=="" )?teams.map(t=>t.short+" "+t.score).join(" · "):statusText||"";
    return {id:String(e.id),key:lg.key,label:lg.label,time,state,title:teams.map(t=>t.short).join(" v "),result,teams};
  }
  function favoriteGames(board,favorite,now=Date.now()) {
    if(!favorite)return [];
    const f=String(favorite.id||"").toLowerCase(), name=String(favorite.name||"").toLowerCase();
    const events=(board.events||[]).map(e=>normalize(e,board.lg)).filter(Boolean).filter(e=>e.teams.some(t=>{
      const names=[t.id,t.name,t.short].map(x=>String(x||"").toLowerCase());
      if(names.includes(f)||names.includes(name))return true;
      return board.lg.key==="afl"&&f==="syd"&&names.some(x=>["sydney","sydney swans","swans"].includes(x));
    })).sort((a,b)=>a.time-b.time);
    const live=events.find(e=>e.state==="in"), next=events.find(e=>e.state==="pre"&&e.time>=now), latest=events.filter(e=>e.state==="post"&&e.time<=now).at(-1);
    return [live,next,latest].filter(Boolean);
  }
  function teamsForBoard(board) {
    const teams=new Map();
    for(const e of board.events||[]){
      for(const team of normalize(e,board.lg)?.teams||[])teams.set(team.id,{id:team.id,name:team.name});
    }
    return [...teams.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  // Keep the overview multi-sport even if one league has a full round live.
  // One entry per represented league first, then at most two per league.
  function compactAgenda(agenda,limit=6,maxPerLeague=2) {
    const counts=new Map(),selected=[];
    for(const entry of agenda) {
      if(selected.length>=limit)break;
      if(!counts.has(entry.key)){selected.push(entry);counts.set(entry.key,1);}
    }
    for(const entry of agenda) {
      if(selected.length>=limit)break;
      if(!selected.includes(entry)&&(counts.get(entry.key)||0)<maxPerLeague){
        selected.push(entry);counts.set(entry.key,(counts.get(entry.key)||0)+1);
      }
    }
    return selected.sort((a,b)=>agenda.indexOf(a)-agenda.indexOf(b));
  }
  function summarize(boards,now=Date.now(),zone) {
    const cards=[], agenda=[], today=day(now,zone);
    for(const b of boards) {
      const byId=new Map();
      for(const e of b.events||[]) {
        const n=normalize(e,b.lg);
        if(n)byId.set(n.id,n);
      }
      const all=[...byId.values()].sort((a,c)=>a.time-c.time);
      const latest=all.filter(e=>e.state==="post"&&e.time<=now).at(-1)||null;
      const live=all.filter(e=>e.state==="in");
      const next=all.find(e=>e.state==="pre"&&e.time>=now)||null;
      cards.push({key:b.lg.key,label:b.lg.label,latest,live,next,incomplete:!!b.incomplete});
      agenda.push(...live,...all.filter(e=>e.state==="pre"&&e.time>=now&&day(e.time,zone)===today));
    }
    agenda.sort((a,b)=>Number(b.state==="in")-Number(a.state==="in")||a.time-b.time||a.key.localeCompare(b.key));
    return {cards,agenda};
  }
  globalThis.MorningBriefSportDashboard={normalize,summarize,favoriteGames,teamsForBoard,compactAgenda};
})();

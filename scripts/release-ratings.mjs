// Distinct ratings retain their original scale and meaning; no blended score.
// ID matches only. Absence and provider outages must not hide a new release.
const imdbId=/^tt\d+$/;
const number=(value,max,min=0)=>{
  if (value==null||value===""||typeof value==="boolean")return null;
  const n=Number(value);
  return Number.isFinite(n)&&n>=min&&n<=max?n:null;
};
const votes=value=>{
  const n=number(String(value??"").replaceAll(",",""),Number.MAX_SAFE_INTEGER,1);
  return Number.isInteger(n)?n:null;
};
const rating=(source,type,score,scale,url,extra={})=>({source,type,score,scale,url,...extra});
export function imdbRating(id,value,reviewCount=null,via) {
  const score=number(value,10,1);
  if(!imdbId.test(id||"") || score==null)return null;
  return rating("IMDb","Audience",score,10,"https://www.imdb.com/title/"+id+"/",{count:votes(reviewCount),...(via?{via}:{})});
}
export function anilistRating(media) {
  const score=number(media?.averageScore,100,1);
  if(score==null||!Number.isInteger(media?.id)||media.id<1)return null;
  const count=media.stats?.scoreDistribution?.reduce((sum,row)=>sum+(votes(row.amount)||0),0)||null;
  return rating("AniList","Anime community",score,100,"https://anilist.co/anime/"+media.id,{count});
}
export function tvmazeRating(data,id) {
  const score=number(data?.rating?.average,10,1);
  if(score==null || data?.externals?.imdb!==id || !Number.isInteger(data?.id)||data.id<1)return null;
  return rating("TVmaze","Audience",score,10,"https://www.tvmaze.com/shows/"+data.id,{license:"CC BY-SA 4.0"});
}
export function omdbRatings(data,id,kind) {
  if(data?.Response!=="True"||data.imdbID!==id||data.Type!==(kind==="movies"?"movie":"series"))return [];
  const rows=[];
  const imdb=imdbRating(id,data.imdbRating,data.imdbVotes,"OMDb"); if(imdb)rows.push(imdb);
  // The Tomatometer is a percentage of favourable critics, not an average
  // star score. A valid 0% is a real result; N/A is not.
  const rt=data.Ratings?.find(x=>x.Source==="Rotten Tomatoes")?.Value?.match(/^(\d{1,3})%$/);
  const rtScore=rt?number(rt[1],100):null;
  if(rtScore!=null)rows.push(rating("Rotten Tomatoes","Critics",rtScore,"percent","https://www.rottentomatoes.com/about",{metric:"Positive critic reviews",via:"OMDb"}));
  const meta=data.Ratings?.find(x=>x.Source==="Metacritic")?.Value?.match(/^(\d{1,3})\/100$/);
  const metaScore=number(meta?.[1]??data.Metascore,100);
  if(metaScore!=null)rows.push(rating("Metacritic","Critics",metaScore,100,"https://www.metacritic.com/",{metric:"Critic Metascore",via:"OMDb"}));
  return rows;
}
export async function enrichReleaseRatings(releases,{request,omdbKey=""}) {
  const jobs=[];
  const outcomes=releases.ratingChecks={};
  const count=(provider,state)=>{
    const row=outcomes[provider]??={};
    row[state]=(row[state]||0)+1;
  };
  async function lookup(provider,url,options,convert){
    try{
      const data=await request(url,options);
      if(data?.Response==="False"){
        const msg=String(data.Error||"");
        count(provider,/limit|quota/i.test(msg)?"throttled":/api key|unauthor/i.test(msg)?"unauthorised":/not found/i.test(msg)?"noMatch":"invalid");
        return [];
      }
      const rows=convert(data);
      count(provider,rows===null?"invalid":rows.filter(Boolean).length?"rated":"unrated");
      return rows||[];
    }catch(e){
      count(provider,/429/.test(e.message)?"throttled":/401|403/.test(e.message)?"unauthorised":/404/.test(e.message)?"noMatch":"failed");
      return [];
    }
  }
  releases.ratingProviders={tvmaze:"enabled",omdb:omdbKey?"enabled":"not configured"};
  for(const kind of ["movies","shows"]){
    for(const item of releases[kind]||[]){
      if(!imdbId.test(item.imdbId||""))continue;
      const id=item.imdbId;
      jobs.push((async()=>{
        const adapters=[];
        if(kind==="shows") adapters.push(lookup("TVmaze","https://api.tvmaze.com/lookup/shows?imdb="+id,
          {headers:{"User-Agent":"MorningBrief/1.0"}},data=>data?.externals?.imdb===id?[tvmazeRating(data,id)]:null));
        if(omdbKey) adapters.push(lookup("OMDb","https://www.omdbapi.com/?i="+id+"&apikey="+encodeURIComponent(omdbKey),{},
          data=>data?.imdbID===id && data.Type===(kind==="movies"?"movie":"series") ? omdbRatings(data,id,kind):null));
        const replies=await Promise.allSettled(adapters);
        const sources=new Map((item.ratings||[]).map(row=>[row.source,row]));
        for(const reply of replies)if(reply.status==="fulfilled")for(const row of reply.value||[])if(row)sources.set(row.source,row);
        item.ratings=[...sources.values()];
      })());
    }
  }
  await Promise.all(jobs);
  return releases;
}

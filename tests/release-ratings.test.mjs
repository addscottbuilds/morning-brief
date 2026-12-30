import test from "node:test";
import assert from "node:assert/strict";
import {imdbRating,anilistRating,tvmazeRating,omdbRatings,enrichReleaseRatings} from "../scripts/release-ratings.mjs";
const id="tt13918446";
test("separate critic metrics and audience ratings retain original scales",()=>{
  const rows=omdbRatings({Response:"True",imdbID:id,Type:"series",imdbRating:"8.1",imdbVotes:"1,234",Ratings:[{Source:"Rotten Tomatoes",Value:"91%"},{Source:"Metacritic",Value:"76/100"}]},id,"shows");
  assert.deepEqual(rows.map(r=>[r.source,r.type,r.score,r.scale]),[["IMDb","Audience",8.1,10],["Rotten Tomatoes","Critics",91,"percent"],["Metacritic","Critics",76,100]]);
  assert.equal(rows[0].count,1234);
  assert.equal(rows[1].metric,"Positive critic reviews");
  assert.equal(rows[2].metric,"Critic Metascore");
});
test("only exact ID and release kind match; never fabricate missing scores",()=>{
  assert.equal(tvmazeRating({id:1,externals:{imdb:"tt999"},rating:{average:9}},id),null);
  assert.equal(tvmazeRating({id:1,externals:{imdb:id},rating:{average:null}},id),null);
  assert.equal(imdbRating(id,"N/A"),null);
  assert.deepEqual(omdbRatings({Response:"True",imdbID:id,Type:"movie"},id,"shows"),[]);
  assert.deepEqual(omdbRatings({Response:"False"},id,"shows"),[]);
});
test("valid critic zero is not an unrated placeholder and anime counts are actual scores",()=>{
  const rows=omdbRatings({Response:"True",imdbID:id,Type:"movie",imdbRating:"N/A",Ratings:[{Source:"Rotten Tomatoes",Value:"0%"}],Metascore:"N/A"},id,"movies");
  assert.equal(rows.length,1);assert.equal(rows[0].score,0);
  const anime=anilistRating({id:42,averageScore:76,stats:{scoreDistribution:[{score:70,amount:2},{score:80,amount:11}]}});
  assert.deepEqual([anime.score,anime.scale,anime.count,anime.type],[76,100,13,"Anime community"]);
});
test("audience sources stay separate even if their scores agree, failure can't remove premieres",async()=>{
  const release={shows:[{title:"New show",imdbId:id,ratings:[imdbRating(id,8)]}],movies:[],anime:[]};
  await enrichReleaseRatings(release,{omdbKey:"test-only",request:async url=>{
    if(url.includes("tvmaze"))return {id:68803,externals:{imdb:id},rating:{average:8}};
    throw Error("Unavailable");
  }});
  assert.deepEqual(release.shows[0].ratings.map(r=>[r.source,r.score]),[["IMDb",8],["TVmaze",8]]);
  assert.equal(release.shows.length,1);
});
test("OMDb refreshing IMDb updates rather than duplicates the same audience source",async()=>{
 const release={movies:[{title:"New film",imdbId:id,ratings:[imdbRating(id,7)]}],shows:[],anime:[]};
 await enrichReleaseRatings(release,{omdbKey:"test-only",request:async()=>({Response:"True",imdbID:id,Type:"movie",imdbRating:"7.2",imdbVotes:"42",Ratings:[{Source:"Rotten Tomatoes",Value:"84%"}]})});
 assert.deepEqual(release.movies[0].ratings.map(r=>[r.source,r.score]),[["IMDb",7.2],["Rotten Tomatoes",84]]);
});

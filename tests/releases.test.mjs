import test from "node:test";
import assert from "node:assert/strict";
import {releaseWindow,selectRecentReleases,animeDate} from "../scripts/releases.mjs";

test("30 calendar days uses Melbourne midnight and spans a year boundary",()=>{
  const window=releaseWindow(Date.parse("2026-12-31T13:01:00Z"));
  assert.deepEqual(window,{asOf:"2027-01-01",from:"2026-12-03",after:"2026-12-02",before:"2027-01-02"});
});
test("new unrated releases outrank old highly rated popular titles, no padding",()=>{
  const window=releaseWindow(Date.parse("2026-12-30T22:00:00Z"));
  const items=[
    {title:"October popular",released:"2026-10-15",rating:9.9},
    {title:"New unrated",released:"2026-12-25",rating:null},
    {title:"Rated",released:"2026-12-11",rating:8},
    {title:"Future",released:"2027-01-01",rating:9},
    {title:"Missing Date",released:null,rating:9.5},
    {title:"First eligible day",released:"2026-12-02",rating:7},
    {title:"One day too old",released:"2026-12-01",rating:10},
    {title:"new unrated",released:"2026-12-25",rating:null},
    {title:"Impossible date",released:"2026-12-99",rating:9},
  ];
  assert.deepEqual(selectRecentReleases(items,window).map(x=>x.title),["New unrated","Rated","First eligible day"]);
});
test("incomplete or invalid anime dates are not invented",()=>{
  assert.equal(animeDate({year:2026,month:12,day:31}),"2026-12-31");
  assert.equal(animeDate({year:2026,month:12}),null);
  assert.equal(animeDate({year:2026,month:2,day:30}),null);
});

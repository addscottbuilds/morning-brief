import test from "node:test";
import assert from "node:assert/strict";
import "../js/bbl.js";
const bbl = globalThis.MorningBriefBbl;
const now = Date.parse("2026-12-21T00:00:00Z");
function e(id, day, state, statusType = state) {
  return { id, date: `2026-12-${day}T08:15Z`, status: { type: { state, description: statusType }, summary: "Match status" },
    competitions: [{ venue: { fullName: "SCG" }, competitors: [
      { team: { displayName: "Sydney Sixers", abbreviation: "SS" }, score: "137/4", winner: "false" },
      { team: { displayName: "Sydney Thunder", abbreviation: "ST" }, score: "138/3", winner: "true" }
    ]}] };
}
test("selects only the two most recent finals and two closest future fixtures", () => {
  const { results, upcoming } = bbl.select([e("5",22,"pre"), e("4",21,"pre"), e("6",23,"pre"),
    e("2",19,"post"), e("1",18,"post"), e("3",20,"post"), e("3",20,"post"),
    e("old",19,"pre"), e("live",20,"in"), e("cancel",21,"pre","Cancelled"), {id:"bad"}], now);
  assert.deepEqual(results.map(x => x.id), ["bbl-3","bbl-2"]);
  assert.deepEqual(upcoming.map(x => x.id), ["bbl-4","bbl-5"]);
  assert.equal(results[0].competitors[0].winner, false);
  assert.equal(results[0].competitors[1].winner, true);
  assert.equal(results[0].competitors[1].score, "138/3");
  assert.equal(results[0].summary, "Match status");
  assert.equal(upcoming[0].location, "SCG");
});
test("uses stable men's league ID without hiding WBBL", () => {
  assert.equal(bbl.isLeague({id:8044}), true);
  assert.equal(bbl.isLeague({name:"Big Bash League"}), true);
  assert.equal(bbl.isLeague({name:"Women's Big Bash League"}), false);
});
test("requests a date window crossing December/January and tolerates an incomplete result", async () => {
  const result = await bbl.load(async (path, from, to) => {
    assert.equal(path,"cricket/8044");
    assert.equal(from.toISOString(),"2026-12-07T00:00:00.000Z");
    assert.equal(to.toISOString(),"2027-01-04T00:00:00.000Z");
    return {events:[e("a",21,"pre")], incomplete:true};
  }, now);
  assert.equal(result.upcoming.length,1);
  assert.equal(result.incomplete,true);
});
test("dedicated BBL feed keeps live games separate from last two and next two",()=>{
 const {results,live,upcoming}=bbl.select([e("finished",20,"post"),e("live",20,"in"),e("next",21,"pre")],now);
 assert.deepEqual(results.map(x=>x.id),["bbl-finished"]);
 assert.deepEqual(live.map(x=>x.id),["bbl-live"]);
 assert.deepEqual(upcoming.map(x=>x.id),["bbl-next"]);
});

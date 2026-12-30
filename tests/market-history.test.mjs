import test from "node:test";
import assert from "node:assert/strict";
import {quoteSnapshot,tradingDate} from "../scripts/market-history.mjs";
const at=s=>Date.parse(s)/1000;
const f=(date,price,points,extra={})=>({meta:{regularMarketTime:at(date),regularMarketPrice:price,exchangeTimezoneName:"Australia/Sydney",currency:"AUD",fiftyTwoWeekHigh:140,fiftyTwoWeekLow:80,...extra},
timestamp:points.map(p=>at(p[0])),indicators:{quote:[{close:points.map(p=>p[1])}]}});
test("same exchange day duplicate and null candles don't create a false previous close",()=>{
 const q=quoteSnapshot(f("2026-12-30T06:18:14Z",107,[["2026-12-28T23:00:00Z",100],["2026-12-29T23:00:00Z",null],["2026-12-30T06:18:14Z",107]]));
 assert.equal(q.tradingDate,"2026-12-30");assert.ok(Math.abs(q.chgPct-7)<1e-8);assert.equal(q.history.length,2);
});
test("lagging series and small or large moves use prior session rather than percentage heuristics",()=>{
 const points=[["2026-12-28T23:00:00Z",100],["2026-12-29T23:00:00Z",102]];
 const q=quoteSnapshot(f("2026-12-31T00:00:00Z",103,points));
 assert.ok(Math.abs(q.chgPct-(103/102-1)*100)<1e-8);
});
test("weekly monthly YTD use calendar cutoffs and most recent preceding session",()=>{
 const q=quoteSnapshot(f("2026-12-30T06:00:00Z",110,[["2025-12-30T23:00:00Z",80],["2026-11-29T23:00:00Z",90],["2026-12-22T23:00:00Z",100],["2026-12-29T06:00:00Z",106]]));
 assert.ok(Math.abs(q.weekPct-10)<1e-7);assert.ok(Math.abs(q.monthPct-(110/90-1)*100)<1e-7);assert.ok(Math.abs(q.ytdPct-37.5)<1e-7);
 assert.equal(q.low52,80);assert.equal(q.high52,140);assert.equal(q.history.length,4);
});
test("missing baseline and timestamp do not invent returns",()=>{
 const q=quoteSnapshot(f("2026-12-30T06:00:00Z",110,[]));
 assert.equal(q.chgPct,null);assert.equal(q.monthPct,null);assert.equal(q.ytdPct,null);
 assert.throws(()=>quoteSnapshot({meta:{regularMarketPrice:110}}));
});
test("market session label is bounded by source-provided regular hours",()=>{
 const a=at("2026-12-31T00:00Z"),b=at("2026-12-31T06:00Z");
 const d=f("2026-12-30T06:00:00Z",110,[],{currentTradingPeriod:{regular:{start:a,end:b}}});
 assert.equal(quoteSnapshot(d,a*1000).session,"regular");assert.equal(quoteSnapshot(d,b*1000).session,"outside");
 assert.equal(tradingDate(at("2026-12-30T23:00:00Z"),"Australia/Sydney"),"2026-12-31");
});

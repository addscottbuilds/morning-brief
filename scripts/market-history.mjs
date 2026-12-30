// Yahoo chart timestamps are in seconds; group them by trading date in the
// exchange time zone, not by array position or size of a price movement.
const DAY=86400000;
const positive=x=>Number.isFinite(x)&&x>0;
const formatters=new Map();
export function tradingDate(epoch, zone="UTC") {
  if (!Number.isFinite(epoch)) return "";
  try {
    if(!formatters.has(zone))formatters.set(zone,new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}));
    return formatters.get(zone).format(epoch*1000);
  } catch { return ""; }
}
const percent=(value,base)=>positive(base)&&positive(value)?(value/base-1)*100:null;
function cutoff(date, days) {return new Date(Date.parse(date)-days*DAY).toISOString().slice(0,10);}
function monthCutoff(date) {
  const [year,month,day]=date.split("-").map(Number);
  const last=new Date(Date.UTC(year,month-1,0)).getUTCDate();
  return new Date(Date.UTC(year,month-2,Math.min(day,last))).toISOString().slice(0,10);
}
export function quoteSnapshot(data,now=Date.now()) {
  const m=data?.meta||{}, price=m.regularMarketPrice, stamp=m.regularMarketTime, zone=m.exchangeTimezoneName||"UTC";
  const date=tradingDate(stamp,zone);
  if (!positive(price)||!date) throw new Error("Incomplete quote");
  const byDate=new Map(), ts=data.timestamp||[], closes=data.indicators?.quote?.[0]?.close||[];
  for(let i=0;i<ts.length;i++) {
    const d=tradingDate(ts[i],zone),value=closes[i];
    if(d&&d<=date&&ts[i]<=stamp&&positive(value)) {
      const old=byDate.get(d);
      if(!old||old.ts<ts[i])byDate.set(d,{date:d,price:value,ts:ts[i]});
    }
  }
  // One row per exchange session. Today's quote is authoritative even when
  // a daily chart's last candle is missing or duplicated.
  byDate.set(date,{date,price,ts:stamp});
  const history=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const prior=history.filter(x=>x.date<date);
  const atOrBefore=d=>prior.findLast(x=>x.date<=d);
  const base=(d,maxAge=10)=>{
    const item=atOrBefore(d);
    return item&&Date.parse(d)-Date.parse(item.date)<=maxAge*DAY?item.price:null;
  };
  const last=prior.at(-1);
  const low52=positive(m.fiftyTwoWeekLow)?m.fiftyTwoWeekLow:null;
  const high52=positive(m.fiftyTwoWeekHigh)?m.fiftyTwoWeekHigh:null;
  const interval=m.currentTradingPeriod?.regular;
  const session=Number.isFinite(interval?.start)&&Number.isFinite(interval?.end)&&interval.end>interval.start
    ? (now>=interval.start*1000&&now<interval.end*1000?"regular":"outside") : null;
  return {
    price, currency:m.currency||null, asOf:new Date(stamp*1000).toISOString(), tradingDate:date,
    session, sessionStart:interval?.start?new Date(interval.start*1000).toISOString():null,
    sessionEnd:interval?.end?new Date(interval.end*1000).toISOString():null,
    chgPct:percent(price,last&&Date.parse(date)-Date.parse(last.date)<=10*DAY?last.price:null),
    weekPct:percent(price,base(cutoff(date,7))),
    monthPct:percent(price,base(monthCutoff(date))),
    ytdPct:percent(price,base(String(Number(date.slice(0,4))-1)+"-12-31")),
    history:history.filter(x=>x.date>=cutoff(date,30)).map(({date,price})=>({date,price})),
    low52,high52,off52:percent(price,high52),
  };
}

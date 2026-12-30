// Recent premieres, not a popularity chart. Date-only catalogues use the
// Melbourne calendar day, never a synthetic January 1 for missing metadata.
export const RELEASE_WINDOW_DAYS=30;
const DAY=86400000;
export function releaseWindow(now=Date.now()) {
  const parts=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const get=key=>parts.find(p=>p.type===key).value;
  const asOf=get("year")+"-"+get("month")+"-"+get("day");
  const shift=n=>new Date(Date.parse(asOf)+n*DAY).toISOString().slice(0,10);
  return {asOf,from:shift(1-RELEASE_WINDOW_DAYS),after:shift(-RELEASE_WINDOW_DAYS),before:shift(1)};
}
function validDate(date) {
  return typeof date==="string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
}
export function animeDate(date) {
  if (!date?.year || !date?.month || !date?.day) return null;
  const formatted=String(date.year)+"-"+String(date.month).padStart(2,"0")+"-"+String(date.day).padStart(2,"0");
  return validDate(formatted)?formatted:null;
}
export function selectRecentReleases(items,window,limit=5) {
  const seen=new Set();
  return items.filter(x=>x.title?.trim()&&validDate(x.released)&&x.released>=window.from&&x.released<=window.asOf)
    .sort((a,b)=>b.released.localeCompare(a.released)||(b.rating??-1)-(a.rating??-1)||a.title.localeCompare(b.title, "en", {sensitivity:"base"}))
    .filter(x=>{const key=x.title.normalize("NFKC").trim().toLowerCase();if(seen.has(key))return false;seen.add(key);return true;})
    .slice(0,limit);
}

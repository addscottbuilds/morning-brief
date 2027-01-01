// The worker uses the same bank checks at installation and on refresh.
(() => {
  const list = (xs, n) => Array.isArray(xs) && xs.length === n && xs.every(x=>typeof x==="string" && x.trim().length);
  const words = xs => Array.isArray(xs) && xs.length > 0 && xs.every(w => /^[a-z]{5}$/.test(w));
  function valid(path, bank) {
    if (!bank || (bank.version != null && bank.version !== 1)) return false;
    if (path.endsWith("/words.json")) {
      if (!words(bank.answers) || !words(bank.allowed)) return false;
      const allowed = new Set(bank.allowed);
      return bank.answers.every(w=>allowed.has(w));
    }
    const sets = bank.puzzles;
    if (!Array.isArray(sets) || !sets.length) return false;
    if (path.endsWith("/crosswords.json")) return Number.isInteger(bank.orderStart)
      && Array.isArray(bank.order) && bank.order.length>0 && bank.order.every(i=>Number.isInteger(i) && sets[i])
      && (bank.nextOrder === undefined || (Number.isInteger(bank.nextStart) && bank.nextStart>bank.orderStart
        && Array.isArray(bank.nextOrder) && bank.nextOrder.length>0 && new Set(bank.nextOrder).size===bank.nextOrder.length
        && bank.nextOrder.every(i=>Number.isInteger(i) && sets[i])))
      && sets.every(p=>words(p?.rows) && p.rows.length===5 && list(p.across,5) && list(p.down,5));
    return path.endsWith("/connections.json") && sets.every(p=>Array.isArray(p?.groups) && p.groups.length===4 &&
      p.groups.every(g=>g?.theme && list(g.words,4)) && new Set(p.groups.flatMap(g=>g.words.map(w=>w.toUpperCase()))).size===16);
  }
  function crossword(bank,day) {
    if(day>=bank.nextStart)return bank.nextOrder[(day-bank.nextStart)%bank.nextOrder.length];
    if(day>=bank.orderStart)return bank.order[(day-bank.orderStart)%bank.order.length];
    return day<23?day%10:day<52?day%20:day%103;
  }
  async function load(path, message) {
    for (;;) {
      try {
        const response=await fetch(path,{signal:AbortSignal.timeout(6500)});
        if(!response.ok)throw Error();
        const bank=await response.json();
        if(!valid(path,bank))throw Error();
        const end=bank.nextOrder?bank.nextStart+bank.nextOrder.length:
          bank.order?bank.orderStart+bank.order.length:bank.puzzles?.length||bank.answers.length;
        if(window.MB_DAYNUM>=end){
          const note=document.createElement("small");
          note.className="dashboard-caption";
          note.textContent="From the archive · repeat puzzle";
          message.before(note);
        }
        message.replaceChildren();
        return bank;
      } catch {
        await new Promise(resolve=>{
          const b=document.createElement("button"); b.type="button";b.className="edition-link";
          b.textContent="Puzzle unavailable · Try again";
          b.onclick=()=>{b.disabled=true;b.textContent="Checking…"; resolve();};
          message.replaceChildren(b);
        });
      }
    }
  }
  globalThis.MBBanks = { valid, crossword, load };
})();

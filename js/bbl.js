// ESPN's stable competition id for men's Big Bash (not WBBL).
(() => {
  const leagueId = "8044";
  const day = 86400000;
  function isLeague(league) {
    return String(league.id) === leagueId ||
      /^(?:kfc\s+)?(?:men.s\s+)?big bash league(?:\s*\|?\d+)?$/i.test(String(league.name || "").trim());
  }

  function select(events, now = Date.now()) {
    const byId = new Map();
    for (const event of events) {
      const game = event?.competitions?.[0];
      const status = event?.status?.type?.state || game?.status?.type?.state;
      const date = event?.date || game?.date;
      if (!event?.id || !Number.isFinite(Date.parse(date)) || !["post", "pre", "in"].includes(status)) continue;
      const competitors = (game?.competitors || []).slice(0, 2).map(({ team, score, winner }) => ({
        displayName: team?.displayName || team?.name,
        abbreviation: team?.abbreviation,
        score: (typeof score === "string" || typeof score === "number") ? String(score) : "",
        winner: winner === true || winner === "true",
      }));
      if (competitors.length !== 2 || competitors.some(c => !c.displayName)) continue;
      const statusData = game?.status || event.status;
      if (status === "pre" && /cancel|abandon|postpon/i.test(statusData?.type?.description || "")) continue;
      const id = "bbl-" + event.id;
      byId.set(id, {
        id, date, status, competitors, name: event.name,
        location: game?.venue?.fullName,
        summary: status !== "pre" ? statusData?.summary || event.status?.summary || statusData?.type?.detail || "" : "",
      });
    }
    const sorted = [...byId.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
    return {
      live: sorted.filter(e => e.status === "in" && Date.parse(e.date) <= now),
      results: sorted.filter(e => e.status === "post" && Date.parse(e.date) <= now).slice(-2).reverse(),
      upcoming: sorted.filter(e => e.status === "pre" && Date.parse(e.date) >= now).slice(0, 2),
    };
  }

  async function load(window, now = Date.now()) {
    const { events, incomplete } = await window(
      "cricket/" + leagueId, new Date(now - 14 * day), new Date(now + 14 * day), 6500
    );
    return { ...select(events, now), incomplete };
  }

  globalThis.MorningBriefBbl = { isLeague, select, load };
})();

const workflow = "https://api.github.com/repos/addscottbuilds/morning-brief/actions/workflows/refresh.yml";
const digest = "https://addscottbuilds.github.io/morning-brief/data/data.json";
const markerRoot = "https://raw.githubusercontent.com/addscottbuilds/morning-brief/main/.github/";
const sydneyClock = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const recoverySlots = ["06:15", "06:40", "07:05", "07:30"];
const hourlySlots = ["08:00", "09:00", "10:00", "11:00"];

function sydneyTime(timestamp) {
  const parts = Object.fromEntries(sydneyClock.formatToParts(timestamp).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

async function readLiveEdition() {
  const response = await fetch(`${digest}?timer-check=${Date.now()}`, {
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Digest HTTP ${response.status}`);
  const { generatedAt, news, markets } = await response.json();
  const preparedAt = Date.parse(generatedAt);
  if (!Number.isFinite(preparedAt)) throw new Error("Digest preparation time is missing");
  const readable = stories => Array.isArray(stories) && stories.some(s => typeof s?.headline === "string" && s.headline.trim());
  const hasNews = Array.isArray(news?.categories) ? news.categories.some(c => readable(c?.stories)) : readable(news?.stories);
  return { generatedAt, preparedAt, valid: hasNews && Array.isArray(markets?.items) && preparedAt <= Date.now() };
}

// Public date-only markers contain no subscription credentials. If the marker
// endpoint is unavailable, err toward dispatching; GitHub's guard still dedupes.
async function readMarker(name) {
  const response = await fetch(`${markerRoot}${name}?check=${Date.now()}`, {
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return "";
  if (!response.ok) throw new Error(`Marker HTTP ${response.status}`);
  return (await response.text()).trim();
}

export default {
  async scheduled({ scheduledTime }, env) {
    const { date, time } = sydneyTime(scheduledTime);
    const recovery = recoverySlots.includes(time);
    const deadline = time === "07:00";
    const hourly = hourlySlots.includes(time);
    if (!recovery && !deadline && !hourly) return;

    const log = (event, details = {}) => console.log(JSON.stringify({
      event, date, time, checkedAt: new Date().toISOString(), ...details,
    }));
    let edition;
    try { edition = await readLiveEdition(); }
    catch (error) { log("edition-unavailable", { reason: error.message }); }
    const fresh = Boolean(edition?.valid && (hourly
      ? edition.preparedAt >= scheduledTime
      : sydneyTime(edition.preparedAt).date === date));
    log(fresh ? "edition-fresh" : "edition-stale", { generatedAt: edition?.generatedAt ?? null });

    let sent = false, terminal = false;
    try {
      const [lastPush, lastError] = await Promise.all([readMarker("last-push"), readMarker("last-push-error")]);
      sent = lastPush === date;
      terminal = lastError.split(" ")[0] === date;
    } catch (error) { log("notification-state-unavailable", { reason: error.message }); }
    log(sent ? "notification-accepted" : terminal ? "notification-needs-repair" : "notification-pending");
    if (deadline) {
      if (!fresh || !sent) log("morning-deadline-missed", { fresh, sent, terminal });
      return;
    }
    // Even if publication worked, a missed push needs recovery. The workflow
    // will verify today's public edition and check the marker again.
    const notify = !sent && !terminal;
    if (fresh && !notify) return;
    if (!env.GITHUB_ACTIONS_TOKEN) throw new Error("GITHUB_ACTIONS_TOKEN is missing");

    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${env.GITHUB_ACTIONS_TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "morning-brief-timer",
      "X-GitHub-Api-Version": "2026-03-10",
    };
    const request = (path, options) => fetch(`${workflow}${path}`, {
      headers, redirect: "manual", signal: AbortSignal.timeout(10000), ...options,
    });
    const source = `Cloudflare · ${date} ${time} Sydney`;
    const runs = await request("/runs?branch=main&per_page=10");
    if (!runs.ok) {
      log("github-auth-or-api-failure", { status: runs.status });
      throw new Error(`GitHub run list HTTP ${runs.status}`);
    }
    const expires = runs.headers.get("github-authentication-token-expiration");
    if (expires && Number.isFinite(Date.parse(expires)) && Date.parse(expires) - Date.now() < 7 * 86400000) {
      log("github-token-expiring", { expires });
    }
    const { workflow_runs: recent } = await runs.json();
    const existing = recent.find(run => run.status !== "completed" || run.display_title === source);
    if (existing) {
      log("dispatch-skipped", { runId: existing.id, status: existing.status });
      return;
    }
    const dispatch = await request("/dispatches", {
      method: "POST",
      body: JSON.stringify({ ref: "main", inputs: { notify, source } }),
    });
    if (!dispatch.ok) throw new Error(`GitHub dispatch HTTP ${dispatch.status}`);
    const run = dispatch.status === 204 ? {} : await dispatch.json();
    log("dispatch-accepted", { runId: run.workflow_run_id ?? null, notify });
  },
};

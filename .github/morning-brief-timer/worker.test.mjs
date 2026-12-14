import assert from "node:assert/strict";
import { test } from "node:test";
import timer from "./worker.mjs";

const env = { GITHUB_ACTIONS_TOKEN: "test-secret" };
const previous = "2026-11-08T23:57:45Z";
const morning = "2026-11-09T19:15:00Z";
const deadline = "2026-11-09T20:00:00Z";
const retry = "2026-11-09T20:05:00Z";
const firstHourly = "2026-11-09T21:00:00Z";

function fixture(t, { generatedAt = previous, hasNews = true, runs = [], digestStatus = 200, sent = "", error = "", markerStatus = 200, apiStatus = 200 } = {}) {
  const logs = t.mock.method(console, "log", () => {});
  const requests = t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("/data/data.json?")) {
      assert.equal(options.headers, undefined);
      assert.equal(options.cache, "no-store");
      return Response.json({
        generatedAt, markets: { items: [] },
        news: { categories: [{ stories: hasNews ? [{ headline: "News" }] : [] }] },
      }, { status: digestStatus });
    }
    if (url.startsWith("https://raw.githubusercontent.com/")) {
      assert.equal(options.headers, undefined);
      const marker = url.includes("/last-push-error?") ? error : sent;
      return new Response(marker, { status: markerStatus !== 200 ? markerStatus : marker ? 200 : 404 });
    }
    assert.equal(options.headers.Authorization, "Bearer test-secret");
    assert.equal(options.redirect, "manual");
    if (url.includes("/runs?")) return Response.json({ workflow_runs: runs }, { status: apiStatus });
    assert.ok(url.endsWith("/dispatches"));
    return Response.json({ workflow_run_id: 42 });
  });
  return {
    tick: timestamp => timer.scheduled({ scheduledTime: Date.parse(timestamp) }, env),
    dispatched: () => requests.mock.calls.filter(call => call.arguments[1].method === "POST").map(call => JSON.parse(call.arguments[1].body)),
    eventNames: () => logs.mock.calls.map(call => JSON.parse(call.arguments[0]).event),
    requests,
  };
}

test("all initial/recovery slots work in Sydney summer and winter", async t => {
  const { tick, dispatched } = fixture(t);
  for (const local of ["2026-11-09T19:15:00Z", "2026-11-09T19:40:00Z", "2026-11-09T20:05:00Z", "2026-11-09T20:30:00Z",
    "2026-07-09T20:15:00Z", "2026-07-09T20:40:00Z", "2026-07-09T21:05:00Z", "2026-07-09T21:30:00Z"]) await tick(local);
  for (const wrong of ["2026-11-09T20:15:00Z", "2026-07-09T19:40:00Z"]) await tick(wrong);
  assert.deepEqual(dispatched().map(x => x.inputs.source.split(" ")[3]), ["06:15","06:40","07:05","07:30","06:15","06:40","07:05","07:30"]);
  assert.ok(dispatched().every(x => x.inputs.notify));
});

test("deadline reports missed publication and notification but does not dispatch", async t => {
  const { tick, dispatched, eventNames } = fixture(t);
  await tick(deadline);
  assert.equal(dispatched().length, 0);
  assert.ok(eventNames().includes("morning-deadline-missed"));
  await tick(retry);
  assert.equal(dispatched()[0].inputs.notify, true);
});

test("fresh published data with missing notification still recovers", async t => {
  const { tick, dispatched } = fixture(t, { generatedAt: morning });
  await tick(retry);
  assert.equal(dispatched()[0].inputs.notify, true);
});

test("a fresh edition and accepted push needs no recovery", async t => {
  const { tick, dispatched, eventNames } = fixture(t, { generatedAt: morning, sent: "2026-11-10" });
  await tick(retry);
  assert.equal(dispatched().length, 0);
  assert.ok(eventNames().includes("notification-accepted"));
});

test("terminal notification failures stop repeated alerts but stale data still refreshes", async t => {
  const { tick, dispatched, eventNames } = fixture(t, { generatedAt: morning, error: "2026-11-10 expired" });
  await tick(retry);
  assert.equal(dispatched().length, 0);
  await tick(firstHourly);
  assert.equal(dispatched()[0].inputs.notify, false);
  assert.ok(eventNames().includes("notification-needs-repair"));
});

test("invalid edition or unavailable markers fail open to guarded recovery", async t => {
  const first = fixture(t, { generatedAt: morning, hasNews: false, sent: "2026-11-10" });
  await first.tick(retry);
  assert.equal(first.dispatched()[0].inputs.notify, false);
  first.requests.mock.restore();
  const second = fixture(t, { generatedAt: morning, markerStatus: 503 });
  await second.tick(retry);
  assert.equal(second.dispatched()[0].inputs.notify, true);
});

test("running refresh or already attempted slot prevents duplicate dispatch", async t => {
  const runs = [{ id: 1, status: "in_progress" }];
  const { tick, dispatched, eventNames } = fixture(t, { runs });
  await tick(retry);
  runs[0] = { id: 2, status: "completed", display_title: "Cloudflare · 2026-11-10 07:05 Sydney" };
  await tick(retry);
  assert.equal(dispatched().length, 0);
  assert.equal(eventNames().filter(event => event === "dispatch-skipped").length, 2);
});

test("hourly slots allow missed push recovery through 11:00 only", async t => {
  const { tick, dispatched } = fixture(t);
  for (const slot of [firstHourly, "2026-11-09T22:00:00Z", "2026-11-09T23:00:00Z", "2026-11-10T00:00:00Z"]) await tick(slot);
  await tick("2026-11-10T01:00:00Z");
  assert.deepEqual(dispatched().map(({ inputs }) => [inputs.source.split(" ")[3], inputs.notify]), [["08:00",true],["09:00",true],["10:00",true],["11:00",true]]);
});

test("hourly slots are quiet after confirmation, and skip if current slot already satisfied", async t => {
  const { tick, dispatched } = fixture(t, { generatedAt: firstHourly, sent: "2026-11-10" });
  await tick(firstHourly);
  assert.equal(dispatched().length, 0);
  await tick("2026-11-09T22:00:00Z");
  assert.equal(dispatched()[0].inputs.notify, false);
});

test("authentication errors remain visible", async t => {
  const { tick, eventNames } = fixture(t, { apiStatus: 401 });
  await assert.rejects(tick(retry), /401/);
  assert.ok(eventNames().includes("github-auth-or-api-failure"));
});

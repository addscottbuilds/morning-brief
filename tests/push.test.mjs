import assert from "node:assert/strict";
import test from "node:test";
import { sendMorningPush, payloadFor } from "../scripts/send-push.mjs";
const env = {
  VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private",
  PUSH_SUBSCRIPTION: JSON.stringify({ endpoint: "https://example.test", keys: { p256dh: "p", auth: "a" } }),
  EXPECTED_EDITION: "2026-11-09T19:30:00Z",
};
const now = () => Date.parse("2026-11-09T20:00:00Z");
const data = { generatedAt: env.EXPECTED_EDITION, markets: { items: [{ sym: "^AXJO", chgPct: 1.2 }] }, news: { categories: [{ key: "top", stories: [{ headline: "Live news" }] }] } };
function run(overrides = {}) {
  const calls = [];
  const promise = sendMorningPush({
    env, now, log() {}, verify: async (url, expected) => {
      assert.equal(expected, env.EXPECTED_EDITION);
      assert.match(url, /github.io/);
      return data;
    },
    webpush: { setVapidDetails() {}, async sendNotification(...args) { calls.push(args); } },
    ...overrides,
  });
  return { promise, calls };
}
test("send uses the verified live data and reports success only after acceptance", async () => {
  const { promise, calls } = run();
  assert.equal(await promise, "sent");
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0][1]), { title: "Morning Brief", body: "Your daily brief is ready.", edition: data.generatedAt });
  assert.equal(calls[0][2].TTL, 14400);
});
test("missing and malformed secrets do not send", async () => {
  assert.equal(await run({ env: {} }).promise, "configuration");
  assert.equal(await run({ env: { ...env, PUSH_SUBSCRIPTION: "{bad" } }).promise, "configuration");
});
test("unverified publication is retryable and sends nothing", async () => {
  const { promise, calls } = run({ verify: async () => { throw new Error("old edition"); } });
  assert.equal(await promise, "retryable");
  assert.equal(calls.length, 0);
});
test("expired, rate-limited, rejected and transient notifications are distinct", async () => {
  for (const [statusCode, result] of [[404,"expired"],[410,"expired"],[429,"retryable"],[503,"retryable"],[undefined,"retryable"],[403,"configuration"]]) {
    assert.equal(await run({ webpush: { setVapidDetails() {}, async sendNotification() { throw { statusCode }; } } }).promise, result);
  }
});
test("late notifications are skipped, even when verification crosses the cutoff", async () => {
  const late = () => Date.parse("2026-11-10T00:30:00Z");
  assert.equal(await run({ now: late }).promise, "skipped");
  let count = 0;
  const { promise, calls } = run({ now: () => count++ ? late() : now() });
  assert.equal(await promise, "skipped");
  assert.equal(calls.length, 0);
});
test("empty payload is readable", () => {
  assert.equal(JSON.parse(payloadFor({})).body, "Your daily brief is ready.");
});
test("a verified but old safety story never appears on a lock screen", () => {
  const body = JSON.parse(payloadFor({...data,news:{categories:[{key:"top",stories:[{headline:"Take shelter now"}]}]}}));
  assert.deepEqual(body,JSON.parse(payloadFor({generatedAt:data.generatedAt})));
});
test("delivery TTL ends at the local cutoff",async()=>{
  const {promise,calls}=run({now:()=>Date.parse("2026-11-10T00:29:42Z")});
  assert.equal(await promise,"sent");
  assert.equal(calls[0][2].TTL,18);
});

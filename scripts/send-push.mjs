// Deliver only a verified public edition. Never write subscription keys or
// endpoint details to logs, and never mark a failed send as successful.
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { verifyPublication } from "./verify-edition.mjs";

export function payloadFor(data) {
  // Keep changing reports, prices and personal details off the lock screen.
  return JSON.stringify({ title: "Morning Brief", body: "Your daily brief is ready.",
    edition: data?.generatedAt });
}

export async function sendMorningPush({ env, webpush, verify = verifyPublication, log = console.log, now = Date.now }) {
  const clock = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const ttl = () => {
    const instant = now();
    const [hour, minute] = clock.format(instant).split(":").map(Number);
    if (hour < 6) return 0;
    return Math.max(0, Math.min(14400, (690 - hour*60 - minute)*60 - new Date(instant).getUTCSeconds()));
  };
  if (!ttl()) {
    log("Outside morning notification window");
    return "skipped";
  }
  const key = (env.VAPID_PUBLIC_KEY || "").trim();
  const secret = (env.VAPID_PRIVATE_KEY || "").trim();
  const subscription = (env.PUSH_SUBSCRIPTION || "").trim();
  if (!key || !secret || !subscription) {
    log("::error::Push configuration missing; check the repository secrets.");
    return "configuration";
  }
  let parsed;
  try {
    parsed = JSON.parse(subscription);
    if (!parsed?.endpoint || !parsed.keys?.p256dh || !parsed.keys?.auth) throw new Error("Invalid subscription");
    webpush.setVapidDetails("mailto:support@rudimentallabs.com.au", key, secret);
  } catch {
    log("::error::Push configuration invalid; check the subscription and VAPID secrets.");
    return "configuration";
  }
  let data;
  try {
    data = await verify("https://addscottbuilds.github.io/morning-brief/", env.EXPECTED_EDITION);
  } catch {
    log("::error::Notification delayed because the public edition could not be verified.");
    return "retryable";
  }
  const TTL = ttl();
  if (!TTL) return "skipped";
  try {
    await webpush.sendNotification(parsed, payloadFor(data), { TTL });
    log("Push accepted by the push service");
    return "sent";
  } catch (error) {
    const status = Number(error?.statusCode);
    if (status === 404 || status === 410) {
      log("::error::Push subscription expired or revoked. Re-enable notifications in Morning Brief and update PUSH_SUBSCRIPTION.");
      return "expired";
    }
    if (status >= 400 && status < 500 && status !== 429 && status !== 408) {
      log("::error::Push service rejected the configuration (HTTP " + status + ").");
      return "configuration";
    }
    // No immediate retry of an ambiguous network failure: the server may
    // have accepted it. Later scheduled recovery remains eligible.
    log("::error::Temporary push failure" + (status ? " (HTTP " + status + ")" : "") + "; a later run can recover.");
    return "retryable";
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { default: webpush } = await import("web-push");
  const result = await sendMorningPush({ env: process.env, webpush });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "result=" + result + "\n");
  if (!["sent", "skipped"].includes(result)) process.exitCode = 1;
}

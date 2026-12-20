import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publishDigest } from "../scripts/publish-digest.mjs";

const digestPath = "data/data.json";
const old = "2026-12-20T20:00:00.000Z";
const middle = "2026-12-20T21:00:00.000Z";
const newest = "2026-12-20T22:00:00.000Z";
const now = () => Date.parse("2026-12-20T23:00:00.000Z");
const digest = generatedAt => JSON.stringify({ generatedAt, markets: { items: [] }, news: { stories: [{ headline: "Readable headline" }] } });
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "morning-brief-race-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = join(root, "remote.git");
  const runner = join(root, "runner");
  const other = join(root, "other");
  git(root, "init", "--bare", "--initial-branch=main", remote);
  git(root, "clone", remote, other);
  const commit = message => {
    git(other, "add", "--all");
    git(other, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", message);
    git(other, "push", "origin", "main");
  };
  mkdirSync(join(other, "data"));
  const writeDigest = stamp => writeFileSync(join(other, digestPath), digest(stamp));
  writeDigest(old);
  writeFileSync(join(other, "index.html"), "old layout");
  commit("Initial digest");
  git(root, "clone", remote, runner);
  const readWinner = () => JSON.parse(git(remote, "show", "main:" + digestPath)).generatedAt;
  const publish = (stamp, options = {}) => publishDigest(digest(stamp), { cwd: runner, now, log() {}, ...options });
  return { commit, writeDigest, readWinner, publish, other, remote, runner };
}

test("a newer digest already on main suppresses another publication", t => {
  const f = fixture(t);
  f.writeDigest(newest); f.commit("Newer edition");
  assert.deepEqual(f.publish(middle), { publish: false, preparedAt: newest });
  assert.deepEqual(f.publish(newest), { publish: false, preparedAt: newest });
  assert.equal(f.readWinner(), newest);
});

test("a race after fetch skips the loser without overwriting the newer edition", t => {
  const f = fixture(t);
  let pushes = 0;
  const result = f.publish(middle, { exec(command, args, options) {
    if (args[0] === "push" && ++pushes === 1) {
      f.writeDigest(newest); f.commit("Win the race");
    }
    return execFileSync(command, args, options);
  } });
  assert.equal(pushes, 1);
  assert.deepEqual(result, { publish: false, preparedAt: newest });
  assert.equal(f.readWinner(), newest);
});

test("a race with a code push retries on main and preserves the code", t => {
  const f = fixture(t);
  let pushes = 0;
  const result = f.publish(newest, { exec(command, args, options) {
    if (args[0] === "push" && ++pushes === 1) {
      writeFileSync(join(f.other, "index.html"), "new layout"); f.commit("Layout change");
    }
    return execFileSync(command, args, options);
  } });
  assert.equal(pushes, 2);
  assert.deepEqual(result, { publish: true, preparedAt: newest });
  assert.equal(f.readWinner(), newest);
  assert.equal(git(f.remote, "show", "main:index.html"), "new layout");
  assert.equal(git(f.runner, "status", "--porcelain"), "");
});

test("an invalid future main digest does not prevent replacing it", t => {
  const f = fixture(t);
  f.writeDigest("2027-01-01T00:00:00.000Z"); f.commit("Invalid future edition");
  assert.deepEqual(f.publish(newest), { publish: true, preparedAt: newest });
  assert.equal(f.readWinner(), newest);
});

test("non-converging writes stop at the retry limit without altering main", t => {
  const f = fixture(t);
  let pushes = 0;
  assert.throws(() => f.publish(newest, { retries: 2, exec(command, args, options) {
    if (args[0] === "push") { pushes++; throw new Error("Push unavailable"); }
    return execFileSync(command, args, options);
  } }), /after 2 attempts/);
  assert.equal(pushes, 2);
  assert.equal(f.readWinner(), old);
});

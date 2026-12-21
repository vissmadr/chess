import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { defaults } from "../src/puzzles.ts";
import { starterPuzzles } from "../src/ui/puzzles/starter-puzzles.ts";
import { serveProgress } from "../server/local.ts";
import { profileSelection } from "../server/profile-selection.ts";

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "chess-files-"));
  const env = join(dir, ".env.local");
  let choice = "";
  const selection = profileSelection(env, async () => choice);
  t.after(() => {
    selection.current()?.close();
    rmSync(dir, { recursive: true });
  });
  return { dir, env, selection, pick: file => { choice = file; } };
}

async function request(selection, route, input, id) {
  const headers = { host: "localhost", "x-chess-local": "1", "x-chess-profile": id, "content-type": "application/json" };
  const req = Object.assign(Readable.from(input ? [JSON.stringify(input)] : []), {
    url: "/api/progress" + route, method: input ? "POST" : "GET", socket: { remoteAddress: "::1" }, headers,
  });
  let result;
  const res = { setHeader() {}, writeHead(status) { return { end: body => { result = { status, body }; } }; } };
  await serveProgress(selection, req, res);
  return result;
}

test("no profile or cancelled dialog leaves Stats inactive without creating a save", async t => {
  const { selection, env } = setup(t);
  assert.equal((await request(selection, "/profile")).status, 204);
  assert.equal((await request(selection, "/profile", "select")).status, 200);
  assert.equal((await request(selection, "", { kind: "repertoire" })).status, 412);
  assert.equal((await request(selection, "/profile", { path: "anything.json" })).status, 400);
  assert.equal(existsSync(env), false);
  writeFileSync(env, "CHESS_PROFILE_PATH=\n");
  assert.equal(selection.current(), undefined);
});

test("creating and opening remember the selected file and save subsequent results directly to it", async t => {
  const { selection, env, dir, pick } = setup(t);
  const first = join(dir, "Player's file #1.json");
  const second = join(dir, "Other.json");
  writeFileSync(env, "OTHER=keep\nCHESS_PROFILE_PATH=\n");
  pick(first.slice(0, -5));
  assert.equal((await request(selection, "/profile", "select")).status, 204);
  const firstFile = JSON.parse(readFileSync(first));
  assert.equal(firstFile.name, "Player");
  writeFileSync(first, JSON.stringify({ ...firstFile, name: "Alex" }));
  pick(second);
  await selection.select();
  const other = readFileSync(second, "utf8");
  const previous = selection.current().token;
  pick(first);
  assert.equal((await request(selection, "/profile", "select")).status, 204);
  const { name, token } = JSON.parse((await request(selection, "/profile")).body);
  assert.equal(name, "Alex");
  const result = { id: crypto.randomUUID(), kind: "repertoire", side: "white" };
  assert.equal((await request(selection, "", result, previous)).status, 412);
  assert.equal((await request(selection, "", result, token)).status, 204);
  assert.equal(readFileSync(second, "utf8"), other);
  const settings = parseEnv(readFileSync(env, "utf8"));
  assert.equal(settings.OTHER, "keep");
  assert.equal(settings.CHESS_PROFILE_PATH, first);
  const reopened = profileSelection(env).current();
  t.after(() => reopened.close());
  assert.equal(reopened.load().id, firstFile.id);
  assert.equal(reopened.load().db.prepare("SELECT id FROM repertoire_lines").get().id, result.id);
});

test("typing an existing profile name without .json opens it without rewriting it", async t => {
  const { selection, dir, pick } = setup(t);
  const file = join(dir, "stats.json");
  pick(file);
  await selection.select();
  const original = readFileSync(file, "utf8");
  pick(join(dir, "stats"));
  await selection.select();
  assert.equal(selection.current().load().id, JSON.parse(original).id);
  assert.equal(readFileSync(file, "utf8"), original);
});

test("invalid files and cancellation leave the selected profile intact", async t => {
  const { selection, env, dir, pick } = setup(t);
  const file = join(dir, "stats.json");
  pick(file);
  await selection.select();
  const active = selection.current();
  const original = readFileSync(file, "utf8");
  const settings = readFileSync(env, "utf8");
  pick("");
  assert.equal(await selection.select(), false);
  assert.equal(selection.current(), active);
  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{}");
  pick(bad);
  t.mock.method(console, "error", () => {});
  await assert.rejects(selection.select(), /valid/);
  assert.equal(selection.current(), active);
  assert.equal(readFileSync(bad, "utf8"), "{}");
  assert.equal(readFileSync(env, "utf8"), settings);
  assert.equal(readFileSync(file, "utf8"), original);
  rmSync(file);
  assert.throws(() => selection.current().load(), /ENOENT/);
  assert.equal(existsSync(file), false);
});

test("an invalid solution cannot overwrite a playable bookmark or prevent reopening the profile", async t => {
  const { dir, pick, selection, env } = setup(t);
  const path = join(dir, "stats.json");
  pick(path);
  await selection.select();
  const { token } = selection.current();
  const attempt = { id: crypto.randomUUID(), elapsedMs: 1200, hinted: false, mistaken: false };
  const bookmark = { filters: defaults, puzzles: starterPuzzles, cursor: null, attempt };
  assert.equal((await request(selection, "/bookmark", bookmark, token)).status, 204);
  const invalid = { ...bookmark, puzzles: [{ ...starterPuzzles[0], moves: "a1a1" }] };
  assert.equal((await request(selection, "/bookmark", invalid, token)).status, 400);
  const reopened = profileSelection(env).current();
  t.after(() => reopened.close());
  assert.deepEqual(reopened.load().bookmark, bookmark);
});

test("a failed profile replacement discards in-memory edits and cleans up the temporary file", async t => {
  const { dir, pick, selection } = setup(t);
  const path = join(dir, "stats.json");
  const backup = join(dir, "backup.json");
  pick(path);
  await selection.select();
  const store = selection.current();
  const user = store.load();
  user.name = "unsaved";
  renameSync(path, backup);
  mkdirSync(path);
  const before = readdirSync(dir);
  assert.throws(() => store.save(user));
  assert.deepEqual(readdirSync(dir), before);
  rmSync(path, { recursive: true });
  renameSync(backup, path);
  assert.equal(store.load().name, "Player");
});

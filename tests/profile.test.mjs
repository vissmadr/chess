import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseEnv } from "node:util";
import { defaults } from "../src/puzzles.ts";
import { starterPuzzles } from "../src/ui/puzzles/starter-puzzles.ts";
import { fetchStats } from "../src/ui/local-progress.ts";
import { serveProgress } from "../server/local.ts";
import { replaceFile } from "../server/replace-file.ts";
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

test("Stats loads all three periods and rejects unknown periods", async t => {
  const { selection, dir, pick } = setup(t);
  pick(join(dir, "stats.json"));
  await selection.select();
  const token = selection.current().token;
  t.mock.method(globalThis, "fetch", async url => {
    const { status, body } = await request(selection, url.slice("/api/progress".length), null, token);
    return new Response(body, { status });
  });
  for (const period of ["Today", "7 days", "All time"]) {
    const result = await fetchStats(period, new AbortController().signal);
    assert.equal(result.period, period);
    assert.equal(result.data.chart.length, period === "All time" ? 1 : period === "Today" ? 24 : 7);
  }
  assert.equal((await request(selection, "?period=unknown", null, token)).status, 400);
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

test("opening a v1 profile ignores the free practice queue and upgrades only on save", async t => {
  const { dir, pick, selection } = setup(t);
  const path = join(dir, "stats.json");
  const attempt = { id: crypto.randomUUID(), elapsedMs: 1200, hinted: false, mistaken: false };
  const bookmark = { filters: defaults, puzzles: starterPuzzles, cursor: null, attempt };
  const createdAt = new Date().toISOString();
  const original = JSON.stringify({
    version: 1, name: "Player", id: crypto.randomUUID(), createdAt, updatedAt: createdAt, bookmark,
    programs: [], program_puzzles: [], puzzle_attempts: [], reviews: [], coordinates: [], drill_attempts: [],
    repertoire_lines: [{ id: crypto.randomUUID(), at: 100, side: "black" }],
  });
  writeFileSync(path, original);
  pick(path);
  await selection.select();
  const profile = JSON.parse((await request(selection, "/profile")).body);
  assert.deepEqual(Object.keys(profile).sort(), ["name", "token"]);
  assert.equal(readFileSync(path, "utf8"), original);
  const result = { id: crypto.randomUUID(), kind: "repertoire", side: "white" };
  assert.equal((await request(selection, "", result, profile.token)).status, 204);
  const saved = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(saved.version, 2);
  assert.equal("bookmark" in saved, false);
  assert.equal(saved.repertoire_lines.rows.length, 2);
  assert.equal(saved.puzzle_attempts.rows.length, 0);
});

test("a failed rename cleans up the temporary file", t => {
  const { dir } = setup(t);
  const target = join(dir, "folder");
  mkdirSync(target);
  assert.throws(() => replaceFile(target, "new contents"));
  assert.deepEqual(readdirSync(dir), ["folder"]);
});

test("a concurrent edit survives a failed save and the same player can retry", async t => {
  const { dir, pick, selection } = setup(t);
  const path = join(dir, "stats.json");
  pick(path);
  await selection.select();
  const store = selection.current();
  const token = store.token;
  const user = store.load();
  user.name = "unsaved";
  const updated = { ...JSON.parse(readFileSync(path)), name: "Another name" };
  writeFileSync(path, JSON.stringify(updated));
  assert.throws(() => store.save(user), /changed during save/);
  assert.deepEqual(JSON.parse(readFileSync(path)), updated);
  const result = { id: crypto.randomUUID(), kind: "repertoire", side: "white" };
  assert.equal((await request(selection, "", result, token)).status, 204);
  assert.equal(store.load().name, updated.name);
});

test("replacing the file with a different player invalidates open tabs before a write", async t => {
  const { dir, pick, selection } = setup(t);
  const path = join(dir, "stats.json");
  pick(path);
  await selection.select();
  const { token } = JSON.parse((await request(selection, "/profile")).body);
  const other = { ...JSON.parse(readFileSync(path)), id: crypto.randomUUID(), name: "Other" };
  const replacement = join(dir, "other.json");
  writeFileSync(replacement, JSON.stringify(other));
  renameSync(replacement, path);

  const result = { id: crypto.randomUUID(), kind: "repertoire", side: "white" };
  assert.equal((await request(selection, "", result, token)).status, 412);
  assert.deepEqual(JSON.parse(readFileSync(path)), other);
  const reopened = JSON.parse((await request(selection, "/profile")).body);
  assert.equal(reopened.name, "Other");
  assert.notEqual(reopened.token, token);
  assert.equal((await request(selection, "", result, reopened.token)).status, 204);
});

test("position presets round trip through the selected profile alongside training records", async t => {
  const { selection, env, dir, pick } = setup(t);
  const file = join(dir, "positions.json");
  pick(file);
  await selection.select();
  const token = selection.current().token;
  const preset = { name: "Pawns", icon: "P", fen: "8/6k1/7p/5K2/8/6P1/5P2/8 b - - 2 47" };
  const save = (index, preset, previous = null) => request(selection, "/presets", { index, previous, preset }, token);
  const original = readFileSync(file, "utf8");
  assert.equal((await request(selection, "/presets", null, token)).status, 405);
  assert.equal((await request(selection, "/presets", { index: 0, previous: null, preset }, "stale")).status, 412);
  assert.equal((await save(0, { ...preset, fen: "8/8" })).status, 400);
  assert.equal((await save(0, { ...preset, name: " " })).status, 400);
  assert.equal((await save(6, preset)).status, 400);
  assert.equal(readFileSync(file, "utf8"), original);

  assert.deepEqual(JSON.parse((await save(0, preset)).body), [preset]);
  const result = { id: crypto.randomUUID(), kind: "repertoire", side: "white" };
  assert.equal((await request(selection, "", result, token)).status, 204);
  const changed = { name: "Opposition", icon: "k", fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1" };
  await save(1, preset);
  await save(1, changed, preset);
  assert.deepEqual(JSON.parse(readFileSync(file)).presets, [preset, changed]);
  const reopened = profileSelection(env);
  t.after(reopened.current().close);
  const profile = JSON.parse((await request(reopened, "/profile")).body);
  assert.deepEqual(profile.presets, [preset, changed]);
  assert.equal(reopened.current().load().db.prepare("SELECT id FROM repertoire_lines").get().id, result.id);
  await save(0, null, preset);
  assert.equal((await save(0, null, preset)).status, 412);
  await save(0, null, changed);
  assert.equal("presets" in JSON.parse(readFileSync(file)), false);
});

test("the last tab belongs to the selected profile and survives training saves", async t => {
  const { dir, env, selection, pick } = setup(t);
  const file = join(dir, "Player.json");
  pick(file);
  await selection.select();
  const profile = JSON.parse((await request(selection, "/profile")).body);
  assert.equal(profile.lastTab, undefined);
  assert.equal((await request(selection, "", "Programs", "stale")).status, 412);
  assert.equal((await request(selection, "", "Play", profile.token)).status, 400);
  assert.equal((await request(selection, "", "Programs", profile.token)).status, 204);
  const result = { id: crypto.randomUUID(), kind: "repertoire", side: "white" };
  assert.equal((await request(selection, "", result, profile.token)).status, 204);

  const reopened = profileSelection(env);
  t.after(() => reopened.current()?.close());
  const saved = JSON.parse((await request(reopened, "/profile")).body);
  assert.equal(saved.lastTab, "Programs");
  assert.equal((await request(reopened, "", "Settings", saved.token)).status, 204);
  assert.equal(JSON.parse(readFileSync(file)).lastTab, "Settings");
  pick(join(dir, "Other.json"));
  await selection.select();
  assert.equal(JSON.parse((await request(selection, "/profile")).body).lastTab, undefined);
});

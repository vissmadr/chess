import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { isBookmark } from "../src/practice-bookmark.ts";
import type { Bookmark } from "../src/practice-bookmark.ts";
import { isProgramSetup, passes } from "../src/program.ts";
import { isCount, isResultId } from "../src/progress.ts";
import { isPuzzleId } from "../src/puzzles.ts";
import { puzzleLine } from "../src/puzzle-line.ts";
import { isResult, openProgress } from "./progress.ts";
import { replaceFile } from "./replace-file.ts";
import { readPuzzle } from "./puzzles.ts";

const tables = ["programs", "program_puzzles", "puzzle_attempts", "reviews", "drill_attempts", "coordinates", "repertoire_lines"];

type Profile = {
  id: string;
  name: string;
  createdAt: string;
  bookmark: Bookmark | null;
  db: DatabaseSync;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isTimestamp(value: unknown) {
  return isCount(value) && value < 253402300800;
}

function validRow(table: string, row: Record<string, unknown>) {
  if (table === "reviews") return isPuzzleId(row.puzzle);
  if (table === "programs") {
    const setup = { ...row, popular: !!row.popular };
    return isProgramSetup(setup) && isTimestamp(row.started) && (row.ended === null || isTimestamp(row.ended))
      && isCount(row.done) && row.done <= setup.size * passes && (row.done < setup.size * passes || row.ended !== null);
  }
  if (table === "program_puzzles") {
    puzzleLine(readPuzzle({ ...row, id: row.puzzle }));
    return typeof row.topic === "string" && !!row.topic.trim();
  }
  if (!isTimestamp(row.at)) return false;
  const result = { id: row.id, side: row.side };
  if (table === "repertoire_lines") return isResult({ ...result, kind: "repertoire" });
  if (table === "coordinates") return isResult({ ...row, kind: "coordinates", elapsedMs: row.elapsed_ms });
  if (table === "drill_attempts") return isResult({ ...result, kind: "drill", name: row.name, position: row.position });
  return (row.finished_at === null || isTimestamp(row.finished_at)) && isResult({
    ...result, kind: "puzzle", puzzleId: row.puzzle, rating: row.rating, elapsedMs: row.elapsed_ms,
    hinted: !!row.hinted, mistaken: !!row.mistaken, solved: row.finished_at !== null,
    ...(row.program !== null && { program: { id: row.program, step: row.step } }),
  });
}

// Older programs stored the opening share and an endgame preset. Their puzzles keep the original topics.
function restoreProgram(row: Record<string, unknown>) {
  if ("repertoire" in row) return row;
  const { opening, ending, ...rest } = row;
  if (ending !== "Rooks & pawns" && ending !== "Rooks" && ending !== "Pawns" && ending !== "All endgames") {
    throw new Error("Invalid program ending.");
  }
  return { ...rest, repertoire: opening };
}

// Only the app's schema supplies SQL identifiers. table_info omits generated columns.
function restoreTable(db: DatabaseSync, table: string, rows: unknown) {
  if (!Array.isArray(rows)) throw new Error("Missing " + table);
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  const insert = db.prepare(`INSERT INTO ${table} VALUES (${columns.map(() => "?")})`);
  for (const item of rows) {
    if (!isObject(item)) throw new Error("Invalid " + table);
    const row = table === "programs" ? restoreProgram(item) : item;
    if (Object.keys(row).length !== columns.length) throw new Error("Invalid " + table);
    const values = columns.map(column => {
      const field = row[String(column.name)];
      if (field === null && !column.notnull && !column.pk) return null;
      if (column.type === "INTEGER" && isCount(field)) return field;
      if (column.type === "TEXT" && typeof field === "string" && !field.includes("\0")) return field;
      throw new Error(`Invalid ${table}.${column.name}`);
    });
    if (!validRow(table, row)) throw new Error("Invalid " + table);
    insert.run(...values);
  }
}

export function isPlayableBookmark(value: unknown): value is Bookmark {
  if (!isBookmark(value) || !value.puzzles[0]) return false;
  try {
    puzzleLine(value.puzzles[0]);
    return true;
  } catch {
    return false;
  }
}

export function parseProfile(value: unknown): Profile {
  if (!isObject(value) || value.version !== 1) throw new Error("Unsupported profile version.");
  const { id, name, createdAt, updatedAt, bookmark } = value;
  if (!isResultId(id) || typeof name !== "string" || !name.trim()
    || typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))
    || typeof updatedAt !== "string" || !Number.isFinite(Date.parse(updatedAt))
    || (bookmark !== null && !isPlayableBookmark(bookmark))) throw new Error("Invalid profile details.");
  const db = openProgress();
  try {
    for (const table of tables) restoreTable(db, table, value[table]);
    const incomplete = db.prepare(`
      SELECT 1 FROM programs p WHERE
        size != (SELECT count(*) FROM program_puzzles WHERE program = p.id)
        OR EXISTS (SELECT 1 FROM program_puzzles WHERE program = p.id AND (slot >= p.size OR rating NOT BETWEEN p.min AND p.max))
        OR (ended IS NULL AND id != (SELECT max(id) FROM programs))
        OR done != (SELECT count(*) FROM puzzle_attempts WHERE program = p.id AND finished_at IS NOT NULL)
      UNION ALL
      SELECT 1 FROM puzzle_attempts a JOIN programs p ON p.id = a.program
      LEFT JOIN program_puzzles q ON q.program = p.id AND q.slot = a.step % p.size
      WHERE q.puzzle IS NOT a.puzzle OR q.rating != a.rating OR a.step > p.done
        OR (a.step = p.done) != (a.finished_at IS NULL)
    `).get();
    if (incomplete) throw new Error("Invalid program progress.");
    return { id, name, createdAt, bookmark, db };
  } catch (error) {
    db.close();
    throw error;
  }
}

function serialize(profile: Profile) {
  const { id, name, createdAt, bookmark, db } = profile;
  const data: Record<string, unknown> = { version: 1, name, id, createdAt, updatedAt: new Date().toISOString(), bookmark };
  for (const table of tables) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name);
    data[table] = db.prepare(`SELECT ${columns.join(",")} FROM ${table}`).all();
  }
  return JSON.stringify(data, null, 2) + "\n";
}

export function profileStore(path: string) {
  let current: Profile | undefined;
  let modified: bigint | undefined;

  function save(profile: Profile) {
    try {
      replaceFile(path, serialize(profile));
      modified = statSync(path, { bigint: true }).mtimeNs;
      if (current !== profile) current?.db.close();
      current = profile;
    } catch (error) {
      // A failed disk write must also discard any changes to the in-memory tables.
      profile.db.close();
      if (current === profile) current = undefined;
      throw error;
    }
  }

  function create() {
    const profile = { id: crypto.randomUUID(), name: "Player", createdAt: new Date().toISOString(), bookmark: null, db: openProgress() };
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, serialize(profile), { flag: "wx", mode: 0o600, flush: true });
      modified = statSync(path, { bigint: true }).mtimeNs;
      current = profile;
      return profile;
    } catch (error) {
      profile.db.close();
      throw error;
    }
  }

  function load() {
    const file = statSync(path, { bigint: true });
    if (current && modified === file.mtimeNs) return current;
    const profile = parseProfile(JSON.parse(readFileSync(path, "utf8")));
    current?.db.close();
    current = profile;
    modified = file.mtimeNs;
    return profile;
  }

  return { path, token: crypto.randomUUID(), create, load, save, close: () => current?.db.close() };
}

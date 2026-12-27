import { type BigIntStats, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { isTool, type Tool } from "../src/tools.ts";
import { isProgramSetup, passes } from "../src/program.ts";
import { isCount, isResultId } from "../src/progress.ts";
import { isPuzzleId } from "../src/puzzles.ts";
import { puzzleLine } from "../src/puzzle-line.ts";
import { isResult, openProgress } from "./progress.ts";
import { replaceFile } from "./replace-file.ts";
import { readPuzzle, withPuzzleLookup, type PuzzleLookup } from "./puzzles.ts";

const tables = [
  "programs", "program_puzzles", "program_lines", "puzzle_attempts",
  "reviews", "drill_attempts", "coordinates", "repertoire_lines",
] as const;
type Table = typeof tables[number];

type Profile = {
  id: string;
  name: string;
  createdAt: string;
  legacyPresets?: readonly unknown[];
  lastTab?: Tool;
  db: DatabaseSync;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isTimestamp(value: unknown) {
  return isCount(value) && value < 253402300800;
}

function isValidRow(table: Table, row: Record<string, unknown>) {
  if (table === "reviews") return isPuzzleId(row.puzzle);
  if (table === "programs") {
    const { started, ended, done } = row;
    return isProgramSetup(row) && isTimestamp(started) && (ended === null || isTimestamp(ended))
      && isCount(done) && done <= row.size * passes && (done < row.size * passes || ended !== null);
  }
  if (table === "program_puzzles") {
    return isPuzzleId(row.puzzle) && typeof row.topic === "string" && !!row.topic.trim();
  }
  if (table === "program_lines") return true;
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

// Older programs assigned every non-repertoire slot to Endgames.
function upgradePrograms(data: unknown, legacy: boolean) {
  if (legacy && Array.isArray(data)) {
    return data.map(row => isObject(row) ? { unrestricted: 0, ...row } : row);
  }
  if (!isObject(data) || !Array.isArray(data.columns) || !Array.isArray(data.rows)
    || data.columns.includes("unrestricted")) return data;
  return {
    columns: [...data.columns, "unrestricted"],
    rows: data.rows.map(row => Array.isArray(row) ? [...row, 0] : row),
  };
}

// Only the app's schema supplies SQL identifiers. table_info omits generated columns.
function restoreTable(db: DatabaseSync, table: Table, data: unknown, legacy: boolean) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  const names = columns.map(column => String(column.name));
  let rows = data;
  if (!legacy) {
    if (!isObject(data) || !Array.isArray(data.columns) || data.columns.length !== names.length
      || !data.columns.every((name, i) => name === names[i])) throw new Error("Invalid columns for " + table);
    rows = data.rows;
  }
  if (!Array.isArray(rows)) throw new Error("Missing " + table);
  const insert = db.prepare(`INSERT INTO ${table} VALUES (${columns.map(() => "?")})`);
  for (const [index, entry] of rows.entries()) {
    const label = `${table} row ${index + 1}`;
    const row: Record<string, unknown> = {};
    if (legacy) {
      if (!isObject(entry) || Object.keys(entry).length !== columns.length) throw new Error("Invalid " + label);
    } else if (!Array.isArray(entry) || entry.length !== columns.length) throw new Error("Invalid " + label);
    const values = columns.map((column, i) => {
      const name = String(column.name);
      const field: unknown = Array.isArray(entry) ? entry[i] : entry[name];
      row[name] = field;
      if (field === null && !column.notnull && !column.pk) return null;
      if (column.type === "INTEGER" && isCount(field)) return field;
      if (column.type === "TEXT" && typeof field === "string" && !field.includes("\0")) return field;
      throw new Error(`Invalid ${label}.${name}`);
    });
    if (!isValidRow(table, row)) throw new Error("Invalid " + label);
    insert.run(...values);
  }
}

function importProgramPuzzles(db: DatabaseSync, rows: unknown, lookup: PuzzleLookup) {
  if (!Array.isArray(rows)) throw new Error("Missing program_puzzles");
  const active = db.prepare("SELECT id FROM programs WHERE ended IS NULL").get()?.id;
  const lines = [];
  const slots = [];
  for (const row of rows) {
    if (!isObject(row)) throw new Error("Invalid program_puzzles");
    const { fen, moves, ...slot } = row;
    const puzzle = readPuzzle({ ...row, id: row.puzzle });
    puzzleLine(puzzle);
    slots.push(slot);
    if (slot.program !== active) continue;
    const match = lookup(puzzle.id);
    if (match?.fen !== fen || match?.moves !== moves) lines.push({ program: slot.program, slot: slot.slot, fen, moves });
  }
  restoreTable(db, "program_puzzles", slots, true);
  restoreTable(db, "program_lines", lines, true);
}

function validateProgramLines(db: DatabaseSync) {
  for (const row of db.prepare(`
    SELECT puzzle AS id, rating, fen, moves, ended
    FROM program_lines JOIN program_puzzles USING (program, slot)
    JOIN programs ON programs.id = program_lines.program
  `).iterate()) {
    if (row.ended !== null) throw new Error("Unexpected saved line for an ended program.");
    puzzleLine(readPuzzle(row));
  }
}

function validatePrograms(db: DatabaseSync) {
  const incomplete = db.prepare(`
    SELECT 1 FROM programs p WHERE
      size != (SELECT count(*) FROM program_puzzles WHERE program = p.id)
      OR EXISTS (SELECT 1 FROM program_puzzles WHERE program = p.id AND (slot >= p.size OR rating NOT BETWEEN p.min AND p.max))
      OR (ended IS NULL AND id != (SELECT max(id) FROM programs))
      OR done != (SELECT count(*) FROM puzzle_attempts WHERE program = p.id AND finished_at IS NOT NULL)
    UNION ALL
    SELECT 1 FROM puzzle_attempts a JOIN programs p ON p.id = a.program
    LEFT JOIN program_puzzles q ON q.program = p.id AND q.slot = a.step % p.size
    WHERE q.puzzle IS NOT a.puzzle OR q.rating != a.rating OR a.step > p.done OR a.step >= p.size * ${passes}
      OR (a.step = p.done) != (a.finished_at IS NULL)
  `).get();
  if (incomplete) throw new Error("Invalid program progress.");
}

export function parseProfile(value: unknown, catalogPath?: string): Profile {
  if (!isObject(value) || (value.version !== 1 && value.version !== 2)) throw new Error("Unsupported profile version.");
  const legacy = value.version === 1;
  const { id, name, createdAt, updatedAt } = value;
  if (!isResultId(id) || typeof name !== "string" || !name.trim()
    || typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt))
    || typeof updatedAt !== "string" || !Number.isFinite(Date.parse(updatedAt))) throw new Error("Invalid profile details.");
  const db = openProgress();
  try {
    for (const table of tables) {
      if (table === "program_lines" && (legacy || !(table in value))) continue;
      if (table === "programs") {
        restoreTable(db, table, upgradePrograms(value[table], legacy), legacy);
      } else if (legacy && table === "program_puzzles") {
        withPuzzleLookup(find => importProgramPuzzles(db, value[table], find), catalogPath);
      } else restoreTable(db, table, value[table], legacy);
    }
    if (!legacy && "program_lines" in value) validateProgramLines(db);
    validatePrograms(db);
    const profile: Profile = { id, name, createdAt, db };
    if (Array.isArray(value.presets)) profile.legacyPresets = value.presets;
    if (isTool(value.lastTab)) profile.lastTab = value.lastTab;
    return profile;
  } catch (error) {
    db.close();
    throw error;
  }
}

function serialize(profile: Profile) {
  const { id, name, createdAt, db } = profile;
  const details = { version: 2, name, id, createdAt, updatedAt: new Date().toISOString() };
  const fields = Object.entries(details).map(([key, value]) => `  "${key}": ${JSON.stringify(value)}`);
  if (profile.lastTab) fields.push('  "lastTab": ' + JSON.stringify(profile.lastTab));
  if (profile.legacyPresets) fields.push('  "presets": ' + JSON.stringify(profile.legacyPresets));
  for (const table of tables) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name);
    const select = db.prepare(`SELECT ${columns.join(",")} FROM ${table}`);
    select.setReturnArrays(true);
    const rows = select.all().map(row => JSON.stringify(row));
    if (table === "program_lines" && !rows.length) continue;
    const body = rows.length ? "\n    " + rows.join(",\n    ") + "\n  " : "";
    fields.push(`  "${table}": {"columns":${JSON.stringify(columns)},"rows":[${body}]}`);
  }
  return "{\n" + fields.join(",\n") + "\n}\n";
}

export function profileStore(path: string) {
  let current: Profile | undefined;
  let file: { stats: BigIntStats; id: string } | undefined;
  let token = crypto.randomUUID();

  function unchanged(stats: BigIntStats) {
    const saved = file?.stats;
    return saved?.ino === stats.ino && saved.mtimeNs === stats.mtimeNs && saved.size === stats.size;
  }

  function cache(profile: Profile, stats: BigIntStats) {
    if (file && file.id !== profile.id) token = crypto.randomUUID();
    if (current !== profile) current?.db.close();
    current = profile;
    file = { stats, id: profile.id };
  }

  function save(profile: Profile) {
    try {
      const text = serialize(profile);
      if (file && !unchanged(statSync(path, { bigint: true }))) throw new Error("Stats file changed during save.");
      replaceFile(path, text);
      cache(profile, statSync(path, { bigint: true }));
    } catch (error) {
      // A failed disk write must also discard any changes to the in-memory tables.
      profile.db.close();
      if (current === profile) current = undefined;
      throw error;
    }
  }

  function create() {
    const profile: Profile = { id: crypto.randomUUID(), name: "Player", createdAt: new Date().toISOString(), db: openProgress() };
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, serialize(profile), { flag: "wx", mode: 0o600, flush: true });
      cache(profile, statSync(path, { bigint: true }));
      return profile;
    } catch (error) {
      profile.db.close();
      throw error;
    }
  }

  function load() {
    const stats = statSync(path, { bigint: true });
    if (current && unchanged(stats)) return current;
    const profile = parseProfile(JSON.parse(readFileSync(path, "utf8")));
    cache(profile, stats);
    return profile;
  }

  return { path, get token() { return token; }, create, load, save, close: () => current?.db.close() };
}

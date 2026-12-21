import { mkdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { isBookmark } from "../src/practice-bookmark.ts";
import { isProgramSetup } from "../src/program.ts";
import { periods } from "../src/progress.ts";
import { parseProfile, profileStore } from "./profile.ts";
import { isResult, readStats, saveResult } from "./progress.ts";
import { endProgram, ProgramError, readProgram, startProgram } from "./program.ts";
import { readQuery, searchMixedPuzzles } from "./puzzles.ts";

const profiles = profileStore("data/progress.json");

function local(request: IncomingMessage) {
  const { host, origin } = request.headers;
  const address = request.socket.remoteAddress;
  return (address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1")
    && !!host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    && (!origin || origin === "http://" + host || origin === "https://" + host)
    && request.headers["x-chess-local"] === "1";
}

async function body(request: IncomingMessage, limit: number): Promise<unknown> {
  if (request.headers["content-type"] !== "application/json") return;
  let json = "";
  request.setEncoding("utf8");
  for await (const chunk of request) {
    json += chunk;
    if (json.length > limit) return;
  }
  try {
    return JSON.parse(json);
  } catch {
    return;
  }
}

function updateProgram(db: DatabaseSync, action: unknown) {
  if (isProgramSetup(action)) {
    const catalog = new DatabaseSync("data/puzzles.sqlite", { readOnly: true });
    try {
      startProgram(db, catalog, action);
    } finally {
      catalog.close();
    }
    return true;
  }
  if (!action || typeof action !== "object" || !("end" in action)
    || typeof action.end !== "number" || !Number.isSafeInteger(action.end) || action.end <= 0) return false;
  endProgram(db, action.end);
  return true;
}

function calendarDate(day: string | null) {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(day + "T00:00:00");
  return date.getDate() === Number(day.slice(-2)) ? date : null;
}

export async function serveProgress(request: IncomingMessage, response: ServerResponse, next: () => void) {
  const [path, search] = (request.url ?? "").split("?");
  const program = path === "/api/progress/program";
  const profile = path === "/api/progress/profile";
  const bookmark = path === "/api/progress/bookmark";
  const puzzles = path === "/api/progress/puzzles";
  if (path !== "/api/progress" && !puzzles && !program && !profile && !bookmark) return next();
  response.setHeader("Cache-Control", "no-store");
  if (!local(request)) return response.writeHead(403).end();
  const post = request.method === "POST";
  if (request.method !== "GET" && !post) return response.writeHead(405).end();
  if ((post && puzzles) || (!post && bookmark)) return response.writeHead(405).end();

  const params = new URLSearchParams(search);
  try {
    mkdirSync("data", { recursive: true });
    const limit = profile ? 128 * 1024 * 1024 : bookmark ? 1024 * 1024 : 2048;
    const input = post ? await body(request, limit) : null;
    if (profile && post) {
      let imported;
      try {
        imported = parseProfile(input);
      } catch {
        return response.writeHead(400).end();
      }
      // Invalidate pending writes from tabs still playing the previous profile.
      imported.id = crypto.randomUUID();
      profiles.save(imported);
      return response.writeHead(204).end();
    }

    const user = profiles.load();
    if (!profile && request.headers["x-chess-profile"] !== user.id) return response.writeHead(412).end();
    const db = user.db;
    let data;
    if (profile) {
      data = { id: user.id, name: user.name, bookmark: user.bookmark };
    } else if (bookmark) {
      if (!isBookmark(input)) return response.writeHead(400).end();
      const solved = db.prepare("SELECT 1 FROM puzzle_attempts WHERE id = ? AND finished_at IS NOT NULL");
      if (solved.get(input.attempt.id)) return response.writeHead(204).end();
      user.bookmark = input;
      profiles.save(user);
      return response.writeHead(204).end();
    } else if (program) {
      if (post) {
        if (!updateProgram(db, input)) return response.writeHead(400).end();
        profiles.save(user);
      }
      data = readProgram(db);
    } else if (puzzles) {
      const query = readQuery(params);
      if (!query) return response.writeHead(400).end();
      db.exec("ATTACH DATABASE 'file:data/puzzles.sqlite?mode=ro' AS catalog");
      try {
        data = searchMixedPuzzles(db, query);
      } finally {
        db.exec("DETACH DATABASE catalog");
      }
    } else if (post) {
      if (!isResult(input)) return response.writeHead(400).end();
      saveResult(db, input);
      if (input.kind === "puzzle" && input.solved && user.bookmark?.attempt.id === input.id) user.bookmark = null;
      profiles.save(user);
      return response.writeHead(204).end();
    } else {
      const period = periods.find(item => item === params.get("period"));
      if (!period) return response.writeHead(400).end();
      const date = period === "Calendar" ? calendarDate(params.get("day")) : new Date();
      if (!date) return response.writeHead(400).end();
      data = readStats(db, period, date);
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  } catch (error) {
    if (error instanceof ProgramError) return response.writeHead(409).end(error.message);
    console.error("Local progress unavailable.", error);
    response.writeHead(503).end();
  }
}

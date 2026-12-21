import { mkdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { isProgramSetup } from "../src/program.ts";
import { periods } from "../src/progress.ts";
import { isResult, openProgress, readStats, saveResult } from "./progress.ts";
import { endProgram, ProgramError, readProgram, startProgram } from "./program.ts";
import { readQuery, searchMixedPuzzles } from "./puzzles.ts";

const saveFile = "data/progress.sqlite";

function local(request: IncomingMessage) {
  const { host, origin } = request.headers;
  const address = request.socket.remoteAddress;
  return (address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1")
    && !!host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    && (!origin || origin === "http://" + host || origin === "https://" + host)
    && request.headers["x-chess-local"] === "1";
}

async function body(request: IncomingMessage): Promise<unknown> {
  if (request.headers["content-type"] !== "application/json") return;
  let json = "";
  request.setEncoding("utf8");
  for await (const chunk of request) {
    json += chunk;
    if (json.length > 2048) return;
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
  if (path !== "/api/progress" && path !== "/api/progress/puzzles" && !program) return next();
  response.setHeader("Cache-Control", "no-store");
  if (!local(request)) return response.writeHead(403).end();

  const params = new URLSearchParams(search);
  let db: DatabaseSync | undefined;
  try {
    mkdirSync("data", { recursive: true });
    if (request.method === "POST" && path === "/api/progress") {
      const result = await body(request);
      if (!isResult(result)) return response.writeHead(400).end();
      db = openProgress(saveFile);
      saveResult(db, result);
      return response.writeHead(204).end();
    }
    const post = program && request.method === "POST";
    if (request.method !== "GET" && !post) return response.writeHead(405).end();

    let data;
    if (program) {
      const action = post ? await body(request) : null;
      db = openProgress(saveFile);
      if (post && !updateProgram(db, action)) return response.writeHead(400).end();
      data = readProgram(db);
    } else if (path === "/api/progress/puzzles") {
      const query = readQuery(params);
      if (!query) return response.writeHead(400).end();
      openProgress(saveFile).close();
      db = new DatabaseSync("data/puzzles.sqlite", { readOnly: true });
      db.prepare("ATTACH DATABASE ? AS saved").run(saveFile);
      data = searchMixedPuzzles(db, query);
    } else {
      const period = periods.find(item => item === params.get("period"));
      if (!period) return response.writeHead(400).end();
      const date = period === "Calendar" ? calendarDate(params.get("day")) : new Date();
      if (!date) return response.writeHead(400).end();
      db = openProgress(saveFile);
      data = readStats(db, period, date);
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  } catch (error) {
    if (error instanceof ProgramError) return response.writeHead(409).end(error.message);
    console.error("Local progress unavailable.", error);
    response.writeHead(503).end();
  } finally {
    db?.close();
  }
}

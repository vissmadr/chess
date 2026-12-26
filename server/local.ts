import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readPreset, updatePreset } from "../src/editor-presets.ts";
import { isTool } from "../src/tools.ts";
import { isProgramSetup } from "../src/program.ts";
import { periods } from "../src/progress.ts";
import { SelectionError, type profileSelection } from "./profile-selection.ts";
import { isResult, saveResult } from "./progress.ts";
import { readStats } from "./stats.ts";
import { endProgram, ProgramError, readProgram, startProgram } from "./program.ts";
import { readQuery, searchMixedPuzzles, withPuzzleLookup } from "./puzzles.ts";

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

export async function serveProgress(
  selection: ReturnType<typeof profileSelection>,
  request: IncomingMessage,
  response: ServerResponse,
  next: () => void,
) {
  const [path, search] = (request.url ?? "").split("?");
  const program = path === "/api/progress/program";
  const profile = path === "/api/progress/profile";
  const presets = path === "/api/progress/presets";
  const puzzles = path === "/api/progress/puzzles";
  if (path !== "/api/progress" && !presets && !puzzles && !program && !profile) return next();
  response.setHeader("Cache-Control", "no-store");
  if (!local(request)) return response.writeHead(403).end();
  const post = request.method === "POST";
  if (request.method !== "GET" && !post) return response.writeHead(405).end();
  if (post && puzzles) return response.writeHead(405).end();

  const params = new URLSearchParams(search);
  try {
    const input = post ? await body(request) : null;
    if (profile && post) {
      if (input !== "select") return response.writeHead(400).end();
      const changed = await selection.select();
      return response.writeHead(changed ? 204 : 200).end();
    }

    const store = selection.current();
    if (!store) return response.writeHead(profile ? 204 : 412).end();
    const user = store.load();
    if (!profile && request.headers["x-chess-profile"] !== store.token) return response.writeHead(412).end();
    const db = user.db;
    let data;
    if (profile) {
      data = { token: store.token, name: user.name, lastTab: user.lastTab, presets: user.presets.length ? user.presets : undefined };
    } else if (presets) {
      if (post) {
        if (!input || typeof input !== "object" || !("index" in input) || typeof input.index !== "number"
          || !("previous" in input) || !("preset" in input)) return response.writeHead(400).end();
        try {
          const previous = input.previous === null ? null : readPreset(input.previous);
          const preset = input.preset === null ? null : readPreset(input.preset);
          const updated = updatePreset(user.presets, input.index, previous, preset);
          if (!updated) return response.writeHead(412).end();
          user.presets = updated;
        } catch {
          return response.writeHead(400).end();
        }
        store.save(user);
      }
      data = user.presets;
    } else if (program) {
      if (post) {
        if (!updateProgram(db, input)) return response.writeHead(400).end();
        store.save(user);
      }
      data = withPuzzleLookup(find => readProgram(db, find));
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
      if (isTool(input)) {
        user.lastTab = input;
      } else {
        if (!isResult(input)) return response.writeHead(400).end();
        saveResult(db, input);
      }
      store.save(user);
      return response.writeHead(204).end();
    } else {
      const period = periods.find(item => item === params.get("period"));
      if (!period) return response.writeHead(400).end();
      data = readStats(db, period);
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  } catch (error) {
    if (error instanceof ProgramError || error instanceof SelectionError) return response.writeHead(409).end(error.message);
    console.error("Local progress unavailable.", error);
    response.writeHead(503).end();
  }
}

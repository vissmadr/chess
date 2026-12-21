import { mkdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { periods } from "../src/progress.ts";
import { isResult, openProgress, readStats, saveResult } from "./progress.ts";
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

export async function serveProgress(request: IncomingMessage, response: ServerResponse, next: () => void) {
  const [path, search] = (request.url ?? "").split("?");
  if (path !== "/api/progress" && path !== "/api/progress/puzzles") return next();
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
    if (request.method !== "GET") return response.writeHead(405).end();

    let data;
    if (path === "/api/progress/puzzles") {
      const query = readQuery(params);
      if (!query) return response.writeHead(400).end();
      openProgress(saveFile).close();
      db = new DatabaseSync("data/puzzles.sqlite", { readOnly: true });
      db.prepare("ATTACH DATABASE ? AS saved").run(saveFile);
      data = searchMixedPuzzles(db, query);
    } else {
      const period = periods.find(item => item === params.get("period"));
      if (!period) return response.writeHead(400).end();
      db = openProgress(saveFile);
      data = readStats(db, period);
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  } catch (error) {
    console.error("Local progress unavailable.", error);
    response.writeHead(503).end();
  } finally {
    db?.close();
  }
}

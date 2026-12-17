import { createServer } from "node:http";
import { servePuzzles } from "./puzzles.ts";

createServer(servePuzzles).listen(8787, "127.0.0.1");

import { render } from "solid-js/web";

import { createComputerOptions } from "./engines/presets";
import { GameView } from "./ui/GameView";
import { loadBoardConfig } from "./ui/board-config";
import "./ui/page.css";

const root = document.getElementById("root");
if (!root) throw new Error("Chess needs a #root element to mount.");

const baseUrl = import.meta.env.BASE_URL;
loadBoardConfig(`${baseUrl}config/board.json`).then((config) => {
  const computerOptions = createComputerOptions(baseUrl);
  render(() => <GameView config={config} computerOptions={computerOptions} />, root);
}).catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  root.setAttribute("role", "alert");
  root.textContent = `Chess could not start. ${detail}`;
});

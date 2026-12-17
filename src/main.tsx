import { render } from "solid-js/web";

import { GameView } from "./GameView";
import { loadBoardConfig } from "./board-config";
import "./page.css";

const root = document.getElementById("root");
if (!root) throw new Error("Chess needs a #root element to mount.");

loadBoardConfig(`${import.meta.env.BASE_URL}config/board.json`).then((config) => {
  render(() => <GameView config={config} />, root);
}).catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  root.setAttribute("role", "alert");
  root.textContent = `Chess could not start. ${detail}`;
});

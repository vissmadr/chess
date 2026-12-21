import { render } from "solid-js/web";

import { createComputerOptions } from "./engines/presets";
import { GameView } from "./ui/GameView";
import { loadBoardConfig } from "./ui/board/config";
import { loadProfile } from "./ui/local-progress";
import "./ui/page.css";

const root = document.getElementById("root");
if (!root) throw new Error("Chess needs a #root element to mount.");

const baseUrl = import.meta.env.BASE_URL;
Promise.all([
  loadBoardConfig(`${baseUrl}config/board.json`),
  loadProfile().catch(error => {
    console.error(error);
    return undefined;
  }),
]).then(([config, profile]) => {
  const computerOptions = createComputerOptions(baseUrl);
  render(() => <GameView config={config} profile={profile} computerOptions={computerOptions} />, root);
}).catch((error: unknown) => {
  console.error("Chess could not start.", error);
  root.setAttribute("role", "alert");
  root.textContent = "Chess could not start.";
});

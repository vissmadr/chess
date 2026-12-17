import { createSignal } from "solid-js";
import { render } from "solid-js/web";

import { Board } from "./Board";
import { loadBoardConfig } from "./board-config";
import { movePiece, startingSquares } from "./board-position";
import "./page.css";

const root = document.getElementById("root");
if (!root) throw new Error("Chess needs a #root element to mount.");

loadBoardConfig(`${import.meta.env.BASE_URL}config/board.json`).then((config) => {
  render(() => {
    const [squares, setSquares] = createSignal(startingSquares);
    return (
      <main>
        <h1>Chess</h1>
        <Board
          config={config}
          squares={squares()}
          onMove={(from, to) => setSquares((current) => movePiece(current, from, to))}
        />
      </main>
    );
  }, root);
}).catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  root.setAttribute("role", "alert");
  root.textContent = `Chess could not start. ${detail}`;
});

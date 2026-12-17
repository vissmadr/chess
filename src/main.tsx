import { createSignal } from "solid-js";
import { render } from "solid-js/web";

import { Board } from "./Board";
import { movePiece, startingSquares } from "./board-position";
import "./page.css";

const root = document.getElementById("root");
if (!root) throw new Error("Chess needs a #root element to mount.");

render(() => {
  const [squares, setSquares] = createSignal(startingSquares);
  return (
    <main>
      <h1>Chess</h1>
      <Board squares={squares()} onMove={(from, to) => setSquares((current) => movePiece(current, from, to))} />
    </main>
  );
}, root);

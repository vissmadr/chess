import { render } from "solid-js/web";

import { Board } from "./Board";
import { startingSquares } from "./board-position";
import "./page.css";

const root = document.getElementById("root");
if (!root) throw new Error("Chess needs a #root element to mount.");

render(
  () => (
    <main>
      <h1>Chess</h1>
      <Board squares={startingSquares} />
    </main>
  ),
  root,
);

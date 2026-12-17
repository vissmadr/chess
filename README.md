# Chess

A standalone chess project built with TypeScript, SolidJS, and Vite. The starting position is drawn on a responsive canvas with local SVG paths adapted from the project's Neo reference.

Click or tap a piece to select it in place, then choose its destination. Hold briefly to pick it up, or start dragging with a mouse or finger. Any piece can move to any square, and landing on an occupied square replaces its piece. Drop outside the board to cancel a drag.

Hover feedback comes from the cursor. Empty squares show the default arrow, pieces you can pick up show a grab cursor, and occupied destinations show a pointing hand.

Picking up a piece highlights its source square in blue. Gray dots on empty neighboring squares and edge-to-edge rings on occupied neighbors fade in quickly. While you hold the piece, a white outline follows the pointer across the squares. The neighboring-square hints are temporary while the board supports free placement.

With the keyboard, Tab into the board, move with the arrow keys, and press Enter or Space to pick up or place a piece. Press Escape or choose the selected square again to clear the selection.

Edit [the board config](public/config/board.json) to tune the pickup delay, drag threshold, animation timings, colors, and marker sizes. Reload the page to apply changes. A built site reads the same config from `dist/config/board.json`.

```bash
npm ci
npm run dev
```

Run `npm run check` for type checking and `npm run build` for the production build.

See the [project plan](docs/plan.md) and [agent guide](AGENTS.md).

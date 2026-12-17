# Chess

A standalone chess project built with TypeScript, SolidJS, and Vite. The starting position is drawn on a responsive canvas with local SVG paths adapted from the project's Neo reference.

Click or tap a piece, then choose its destination. You can also drag a piece directly with a mouse or touch. Any piece can move to any square, and landing on an occupied square replaces its piece. Drop outside the board to cancel a drag.

With a mouse, empty squares show the default arrow and occupied squares show a hand. A grab cursor marks pieces you can pick up.

Picking up a piece highlights its source square in blue. Gray dots on empty neighboring squares and edge-to-edge rings on occupied neighbors fade in quickly. While you hold the piece, a white outline follows the pointer across the squares. The neighboring-square hints are temporary while the board supports free placement.

With the keyboard, Tab into the board, move with the arrow keys, and press Enter or Space to pick up or place a piece. Press Escape or choose the selected square again to clear the selection.

```bash
npm ci
npm run dev
```

Run `npm run check` for type checking and `npm run build` for the production build.

See the [project plan](docs/plan.md) and [agent guide](AGENTS.md).

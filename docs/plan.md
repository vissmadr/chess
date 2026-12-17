# Chess Project Plan

Build a standalone chess app now and fold it into the personal website later. Use TypeScript, SolidJS, and Vite with a small dependency footprint.

## Boundaries

`src/board-position.ts` defines piece placement as eight ranks in display order, from a8 to h1. It is plain TypeScript and can be used without Solid or the DOM. `src/piece-art.ts` draws the pieces with SVG paths and the Canvas 2D API. `src/board-canvas.ts` draws the board and selection and maps viewport coordinates to squares using the canvas's current bounds. `src/Board.tsx` sizes the canvas for the device and overlays a grid of labeled buttons for keyboard and screen-reader access. `src/main.tsx` mounts the board in the standalone page. The future website can supply its own page and layout.

The canvas coalesces redraw requests into a single animation frame. A drag can request redraws as its position changes, and a timed effect can request successive frames until it finishes. A stationary board leaves the frame queue empty. The selection transition follows the device's reduced-motion preference.

Keep legal moves and game state in a framework-independent rules module, including the side to move, castling rights, en passant, and game results. Play, puzzles, and endgame practice should all use that same rules API. Keep UI state in Solid and engine communication in a separate worker adapter.

## Build order

1. **Local play.** Add legal moves, game results, and loading positions from FEN. Compare a small rules library with implementing the rules here before choosing.
2. **Computer play.** Run Stockfish in a browser Web Worker. Start with adjustable strength and reuse the engine for analysis or hints later. [Stockfish.js](https://github.com/nmrugg/stockfish.js)
3. **Puzzles.** Import a curated subset of the Lichess CC0 export. Each puzzle supplies a FEN, move sequence, rating, and themes. Apply the first move before presenting the board, then use the stored line for replies and solution checks. Leave personal ratings, daily puzzles, and original puzzle generation for later. [Lichess puzzle export](https://database.lichess.org/#puzzles)
4. **Endgame practice.** Start with a few annotated FENs, including Lucena for converting a win and Philidor for holding a draw. Play them out against Stockfish and consider tablebases later for exact results in supported positions.

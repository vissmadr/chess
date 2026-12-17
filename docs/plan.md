# Chess Project Plan

Build a standalone chess app now and fold it into the personal website later. Use TypeScript, SolidJS, and Vite with a small dependency footprint.

## Boundaries

`src/board-position.ts` defines piece placement as eight ranks in display order, from a8 to h1, and applies free moves by replacing the destination square. It is plain TypeScript and can be used without Solid or the DOM. `src/piece-art.ts` draws the pieces with SVG paths and the Canvas 2D API. `src/board-canvas.ts` draws the board and moving pieces and maps viewport coordinates using the canvas's current bounds. `src/Board.tsx` handles selection, dragging, and keyboard and screen-reader access through a grid of labeled buttons. `src/main.tsx` owns the current position and applies move requests from the board. The future website can supply its own page and layout.

Clicking, tapping, dragging, and keyboard placement use the same free-move operation. Pressing a piece highlights its source immediately and quickly fades in the neighboring-square hints. A short press within the drag threshold selects the piece in place. Pickup starts when the press reaches the pickup delay or the pointer moves the drag threshold distance from the press position. Both paths ease the piece from its square center toward the pointer. When a piece is selected, pressing another square keeps that selection until placement. The selected piece can still be dragged from its source. A white outline tracks the square under the pointer while the piece is held. The hints are independent of free placement. A touch gesture starting on an empty square can scroll the page. The canvas coalesces redraw requests into a single animation frame and leaves the queue empty when stationary. Pickup, move, and hint transitions follow the device's reduced-motion preference.

`public/config/board.json` supplies input timing, animation durations, and board appearance. `src/board-config.ts` loads and validates the file at startup. Durations use milliseconds, the drag threshold uses CSS pixels, and marker dimensions are percentages of a square's width. A zero pickup delay grabs on press, and a zero animation duration applies the effect immediately.

Keep legal moves and game state in a framework-independent rules module, including the side to move, castling rights, en passant, and game results. Play, puzzles, and endgame practice should all use that same rules API. Keep UI state in Solid and engine communication in a separate worker adapter.

## Build order

1. **Local play.** Add legal moves, game results, and loading positions from FEN. Compare a small rules library with implementing the rules here before choosing.
2. **Computer play.** Run Stockfish in a browser Web Worker. Start with adjustable strength and reuse the engine for analysis or hints later. [Stockfish.js](https://github.com/nmrugg/stockfish.js)
3. **Puzzles.** Import a curated subset of the Lichess CC0 export. Each puzzle supplies a FEN, move sequence, rating, and themes. Apply the first move before presenting the board, then use the stored line for replies and solution checks. Leave personal ratings, daily puzzles, and original puzzle generation for later. [Lichess puzzle export](https://database.lichess.org/#puzzles)
4. **Endgame practice.** Start with a few annotated FENs, including Lucena for converting a win and Philidor for holding a draw. Play them out against Stockfish and consider tablebases later for exact results in supported positions.

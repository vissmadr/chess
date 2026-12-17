# Chess Project Plan

Build a standalone chess app now and fold it into the personal website later. Use TypeScript, SolidJS and Vite with a small dependency footprint. The rules and computer player are implemented here. Neither the app nor its tests depend on an external chess library.

## Boundaries

### Rules

`src/board-position.ts` defines the board as eight ranks from a8 to h1. Square indices always run from 0 at a8 to 63 at h1, even when playing Black.

`src/rules/` is independent of Solid, browser APIs and the computer player.

- `position.ts` defines positions and moves. Applying a generated move copies the board and changed ranks, updates special move rights and advances the clocks.
- `moves.ts` traces attacks independently of legal moves. It generates candidates, checks the castling path and filters out moves that leave the moving king in check.
- `fen.ts` parses and writes six-field FEN. Validation checks structure, counters, kings, material limits and consistency of special move rights. The fullmove number uses `bigint` so it stays exact as moves are played. Validation does not prove that a position can be reached from the opening. The repetition key omits clocks and retains the en passant target only when a legal capture exists.
- `game.ts` provides the shared API for local play, computer play and future practice modes. Call `createGame()` or `createGame(fen)`, inspect `game.moves`, and submit a source, destination and optional promotion to `applyMove`. An illegal request returns `null`. Accepted moves produce a new snapshot with a link to the previous one for undo, notation and repetition. Finished games offer no moves. `drawClaim` checks current or intended claims and `claimDraw` ends a game when eligible. A claimed draw retains the snapshot before the claim so undo can restore it independently of move history.

Run `npm test` for standard perft positions, focused rules cases and search tests. Perft counts legal sequences at a fixed depth without stopping for draw adjudication.

### Presentation

`src/main.tsx` loads configuration and mounts `GameView.tsx`, which owns the current game, player choices, move list, FEN controls and worker lifetime. A future host page can mount the same view.

`src/Board.tsx` owns selection, promotion, pointer capture, keyboard navigation and a grid of labeled buttons. Click, tap, drag and keyboard actions all use the current legal moves. The board animates accepted moves from either player, including the rook during castling. It clears pending input when the game or orientation changes.

`src/board-canvas.ts` draws positions and maps viewport coordinates using the canvas bounds. `src/piece-art.ts` paints pieces with SVG paths and the Canvas 2D API. The canvas coalesces redraws into one animation frame and stays idle when stationary. Pickup, move and hint transitions honor reduced motion.

`public/config/board.json` supplies input timing, animation durations and appearance. `src/board-config.ts` validates the file at startup. Durations use milliseconds, the drag threshold uses CSS pixels and marker dimensions use percentages of square width. A zero pickup delay grabs on press, and a zero animation duration applies the effect immediately.

### Computer play

`src/computer/search.ts` uses iterative deepening, negamax with alpha-beta pruning, capture ordering and material and positional evaluation. It considers draw claims for both sides, including claims based on an intended move. In endgames against a lone king, the evaluation favors driving that king to the edge and bringing the other king closer. Normal and Hard extend tactical exchanges at the depth limit. Easy adds variation. These are search settings without calibrated ratings.

`src/computer/worker.ts` runs one search per request. The request keeps the history relevant to repetition, starting at the last pawn move or capture. Changing the position, players or difficulty cancels the previous worker. Opening the FEN dialog pauses computer play until it closes. The view validates a reply against the current game before applying it. If the worker fails, both players can continue locally.

## Next steps

1. **Puzzles.** Import a curated subset of the [Lichess CC0 puzzle export](https://database.lichess.org/#puzzles). Apply the first move to the supplied FEN before presenting the board. Use the stored line for replies and solution checks. Leave personal ratings, daily puzzles and original puzzle generation for later.
2. **Endgame practice.** Start with annotated FENs, including Lucena for converting a win and Philidor for holding a draw. Reuse the computer player and consider tablebases later for exact results in supported positions.

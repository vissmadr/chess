# Chess Project Plan

Build a standalone chess app now and fold it into the personal website later. Use TypeScript, SolidJS and Vite with a small dependency footprint. The rules and beginner opponent are implemented here. Stockfish and Lozza run in local workers.

## Boundaries

The project has a browser build and a separate puzzle API. `src/main.tsx` assembles the Solid view and the engine presets. The view and engines use the public rules API in `src/rules/index.ts`. The view imports only the engine contract and receives presets from the entry point.

### Rules

`src/rules/` is independent of Solid, browser APIs and the computer player.

- `board-position.ts` defines the board as eight ranks from a8 to h1. Square indices always run from 0 at a8 to 63 at h1, even when playing Black.
- `position.ts` defines positions and moves. Applying a generated move copies the board and changed ranks, updates special move rights and advances the clocks.
- `moves.ts` traces attacks independently of legal moves. It generates candidates, checks the castling path and filters out moves that leave the moving king in check.
- `fen.ts` parses and writes six-field FEN. Validation checks structure, counters, kings, material limits and consistency of special move rights. The fullmove number uses `bigint` so it stays exact as moves are played. Validation does not prove that a position can be reached from the opening. The repetition key omits clocks and retains the en passant target only when a legal capture exists.
- `game.ts` provides the shared API for local play, computer play and puzzles. Call `createGame()` or `createGame(fen)`, inspect `game.moves`, and submit a source, destination and optional promotion to `applyMove`. An illegal request returns `null`. Accepted moves produce a new snapshot with a link to the previous one for undo, notation and repetition. Finished games offer no moves. `drawClaim` checks current or intended claims and `claimDraw` ends a game when eligible. A claimed draw retains the snapshot before the claim so undo can restore it independently of move history.

Run `npm test` for standard perft positions, focused rules cases and search tests. Perft counts legal sequences at a fixed depth without stopping for draw adjudication.

### Presentation

`src/ui/GameView.tsx` owns mode selection, player choices and a line of game snapshots with a cursor. `History.tsx` displays the moves after the initial snapshot and lets users revisit any of them. A new move replaces the continuation. A draw claim replaces the current snapshot without adding a move. It renders the labels and credits supplied by the preset configuration. A future host page can mount the same view with its own presets.

`src/ui/Board.tsx` owns selection, promotion, pointer capture, keyboard navigation and a grid of labeled buttons. Click, tap, drag and keyboard actions all use the current legal moves. The board animates accepted moves from either player, including the rook during castling. It clears pending input when the game or orientation changes.

`src/ui/board-canvas.ts` draws positions and maps viewport coordinates using the canvas bounds. `src/ui/piece-art.ts` paints pieces with SVG paths and the Canvas 2D API. The canvas coalesces redraws into one animation frame and stays idle when stationary. Pickup, move and hint transitions honor reduced motion.

`public/config/board.json` supplies input timing, animation durations and appearance. `src/ui/board-config.ts` validates the file at startup. Durations use milliseconds, the drag threshold uses CSS pixels and marker dimensions use percentages of square width. A zero pickup delay grabs on press, and a zero animation duration applies the effect immediately.

### Computer play

`src/engines/types.ts` defines the search contract. An engine receives an immutable game snapshot and an `AbortSignal`. It returns a move or a draw claim. To swap engines, implement `EngineSearch` in a separate adapter and bind it to a preset in `src/engines/presets.ts`. Keep engine settings, worker details and credits with the engine or preset that uses them.

`src/engines/builtin/` uses iterative deepening, negamax with alpha-beta pruning, capture ordering and material and positional evaluation. It considers draw claims for both sides, including claims based on an intended move. In endgames against a lone king, the evaluation favors driving that king to the edge and bringing the other king closer. Beginner adds variation and searches one ply with a 100 ms budget. Easy searches up to three plies with tactical extensions and a 250 ms budget. The worker receives history since the last pawn move or capture.

`src/engines/uci.ts` provides the search implementation for UCI workers. Each adapter supplies a worker factory, engine options and a time budget. The shared code waits for readiness and sends FEN with reversible history. The engine FEN uses a normalized fullmove number and includes an en passant target only when the capture is legal. The shared code matches the reply against legal moves and takes an available draw claim when the primary score or upper bound establishes a draw or worse.

`src/engines/stockfish.ts` loads single-threaded Stockfish 19 Lite from `public/stockfish/`. The classic worker loader forwards asynchronous WASM startup errors to the app. Normal, Hard, Expert and Master use skill levels 0, 8, 16 and 20 with 300, 500, 1000 and 2000 ms per move.

`src/engines/lozza.ts` loads the Lozza 12 JavaScript worker with the 256-wide network from `public/lozza/`. The preset requests a 4 MB hash table and 500 ms per move. Lozza ignores FEN move counters during search. The app uses the original counters for draw claims and automatic draws.

`src/engines/search-worker.ts` manages a worker per computer turn. It terminates the worker after a reply, failure, cancellation or 30-second timeout. The view cancels searches when the game, players or preset changes, when reviewing earlier positions or when leaving Play. The rules API validates moves and claims before the view accepts them. If a search fails, both players can continue locally.

### Editing and puzzles

`Editor.tsx` keeps a separate draft, allowing incomplete positions on the shared board. FEN imports and play actions go through `createGame`.

`PuzzleFilters.tsx` keeps edits local until Apply. `src/puzzles.ts` defines the shared filters, groups and response shape. `Practice.tsx` owns the current line, furthest revealed step, applied filters and queue. It requests another page with 10 puzzles left. A successful new search replaces the queue and cancels outstanding downloads. Empty results and failed searches leave the previous session intact.

`puzzle.ts` validates the response and replays each selected UCI line with the public rules API. The first snapshot includes the setup move. The remaining moves alternate between the solver and timed replies. Leaving practice, opening filters or reviewing a move cancels a pending reply.

### Puzzle API

`scripts/puzzles.py` imports the full [Lichess CC0 puzzle export](https://database.lichess.org/#puzzles) into `data/puzzles.sqlite`. It builds a temporary database and replaces the previous file after success. The contentless SQLite FTS5 index stores theme tokens, the solver’s color opposite the FEN turn, a 100-point rating band and a popularity token for puzzles with popularity at least 95 and at least 1,000 plays.

```sh
python3 scripts/puzzles.py ~/all/giant/puzzles/lichess_db_puzzle.csv.zst
```

`server/puzzles.ts` handles `GET /api/puzzles` for Vite and the standalone `server/api.ts`. It checks inclusive `min` and `max` ratings, `popular`, repeated `tag` values and an optional `cursor`. A match needs at least one selected tag in each active group. The query checks exact ratings after the index lookup. Each request opens the database read-only.

The first query starts at a random row. Each page returns up to 100 puzzles and a cursor carrying the starting row and the next matching row. The search wraps once and ends just before the starting row. The last page has a null cursor. Refreshing the export changes row numbers, so start a fresh set after replacing the database.

## Next steps

**Endgame practice.** Start with annotated FENs, including Lucena for converting a win and Philidor for holding a draw. Reuse the computer player and consider tablebases later for exact results in supported positions.

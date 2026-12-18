# Chess Project Plan

Build a standalone chess app now and fold it into the personal website later. Use TypeScript, SolidJS and Vite with a small dependency footprint. The rules are implemented here. Lozza 12 runs in a local worker.

## Boundaries

The project has a browser build and a separate puzzle API. `src/main.tsx` assembles the Solid view and the engine presets. The view and engines use the public rules API in `src/rules/index.ts`. The view imports only the engine contract and receives presets from the entry point.

### Rules

`src/rules/` is independent of Solid, browser APIs and the computer player.

- `board-position.ts` defines the board as eight ranks from a8 to h1. Square indices always run from 0 at a8 to 63 at h1, even when playing Black.
- `position.ts` defines positions and moves. Applying a generated move copies the board and changed ranks, updates special move rights and advances the clocks.
- `moves.ts` traces attacks independently of legal moves. It generates candidates, checks the castling path and filters out moves that leave the moving king in check.
- `fen.ts` parses and writes six-field FEN. Validation checks structure, counters, kings, material limits and consistency of special move rights. The fullmove number uses `bigint` so it stays exact as moves are played. Validation does not prove that a position can be reached from the opening. The repetition key omits clocks and retains the en passant target only when a legal capture exists.
- `game.ts` provides the shared API for local play, computer play and puzzles. Call `createGame()` or `createGame(fen)`, inspect `game.moves`, and submit a source, destination and optional promotion to `applyMove`. An illegal request returns `null`. Accepted moves produce a new snapshot with a link to the previous one for undo, notation and repetition. Finished games offer no moves. `drawClaim` checks current or intended claims and `claimDraw` ends a game when eligible. A claimed draw retains the snapshot before the claim so undo can restore it independently of move history.
- `move-input.ts` matches algebraic notation and coordinate input against `game.moves`. `matchingMoves` returns every legal match so the caller can offer choices for ambiguous origins and promotions. Exact spelling takes priority when a lowercase bishop could also refer to the b-file.

Run `npm test` for standard perft positions, focused rules cases and search tests. Perft counts legal sequences at a fixed depth without stopping for draw adjudication.

### Presentation

`index.html` sets the dark color scheme and page background before scripts load so refreshes keep the same background. Text selection is disabled throughout the game view except in the move input, the opening search and the editor’s FEN field.

Recoverable errors mark the affected control or display with a red border. Screen readers announce failed actions and rejected move entries. Startup failures show a short message and log the cause to the browser console.

`src/ui/GameView.tsx` aligns the tools with the top edge of the board and keeps the board visible as the page scrolls. In a single column the board scrolls with the tools below it. Panels and the Moves list grow to fit their contents. Analysis scrolls its move list so the graph stays nearby. The standalone page hides its scrollbar. The view owns one line of game snapshots with a cursor and an optional puzzle solution. Manual moves, computer moves, evaluation suggestions and puzzle replies all use that line. `History.tsx` displays the moves after the initial snapshot and lets users revisit any of them. A new move replaces the continuation. Navigating history stops computer play. Undo takes back the last move and its automatic computer reply together while the computer is still active. Previous move always steps back one ply. Enable automatic play for either side or both, or request one move to branch directly from any displayed position. Previous board swaps back to the last line and orientation before loading a puzzle or committing a changed position. Stepping through puzzles keeps the original return point. A draw claim replaces the current snapshot without adding a move. Each player strip shows the king icon, player name, turn or result marker, and captured material in one row. A dot marks the active side. A trophy marks the winner and ½ marks a draw for both players. Screen readers announce check and results. Each strip groups the opposing pieces captured in the displayed line by type. Only the player ahead shows a positive material difference, calculated from the displayed board with pawns worth 1, knights and bishops 3, rooks 5 and queens 9. Pieces absent from a starting FEN do not count as captures. The difficulty slider steps through the supplied presets and displays the selected name. A future host page can mount the same view with its own presets.

`src/ui/Board.tsx` owns selection, the promotion picker, pointer capture, keyboard navigation and a grid of labeled buttons. During play, click, tap, drag and keyboard actions all use the current legal moves. The upper player strip has neutral icon buttons for flipping the board and toggling edge coordinates. Coordinate labels start hidden and follow the board orientation. `GameView.tsx` combines the edge setting and the active trainer’s **Coordinates map** setting into a single display mode. The board animates accepted moves from either player, including the rook during castling. It clears square selection and pointer input when the game, board mode or orientation changes.

`src/ui/MoveInput.tsx` owns [typed moves](../README.md#typing-moves), focus and live announcements. The field stays beside the lower player strip. Screen readers announce the last move and whose turn it is. Rejected entries turn the field border red without changing the layout. Screen readers announce the reason. During play, a move’s first character or **/** focuses the field from the page background or a game button. **/** also returns focus to an existing entry. Text fields and sliders keep their own keyboard handling. While the field has focus, the board previews a unique move or the shared path of promotions that differ only by piece. Enter submits it through the same play function as a board move. Position and orientation changes clear the entry. Outside the promotion picker, Escape clears the entry and releases focus. Editing, coordinate training and finished games disable the field, except that puzzle commands remain available after a game ends with Puzzles open.

Board moves and typed moves that omit the promotion piece share a pending move in `MoveInput.tsx`. The picker places the queen on the destination square and extends toward the center of the board, downward from the top edge or upward from the bottom. Full-size icons for the knight, rook and bishop follow the queen, with the cancel button at the inner end. The board stays at full brightness. The board grid and tools are inert and automatic moves pause while the picker is open.

`MoveInput.tsx` derives the promotion choice from the entry. Q, N, R and B highlight the corresponding piece using its hover style. X and C highlight the cancel button. Enter confirms the choice and Escape clears only the entry. Choosing a piece submits one complete move. Canceling leaves history unchanged. Clicking × or the board outside the picker also cancels. A transparent layer catches the board click so it cannot select a square.

`src/ui/piece-transitions.ts` shares the cubic ease-out curve across board animations. When a position changes outside a played move, it compares the displayed squares and fades and scales only the pieces added or removed. Reversing an edit starts from the current opacity. Editor drops glide from the release point while any displaced piece fades. Canceled drags return to their source. Slides use `moveDurationMs`. Pieces fade in and out over 80% of that duration (120 ms by default).

`src/ui/board-canvas.ts` draws positions and maps viewport coordinates using the canvas bounds. `src/ui/piece-art.ts` paints pieces with SVG paths and the Canvas 2D API. The canvas coalesces redraws into one animation frame and stays idle when stationary. On contact, the board shakes briefly and clipped fragments of the captured artwork scatter from its original square, including during en passant. Once a pawn lands and the promotion is confirmed, the piece pops into view with a gold ring and sparks. A promotion that captures plays both effects. All transitions honor reduced motion. Set `captureDurationMs` to zero to disable both capture effects or `promotionDurationMs` to zero to disable the promotion pop and burst. Configs without `promotionDurationMs` use the 380 ms default.

`public/config/board.json` supplies input timing, animation durations and appearance. `src/ui/board-config.ts` validates the file at startup. Durations use milliseconds, the drag threshold uses CSS pixels and marker dimensions use percentages of square width. A zero pickup delay grabs on press, and a zero animation duration applies the effect immediately.

### Coordinate training

`src/ui/Coordinates.tsx` owns the [Coordinates session](../README.md#coordinates) independently of the game line. The stopwatch measures active intervals with a monotonic clock, including feedback after a miss. The feedback timer advances the session after a miss. Pausing, resetting or closing the panel cancels that timer. The view keeps the session when the panel closes. Each prompt has its own identity so the board can restart the fade even when only one square is eligible.

The board routes square activations to the trainer, including in finished games. The canvas hides play markers and draws feedback for the latest answer. Targets and answers use the same square indices as moves in either orientation.

### Computer play and evaluation

`src/engines/types.ts` defines the search contract. An engine receives an immutable game snapshot and an `AbortSignal`. It returns a move or a draw claim. To swap engines, implement `EngineSearch` in a separate adapter and bind it to a preset in `src/engines/presets.ts`. Keep engine settings, worker details and credits with the engine or preset that uses them.

`src/engines/presets.ts` defines six difficulty levels for the same Lozza 12 worker. Normal is the default. Each search stops at the depth limit or time budget, whichever comes first.

| Level | Depth in plies | Budget per move | Chance of requesting another move | Candidate ranks |
| --- | ---: | ---: | ---: | --- |
| Beginner | 1 | 100 ms | 70% | 2–12 |
| Easy | 2 | 150 ms | 35% | 2–6 |
| Normal | 4 | 200 ms | 15% | 2–3 |
| Hard | 7 | 300 ms | 0% | — |
| Expert | — | 500 ms | 0% | — |
| Master | — | 2000 ms | 0% | — |

`src/engines/lozza.ts` starts the worker from `public/lozza/`, requests a 4 MB hash table and waits for UCI readiness. It sends a FEN with reversible history, a normalized fullmove number and only a legally capturable en passant target. The app keeps the original counters.

For variation the adapter picks a rank uniformly within the available range before searching. It asks for just enough MultiPV lines to include that rank. It uses the best move if the chosen line is missing, repeats a higher-ranked move or scores better than a higher-ranked line. It also keeps the best move if it forces mate or the alternative has a mate score. The adapter checks both the best move and any selected alternative against the legal moves.

Lozza ignores FEN move counters. From 98 halfmoves onward, if a pawn move or capture is legal, the adapter examines up to 12 lines for a positively scored move that resets the clock. This takes priority over variation and preserves mate in one. From 99 halfmoves onward the adapter checks for immediate mate with the app's rules because Lozza can score it as a draw. Otherwise the adapter takes an available draw claim when the primary score or upper bound establishes a draw or worse.

`src/engines/search-worker.ts` manages a worker per request. It terminates the worker after a reply, failure, cancellation or 30-second timeout. The rules API validates moves and claims before the view accepts them. If a computer search fails, Move gets a red border and both players can continue locally. If evaluation fails, the empty outcome bar gets a red border.

`ToolPanel.tsx` gives Editor, Evaluation, Analysis, Computer, Openings, Puzzles, Coordinates and Moves a shared compact header. Click anywhere on a collapsed panel to open it. Click its header again to close it. All eight panels start closed. Puzzles shows the current rating in its header even when closed. Closing Moves hides the history and game controls. The list highlights the selected move. Evaluation, Analysis, Openings and Computer show a spinner beside the title during a search. It fades in and out over 180 ms unless the user prefers reduced motion. Panel headers use a pointer cursor without a hover or press highlight. Move controls show a brief inset highlight when pressed. The Move button keeps its hand cursor and full label contrast while a pending move prevents another request. Opening Computer leaves the board and puzzle replies alone. Turning it off cancels the current request and clears both side toggles. The difficulty stays selected.

AI White and AI Black independently enable automatic play. With both active, the app pauses for one second before each new search so each position stays visible briefly. A search that takes longer than the turn is canceled when the board changes. Move requests one turn when the current player is under manual control. If the opponent is automatic, its reply follows normally. Move stays disabled throughout a pending turn. Enabling the moving side during a single request takes over that search. Changing the other side leaves the current search alone. Board orientation stays independent. Manual moves remain available during search. The view cancels pending timers and searches when the position or difficulty changes or the current request is turned off.

`Evaluation.tsx` requests up to three candidate moves through the independent `Analyze` contract. The **Time** slider defaults to 750 ms and ranges from 250 ms to 3000 ms in 50 ms steps. The slider displays the time while dragging. Committing a new value cancels the previous search and evaluates the same position with the new time budget. The setting survives closing the panel. Lozza applies the same budget after forced moves and uses no difficulty variation. The adapter validates moves and reports centipawns or mate distances from White’s perspective. A partial search can leave stale alternatives in the lower ranks. The adapter stops at the first missing, duplicate or out-of-order line. The first search starts with three equal segments. Later searches keep the last completed ratios until new results arrive. Percentages and move suggestions fade out during searches and fade in when ready. Previous suggestions become unavailable immediately. Segment widths ease between ratios over 350 ms unless the user prefers reduced motion. The expanded panel keeps the outcome bar and three equal move slots in place during loading, errors and finished games. Unavailable slots are disabled from the right. Hovering or focusing a suggestion outlines the source and destination and draws an arrow on the board. Clicking it plays the move on a locked board. Changing position cancels the search and hides its results. Evaluation can also preview valid editor drafts. Locking or unlocking an unchanged position keeps the same analysis.

Lozza stops at depth one when only one move is legal. For evaluation the adapter plays through forced moves before searching and reports the score alongside the original move. Each forced move by the winning side adds one to the mate distance. A forced sequence ending in a rules draw gives a 100% draw estimate.

Outcome percentages are a heuristic, not calibrated statistics. For each color with score s in centipawns from its perspective, the estimated win percentage is 100 / (1 + exp((200 − s) / 140)). The remaining percentage goes to draws. A reported forced mate gives the winning side 100%. Finished games use the rules result without a search.

### Game analysis

`Analysis.tsx` reviews the entire recorded line from the initial position through the last move. Before the first move, the panel shows only the time slider. It requests one position at a time through `Analyze` while open and uses the rules result for finished positions. The graph and the shared move list in `History.tsx` use the same cursor as Moves. The graph uses a range input for pointer and keyboard navigation. Editing and coordinate training disable navigation.

Each pass stores the best candidate for each immutable game snapshot in a weak map. This keeps repetition history distinct and lets branches reuse their shared prefix. Closing the panel cancels the active request. Navigating and appending moves leave a search running as long as its position is still next. Analysis and Evaluation share `SearchTime.tsx` with independent settings. Committing a change to the Analysis slider cancels the current request, clears the pass and starts from the initial position. `game-analysis.ts` grades the consecutive positions available so far. A move outside the book shows a spinner until both adjacent positions are scored. The list reveals each move as its turn arrives, with the spinner in place of its score. Scores meet in the center of the two columns. The graph fills in alongside the list. A failed search offers a retry.

Move labels, scores and dots fade in over 180 ms. The list follows progress up to the selected move and keeps that move in view as analysis continues. The graph reveals each new segment over 220 ms. The position marker eases between selections and tracks a drag directly. On a time change the outgoing results fade out over 180 ms while the next search starts. Reduced motion makes these changes immediate.

For a book move, `reviewLine` can advance without an engine score. It requests a baseline on the last book position before a deviation. A position reached by transposition can rejoin the book. The graph draws separate areas for consecutive scores and puts unscored book markers on its center line. If the opening files fail to load, Analysis grades the whole game with the engine.

The graph plots White’s estimated win percentage minus Black’s using the same heuristic as Evaluation in `scores.ts`. Checkmate and the engine’s first choice earn Best. For other moves the player’s expected score is the win percentage plus half the draw percentage. Drops of at least 5, 10 and 20 percentage points give Inaccuracy, Mistake and Blunder respectively. Smaller losses and gains give Good. See [Analysis](../README.md#analysis) for controls and colors.

### Openings

`src/openings/index.ts` defines the shared book, validates its two files, replays a named line and looks up a move by the previous snapshot’s repetition key and UCI. Opening names come from the closest named position at or before the cursor. `Openings.tsx` requests both static files once on demand for Analysis and Openings. A failed load can be retried. `OpeningExplorer.tsx` uses the displayed position for its move list, previews and outcome bars.

`GameView.tsx` keeps the active exercise with the game history and saves the previous board across line loads and retries. Training uses the same rules, typed moves and navigation as play. An opponent reply waits 450 ms and runs only at the end of the line with Openings visible. Changing position or leaving play cancels it. While a reply is pending, the board, move input and evaluation suggestions cannot play a competing move. Puzzle and opening replies cannot run together.

`training.ts` derives the expected moves from the current snapshot and its history. Practice follows the selected UCI line. Reactions follows matching lines within the family, favors the selected continuation for hints and weights opponent replies by recorded games. Each unobserved named reply has weight one. Where named branches run out, approved book moves from the position can extend practice. `lessons.ts` supplies the plans, tactical lines and explanations for the other modes. Development tracks remaining moves independent of order. Repertoire and Traps follow the authored lines, sampling replies at branches.

### Opening data

The generated files under `public/openings/` ship with the app. To rebuild with Node.js 22.18+ and curl, run these from the project root.

```sh
node scripts/openings.mjs --download
node scripts/opening-stats.mjs --download
node scripts/opening-scores.mjs
node scripts/openings.mjs
```

The first command downloads the pinned Lichess TSVs and writes position keys for both the catalog and authored exercise lines under `data/`. The second downloads the 83 monthly broadcast archives and counts results on the first visit to each indexed position within 40 plies. For cached archives omit its `--download` flag. Only standard games with recorded results and both ratings between 2200 and 2999 qualify. An explicit initial FEN is allowed. `scripts/broadcasts.mjs` identifies repeated broadcasts by both players, date, round, result and the complete move sequence, ignoring clocks and annotations. If the players or date are missing, the record is counted separately. The import excluded 1,014 repeats and 24 unreadable openings, leaving 265,100 games.

The third command runs the bundled Lozza at depth nine for indexed positions and frequent replies. The final command joins the data. A Book move requires at least 0.1% of games from the position and at least five observations for an indexed destination or 20 for another destination. Estimated loss must be at most 65 centipawns and the resulting opponent advantage below 120 centipawns. These are local heuristics. The explorer retains the other moves, including named gambits and traps. See [data credits](../public/openings/CREDITS.txt).

### Editing and puzzles

The unlocked board previews a selected palette piece at the pointer using translucent artwork and the usual drop outline. With no palette piece selected, a click erases and a drag moves either color to any square. The board uses the same pickup timing as play. A drop replaces the destination piece and updates the draft once, clearing castling rights affected by either square without advancing the turn.

Turning on Editor stops computer play and unlocks the displayed board. Initial restores the starting position in the draft. `Editor.tsx` keeps incomplete drafts separate from game history. `editor-draft.ts` validates each edit with `createGame`. Valid FEN input updates the board immediately. Incomplete text keeps the last board visible. Invalid drafts pause evaluation and cannot be committed. The fixed-size FEN field sets `aria-invalid` and turns its border red without adding text or changing panel height. Turning off Editor commits a valid draft or discards an invalid one. Move and the computer side toggles also commit valid drafts. Opening the Computer panel alone leaves the draft unlocked. A changed position starts a new line. Closing Editor with an invalid or unchanged draft retains the original history, including repetition.

Opening Puzzles reveals controls without replacing the game. **Load** starts with six bundled Lichess CC0 puzzles in `starter-puzzles.ts` without a network request. `PuzzleFilters.tsx` opens inline and keeps play available. Edits stay local until Apply. The initial and reset rating range is 500–1500 within the supported 300–3400 range. `src/puzzles.ts` defines the shared filters, groups and response shape. `Practice.tsx` keeps the applied filters, downloaded puzzles and current index. Previous and Next start the selected puzzle from its setup move. The app requests another page with 10 puzzles left. If that request fails, **Load more** retries it. A successful new search replaces the set, resets the index and cancels outstanding downloads. Empty results and failed searches mark **Apply** in red and leave the previous session intact. Skipping an invalid puzzle marks the action that selected it.

While Puzzles is open, `Practice.tsx` maps single letters to the same actions as Previous (`z`), Retry (`x`) and Load or Next puzzle (`c`). `MoveInput.tsx` runs a command only when the submitted entry consists of that letter alone. Promotion choices take priority. Longer entries go through normal move matching.

`puzzle.ts` validates the response and replays each selected UCI line with the public rules API. The first snapshot includes the setup move. Practice compares the displayed moves with the solution to provide hints, feedback and optional timed replies. A different legal move continues play and marks **Retry** in red. Undo can return to the solution. Solving a puzzle leaves any legal moves available. Automatic puzzle replies run only at the end of the line with the Puzzles panel open and the board in play mode. Move or enabling either computer side turns them off.

### Puzzle API

`scripts/puzzles.py` imports the full [Lichess CC0 puzzle export](https://database.lichess.org/#puzzles) into `data/puzzles.sqlite`. It builds a temporary database and replaces the previous file after success. The contentless SQLite FTS5 index stores theme tokens, the solver’s color opposite the FEN turn, a 100-point rating band and a popularity token for puzzles with popularity at least 95 and at least 1,000 plays.

```sh
python3 scripts/puzzles.py ~/all/giant/puzzles/lichess_db_puzzle.csv.zst
```

The importer adds `personalOpening` when the solver has the [Personal Opening setup](../README.md#puzzles) after the opponent’s setup move. It checks the solver’s four pieces in the FEN and excludes captures on their squares. Opening names, the opponent’s pieces and castling are unrestricted. The checkbox sends `tag=personalOpening` independently of the color and game phase groups.

`server/puzzles.ts` handles `GET /api/puzzles` for Vite and the standalone `server/api.ts`. It checks inclusive `min` and `max` ratings, `popular`, repeated `tag` values and an optional `cursor`. A match needs at least one selected tag in each active group. The query checks exact ratings after the index lookup. Each request opens the database read-only.

The first query starts at a random row. Each page returns up to 100 puzzles and a cursor carrying the starting row and the next matching row. The search wraps once and ends just before the starting row. The last page has a null cursor. Refreshing the export changes row numbers, so start a fresh set after replacing the database.

## Next steps

**Endgame practice.** Start with annotated FENs, including Lucena for converting a win and Philidor for holding a draw. Reuse the computer player and consider tablebases later for exact results in supported positions.

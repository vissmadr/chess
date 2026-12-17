# Chess

Play chess locally with a friend or against a computer in your browser. SolidJS handles the interface and Vite builds the app. All moves are computed in the browser. Play and Editor work on static hosting. Puzzle search uses a small Node.js API with SQLite.

## Playing

In **Play**, choose **Solo** to control both sides or **Vs AI** to play against a computer. The AI initially takes the side at the top. Use **Play as** to switch sides and **Opponent** to select a level. The engine moves immediately on its turn. Switching players or opponents keeps the current game. **Flip board** changes the view without switching players.

The browser loads the selected engine on its first turn. Beginner and Easy use the built-in TypeScript opponent. Normal (default), Hard, Expert and Master use Stockfish 19 Lite. **Lozza 12** is a strong, compact alternative with a 500 ms search budget per move. These settings have no calibrated ratings.

Lozza runs from a single 679 KB JavaScript file with the 256-wide network embedded. The app includes the unmodified [Lozza 12 release](https://github.com/op12no2/lozza/releases/tag/v12.0) file `lozza12_256.js` and its [license](public/lozza/LICENCE.txt).

The app serves the unmodified single-threaded JavaScript and WebAssembly files (1.87 MB total) from [stockfish@19.0.2](https://www.npmjs.com/package/stockfish/v/19.0.2) under [GPLv3](public/stockfish/Copying.txt). [Matching source and build instructions](https://github.com/nmrugg/stockfish.js/tree/v19.0.2). Serve `.wasm` as `application/wasm` and keep the license and source link with the deployment.

Click or tap a movable piece, then a legal destination. You can also hold briefly to pick it up or drag immediately. Dots show quiet moves and rings show captures, including en passant. Click or tap another movable friendly piece to switch selection. Clicking or tapping the selected piece again or any other square without a legal move clears the selection. Dropping anywhere other than a legal destination cancels the drag.

With the keyboard, Tab into the board, navigate with the arrow keys, and press Enter or Space to select a piece or make a move. Escape clears the selection. To castle, move the king two squares. On promotion, choose a queen, rook, bishop or knight.

The last move is highlighted in gold and a checked king in red. **Undo** takes back one move in local play or returns to your previous turn against the computer. If you claimed a draw, Undo reopens the game at the same position. **New game** restores the starting position.

Click any move to see the position after it. Use the four buttons under the record to jump to the beginning, step backward, step forward or jump to the end. Reviewing an earlier move pauses the AI. Playing a move or choosing **Continue from here** or **Resume vs AI here** replaces the remaining moves. You can switch to Solo at any point.

**Claim draw** appears for threefold repetition and the fifty-move rule, including when a specific intended move would qualify. Claiming ends the game without playing that move. Fivefold repetition, the 75-move rule, stalemate and insufficient material end the game automatically. Material detection covers bare kings, a lone bishop or knight against a bare king, and bishops confined to one square color with only kings remaining. Other dead positions such as permanently blocked pawn structures may go undetected.

## Editor

Open **Editor** from a game or puzzle to edit its current position. Select a piece and click squares to place it. Click the same piece again on the board to remove it, or use **Erase**. Set the turn and castling rights. Editing pieces clears the en passant target and halfmove clock. Copy the six-field FEN or paste one and choose **Load FEN**.

**Play solo** and **Play vs AI** validate the position and start a fresh history. FEN preserves counters and special move rights but cannot restore earlier repetitions. Leaving the editor via the navigation discards the draft.

## Puzzles

Open **Puzzles** to set a rating range and toggle optional tags. **Fork** and **Pin** include either tactic. Adding **Endgame** limits both to endgames. The popularity filter starts on. Uncheck it to search the entire [Lichess CC0 collection](https://database.lichess.org/#puzzles).

**Apply filters** starts a new set at a random point among the puzzles. **Next puzzle** advances through the matches without repeating. The browser requests up to 100 puzzles at a time and fetches more when 10 remain. **Filters** opens the settings again. **Cancel** returns to the current puzzle. **Reset** restores the defaults before applying.

Find the stored continuation after the highlighted setup move. **Hint** shows the next move. The app plays the replies. Use **Retry** to reset the puzzle or browse the moves already played.

**Play solo** and **Play vs AI** replace the game in Play with the displayed puzzle line up to the selected move. Starting against AI from either a puzzle or the editor gives you the side to move. The usual end-of-game rules still apply. The top navigation returns to your existing game or puzzle. Reloading the page clears both.

## Development

Use Node.js 22.18 or newer. To enable puzzles, download the [Lichess puzzle export](https://database.lichess.org/#puzzles) and run the importer once with Python 3.14 or newer. Both SQLite builds need FTS5.

```bash
npm ci
python3 scripts/puzzles.py /path/to/lichess_db_puzzle.csv.zst
npm run dev
```

- `npm test` runs the move-count, rules, puzzle and computer tests.
- `npm run check` checks TypeScript.
- `npm run build` checks types and builds the app and worker in `dist/`.

Vite serves `/api/puzzles` during development and preview. For deployment, serve `dist/` as static files and proxy `/api/puzzles` to `http://127.0.0.1:8787`. Run `npm run api` from the project root on the same host as the proxy. The API reads `data/puzzles.sqlite` and uses only Node built-ins. Keep the database outside the public directory.

The browser code uses `src/ui/`, `src/rules/`, and `src/engines/`. The standalone entry point supplies the view with presets from `src/engines/presets.ts`. Change an engine in the presets through the shared search contract.

Edit [the board config](public/config/board.json) to tune input, animations, colors and markers. Reload the page to apply changes. A built site reads the same config from `dist/config/board.json`. The canvas draws pieces from local SVG paths adapted from the project's Neo reference.

See the [project plan](docs/plan.md) and [agent guide](AGENTS.md).

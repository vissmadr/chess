# Chess

Play chess locally with a friend or against a computer in your browser. SolidJS handles the interface and Vite builds the app. All moves are computed in the browser. The board, editor, evaluation, analysis and openings work on static hosting. Puzzle search uses a small Node.js API with SQLite.

## Playing

Play either side directly on the board. **Flip board** changes the view without switching players.

Turn on **Computer** to reveal the controls. **Move** asks the computer to play one turn. **AI White** and **AI Black** each control one side automatically. Enable both to watch the computer play itself. Move is disabled while a turn is pending. If you request a move against an automatic opponent, it replies as usual. Turning Computer off stops play for both sides and keeps your **Difficulty** setting.

Turn on **Evaluation** to see estimated chances for White, a draw and Black in the bar. Hover over the bar to see all three percentages, including those too narrow to fit. Scores under the suggested moves are from White’s perspective. Hover over a move or focus it with the keyboard to preview it on the board. Click to play it. Empty slots are gray. Use **Time** to give the engine between 250 ms and 3000 ms per position in 50 ms steps. Longer searches can find deeper tactics. This setting is independent of **Difficulty**.

All six levels use **Lozza 12**, loaded when you request a move or an evaluation. Beginner, Easy and Normal sometimes choose a lower-ranked move. Hard, Expert and Master play without random variation. Normal is the default. The levels have no calibrated ratings. For endgame practice, Expert and Master are more reliable at finishing a win against a lone king.

The app includes the unmodified [Lozza 12 release](https://github.com/op12no2/lozza/releases/tag/v12.0) file `lozza12_256.js` and its [license](public/lozza/LICENCE.txt). The 679 KB worker embeds the 256-wide network and uses WebAssembly SIMD.

Click or tap a movable piece, then a legal destination. You can also hold briefly to pick it up or drag immediately. Dots show quiet moves and rings show captures, including en passant. Click or tap another movable friendly piece to switch selection. Clicking or tapping the selected piece again or any other square without a legal move clears the selection. Dropping anywhere other than a legal destination cancels the drag.

With the keyboard, Tab into the board, navigate with the arrow keys, and press Enter or Space to select a piece or make a move. Escape clears the selection. To castle, move the king two squares.

When a pawn reaches the last rank, choose a piece from the picker. The queen sits on the promotion square, followed by the knight, rook, bishop and cancel button toward the center of the board. Type **Q**, **N**, **R** or **B** to highlight a piece, or **X** or **C** to highlight **×**. Press **Enter** to confirm the highlighted choice. You can also cancel the move by clicking **×** or the board outside the picker.

The last move is highlighted in gold and a checked king in red. A trophy marks the winner. A draw shows ½ beside each player. Hover over ½ for the reason. **Undo** takes back one move in local play or returns to your previous turn against the computer. If you claimed a draw, Undo reopens the game at the same position. To restore the starting position, open **Editor**, choose **Initial** and close the panel.

Click any move to see the position after it. Use the four buttons under the record to jump to the beginning, step backward, step forward or jump to the end. Navigating history stops computer play. Playing a new move from there replaces the remaining moves.

**Claim draw** appears for threefold repetition and the fifty-move rule, including when a specific intended move would qualify. Claiming ends the game without playing that move. Fivefold repetition, the 75-move rule, stalemate and insufficient material end the game automatically. Material detection covers bare kings, a lone bishop or knight against a bare king, and bishops confined to one square color with only kings remaining. Other dead positions such as permanently blocked pawn structures may go undetected.

### Typing moves

The move field stays below the board. Click it, start typing a move or press **/** to focus it. A single legal match previews on the board. Press **Enter** to play. The field stays ready after a computer or puzzle reply.

Press **/** from the board to refocus the field without clearing your entry. **Escape** clears the field and releases focus. During promotion, **Escape** only clears the entry and leaves the picker open. The field is disabled during editing and coordinate training. After a game ends, you can still use [puzzle commands](#puzzles) with **Puzzles** open.

Use the notation from the move list or type the starting and ending squares. For example, try `e4`, `e5`, then `nf3`, pressing Enter after each move.

| Move | Examples |
| --- | --- |
| Pawn to e4 | `e4` or `e2e4` |
| King to g5 | `Kg5` or `kg5` |
| Knight to f3 | `Nf3` or `g1f3` |
| Capture | `exd5`, `ed5` or `Nxd5` |
| Castle kingside or queenside | `O-O` or `O-O-O`, also `oo` or `ooo` |
| Promote | `e8=Q`, `e8q` or `e7e8n` |

You can omit `x`, `=` and a final `+` or `#`. Lowercase piece letters work. If both a bishop and a b-file pawn can capture on c3, use `Bxc3` for the bishop and `bxc3` for the pawn, or type both squares.

You can also promote in two steps. Type the move without a piece, such as `e8` or `gxh8`, to preview the arrow. Press **Enter** to open the picker. Then type a letter such as `n` for knight and press **Enter** again.

If a move is illegal or ambiguous, the field gets a red border and the entry stays selected so you can type over it. When two knights can reach d2, for example, type `Nbd2` or `Nfd2` to choose by file.

## Analysis

Open **Analysis** to review the whole game, including moves ahead of the displayed position. White’s moves are on the left and Black’s on the right, with both scores in the middle. The graph grows upward when White gains ground and downward when Black does. Scores are in pawns from White’s perspective. **−M2** means Black can force mate in two.

Click a move or click and drag along the graph to visit positions on the board. With the graph focused, use the arrow keys to step through moves or Home and End to jump to either end. The gold line tracks the board. Hover over the graph to inspect another move without changing the board.

Bronze marks **Book**. These moves occur in strong games and passed an engine check when the book was built. The label is a guide to established play. A named line can also contain mistakes and traps. Analysis shows the most recent opening name and variation, including when you reach the position in a different move order.

Analysis skips searches inside book lines. Bronze dots on the center line without a score mark unevaluated positions. At a deviation, the engine evaluates both sides of the move to measure its cost.

Green marks **Best**, blue **Good**, yellow **Inaccuracy**, orange **Mistake** and red **Blunder**. Select a move to see its grade in words. Grades estimate how much the player’s chances dropped. Short searches can miss tactics.

**Time** ranges from 250 to 3000 ms per position and starts at 750 ms. Changing the time in either direction clears the scores and graph and restarts analysis from the beginning. A spinner marks the move being analyzed. Each score and graph point appears as the engine finishes. Close the panel to pause and reopen it to resume.

## Openings

Open **Openings** to explore the current board. Search by opening name, variation or ECO code. For example, try `Pirc`, `King’s Indian` or `B09`. When several lines share a name and length, the menu shows their last few moves.

| Mode | How to use it |
| --- | --- |
| Explore | Hover over a reply to preview it or click to play. The arrows step through history. **Load line** puts the selected variation on the board. |
| Practice | Choose a color and reproduce one exact line. The opponent plays the other side. |
| Reactions | Play against varied responses from the selected opening family. More frequent replies are more likely. |
| Development | Reach a target setup in any supported move order. |
| Repertoire | Choose **Personal Opening** for the mirrored kingside fianchetto against varied opponents. Other exercises cover specific decisions such as handling an early e5 in the Pirc. |
| Traps | Practice setting a trap or avoiding it, then review the tactical point. |

Choose **Start** to practice. **Hint** gives a move, **Take back** undoes a deviation and **Retry** starts again. **Change** returns to the choices. Closing Openings pauses replies. A computer move request ends the exercise. **Moves → Previous board** restores the line and orientation from before the session.

The explorer orders moves by game count. Bars show White wins, draws and Black wins. Hover for exact counts and move frequency. A dash means a catalog line or exercise includes the move without a recorded game in the sample. Bronze moves match the Analysis book.

The bundled data covers 3,865 lines from [Lichess openings](https://github.com/lichess-org/chess-openings) and 265,100 [Lichess broadcast games](https://database.lichess.org/#broadcasts) with both players rated 2200–2999. The sample includes online and over-the-board games from January 2020 through November 2026. See [data credits and licenses](public/openings/CREDITS.txt) and [rebuild instructions](docs/plan.md#opening-data).

## Coordinates

Turn on **Coordinates** to practice finding squares on the current board. Choose which files and ranks to include. For example, files **c** and **f** with rank **4** give you c4 and f4. Pieces start hidden. Check **Display pieces** to see the current position during practice.

The grid button above the board toggles small labels along the edges. Check **Coordinates map** in the panel to show the name of every square in its center. Large labels replace edge labels until you uncheck the option or close the panel. The grid button keeps its own setting.

Click a file or rank to toggle it. Hold and drag across either or both rows to apply the first button’s new state to every button you cross. Dragging back over a button keeps that state. You can clear both rows in one drag. **Start** and **Resume** stay disabled until you select at least one file and one rank.

Press **Start** and click the square named in the center of the board. The coordinate fades away in under a second. You can still answer after it disappears. With two or more squares selected, consecutive random targets always differ.

A hit flashes green and gives you the next target immediately. A miss flashes red and outlines the correct square in gold. The board ignores clicks until the highlights clear and the next target appears.

**Pause** stops the clock and lets you change files and ranks. **Resume** continues counting time, correct answers and misses. **Reset** clears the results and keeps the settings.

Turning on Coordinates stops computer play and applies a valid editor draft. Puzzle replies wait until you leave practice. Turning Coordinates off pauses the session and returns the board to play.

## Editor

Turn on the **Editor** panel to edit the current position. With **Select** active, drag either color to any square or click a piece to erase it. Dropping on an occupied square replaces its piece. Drop back on the starting square or outside the board to cancel.

Select a piece in the panel to preview it under the pointer. The outline shows where a click will place it. Click a matching piece on the board to remove it. Select the same panel piece again or choose **Select** to resume dragging.

Choose **White Move** or **Black Move** below the castling rights. Exactly one side stays checked. Editing pieces clears the en passant target and halfmove clock. Copy the six-field FEN or paste one to update the board immediately. A red border marks an invalid FEN.

Piece edits, **Clear**, **Initial** and FEN changes ease pieces in and out on the affected squares. Enable reduced motion or set `moveDurationMs` to zero in the [board config](public/config/board.json) for instant changes.

Turn off **Editor** to apply a valid position. If the FEN is invalid, turning off **Editor** discards the draft and restores the original board. **Move** and the AI side toggles also apply a valid position. A changed position starts a fresh history. FEN preserves counters and special move rights but cannot restore earlier repetitions.

## Puzzles

Open the **Puzzles** panel and choose **Load** for a built-in puzzle or **Filters** to set a rating range and toggle optional tags. **Fork** and **Pin** include either tactic. Adding **Endgame** limits both to endgames. The popularity filter starts on. Uncheck it to search the entire [Lichess CC0 collection](https://database.lichess.org/#puzzles).

**Personal Opening** finds puzzles where you have Bg2, Nf3 and pawns on g3 and d3 as White, or Bg7, Nf6 and pawns on g6 and d6 as Black. It works before and after castling, regardless of the opponent’s opening or move order. Use **Play as** to practice one color. Leave **Position** unset to include every game phase.

**Apply** starts a new set at a random point among the puzzles. **Next puzzle** advances through the matches. **Previous** takes you back to the start of the preceding puzzle in the same set. The browser requests up to 100 puzzles at a time and fetches more when 10 remain. **Filters** opens the settings again. **Cancel** returns to the current puzzle. **Reset** restores the defaults before applying.

With **Puzzles** open, type one letter in the move field and press **Enter**. You can do this even after checkmate.

| Entry | Action |
| --- | --- |
| `z` | Go to the previous puzzle |
| `x` | Retry the current puzzle |
| `c` | Load the first puzzle or go to the next one |

The commands follow the panel buttons. Close **Filters** to use `c`. Longer entries such as `c4` and `cxd5` still play moves.

Find the stored continuation after the highlighted setup move. **Hint** shows the next move. The app plays the replies while the panel is open. Closing it pauses replies and keeps the rating visible. Use **Retry** to reset the puzzle or browse the moves already played.

You can keep playing from any puzzle position. **Move** and the AI side toggles switch off automatic puzzle replies. **Previous board** in **Moves** restores the line you were playing before loading puzzles. Reloading the page clears the history.

## Development

Use Node.js 22.18 or newer. To enable puzzles, download the [Lichess puzzle export](https://database.lichess.org/#puzzles) and run the importer once with Python 3.14 or newer. Both SQLite builds need FTS5.

```bash
npm ci
python3 scripts/puzzles.py /path/to/lichess_db_puzzle.csv.zst
npm run dev
```

Rebuild any puzzle database created before the Personal Opening filter by rerunning the importer with the same export.

- `npm test` runs the move-count, rules, analysis, opening, puzzle and computer tests.
- `python3 -B -m unittest discover -s tests` tests the puzzle importer.
- `npm run check` checks TypeScript.
- `npm run build` checks types and builds the app and worker in `dist/`.

Vite serves `/api/puzzles` during development and preview. For deployment, serve `dist/` as static files and proxy `/api/puzzles` to `http://127.0.0.1:8787`. Run `npm run api` from the project root on the same host as the proxy. The API reads `data/puzzles.sqlite` and uses only Node built-ins. Keep the database outside the public directory.

The browser code uses `src/ui/`, `src/rules/`, and `src/engines/`. The standalone entry point supplies the view with presets from `src/engines/presets.ts`. Adjust search limits and variation in the presets.

Edit [the board config](public/config/board.json) to tune input, animations, colors and markers. Reload the page to apply changes. A built site reads the same config from `dist/config/board.json`. The canvas draws pieces from local SVG paths adapted from the project's Neo reference.

See the [project plan](docs/plan.md) and [agent guide](AGENTS.md).

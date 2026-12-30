# Chess

Play chess locally with a friend or against a computer in your browser. SolidJS handles the interface and Vite builds the app. All moves are computed in the browser. The board, editor, evaluation, openings and endgames work on static hosting. Puzzle search uses a small Node.js API with SQLite.

## Playing

Play either side directly on the board. **Flip board** changes the view without switching players.

The control panel reopens the last tab saved in your profile. Without a profile, the browser remembers it separately. If there’s no saved tab or it’s unavailable, the panel opens **Settings**. The tool icons run from left to right in one row. Hover over an icon or focus it to see its name.

| Icon | Controls |
| --- | --- |
| Evaluation | Game review and position evaluation |
| Programs | Woodpecker training with a local profile |
| Puzzles | Free practice and scheduled reviews |
| Endgames | Randomized practice as White with hints |
| Repertoire | Practice opening lines as White or Black |
| Explore | Opening moves and variations |
| Coordinates | Timed practice and the session heat map |
| Editor | Pieces, FEN and PGN |
| Settings | Board and piece appearance, night light, sound volume, engine, difficulty, calculation times and hotkeys |

Selecting the active icon again keeps the current view open. Select **Evaluation** to return to the game controls. Switching tools pauses practice. **Programs** always follows **Evaluation**. Without a profile, it shows how to get started. Local **Stats** stays fully expanded.

In **Settings**, click the rightmost square in the color row to switch between **2D** (default) and **3D** without changing the position. **Board tilt** below **Night light** sets the 3D view from 22° to 42° away from overhead. You can set the angle while playing in 2D. The browser remembers the style and angle. The 3D renderer loads on demand and switches back to 2D with a notice if WebGL 2 is unavailable or the graphics context is lost.

Select a swatch to change board colors. The first swatch restores the colors from the [board config](public/config/board.json). **Board brightness** ranges from 40% to 100% and defaults to 80%. **Piece brightness** ranges from 60% to 100% and defaults to 90%. Both sliders work independently and leave move highlights unchanged. **Piece size** ranges from 50% to 100%. The default of 90% keeps the original piece size.

Raise **Night light** to warm the entire page, including the board, panels and background. It starts at 20% and ranges from 0% (off) to 100%. All settings apply immediately and stay in this browser.

**Settings → Sound volume** starts at 80%. Set it to 0% to mute the board. Moves sound like a piece landing on wood. Captures have a sharp snap. Check sounds like a short, firm wooden knock. Castling, promotions, checkmate and draws have their own wooden sounds. History navigation stays silent.

To change a hotkey, open **Settings**, click a command below **Analysis time**, and press a key or key combination. Press **Backspace** or **Delete** to unbind it, or **Escape** to cancel. To reuse an assigned key, clear its current binding first. **Enter** always submits the move and **Escape** clears the field. **Confirm** defaults to **J**. While typing, unmodified chess notation characters take priority over shortcuts.

**Reset to defaults → Confirm** restores all Settings controls, including hotkeys, without changing your position, profile or training progress. The shortcuts below describe the defaults.

Press **Shift+R** to reload the page, even with the move field focused. The shortcut pauses during promotion and while editing FEN or PGN.

The number keys are reserved for tabs. **1** through **9** select the nine tools from left to right. **0** is reserved for a tenth tab. Pressing the current tool’s number keeps it open. These shortcuts pause while typing, using a drop-down or choosing a promotion.

Press **M** in Evaluation, Explore or Settings to have the selected engine play one turn at Master strength using **Bot move time**. This works with the move field focused and keeps both bot settings unchanged. Playing from an earlier position replaces the continuation.

On any tab, click either king or its **User** label beside the board to switch that side to **Bot**. Click again to take control. Enable both to watch the computer play itself. The filled circle marks the side to move.

Bots play in **Evaluation**, **Explore** and **Settings**. Other tabs pause them and keep your choices. You can set a bot while editing a position and switch to a play tab to have it move. Practice tabs handle their own replies. Reloading the page resets both sides to **User**.

In **Settings**, choose **Lozza 12** (default) or **Stockfish 19 Lite**. **Bot move time** gives the computer 500 ms per move by default, including Endgames hints and replies. **Analysis time** gives Evaluation 1500 ms per position by default. Both sliders range from 250 to 3000 ms in 50 ms steps. The browser remembers your engine, difficulty and both times.

**Settings → Difficulty** controls automatic bot moves. It defaults to Normal and stays selected when you switch engines. Lower levels allow mistakes even with a long calculation time. Stockfish uses its built-in [Skill Level](https://official-stockfish.github.io/docs/stockfish-wiki/Stockfish-FAQ.html). Lozza sometimes chooses a lower-ranked move. Higher levels do this less often and allow smaller mistakes. Both engines get the selected bot move time at every level. A forced reply can still come early. Master uses unrestricted strength within the time budget. These levels have no calibrated ratings.

The app serves the unmodified single-threaded JavaScript and WebAssembly files (1.87 MB total) from [stockfish@19.0.2](https://www.npmjs.com/package/stockfish/v/19.0.2) under [GPLv3](public/stockfish/Copying.txt). [Matching source and build instructions](https://github.com/nmrugg/stockfish.js/tree/v19.0.2). Serve `.wasm` as `application/wasm` and keep the license and source link with the deployment.

The app includes the unmodified [Lozza 12 release](https://github.com/op12no2/lozza/releases/tag/v12.0) file `lozza12_256.js` and its [license](public/lozza/LICENCE.txt). The 679 KB worker embeds the 256-wide network and uses WebAssembly SIMD.

Click or tap a piece, then a legal destination. You can also hold briefly to pick it up or drag immediately. Dots show quiet moves and rings show captures, including en passant. Click the selected piece again or an empty square without a legal move to clear the selection. Right-clicking the board suppresses the browser menu. To cancel a drag, press the right mouse button while holding the left button, even outside the board. Dropping on an illegal square also cancels the drag.

You can select or hold a piece during your opponent’s turn. When they move, the board shows your legal destinations. Click one or release the held piece there to play. Dropping early returns the piece without queuing a move. If the reply captures your piece or leaves it with no legal moves, the board clears the selection.

With the keyboard, Tab into the board, navigate with the arrow keys, and press Enter or Space to select a piece or make a move. Escape clears the selection. To castle, move the king two squares.

When a pawn reaches the last rank, choose a piece from the picker. The queen sits on the promotion square, followed by the knight, rook, bishop and cancel button toward the center of the board. Type **Q**, **N**, **R** or **B** to highlight a piece, or **X** or **C** to highlight **×**. Press **Enter** or **J** to confirm the highlighted choice. You can also cancel the move by clicking **×** or the board outside the picker.

Each player’s strip shows pieces captured since the first displayed position. The player ahead also sees the material difference. The last move is highlighted in gold and a checked king in red. A trophy marks the winner. A draw shows ½ beside each player. Hover over ½ for the reason. To restore the starting position, open **Editor**, choose **Initial** and switch to **Evaluation**.

Click any move to see the position after it. In Evaluation, drag along the graph to change positions. Practice panels with a move list also have four history buttons. Press `,` or `<` to step back one move and `.` or `>` to step forward. Hold either key to keep stepping, even with **Evaluation** closed or the move field focused. While you review earlier positions, bots keep their assignments and pause. They resume when you return to the latest position or play a move that replaces the remaining moves.

In Endgames, **Claim draw** appears for threefold repetition and the fifty-move rule, including when a specific intended move would qualify. Claiming ends the game without playing that move. Fivefold repetition, the 75-move rule, stalemate and insufficient material end the game automatically. Material detection covers bare kings, a lone bishop or knight against a bare king, and bishops confined to one square color with only kings remaining. Other dead positions such as permanently blocked pawn structures may go undetected.

### Typing moves

The move field below the board shows six characters at a time and scrolls as you type up to eight. Press **I** or click the field to start typing. Only the focused field accepts typed moves. A single legal match previews on the board. Press **Enter** or **J** to play. If the entry is illegal, incomplete or ambiguous, **J** clears it and keeps the field focused. After you play a move, the field stays focused for the next one, including after automatic replies.

You can start typing your next move while the opponent replies. In Puzzles, Programs, Endgames and Repertoire, the field waits until your turn to check and preview the move. Press **Enter** or **J** on your turn to play it. Pressing either key early keeps your text without queuing a move.

As you type, the first character that rules out every legal move turns red, along with any characters after it. In the starting position, `8` turns red immediately. In `aa`, only the second `a` turns red because the first could still lead to `a3` or `a4`.

The field accepts files `a`–`h`, ranks `1`–`8`, piece letters `KQRBN`, `O` or `0` for castling, `-`, `x`, `=`, `+` and `#`. Both uppercase and lowercase work. Use lowercase `r` for rook moves because **Shift+R** reloads the page. Other characters are ignored. The field disables text selection, copying, cutting and pasting.

Press **I** or click outside the field to leave it and clear your entry. Press **I** twice to start over. **Escape** clears the field and releases focus. During promotion, **Escape** only clears the entry and leaves the picker open. History shortcuts pause until you choose a promotion or cancel. The field is disabled during editing and coordinate training. The **S** shortcut for the active practice panel works immediately with or without focus, even after checkmate.

Use the notation from the move list or type the starting and ending squares. For example, try `e4`, `e5`, then `nf3`, pressing Enter or J after each move.

| Move | Examples |
| --- | --- |
| Pawn to e4 | `e4` or `e2e4` |
| King to g5 | `Kg5` or `kg5` |
| Knight to f3 | `Nf3` or `g1f3` |
| Capture | `exd5`, `ed5` or `Nxd5` |
| Castle kingside or queenside | `O-O` or `O-O-O`, also `oo` or `ooo` |
| Promote | `e8=Q`, `e8q` or `e7e8n` |

You can omit `x`, `=` and a final `+` or `#`. Lowercase piece letters work. If both a bishop and a b-file pawn can capture on c3, use `Bxc3` for the bishop and `bxc3` for the pawn, or type both squares.

You can also promote in two steps. Type the move without a piece, such as `e8` or `gxh8`, to preview the arrow. Press **Enter** or **J** to open the picker. Then type a letter such as `n` for knight and confirm again.

If **Enter** or the arrow button rejects a move, the field keeps the text and shows a red border. The next accepted character replaces the entry. When two knights can reach d2, for example, type `Nbd2` or `Nfd2` to choose by file.

## Evaluation

On the standard starting board, **Evaluation** shows the three most common approved book moves. The graph starts at **+0.21** for White, the [published Stockfish 16 evaluation at depth 50](https://www.scacco.it/data/attachments/12941/chess-960-yearbook-2025.pdf#page=18). The app converts that score to estimates of 22% White win, 61% draw and 17% Black win without running a search. Other starting positions, including puzzles and edited boards, show a score from White’s perspective and up to three suggested moves immediately.

Evaluation reviews the whole recorded game, including moves ahead of the displayed position. White’s moves are on the left and Black’s on the right. As you step through the game, the list keeps up to two rows visible on either side of the selected move. Color shows each move’s grade. The gold line and shaded area start at the left edge before the first move. Each played move adds one graded dot to the graph. The graph grows upward when White gains ground and downward when Black does.

The bar below the graph estimates the chances of a White win, draw and Black win for the displayed board. Higher percentages use brighter text. When no score is available yet, the bar keeps its previous proportions and hides the percentages. The graph reserves space for at least ten individual moves.

Click a move or click and drag along the graph to visit positions on the board. With the graph focused, use the arrow keys to step through moves or Home and End to jump to either end. The gold line tracks the board.

To try another continuation, select the position **before** the move you want to replace. Click **Variation** above the board or press **V**, then play either side as usual. The violet rim marks the temporary board. Violet marks in the move list show where the lines differ. For example, to compare 6.c4 with 6.c3, select Black’s fifth move, press **V** and play c4.

| In Evaluation | Default key | Action |
| --- | --- | --- |
| Variation / Resume | **V** | Start a variation or switch between lines. Each remembers its own position. |
| Discard | **Shift+V** | Drop the variation and return to the main line. |
| Make main | **Shift+M** | Replace the main line with the entire variation, including moves ahead of the cursor. |

Both lines share completed analysis and keep evaluating while you compare them. Using the variation controls to switch, discard or promote a line turns off both bots. **M** still plays one engine move. Leaving Evaluation returns to the main line and keeps your bot assignments. Use **Resume** when you come back. Loading a new game or practice line or refreshing the page clears the variation.

Bronze marks **Book**. These moves come from strong games or the personal repertoire and passed an engine check when the book was built. The label is a guide to established play. A named line can also contain mistakes and traps.

Evaluation checks each move against the book for the position it was played from. The book includes common positions from tournament games even when the move order falls outside the named openings and personal repertoire. A suggested **Book** move keeps that label in the played card, move list and graph, even if an earlier move left the book. For example, after 1.g4 the engine grades g4, and 1...d5 is Book. Bronze shading on the graph covers each stretch of Book moves.

Both suggestion rows show approved moves when available and use engine suggestions otherwise. The graph and outcome bar use stored Stockfish evaluations at depth 16 for Book moves. When play leaves the book, the selected engine evaluates the positions before and after the move. This can update the preceding position’s score while its Book label stays in place. The percentages estimate the chances from the board position. Explore shows historical game results.

The Evaluation move list and both rows of cards show a grade icon before each move. While Evaluation is open, the same icon appears at the upper right of the piece that just moved. It follows the selected move through history and stays hidden until the grade is ready. The cards use the same check (+) and checkmate (#) notation as the list. Two special grades can highlight the engine’s first choice wherever it appears. Steel blue **Great (!)** means the next best move would have cost at least 10 percentage points of expected score. Teal **Brilliant (!!)** means the opponent could take the moved piece and gain at least two pawns’ worth of material even after an immediate recapture. A sacrifice can qualify even if the opponent declined it. Both grades require a competitive position and a scored alternative that isn’t already clearly winning. These are local estimates independent of player rating.

Green marks **Best**, lighter green **Good**, yellow **Inaccuracy**, orange **Mistake** and red **Blunder**. The gold-bordered card on the left shows the played move and its grade. When there are no approved book moves and the engine ranked another move first, the next card shows that choice with its **Best**, **Great** or **Brilliant** grade. The remaining slots show close alternatives in engine order, even when you played the best move. A **Good** alternative costs less than five percentage points of expected score compared with the best move. If only one move meets that standard, it stands alone.

Evaluation uses the engine’s ranking from before your move. For **Book** suggestions it applies the same cutoff to approved alternatives using stored Stockfish scores for your side. Grades estimate how much the player’s chances dropped. Short searches can miss tactics.

The shorter row below the played move shows up to three replies for the side to move, strongest first. Each reply shows a grade icon and colored notation. In the opening, approved replies are ranked by score for that side. The engine shows its first choice and any **Good** alternatives that match its mate status. Rewinding to the standard starting position restores the opening suggestions and starting percentages while keeping the graded move list and graph available for navigation. The shorter row keeps a dark first card at the start, while replies load and after the game ends.

A ranked move keeps the same grade in the preview, played card, move list and graph. The graph and outcome bar use the score from that ranking. Playing the engine’s first choice preserves the displayed advantage, even if the next search estimates a different centipawn score. A forced mate, forced draw or game result takes precedence. For a move outside the ranking, the alternatives appear first. Evaluation uses the resulting position’s score to grade that move once the search finishes.

Evaluation scores up to eight positions at once, depending on how many processors the browser reports. You can keep playing or select any move while the engine runs. A spinning ring marks a search on an ungraded move. Known grades stay visible while the engine searches for replies. Muted moves and hollow graph markers are waiting for grades. Colors and suggestions appear as each move is graded.

Changing the engine or **Analysis time** in **Settings** clears cached results for the next review. Changing **Bot move time** keeps those results. Close the panel to pause and reopen it to resume with the scores already calculated.

## Explore

**Explore** follows the current board. Switch back to **Repertoire** to resume practice. Hover over a reply to preview it or click to play. The arrows step through history. **Load line** jumps to a variation from the King’s Indian Attack, King’s Indian Defense or Pirc Defense. To practice a variation, step back to a position you want to try and choose your color in Repertoire.

The explorer orders moves by game count. Bars show White wins, draws and Black wins. Hover for exact counts and move frequency. A dash means a catalog line or exercise includes the move without a recorded game in the sample. Bronze moves show book choices for the displayed position.

The bundled data covers 3,865 lines from [Lichess openings](https://github.com/lichess-org/chess-openings) and 265,100 [Lichess broadcast games](https://database.lichess.org/#broadcasts) with both players rated 2200–2999. The sample includes online and over-the-board games from January 2020 through November 2026. See [data credits and licenses](public/openings/CREDITS.txt) and [rebuild instructions](docs/plan.md#opening-data).

## Repertoire

**Repertoire** opens on the displayed position with **White** selected for the King’s Indian Attack. Choose **Black** to practice the King’s Indian Defense and Pirc. Switching colors keeps the position if it belongs to the new side’s repertoire, including the last move of a loaded variation. Otherwise it starts a new game. Reopening the panel resumes the same color and line. As White, try `Nf3`, `g3`, `d3` or `e4`. The opponent varies its replies. Move orders that reach the same position share the same continuations.

Below the buttons, the opening name and a short explanation follow the displayed position. During setup you’ll see the opening’s development plan. The title and explanation change when the opponent’s reply makes a variation relevant. After `1.Nf3 g6`, for example, the focus stays on the fianchetto until the center takes shape. Playing against **f4** in the Pirc can bring up **Pirc Defense · Austrian**. Rewind or play a different reply to see the name change.

To practice early attacks, try **Scholar’s Mate attempt** or **Early Bc4 fork** as Black in the Pirc. The first shows how to stop an attack on f7. The second shows how an exposed king on d1 can let your knight fork king and rook. As White, try **Loose e-pawn**, **Early h-pawn** or **Exposed rook** in the King’s Indian Attack. The last line starts with `1.Nf3 Nc6 2.g3` and shows how to exploit `6...b6` with `7.Nxe5 Nxe5 8.Bxa8`. Use **Explore → Load line** to pick one, rewind to the opponent’s move and switch to **Repertoire**.

A legal move outside the repertoire returns to its starting square and leaves history unchanged. The first miss highlights a piece to move. The second also highlights its destination. **Hint** reveals the same two steps. Other repertoire moves remain available.

Against the [Pirc 150 Attack](https://www.youtube.com/watch?v=LO1Tkje_qvk&t=192s), meet `4.Be3` or `4.f3` with `4...c6`. If White continues with the bishop and queen battery or adds `f3`, play `...b5` before committing the king. If White plays `5.a4` or `5.Nf3` after `4.Be3 c6`, develop with `...Bg7` instead. Already played `4...Bg7`? Against `5.Qd2`, try `5...c6` or `5...a6`.

In the [Classical King’s Indian](https://www.youtube.com/watch?v=bCmsHfrcBBc), try `5.Nf3 O-O 6.Be2 Na6 7.O-O e5`. After `8.d5`, the knight goes to c5 to attack e4. Against the Sämisch, Four Pawns and Averbakh setups, the hints favor an early `...c5` to challenge d4.

**Previous move** steps back one move at a time. Use **Evaluation** or **Explore** to revisit any position. On your turn, play a move to branch. On the opponent’s turn, use **Next move** to see the recorded reply, play a repertoire reply yourself or choose **Random reply**. Only playing a move replaces the continuation.

Your final move flashes the board green and a checkmark appears beside your color. Click or tap the board, press **S** or choose **Next line** to try a different opponent reply. The board returns to a shared position, usually just after your fourth move. For example, after `1.Nf3 d5 2.g3 Nf6 3.Bg2 e6 4.O-O`, Black can switch from `4...Be7` to `4...c5`. The earlier moves stay in history. After three follow-ups, or sooner if no alternatives remain, you play from the start again.

**New line** starts from scratch on the same side during practice. To keep playing the finished position on the board, switch to **Evaluation**. Closing Repertoire pauses practice. Reopen Repertoire and return to a repertoire position to resume.

Press **S** to start a new line when the position is outside your repertoire or to advance after the checkmark appears. During a line, hold `,` to rewind. Replaying a move repeats the recorded reply if it belongs to your repertoire. This includes replies from a line loaded in Explore and any you change during review or while practice is paused.

## Endgames

Open **Endgames** with the crown icon. Choose a theme and topic to start a random position immediately. You always play White and move first.

| Theme | Topics |
| --- | --- |
| Checkmates | Two rooks, queen, rook, two bishops, bishop and knight, queen against rook |
| Pawn | Winning and drawn king and pawn endings, intermediate and advanced wins and draws |
| Minor Piece | Bishop, knight, knight against bishop, knight or bishop against pawns |
| Rook | Winning and drawn rook endings, rook against pawns |
| Queen | Basic, defensive and advanced queen endings, queen against pawns |
| Imbalances | Rook against one or two minor pieces, queen against two rooks, basic and advanced imbalances |

The 29 topics draw from 145 [verified exercises](docs/endgames.md). Mirroring the files and rotating or reflecting pawnless positions gives 572 distinct starting boards. Each topic shuffles its exercises and cycles through each exercise’s layouts. The goal symbol follows the current position.

- **Hint** shows a best move on the board and in notation, including the promotion piece. Press it again to hide the move. When claiming a draw is best, use **Claim draw**.
- **Retry** or **Shift+S** restarts the same board. Use history to revisit a move and try another line.
- **Next position** deals another board from the same topic. When the board flashes green, press **S** to advance. This still works if you rewind to review your moves. You can also click or tap any square on the solved board. After a miss, **S** retries the same position.

A **#** requires checkmate. A **trophy** means win. A safe queen or rook against a bare king ends a winning exercise immediately. With defenders left, a queen or rook promotion finishes the exercise if the selected engine finds a forced mate for White and Black cannot immediately capture the promoted piece or claim a draw. Unresolved races stay in play. Stalemate counts as a miss for either attacking goal. A **½** accepts a draw or win. **Claim draw** appears when you can claim repetition or the fifty-move rule.

In **½** drills, aim to hold for eight moves of your own. From your eighth move onward, you get credit for holding the promotion corner with your lone king against a rook pawn, even if Black also has a bishop that cannot cover that corner. You also get credit from move eight if the engine rates Black’s advantage at 0.25 pawns or less. If Black can promote, the drill checks the reply before awarding credit.

After a serious blunder, the board flashes red on your move. Black then plays one reply so you can see the consequence. The drill stays stopped with both moves in history. In a win or checkmate exercise, this includes giving up the win for a draw. In a **½** exercise you can still draw, but allowing a winning reply can end the attempt immediately. For example, letting Black promote to a safe queen against your lone king costs the attempt unless you can claim a draw. Press **S** to retry or step back in history to try another move.

Hints and replies use the engine and **Bot move time** selected in **Settings**. Endgames ignores **Difficulty**. Lozza always searches for its best move and Stockfish uses maximum skill. Either engine can claim a draw. Endgames requires no tablebase or network connection. When a score suggests a blunder, the engine can spend another move’s time checking your alternatives. Timed evaluations can misjudge a position.

## Coordinates

Choose **White** or **Black** to practice with that side at the bottom. The prompt text matches the side at the bottom. Pause to change sides or modes. Closing Coordinates restores the game’s orientation.

**Both** is selected by default. It starts with White and switches sides every 12 answers. Hits and misses both count. Pausing keeps your place. **Reset** starts over as White. Flipping the board manually starts a fresh set of 12 on the new side.

- **Squares** starts selected. Click the exact square shown. Choosing files **c** and **f** with rank **4** gives you c4 and f4.
- **Files** shows a letter. For **f**, click anywhere in the column from f1 to f8.
- **Ranks** shows a number. For **4**, click anywhere in the row from a4 to h4.

The current position is visible by default. Uncheck **Display pieces** to practice on an empty board. The grid button above the board toggles small labels along the edges. **Coordinates map** shows each square’s name, file or rank in its center, depending on the mode. Large labels replace edge labels until you uncheck the option or close the panel. The grid button keeps its own setting.

Click a file or rank to toggle it. Hold and drag across either or both rows to apply the first button’s new state to every button you cross. Dragging back over a button keeps that state. **Start** and **Resume** require at least one selection in each visible row. Switching modes keeps your selections and ignores the hidden row.

Press **S** to start, pause or resume. Starting shows the target in the center of the board. It fades away in under a second. You can still answer after it disappears. With two or more targets selected, consecutive random targets always differ.

A hit flashes green and gives you the next target immediately. A miss flashes red and outlines the correct target in gold. In **Files** and **Ranks**, the highlights cover the whole column or row. After a miss, the board ignores clicks until the next target appears.

The heat map follows the board orientation and combines answers from both sides. A correct answer turns the target green. Consecutive hits on that target deepen the green. A miss turns the requested square, file or rank red until you get it right. Unselected targets are dimmed.

After a miss, the target gets five times the usual weight in each eligible draw. Its weight falls to three, then two, then one with each correct answer on that target. Each mode tracks its own targets for this session.

**Pause** stops the clock and lets you change the mode, files and ranks. **Resume** continues counting time, correct answers and misses. **Reset** clears the timer, scores, heat map and extra practice weights in every mode. It keeps your settings.

Turning on Coordinates pauses computer play and applies a valid editor draft. Puzzle replies wait until you return to the puzzle. Turning Coordinates off pauses the session and returns the board to play.

## Editor

Turn on the **Editor** panel to edit the current position. With no palette piece selected, drag either color to any square or click a piece to erase it. Dropping on an occupied square replaces its piece. Drop back on the starting square or outside the board to cancel.

Select a piece in the panel to preview it under the pointer. The outline shows where a click will place it. Click a matching piece on the board to remove it. Select the same panel piece again to resume dragging.

Choose **White Move** or **Black Move** below the castling rights. Exactly one side stays checked. Editing pieces clears the en passant target and halfmove clock.

Click **FEN** or **PGN** to select the text for copying or pasting. FEN shows the current position. PGN includes the moves up to the position you’re viewing and the starting FEN for custom setups.

Paste a six-field FEN to set a position or paste one PGN game or move list to replay its main line. The board and the other field update immediately. A red border marks invalid input.

**Initial** restores the starting position. Piece edits, **Clear** and changes to FEN or PGN ease pieces in and out on the affected squares. Enable reduced motion or set `moveDurationMs` to zero in the [board config](public/config/board.json) for instant changes.

Select another tool to apply a valid position. Invalid input leaves the original game intact. PGN restores the move history, including repetitions. Changing the position with FEN or board edits starts a fresh history.

## Puzzles

With no active puzzle, **Puzzles** opens directly to the filters. Choose **Apply** to start with the default 500–1500 rating range, or adjust the range and tags first. Group names turn gold when you select a filter. Expand a group to see your selections. **Fork** and **Pin** include either tactic. Adding **Endgame** limits both to endgames.

Every puzzle matching your filters can appear. In free practice and new programs, the initial draw weight rises smoothly with the [Lichess popularity score](https://database.lichess.org/#puzzles). Zero gives the base weight. Negative scores reduce it to 0.325× at −50 and 0.1× at −100. A score of 80 gets 1.28×, 90 gets 1.54× and 100 gets 2×. There’s no minimum play count. Scheduled reviews still follow their due dates.

**Personal Opening** finds puzzles where you have Bg2, Nf3 and pawns on g3 and d3 as White, or Bg7, Nf6 and pawns on g6 and d6 as Black. It works before and after castling, regardless of the opponent’s opening or move order. Use **Play as** to practice one color. Leave **Phase** unset to include every game phase.

**Apply** starts a new set at a random point among the puzzles. **Next puzzle** advances through the matches. **Previous** takes you back to the start of the preceding puzzle in the same set. The browser requests up to 100 puzzles at a time and fetches more when 10 remain. **Filters** opens the settings again. **Cancel** returns to the current puzzle. **Reset** restores the defaults before applying.

For spaced repetition, open a [profile](#profile-file) and enable **Mix in reviews** in Filters. Apply keeps your other filters and shuffles due puzzles among new ones. A full mix starts with 100 unseen puzzles, up to 60 previous solves and up to 40 misses. When few reviews are due, you get more new puzzles as a share of the set. Later pages continue with unseen puzzles. Apply again to start another mix. If a narrow filter has no unseen or due puzzles left, turn off reviews to practice any matching position.

A hint or wrong move brings a puzzle back as early as tomorrow. Clean solves on separate days move the next review out by 3, 7, 14, 30 and finally 90 days. Solving again on the same day keeps the existing schedule. There is no daily quota.

Reloading clears the free practice set and filters. Your profile keeps scores and review dates. Opening a puzzle and leaving it untouched has no effect on Stats.

On the opening screen, **Load** or **S** starts the current set without applying edits. Initially this set contains six built-in puzzles shuffled on page load. After solving a puzzle, press **S** with **Filters** closed to advance. To retry, press **Shift+S**. To keep your moves for review, hold `,` to return to the setup position.

Find the continuation after the highlighted setup move. If you have more than one way to deliver checkmate in one move, any of them solves the puzzle. The board border flashes green when you solve the puzzle and red on the first move that leaves the solution. **Hint** shows the next move. The app plays the replies while the panel is open. While waiting, you can select your next piece or start typing your move. Closing it pauses replies. Use **Retry** to reset the puzzle or browse the moves already played.

In **Puzzles** and **Programs**, click or tap any square after a red flash to restart the same puzzle. After a green flash, click or tap to advance when another puzzle is available. Close the practice panel to keep playing from the displayed position. Return to the practice tool to resume automatic replies. Reloading the page clears the history.

## Programs

With a [profile](#profile-file) open and the [local puzzle catalog](#development) installed, open **Programs**, adjust the settings and choose **Start program**. The settings stay fixed for the duration of the program. You work through the same positions four times, including clean solves. Compare solves, misses, accuracy and average solve time across passes.

The default set has 700 positions rated 500–1500, split evenly between White and Black. Each pass mixes 420 **Repertoire** middlegames (60%) with 280 **Endgames** (40%) and starts with **Any** at 0%.

- Adjust **Repertoire**, **Endgames** and **Any** in 10% steps. The sliders keep the total at 100%. For a 40/40/20 split, set **Any** to 20% and **Repertoire** to 40%. A 700-puzzle pass then has 280, 280 and 140 positions respectively.
- **Repertoire** draws from middlegames with your [Personal Opening setup](#puzzles). The exact move order can vary.
- **Endgames** draws from all endgame types. For a specific type, use **Puzzles → Filters → Endgame type**.
- **Any** draws randomly from the full rating range you selected, with no opening or phase restrictions. It can include repertoire positions and endgames. Each puzzle appears only once per pass.
- Choose 50–1,050 puzzles per pass and a daily goal of 25–150 completions. The default 100 completions a day gives you a four-week program. You can stop early each day or keep playing past the goal. Missed days never expire a set.
- Each new set prioritizes unseen matches. If needed, it includes previously played puzzles with the same filters. If there are too few distinct positions for a topic and color, adjust the settings and try again.
- Play the final answer yourself with **Programs** open. If the computer finishes the line or you finish while practice is paused, use **Retry** to finish the step. Finishing after a miss advances the pass and daily goal while preserving the miss. Once the completion is saved, **Next puzzle** or **S** advances even if you rewind to review the moves.
- Each pass repeats the saved order so consecutive appearances of a position are one full pass apart.
- Switch to **Puzzles** at any time for new puzzles or scheduled reviews. These attempts leave the program in place. Return to **Programs** and choose **Resume program** or press **S** after a reload or a change of position. An unfinished puzzle restarts from its setup move and keeps any saved hints and mistakes.

Only one program runs at a time. After four passes, **New program** reuses the previous split, set size, daily goal and rating range for a fresh set. Programs created before **Any** keep their original puzzles, order and progress with **Any** at 0%. To stop early, choose **End program → Confirm** at the bottom of Programs. Results stay in Stats. Starting another program replaces the pass comparison.

## Local progress

Run `npm run dev` as usual and open the localhost address. When the window has room for three columns, **Stats** sits to the left of the board and the controls sit to the right. The two panels share the same width and height and line up with the player strips. Long lists scroll inside the control panel. In narrower or shorter windows, Stats stays at full height above the controls. Scroll down to reach the controls. The **Programs** panel shows progress toward the full program, the current pass and today’s goal, followed by results by pass. The timer and session scores stay inside **Coordinates**.

**Stats** defaults to **Weekly**, which covers the last seven days including today. Choose **Today**, **Weekly** or **All time** at the top left. The name on the right of the Stats header comes from your profile. Every browser using this local project shares the same profile.

### Profile file

You can play without a profile. Stats stays dimmed and practice results are unsaved until you choose a file in the Stats header.

Click the **folder** button to open an existing profile or type a new file name to create one. Chess adds `.json` if needed. Progress saves directly to the chosen file. To edit the player name, change the `"name"` field in a text editor and refresh the page.

The dialog opens on the computer running Vite. Linux uses Zenity, macOS uses the system file picker and Windows uses Windows PowerShell. On Linux and macOS the dialog may ask to replace an existing file. Confirming only passes the path to Chess, which validates the profile and opens it without changing its contents. Choosing a profile reloads the board. Refresh other open tabs before playing there.

The app remembers the last file in `CHESS_PROFILE_PATH` in the project’s Git-ignored `.env.local`. Clear that setting and refresh to play without saving. If you move a profile, open it again with the folder button.

Keep personal profiles outside the public repository. Copy the JSON file to back up your training history, review schedule and program progress. Chess converts older profiles to the compact format on the next save. Each table lists its columns once, followed by one line per record.

Programs keep the puzzle IDs in order, with the original ratings and topics. Chess looks up each position and solution in `data/puzzles.sqlite` when you reach it. Keep the catalog for an active program. If a replacement catalog lacks a puzzle, restore the original catalog and choose **Reload program**, or choose **End program**. Stats works without the catalog.

### Reading Stats

- **New** and **Repeated** split attempts by whether you have played the puzzle before. Each attempt earns one result. A **Solve** means you finished without hints or wrong moves. Using **Hint** or playing a legal move outside the solution immediately records a **Miss**. Retry, rewinding and finishing later keep that same result on its original day.
- **Accuracy** is solves divided by solves plus misses. **Average time** uses solves only. In Puzzles and Programs, the clock runs only while the matching panel is open and the page is visible and focused.
- **Puzzles** includes both free practice and program attempts. Both update the free practice review schedule.
- **Endgames** counts one completion per start. You can rewind a failed line and still earn the completion. Retry starts a new attempt.
- **Repertoire** counts each practice line once when you play its final move as White or Black. Loading a finished line or replaying the finish after rewinding adds no credit.
- **Coordinates** records Squares with all files and ranks selected. The heading totals correct and missed answers across both sides for the selected period. Pause, Reset, closing the trainer or flipping the board ends a run. Resume starts a new run for stats while keeping the on-screen totals. The graph stacks green correct answers above red misses across both sides.

**Today**, **Weekly** and **All time** share one layout with separate graphs for puzzles, endgames, repertoire lines and coordinates. All four use the same time intervals, each with its own vertical scale and four evenly spaced gridlines including zero.

- **Today** shows the previous 23 hours and the current hour. The graph advances on the hour. Totals count only activity since local midnight.
- **Weekly** shows seven daily bars ending today. Totals cover all seven days.
- **All time** starts with the first puzzle attempt, completed endgame, completed repertoire line or recorded coordinate run and groups longer histories into at most ten bars.

Puzzle bars stack green solves above red misses. Gold bars count completed endgames or repertoire lines in their respective graphs. Hover or focus a bar to see its time range and results, including accuracy for puzzles and coordinates. Click or tap to keep the popup open. Select the same bar again, click outside or press Escape to dismiss it.

Stats keeps the last results visible during loading. If loading fails, use **Retry stats** or repeat the period selection. At local midnight the daily goal and today's results refresh automatically.

If a save fails, keep the tab open and choose **Retry save** when Vite is available. The tab holds pending results until saved. If you dismiss the message, the recovery button in the Stats header still offers the same action. File selection errors disappear after six seconds and leave the current profile in place.

## Development

Use Node.js 22.18 or newer. The six starter puzzles are bundled with the app.

```bash
npm ci
npm run dev
```

For puzzle search, download the [Lichess puzzle export](https://database.lichess.org/#puzzles) and run the importer once with Python 3.14 or newer. Both SQLite builds need FTS5.

```bash
python3 scripts/puzzles.py /path/to/lichess_db_puzzle.csv.zst
```

If your puzzle database predates numeric popularity scores, rerun the importer with the same export to rebuild it.

- `npm test` runs every `tests/*.test.mjs` file against the TypeScript source using Node’s built-in test runner.
- `python3 -B -m unittest discover -s tests` tests the puzzle importer.
- `npm run check` checks TypeScript.
- `npm run build` checks types, builds the app and copies the bundled worker and public assets into `dist/`.

Vite serves `/api/puzzles` during development and preview. For deployment, serve `dist/` as static files and proxy `/api/puzzles` to `http://127.0.0.1:8787`. Run `npm run api` from the project root on the same host as the proxy. The API reads `data/puzzles.sqlite` and uses only Node built-ins. Keep the database outside the public directory.

The Endgames catalog and goals live in `src/endgames/`. `src/ui/EndGames.tsx` requests hints and replies from the selected engine. The browser code uses `src/ui/`, `src/rules/`, `src/openings/` and `src/engines/`. The browser and API share puzzle filters and page types in `src/puzzles.ts`. The standalone entry point supplies the view with presets from `src/engines/presets.ts`. Adjust skill and move variation in the presets.

Edit [the board config](public/config/board.json) to tune input, animations, colors and markers. Reload the page to apply changes. A built site reads the same config from `dist/config/board.json`. The 2D canvas draws pieces from local SVG paths adapted from the project's Neo reference.

See the [project plan](docs/plan.md) and [agent guide](AGENTS.md).

# End Games positions

[End Games](../README.md#end-games) starts a shuffled exercise as White when you select a topic. Numbers below refer to the order in the [catalog](../src/endgames/catalog.ts), counting from one. Diagrams and notation here use the original placements. Practice also mirrors files and, when there are no pawns, rotates and reflects the entire position. The hint and reply moves follow the same transformation.

## What the public examples show

Chess.com’s [Endgames help](https://support.chess.com/en/articles/8708978-how-do-i-practice-endgames) confirms that Practice and Challenge share five positions. Basic access covers the first position of each topic. The full sequence of 145 boards could not be verified publicly. The following examples informed the local exercises.

| Public evidence | Local exercise |
| --- | --- |
| The [ChessGoals walkthrough](https://chessgoals.com/chesscom-endgame-trainer/) shows a knight using the opponent’s h-pawn to force mate. Its [Practice screenshot](https://i0.wp.com/chessgoals.com/wp-content/uploads/2021/06/Screen-Shot-2021-06-01-at-5.40.38-AM.png?resize=768%2C481&ssl=1) shows a win for a knight and pawn against two pawns in slot three. | **Knight vs Pawns 1** forces the pawn to block the king’s escape. **3** puts the white king on e3 and asks the knight to protect the g-pawn while the king advances. |
| A [discussion of Winning Rook Endings 1](https://www.chess.com/forum/view/endgames/can-someone-please-explain-this-simple-rook-endgame) describes the rook trapped ahead of its own a-pawn and an f-pawn that can dislodge the defending king. | **Winning Rook Endings 1** starts with the rook on a8. After f6+ and Kf7, Rh8 frees the pawn. Taking it allows a skewer. The verified defense uses checks. |

## Other positions to try

These are independent exercises based on chess theory. The linked lessons and practice collections establish the techniques. They do not establish which slots Chess.com uses for them.

| Theme | Examples |
| --- | --- |
| Checkmates | **Two Rooks Mate 2** uses the seventh rank to trap the king before Rb8#. **Queen vs Rook** progresses from a fork to a coordinated defense, as covered in [Master Endgame Checkmates](https://www.chess.com/lessons/master-endgame-checkmates). |
| Pawn | **Winning King and Pawn 1** requires a king move before pushing. **2** tests sixth-rank opposition. **5** rewards rook underpromotion when a queen would stalemate. **Advanced Wins 3** uses the [classic triangulation position](https://en.wikipedia.org/wiki/Triangulation_(chess)). See also [Pawn Endings](https://www.chess.com/lessons/pawn-endings-beginner-to-expert). |
| Minor Piece | **Bishop 2** holds the promotion corner against the wrong bishop. **3–5** add a bishop for the opponent. **Knight vs Bishop** gives the player each piece in turn. Compare the [bishop exercises](https://www.chess.com/blog/PaulyD81/endgame-practice-puzzles) and [Advanced Endgames](https://www.chess.com/lessons/advanced-endgames). |
| Rook | **Winning Rook Endings 2** builds the Lucena bridge. **Drawn Rook Endings 1** switches from the third rank to checks from behind, **2** checks from the side against a rook pawn and **3** uses the long side. See [Endgame Patterns](https://www.chess.com/lessons/endgame-patterns). |
| Queen | **Queen vs Pawns 2** lets the opponent promote and wins the new queen. **3** saves a draw by stalemate with a c-pawn. **4** defends with an a-pawn. See [queen against an advanced pawn](https://www.chess.com/blog/sputnick/queen-vs-pawn-about-to-promote-the-missing-link). |
| Imbalances | **Queen vs Two Rooks 1** coordinates both rooks to take the queen. **3** wins from the queen’s side. **Advanced Imbalances 4** uses two seventh-rank pawns against a queen. See [Playing with Material Imbalances](https://www.chess.com/lessons/playing-with-material-imbalances). |

## Winning King and Pawn 2

With White’s king on e6, the pawn on e5 and Black’s king on e8, White wins with either **1.Kf6** or **1.Kd6**. Both retreats to the fifth rank draw. [Inspect the start](https://lichess.org/analysis/standard/4k3/8/4K3/4P3/8/8/8/8_w_-_-_0_1).

After **1.Kf6 Kf8 2.e6**, [both Black moves lose](https://tablebase.lichess.ovh/standard?fen=5k2/8/4PK2/8/8/8/8/8_b_-_-_0_2). **2...Ke8** holds out for 19 more half-moves against fastest mate, compared with five after **2...Kg8**. The winning line continues with **3.e7 Kd7 4.Kf7 Kd6 5.e8=Q**. At move four, **4.e8=Q+? Kxe8** leaves bare kings. **4.Kf7** is the only win.

## Verification

The 145 base positions include 30 checkmates, 76 other wins and 39 draws. The [audit](../scripts/check-endgames.py) reads the original positions and lines directly from the app. It replays every move with python-chess, checks the FEN and algebraic notation, and checks the result after each move. For up to five pieces it uses [Syzygy](https://tablebase.lichess.ovh/tables/standard/) for the result and [Gaviota](https://tablebase.lichess.ovh/tables/standard/Gaviota/) to check that every losing defense delays mate as long as possible. For the eight larger starts it checks the [Lichess Syzygy main line](https://github.com/lichess-org/lila-tablebase#http-api) until five pieces remain. Those moves use distance to the next pawn move, capture or mate. A draw can have many equally valid defenses.

To repeat the audit, install the Python `chess` package and supply directories of Gaviota CP4 and Syzygy WDL and DTZ tables for the material in the examples. The last directory caches public main lines for six and seven pieces. The script requests any missing lines. The offline `npm test` suite replays the hints and replies on all 572 distinct boards, including the original positions.

```sh
python3 scripts/check-endgames.py /path/to/gaviota /path/to/syzygy /tmp/chess-mainlines
```

[three-piece.py](../scripts/three-piece.py) builds the compressed local table from Gaviota distances and cross-checks each result with Syzygy. Rebuilding needs the pawn, rook and queen versus king files in both directories.

```sh
python3 scripts/three-piece.py /path/to/gaviota /path/to/syzygy
```

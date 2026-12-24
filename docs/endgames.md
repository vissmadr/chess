# End Games positions

[Practice, Learn and Challenge](../README.md#end-games) use the same five starts per topic. Position numbers below count from one. The [catalog](../src/endgames/catalog.ts) stores the placements and moves from White’s perspective.

## What the public examples show

Chess.com’s [Endgames help](https://support.chess.com/en/articles/8708978-how-do-i-practice-endgames) confirms that Practice and Challenge share five positions. Basic access covers the first position of each topic. The full sequence of 145 boards could not be verified publicly. The following examples informed the local exercises.

| Public evidence | Local exercise |
| --- | --- |
| The [ChessGoals walkthrough](https://chessgoals.com/chesscom-endgame-trainer/) shows a knight using the opponent’s h-pawn to force mate. Its [Practice screenshot](https://i0.wp.com/chessgoals.com/wp-content/uploads/2021/06/Screen-Shot-2021-06-01-at-5.40.38-AM.png?resize=768%2C481&ssl=1) shows a win for a knight and pawn against two pawns in slot three. | **Knight vs Pawns 1** forces the pawn to block the king’s escape. **3** puts the white king on e3 and asks the knight to protect the g-pawn while the king advances. |
| A [discussion of Winning Rook Endings 1](https://www.chess.com/forum/view/endgames/can-someone-please-explain-this-simple-rook-endgame) describes the rook trapped ahead of its own a-pawn and an f-pawn that can dislodge the defending king. | **Winning Rook Endings 1** starts with the rook on a8. After f6+ and Kf7, Rh8 frees the pawn. Taking it allows a skewer. Learn shows the defense with checks instead. |

## Other positions to try

These are independent exercises based on chess theory. The linked lessons and practice collections establish the techniques. They do not establish which slots Chess.com uses for them.

| Theme | Examples |
| --- | --- |
| Checkmates | **Two Rooks Mate 2** moves a threatened rook across the board to continue the ladder. **Queen vs Rook** progresses from a fork to a coordinated defense, as covered in [Master Endgame Checkmates](https://www.chess.com/lessons/master-endgame-checkmates). |
| Pawn | **Winning King and Pawn 1** requires a king move before pushing. **5** rewards rook underpromotion when a queen would stalemate. **Advanced Wins 3** uses the [classic triangulation position](https://en.wikipedia.org/wiki/Triangulation_(chess)). See also [Pawn Endings](https://www.chess.com/lessons/pawn-endings-beginner-to-expert). |
| Minor Piece | **Bishop 2** holds the promotion corner against the wrong bishop. **3–5** add a bishop for the opponent. **Knight vs Bishop** gives the player each piece in turn. Compare the [bishop exercises](https://www.chess.com/blog/PaulyD81/endgame-practice-puzzles) and [Advanced Endgames](https://www.chess.com/lessons/advanced-endgames). |
| Rook | **Winning Rook Endings 2** builds the Lucena bridge. **Drawn Rook Endings 1** switches from the third rank to checks from behind, **2** checks from the side against a rook pawn and **3** uses the long side. See [Endgame Patterns](https://www.chess.com/lessons/endgame-patterns). |
| Queen | **Queen vs Pawns 2** lets the opponent promote and forces mate. **3** saves a draw by stalemate with a c-pawn. **4** defends with an a-pawn. See [queen against an advanced pawn](https://www.chess.com/blog/sputnick/queen-vs-pawn-about-to-promote-the-missing-link). |
| Imbalances | **Queen vs Two Rooks 1** coordinates both rooks to take the queen. **3** wins from the queen’s side. **Advanced Imbalances 4** uses two seventh-rank pawns against a queen. See [Playing with Material Imbalances](https://www.chess.com/lessons/playing-with-material-imbalances). |

## Verification

For positions with up to five pieces, the starting result and each successive position were checked against [Syzygy win, draw and loss tables](https://tablebase.lichess.ovh/tables/standard/). Larger positions use the [Lichess tablebase main line](https://github.com/lichess-org/lila-tablebase#http-api) through the training endpoint. A demonstrated line preserves the result for both sides. Other moves can work too.

The [tests](../tests/drills.test.mjs) replay the examples for both colors, check that each exercise stops at the intended point and cover key alternative moves. They run locally without probing tablebases. When changing a position, verify its result and continuation separately before updating the catalog. In play, deviations use the configured local engine at full strength, so the tablebase guarantee applies only to the verified lines.

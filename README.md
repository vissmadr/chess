# Chess

Play chess locally with a friend or against a computer in your browser. The rules and opponent are written in TypeScript. SolidJS handles the interface and Vite builds the app. No chess library, engine download or server is required.

## Playing

Choose **Two players**, **Play as White** or **Play as Black**. Switching players keeps the current game. The board faces you against the computer. Choose Easy, Normal or Hard to change its search depth and time budget.

Click or tap a movable piece, then a legal destination. You can also hold briefly to pick it up or drag immediately. Dots show quiet moves and rings show captures, including en passant. Select a different friendly piece to change selection. Dropping anywhere other than a legal destination cancels the drag.

With the keyboard, Tab into the board, navigate with the arrow keys, and press Enter or Space to select a piece or make a move. Escape clears the selection. To castle, move the king two squares. On promotion, choose a queen, rook, bishop or knight.

The last move is highlighted in gold and a checked king in red. **Undo** takes back one move in local play or returns to your previous turn against the computer. If you claimed a draw, Undo reopens the game at the same position. **New game** restores the starting position. **Position (FEN)** lets you copy the current position or load a six-field FEN. Computer play pauses while the dialog is open. Loading starts a fresh history. FEN preserves move counters and special move rights but cannot restore earlier repetitions.

**Claim draw** appears for threefold repetition and the fifty-move rule, including when a specific intended move would qualify. Claiming ends the game without playing that move. Fivefold repetition, the 75-move rule, stalemate and insufficient material end the game automatically. Material detection covers bare kings, a lone bishop or knight against a bare king, and bishops confined to one square color with only kings remaining. Other dead positions such as permanently blocked pawn structures may go undetected.

## Development

```bash
npm ci
npm run dev
```

- `npm test` runs the move-count, rules and computer tests.
- `npm run check` checks TypeScript.
- `npm run build` checks types and builds the app and worker in `dist/`.

Edit [the board config](public/config/board.json) to tune input, animations, colors and markers. Reload the page to apply changes. A built site reads the same config from `dist/config/board.json`. The canvas draws pieces from local SVG paths adapted from the project's Neo reference.

See the [project plan](docs/plan.md) and [agent guide](AGENTS.md).

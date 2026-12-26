# Project review · 26 December 2026

Inventory taken at `cb6b070`. On the next pass, rebuild the inventory from tracked and untracked project files, clear the checkmarks and record the starting commit. Resume at unchecked files and reconcile additions and deletions against Git before signing off.

For each directory, identify its owner and callers. Trace imports, public exports, data formats, CSS selectors, settings, documentation links and test fixtures back to active behavior. Remove obsolete paths and redundant tests together with their callers. Preserve supported profile data and cover the behavior that replaces deleted paths.

For large files, identify independent responsibilities and move them behind smaller interfaces when that simplifies the callers. Check state ownership, cancellation, failure handling and repeated work across module boundaries. Record concrete findings and verification here. Passing tests alone do not complete a review.

Scope includes project files, generated opening data and vendored assets. Exclude the human-only directory, Git and tool metadata, local settings, installed dependencies, import caches and build outputs.

## Findings and verification

Reviewed 168 files from the starting inventory. Three modules were removed. All 165 remaining files match the working tree inventory below. Each checkmark records review, including files that needed no edits.

- **Architecture and configuration** — Traced the app, server, test and script imports. Found no runtime import cycles or orphaned source modules. Verified all 19 CSS modules against callers, checked local Markdown links and checked the 105 lockfile records against package metadata and installed dependencies.
- **Board and tools** — Tool changes have one owner. Loading a line no longer selects a panel. Analysis carries its return position with the session. Capture lists stop at the displayed start. The model reader checks triangle indices, and a failed mesh download can be retried. Checked the seven sound offsets against the bundled 1.8-second WAV.
- **Rules, engines and Analysis** — Draw claims use the result instead of a separate snapshot. Stockfish keeps its own skill selection near the fifty-move limit. Analysis classifies moves once, groups forced searches and keeps one copy of exercise progress. Both bundled engines found mate in one. Checked escaped PGN names and older reports.
- **Progress and practice** — Moved pass scores from `PuzzleScores.tsx` to Woodpecker. Moved `stats-popup.ts` and `StatsPopup.module.css` into TrainingChart. Removed the unused preset GET handler. Verified saves stop on profile change, failed tab saves can be superseded, and three Programs visits make three report requests. Checked dismissible puzzle errors.
- **Openings and endgames** — The two scoring tools share UCI process handling. A cached rebuild reproduced both opening files byte for byte with 45 lines and 8,581 positions. Compared fresh scores on 10 Lozza and two Stockfish positions. The offline suite replays all 572 endgame boards. The full broadcast download, full engine rescore and optional independent tablebase audit were outside this pass.
- **Browser** — Headless Electron with temporary data covered all ten tools, nine without a profile, chart periods and popups, a saved preset, keyboard promotion, history, practice, Analysis rejection and solve, board restoration and 3D download recovery. Checked Stats alignment at 1400 × 940, Endgames actions at 320 × 680 and page width at 390 × 844.
- **Verification** — Passed `npm run check`, `npm run build`, `npm test`, two Python importer tests and `git diff --check`. All 236 Node tests also passed in a single process in both Europe/Sofia and America/New_York.

## File inventory

### Project root

- [x] `.gitignore`
- [x] `AGENTS.md`
- [x] `README.md`
- [x] `index.html`
- [x] `package-lock.json`
- [x] `package.json`
- [x] `tsconfig.json`
- [x] `vite.config.ts`

### docs

- [x] `docs/endgames.md`
- [x] `docs/plan.md`

### docs/development

- [x] `docs/development/codestyle.md`
- [x] `docs/development/design.md`
- [x] `docs/development/review.md`

### public/config

- [x] `public/config/board.json`

### public/lozza

- [x] `public/lozza/LICENCE.txt`
- [x] `public/lozza/lozza12_256.js`

### public/openings

- [x] `public/openings/CREDITS.txt`
- [x] `public/openings/lines.json`
- [x] `public/openings/positions.json`

### public/stockfish

- [x] `public/stockfish/Copying.txt`
- [x] `public/stockfish/stockfish-19-lite-single.js`
- [x] `public/stockfish/stockfish-19-lite-single.wasm`
- [x] `public/stockfish/worker.js`

### scripts

- [x] `scripts/book-evaluations.mjs`
- [x] `scripts/broadcasts.mjs`
- [x] `scripts/check-endgames.py`
- [x] `scripts/opening-scores.mjs`
- [x] `scripts/opening-stats.mjs`
- [x] `scripts/openings.mjs`
- [x] `scripts/puzzles.py`
- [x] `scripts/repertoire.mjs`

### server

- [x] `server/api.ts`
- [x] `server/local.ts`
- [x] `server/profile-dialog.ts`
- [x] `server/profile-selection.ts`
- [x] `server/profile.ts`
- [x] `server/program.ts`
- [x] `server/progress.ts`
- [x] `server/puzzles.ts`
- [x] `server/replace-file.ts`
- [x] `server/stats.ts`

### src

- [x] `src/editor-presets.ts`
- [x] `src/main.tsx`
- [x] `src/pgn.ts`
- [x] `src/program.ts`
- [x] `src/progress.ts`
- [x] `src/puzzle-line.ts`
- [x] `src/puzzles.ts`
- [x] `src/tools.ts`

### src/endgames

- [x] `src/endgames/catalog.ts`
- [x] `src/endgames/drills.ts`

### src/engines

- [x] `src/engines/presets.ts`
- [x] `src/engines/search-worker.ts`
- [x] `src/engines/search.ts`
- [x] `src/engines/types.ts`
- [x] `src/engines/uci.ts`

### src/openings

- [x] `src/openings/ideas.ts`
- [x] `src/openings/index.ts`
- [x] `src/openings/training.ts`

### src/rules

- [x] `src/rules/board-position.ts`
- [x] `src/rules/fen.ts`
- [x] `src/rules/game.ts`
- [x] `src/rules/index.ts`
- [x] `src/rules/move-input.ts`
- [x] `src/rules/moves.ts`
- [x] `src/rules/notation.ts`
- [x] `src/rules/position.ts`

### src/ui

- [x] `src/ui/Coordinates.module.css`
- [x] `src/ui/Coordinates.tsx`
- [x] `src/ui/Editor.tsx`
- [x] `src/ui/EditorPresets.module.css`
- [x] `src/ui/EditorPresets.tsx`
- [x] `src/ui/EndGames.module.css`
- [x] `src/ui/EndGames.tsx`
- [x] `src/ui/ErrorNotice.module.css`
- [x] `src/ui/ErrorNotice.tsx`
- [x] `src/ui/GameView.module.css`
- [x] `src/ui/GameView.tsx`
- [x] `src/ui/History.tsx`
- [x] `src/ui/Icon.tsx`
- [x] `src/ui/MoveInput.module.css`
- [x] `src/ui/MoveInput.tsx`
- [x] `src/ui/PieceList.module.css`
- [x] `src/ui/Pieces.tsx`
- [x] `src/ui/PlayerStrip.module.css`
- [x] `src/ui/PlayerStrip.tsx`
- [x] `src/ui/Settings.module.css`
- [x] `src/ui/Settings.tsx`
- [x] `src/ui/ToolPanel.tsx`
- [x] `src/ui/attempts.ts`
- [x] `src/ui/computer.ts`
- [x] `src/ui/coordinate-training.ts`
- [x] `src/ui/editor-draft.ts`
- [x] `src/ui/editor-presets.ts`
- [x] `src/ui/local-progress.ts`
- [x] `src/ui/material.ts`
- [x] `src/ui/page.css`
- [x] `src/ui/progress.ts`
- [x] `src/ui/scores.ts`

### src/ui/analysis

- [x] `src/ui/analysis/Analysis.module.css`
- [x] `src/ui/analysis/Analysis.tsx`
- [x] `src/ui/analysis/AnalysisInsights.tsx`
- [x] `src/ui/analysis/analysis-file.ts`
- [x] `src/ui/analysis/analysis-patterns.ts`
- [x] `src/ui/analysis/analysis-report.ts`

### src/ui/board

- [x] `src/ui/board/Board.module.css`
- [x] `src/ui/board/Board.tsx`
- [x] `src/ui/board/PromotionPicker.tsx`
- [x] `src/ui/board/board.wav`
- [x] `src/ui/board/brightness.ts`
- [x] `src/ui/board/canvas.ts`
- [x] `src/ui/board/config.ts`
- [x] `src/ui/board/geometry.ts`
- [x] `src/ui/board/piece-art.ts`
- [x] `src/ui/board/piece-transitions.ts`
- [x] `src/ui/board/pointer.ts`
- [x] `src/ui/board/sounds.ts`

### src/ui/board/three

- [x] `src/ui/board/three/models.ts`
- [x] `src/ui/board/three/scene.ts`
- [x] `src/ui/board/three/staunton.bin`

### src/ui/evaluation

- [x] `src/ui/evaluation/Evaluation.module.css`
- [x] `src/ui/evaluation/Evaluation.tsx`
- [x] `src/ui/evaluation/EvaluationGraph.tsx`
- [x] `src/ui/evaluation/MoveGradeIcon.tsx`
- [x] `src/ui/evaluation/OutcomeBar.module.css`
- [x] `src/ui/evaluation/OutcomeBar.tsx`
- [x] `src/ui/evaluation/game-evaluation.ts`

### src/ui/openings

- [x] `src/ui/openings/OpeningBook.tsx`
- [x] `src/ui/openings/OpeningExplorer.module.css`
- [x] `src/ui/openings/OpeningExplorer.tsx`
- [x] `src/ui/openings/Openings.module.css`
- [x] `src/ui/openings/Openings.tsx`

### src/ui/puzzles

- [x] `src/ui/puzzles/Practice.tsx`
- [x] `src/ui/puzzles/PuzzleFilters.module.css`
- [x] `src/ui/puzzles/PuzzleFilters.tsx`
- [x] `src/ui/puzzles/Woodpecker.module.css`
- [x] `src/ui/puzzles/Woodpecker.tsx`
- [x] `src/ui/puzzles/puzzle-set.ts`
- [x] `src/ui/puzzles/puzzle.ts`
- [x] `src/ui/puzzles/starter-puzzles.ts`

### src/ui/stats

- [x] `src/ui/stats/Stats.module.css`
- [x] `src/ui/stats/Stats.tsx`
- [x] `src/ui/stats/TrainingChart.module.css`
- [x] `src/ui/stats/TrainingChart.tsx`

### tests

- [x] `tests/analysis.test.mjs`
- [x] `tests/board.test.mjs`
- [x] `tests/chess.test.mjs`
- [x] `tests/drills.test.mjs`
- [x] `tests/editor-presets.test.mjs`
- [x] `tests/endgame-lines.mjs`
- [x] `tests/engines.test.mjs`
- [x] `tests/evaluation.test.mjs`
- [x] `tests/fixtures.mjs`
- [x] `tests/opening-fixtures.mjs`
- [x] `tests/openings.test.mjs`
- [x] `tests/profile.test.mjs`
- [x] `tests/program.test.mjs`
- [x] `tests/progress-fixtures.mjs`
- [x] `tests/progress.test.mjs`
- [x] `tests/puzzles.test.mjs`
- [x] `tests/repertoire.test.mjs`
- [x] `tests/save-queue.test.mjs`
- [x] `tests/stats.test.mjs`
- [x] `tests/test_puzzles.py`
- [x] `tests/training.test.mjs`

# Project review · 24 December 2026

Started at `7d17027` with a clean working tree. On the next pass, rebuild the inventory from tracked and untracked project files, clear the checkmarks and record the starting commit. Resume at unchecked files and reconcile additions and deletions against Git before signing off.

For each directory, identify its owner and callers. Trace imports, public exports, data formats, CSS selectors, settings, documentation links and test fixtures back to active behavior. Remove obsolete paths and redundant tests together with their callers. Preserve supported profile data and cover the behavior that replaces deleted paths.

For large files, identify independent responsibilities and move them behind smaller interfaces when that simplifies the callers. Check state ownership, cancellation, failure handling and repeated work across module boundaries. Record concrete findings and verification here. Passing tests alone do not complete a review.

Scope includes project files, generated opening data and vendored assets. Exclude the human-only directory, Git and tool metadata, local settings, installed dependencies, import caches and build outputs.

## Findings and verification

All 146 files matched the final Git inventory. The review combined source inspection, tracing callers and automated checks. Generated data, the lockfile and vendored code were checked through their formats, rebuilds or consumers.

- **Root and docs** — Checked package scripts, the 105 lockfile records, installed direct dependencies, TypeScript scope, Vite hooks, module reachability, named imports, CSS module references and local Markdown links. The remaining two dependency cycles involve type-only imports. Neither produces a runtime cycle.
- **Game and board** — Move generation shares check detection with game status. Both sides share six compiled piece shapes. Coordinate training follows the selected tool and pauses on exit. Board and keyboard input now agree on when an automatic puzzle reply is pending.
- **Evaluation and Analysis** — Evaluation starts at the first displayed snapshot, including after a puzzle setup move. A rejected promotion closes the picker and keeps the position. PGN parsing accepts an attached asterisk and comments ending in a carriage return. Analysis search and file validation share position order. Practice stops gathering examples after five distinct positions.
- **Local progress** — Calendar requests a month and receives daily counts. Summary queries omit unused coordinate speed records and combine both sides. Program step identifiers live with the attempts that store them. Profile formats and migration remain intact.
- **Public assets and tools** — Exercised the bundled Lozza worker. Regenerated the opening files using cached TSVs, counts and scores. Both matched byte for byte, covering 41 lines and 8,538 positions. Downloading the broadcast archives and rescoring the entire book were outside this check.
- **Browser** — Used a temporary profile with the production bundle in headless Electron. Checked the nine tools, Calendar, coordinate pause and resume, drills, Previous board, paired Undo, puzzle replies, saving and Evaluation. Stats and the lower king aligned at 1400 × 940. The page fit at 390 × 844. A separate Analysis check rejected a knight promotion and accepted a queen on retry.
- **Tests** — Passed `npm run check`, `npm run build`, `npm test`, both Python importer tests and `git diff --check`. All 191 Node tests passed in a single process in both Europe/Sofia and America/New_York.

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

### scripts

- [x] `scripts/broadcasts.mjs`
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

- [x] `src/drills.ts`
- [x] `src/main.tsx`
- [x] `src/pgn.ts`
- [x] `src/program.ts`
- [x] `src/progress.ts`
- [x] `src/puzzle-line.ts`
- [x] `src/puzzles.ts`

### src/engines

- [x] `src/engines/lozza-uci.ts`
- [x] `src/engines/lozza.ts`
- [x] `src/engines/presets.ts`
- [x] `src/engines/search-worker.ts`
- [x] `src/engines/types.ts`

### src/openings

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

- [x] `src/ui/Computer.tsx`
- [x] `src/ui/Coordinates.module.css`
- [x] `src/ui/Coordinates.tsx`
- [x] `src/ui/Drills.tsx`
- [x] `src/ui/Editor.tsx`
- [x] `src/ui/ErrorNotice.module.css`
- [x] `src/ui/ErrorNotice.tsx`
- [x] `src/ui/GameView.module.css`
- [x] `src/ui/GameView.tsx`
- [x] `src/ui/History.tsx`
- [x] `src/ui/Icon.tsx`
- [x] `src/ui/MoveInput.module.css`
- [x] `src/ui/MoveInput.tsx`
- [x] `src/ui/PlayerStrip.module.css`
- [x] `src/ui/PlayerStrip.tsx`
- [x] `src/ui/Settings.module.css`
- [x] `src/ui/Settings.tsx`
- [x] `src/ui/ToolPanel.tsx`
- [x] `src/ui/attempts.ts`
- [x] `src/ui/coordinate-training.ts`
- [x] `src/ui/editor-draft.ts`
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

### src/ui/evaluation

- [x] `src/ui/evaluation/Evaluation.module.css`
- [x] `src/ui/evaluation/Evaluation.tsx`
- [x] `src/ui/evaluation/EvaluationGraph.tsx`
- [x] `src/ui/evaluation/MoveGradeIcon.tsx`
- [x] `src/ui/evaluation/OutcomeBar.module.css`
- [x] `src/ui/evaluation/OutcomeBar.tsx`
- [x] `src/ui/evaluation/game-evaluation.ts`

### src/ui/board

- [x] `src/ui/board/Board.module.css`
- [x] `src/ui/board/Board.tsx`
- [x] `src/ui/board/PromotionPicker.tsx`
- [x] `src/ui/board/brightness.ts`
- [x] `src/ui/board/canvas.ts`
- [x] `src/ui/board/config.ts`
- [x] `src/ui/board/geometry.ts`
- [x] `src/ui/board/piece-art.ts`
- [x] `src/ui/board/piece-transitions.ts`
- [x] `src/ui/board/pointer.ts`

### src/ui/openings

- [x] `src/ui/openings/OpeningBook.tsx`
- [x] `src/ui/openings/OpeningExplorer.module.css`
- [x] `src/ui/openings/OpeningExplorer.tsx`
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

- [x] `src/ui/stats/Calendar.module.css`
- [x] `src/ui/stats/Calendar.tsx`
- [x] `src/ui/stats/PuzzleScores.tsx`
- [x] `src/ui/stats/Stats.module.css`
- [x] `src/ui/stats/Stats.tsx`
- [x] `src/ui/stats/StatsPopup.module.css`
- [x] `src/ui/stats/TrainingChart.module.css`
- [x] `src/ui/stats/TrainingChart.tsx`
- [x] `src/ui/stats/stats-popup.ts`

### tests

- [x] `tests/analysis.test.mjs`
- [x] `tests/board.test.mjs`
- [x] `tests/chess.test.mjs`
- [x] `tests/drills.test.mjs`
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

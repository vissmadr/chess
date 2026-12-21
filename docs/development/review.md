# Project review · 21 December 2026

Started at `bd21e96` with the compact profile and file dialog changes in the working tree. The inventory covers 132 project files. The checkmarks include automated checks for imports, styles, data and documentation. Manual review focused on profile storage, Programs and practice. On the next pass, rebuild the inventory from tracked and untracked project files, clear the checkmarks and record the starting commit. Resume at unchecked files and reconcile additions and deletions against Git before signing off.

For each directory, identify its owner and callers. Trace imports, public exports, data formats, CSS selectors, settings, documentation links and test fixtures back to active behavior. Remove obsolete paths and redundant tests together with their callers. Preserve supported profile data and cover the behavior that replaces deleted paths.

For large files, identify independent responsibilities and move them behind smaller interfaces when that simplifies the callers. Check state ownership, cancellation, failure handling and repeated work across module boundaries. Record concrete findings and verification here. Passing tests alone do not complete a review.

Scope includes project files, generated opening data and vendored assets. Exclude the human-only directory, Git and tool metadata, local settings, installed dependencies, import caches and build outputs.

## Stats and layout follow-up · 22 December 2026

- The three-column layout now starts at 75rem wide and 41rem tall. At 1024 × 768 the old minimum panel height extended Stats and Settings 172 pixels below the lower player strip. Stats now stacks above the tools when the window is too small. Checked both layout boundaries, mobile portrait and landscape, and 100%, 110%, 120%, 125% and 150% zoom in Electron. In the three-column cases, the bottom edges were within half a CSS pixel of the lower king icon. Opening and closing every tool kept header heights and gaps stable.
- With a delayed local progress response, three rapid month clicks now move three months. A temporary SQLite-backed profile verified date counts, coordinate totals and retries after a failed request in either direction. Same-month refreshes retain the focused calendar date. Empty chart intervals omit the accuracy line.
- Verified live board and piece brightness independently on the canvas, then reloaded to confirm both values and the selected preset persisted. Also checked the Night light overlay and its saved value.

## Findings and checks

- **Profiles.** Tested version 1 migration, version 2 round trips, column order, invalid rows, pending attempts, save retries and temporary file cleanup. An external file replacement could send an old tab’s result to another player. The store now refreshes the profile before checking the token and checks for file changes again before replacement. The check does not lock the file against simultaneous writers.
- **Programs.** A new catalog rating outside the search limits could block a saved puzzle and stop later lookups during migration. The indexed lookup now retrieves only the position and moves. Tested with a temporary SQLite catalog containing a missing ID and ratings above the search limit. Checked migration of an active hint, saved line cleanup and rejection of saved lines on ended programs.
- **Puzzles.** Free practice keeps the queue and filters in memory. Confirmed that untouched puzzles leave the file unchanged. Verified that a failed download can be retried from the last puzzle and that review searches detect a changed profile.
- **Desktop and browser.** Opened and canceled the real Zenity dialog under headless Wayland. Used a temporary profile, the local catalog and the production build in headless Electron. Simulated a dialog error and checked that Stats and its last row stayed in place. Tested filtered practice, a 700-puzzle program, hint and reload, missing ID recovery, one-step advancement, ending a program, Calendar, drills, Previous board, coordinates, move entry, worker evaluation, analysis and narrow layout. Windows and macOS pickers were outside the Linux test environment.
- **Project checks.** Checked dependency versions, local Markdown links and anchors, module references, rules dependencies and CSS module selectors. Regenerated the opening book from cached TSVs, counts and scores in a temporary directory. Both shipped JSON files matched byte for byte. Exercised the bundled Lozza worker without changing the distribution.
- **Automated checks.** Ran `npm run check`, `npm run build`, `npm test` and `python3 -B -m unittest discover -s tests`. All 155 Node tests passed in a single process in both the local time zone and America/New_York. Both Python tests passed.

### Earlier review at `588d26e`

- **Root and docs.** Checked entry points, TypeScript scope, Vite middleware, package scripts, installed dependencies and all 104 lockfile records. Verified local Markdown targets and anchors. Removed the empty root `config/` and `resources/` directories and the obsolete empty `src/engines/stockfish/` directory.
- **Rules and engines.** Separated notation from game state and the UCI protocol from move selection. Replay now looks up each UCI move once. Claims, clocks and engine choices share the pawn move and capture rule. A gap in a MultiPV report invalidates the remaining alternatives until the next first rank.
- **Assets and scripts.** Kept the licensed Lozza distribution intact and tested its worker protocol. Rebuilt opening data from cached sources, statistics and scores. Both generated files matched byte for byte. Checked the scorer on nine positions. The opening tests share a fixture and separate training behavior from repertoire content. The importer tests exercise the personal opening filter.
- **Board and panels.** Separated pointer state, geometry, promotion controls, player strips and graph rendering. A drag released outside the board uses the release position. Checked CSS module references and exports against their consumers. Retained the documented default for board configs without a promotion duration.
- **Puzzles and progress.** Separated free practice paging from move handling, the save queue from Stats, and reporting queries from result writes. Removed the unused coordinate duration from summaries and the completion flag from new drill results. Older failed attempts stay excluded. Verified bookmark replay, save retries, stale tabs and cleanup after failed file replacement.
- **Browser.** Used the production build, a temporary local profile and Electron at 1400 × 940 and 390 × 844. Exercised tap, drag, capture, Undo, flip, engine analysis, puzzles, drills, history restoration, calendar navigation, promotion, openings and narrow layout. Simulated file dialog, save and calendar failures. Compared Stats and row bounds before and after the dialog error, checked manual dismissal and timeout, and retried failed saves and calendar requests.
- **Automated checks.** Ran `npm run check`, `npm test`, `npm run build` and `python3 -B -m unittest discover -s tests`. The Node suite also passed in a single process, covering 148 tests. Both Python tests passed.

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
- [x] `src/ui/ToolPanel.tsx`
- [x] `src/ui/attempts.ts`
- [x] `src/ui/coordinate-training.ts`
- [x] `src/ui/editor-draft.ts`
- [x] `src/ui/local-progress.ts`
- [x] `src/ui/material.ts`
- [x] `src/ui/page.css`
- [x] `src/ui/progress.ts`

### src/ui/analysis

- [x] `src/ui/analysis/Analysis.module.css`
- [x] `src/ui/analysis/Analysis.tsx`
- [x] `src/ui/analysis/AnalysisGraph.tsx`
- [x] `src/ui/analysis/Evaluation.module.css`
- [x] `src/ui/analysis/Evaluation.tsx`
- [x] `src/ui/analysis/SearchTime.tsx`
- [x] `src/ui/analysis/game-analysis.ts`
- [x] `src/ui/analysis/scores.ts`

### src/ui/board

- [x] `src/ui/board/Board.module.css`
- [x] `src/ui/board/Board.tsx`
- [x] `src/ui/board/PromotionPicker.tsx`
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
- [x] `src/ui/stats/TrainingChart.module.css`
- [x] `src/ui/stats/TrainingChart.tsx`

### tests

- [x] `tests/analysis.test.mjs`
- [x] `tests/board.test.mjs`
- [x] `tests/chess.test.mjs`
- [x] `tests/drills.test.mjs`
- [x] `tests/engines.test.mjs`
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

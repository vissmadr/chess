# Project review · December 2026

The review covered 84 original files and the three files introduced during the pass, including this checklist. One obsolete test configuration was removed.

- Rebuilt both opening files from cached inputs and compared them byte for byte. Checked the vendored engine at its worker and UCI boundaries and preserved its source and license.
- Checked puzzle filters against the local search index, replayed sampled solutions and exercised a failed database replacement with a temporary fixture.
- Ran type checks, Node and Python tests, the production build and headless browser checks on desktop and mobile layouts.

The inventory excludes the human-only directory, local environment and Git metadata, installed packages, import caches and build outputs. The root directories `config/` and `resources/` are empty.

## Project root

- [x] `.gitignore`
- [x] `AGENTS.md`
- [x] `README.md`
- [x] `index.html`
- [x] `package-lock.json`
- [x] `package.json`
- [x] `tsconfig.json`
- [x] `vite.config.ts`

## docs

- [x] `docs/plan.md`

## docs/development

- [x] `docs/development/codestyle.md`
- [x] `docs/development/design.md`
- [x] `docs/development/review.md`

## public/config

- [x] `public/config/board.json`

## public/lozza

- [x] `public/lozza/LICENCE.txt`
- [x] `public/lozza/lozza12_256.js`

## public/openings

- [x] `public/openings/CREDITS.txt`
- [x] `public/openings/lines.json`
- [x] `public/openings/positions.json`

## scripts

- [x] `scripts/broadcasts.mjs`
- [x] `scripts/opening-scores.mjs`
- [x] `scripts/opening-stats.mjs`
- [x] `scripts/openings.mjs`
- [x] `scripts/puzzles.py`
- [x] `scripts/repertoire.mjs`

## server

- [x] `server/api.ts`
- [x] `server/puzzles.ts`

## src

- [x] `src/main.tsx`
- [x] `src/puzzles.ts`

## src/engines

- [x] `src/engines/lozza.ts`
- [x] `src/engines/presets.ts`
- [x] `src/engines/search-worker.ts`
- [x] `src/engines/types.ts`

## src/openings

- [x] `src/openings/index.ts`
- [x] `src/openings/training.ts`

## src/rules

- [x] `src/rules/board-position.ts`
- [x] `src/rules/fen.ts`
- [x] `src/rules/game.ts`
- [x] `src/rules/index.ts`
- [x] `src/rules/move-input.ts`
- [x] `src/rules/moves.ts`
- [x] `src/rules/position.ts`

## src/ui

- [x] `src/ui/Analysis.module.css`
- [x] `src/ui/Analysis.tsx`
- [x] `src/ui/Board.module.css`
- [x] `src/ui/Board.tsx`
- [x] `src/ui/Computer.tsx`
- [x] `src/ui/Coordinates.module.css`
- [x] `src/ui/Coordinates.tsx`
- [x] `src/ui/Editor.tsx`
- [x] `src/ui/Evaluation.tsx`
- [x] `src/ui/GameView.module.css`
- [x] `src/ui/GameView.tsx`
- [x] `src/ui/History.tsx`
- [x] `src/ui/Icon.tsx`
- [x] `src/ui/MoveInput.module.css`
- [x] `src/ui/MoveInput.tsx`
- [x] `src/ui/OpeningBook.tsx`
- [x] `src/ui/OpeningExplorer.module.css`
- [x] `src/ui/OpeningExplorer.tsx`
- [x] `src/ui/Openings.tsx`
- [x] `src/ui/Practice.tsx`
- [x] `src/ui/PuzzleFilters.module.css`
- [x] `src/ui/PuzzleFilters.tsx`
- [x] `src/ui/SearchTime.tsx`
- [x] `src/ui/ToolPanel.tsx`
- [x] `src/ui/board-canvas.ts`
- [x] `src/ui/board-config.ts`
- [x] `src/ui/coordinate-training.ts`
- [x] `src/ui/editor-draft.ts`
- [x] `src/ui/game-analysis.ts`
- [x] `src/ui/material.ts`
- [x] `src/ui/page.css`
- [x] `src/ui/piece-art.ts`
- [x] `src/ui/piece-transitions.ts`
- [x] `src/ui/puzzle.ts`
- [x] `src/ui/scores.ts`
- [x] `src/ui/starter-puzzles.ts`

## tests

- [x] `tests/analysis.test.mjs`
- [x] `tests/board.test.mjs`
- [x] `tests/chess.test.mjs`
- [x] `tests/engines.test.mjs`
- [x] `tests/fixtures.mjs`
- [x] `tests/openings.test.mjs`
- [x] `tests/puzzles.test.mjs`
- [x] `tests/test_puzzles.py`
- [x] `tests/training.test.mjs`
- [x] `tests/tsconfig.json` (removed)

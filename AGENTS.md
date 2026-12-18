# Chess Agent Guide

## Human-only directory

The repository-root `dev/` directory belongs to the user. AI agents must never list, search, read, or modify it or its contents. Exclude it from repository-wide tools.

## Working in this repo

- Read [the project plan](docs/plan.md) for scope and module boundaries.
- Always read and follow the [code style guide](docs/development/codestyle.md) and [design guide](docs/development/design.md) when building or changing the app.
- Update the relevant docs when behavior or architecture changes. Run `npm run check` and `npm run build` after source changes.

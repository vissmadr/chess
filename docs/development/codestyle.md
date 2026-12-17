# Code Style

## Goals

Simplicity, performance, consistency, clarity, reduced cognitive load, and readability.

## Boring Code

Prefer simple, boring code. Avoid clever syntax and needless abstraction. Code should be easy to inspect, debug, and delete.

Use guard clauses to keep the main path flat. Give complex conditions descriptive names when that makes the code easier to read.

## Data-Oriented Design

Good code starts with good data shape. Design the data so the code becomes boring.

- Use arrays, plain objects, and literal unions for simple data. Use tuples when the size is part of the contract, as with the eight squares in a rank.
- Make initial state explicit. Use `const` by default, expose read-only data where callers should only inspect it, and keep a clear owner for updates.
- Use `null` or `undefined` when absence is part of the contract. Name values that would be hard to understand in place.

## Performance

Avoid unnecessary work in frequently called code. Reuse derived values when computing them repeatedly matters. Profile before adding specialized data layouts, caching, or other complexity. Keep expensive engine searches off the UI thread.

## Fail Loudly

Wrong code and wrong data should fail loudly and clearly during development.

- Validate external data where it enters the app. A malformed FEN should produce a useful error.
- Throw an `Error` with a clear message when code violates an invariant. Avoid silent fallbacks that hide broken state.
- Handle expected outcomes explicitly. An attempted illegal move should return a normal rejection. A failed puzzle download should be reported to the caller or user.

## Forward-Only Rule

Treat accepted design as canonical. Keep speculative future designs out of the implementation. When replacing a system, make the new path canonical and remove the obsolete path in the same change. Preserve compatibility where supported callers or stored user data require it.

## Production and Tools

Keep production code lean and independent of development tools. Tools may use production modules. Add dependencies when they solve a concrete problem and justify their cost.

## Comments

Default to self-explanatory code. Use comments for constraints, non-obvious decisions, and external API quirks. Prefer descriptive names when a comment would only explain what the code does.

## Modules and Naming

- Use strict TypeScript and ESM. Use `import type` for type-only dependencies. Narrow values with checks and avoid `any` and unchecked casts.
- Use named exports as a small public API. Keep implementation details private and create folders when a concept has grown beyond one file.
- Keep chess data and rules independent of Solid, the DOM, and chess engines. UI and engine adapters consume the rules API.
- Use camelCase for values and functions, PascalCase for types and components, and descriptive names. Give actions verb names such as `applyMove` and booleans question names such as `isInCheck`. Use standard chess terms such as FEN and UCI where appropriate.

## Solid and CSS

- Keep state close to its owner. Derive values from their source state and read reactive props where their values are needed.
- Keep component styles in CSS modules. Reserve global CSS for the standalone page and document defaults.

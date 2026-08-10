# AGENTS.md

Static vanilla JS Pac-Man. No build, bundler, package manager, linter, or test suite.
Run by opening `src/index.html` in a browser (a static file server also works).

## Script wiring (do not break)

Scripts are loaded as plain `<script>` tags in `src/index.html` in this fixed order:
`maze.js -> game.js -> render.js -> main.js`. They communicate solely via globals
on `window`, not ES module imports.

- `maze.js` exposes: `MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`
- `game.js` exposes: `createGame`, `update`, `DIRS` (depends on `maze.js` globals)
- `render.js` exposes: `draw(ctx, game, frame)`
- `main.js` owns the RAF loop, keyboard input, and overlay; calls `createGame/update/draw`.

To add a JS file: create it under `src/js/` AND add a `<script>` tag in `src/index.html`
in the right dependency order. Do not use `import`/`export`.

## Maze model

`MAZE` stays pristine (used to reset games); `createGame()` copies it into `game.grid`
so dots can be eaten without corrupting the original. Cell values: `1` = wall,
`2` = dot, `0` = empty, `3` = pen door. Pacman is blocked by walls AND door (`3`);
ghosts are blocked only by walls (`1`). Defined in `src/js/maze.js`.

Coordinates: cell `(x, y)`, origin top-left, `x ∈ [0,27]`, `y ∈ [0,30]`. Maze is
vertically symmetric around the gap between columns 13 and 14 — keep symmetry when editing.

## Workflow

This repo is a Spec Driven Development exercise (see `README.md`). The `spec` and
`spec-impl` skills are installed (see `skills-lock.json` and `.agents/skills/`); use
them for non-trivial features instead of ad-hoc changes. UI text and code comments
are in Spanish — match that.
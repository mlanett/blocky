# Blocky — Klotski

A classic Klotski (Huarong Dao) sliding-block puzzle: 4×5 board, one 2×2 boss
block, dominoes, and singles. Win by sliding the red boss block to the
bottom-middle exit and out over the border.

## Architecture

- `src/engine/` — pure game engine (no DOM): puzzle parsing, move legality,
  win detection, canonical state keys.
- `src/solver/` — BFS solver with canonical-state dedup; finds optimal
  solutions (1 move = one single-cell slide of one piece) and verifies
  solvability. Also parses the `games.txt` corpus format.
- `src/harness/cli.ts` — test harness: solves every puzzle in a corpus file,
  reports optimal move counts, writes `data/puzzles.json`. Exits non-zero if
  any puzzle is unsolvable.
- `src/ui/` — web UI (bundled with `bun build`): click a piece, move with
  arrow keys/WASD, undo, reset, hint (solver-driven), move counter with par,
  puzzle picker, win overlay.
- `test/` — bun test suite covering the engine, solver, and the shipped
  corpus (every puzzle is verified solvable by replaying the solution).

## Commands

```sh
bun install        # first time
bun test           # run the test suite
bun run check      # typecheck
bun run harness    # solve games.txt, write data/puzzles.json
bun run dev        # harness + build UI + serve at http://localhost:3000
```

## Puzzle format (`games.txt`)

Each puzzle is a name line followed by 5 rows of 4 characters:

- `B` boss (2×2), `V` vertical domino (1×2), `H` horizontal domino (2×1),
  `S` single (1×1), `.` empty.

Pieces of each kind must form exact rectangles tiling the board.

## Known data issues

- `games.txt` "Warm-Up - 37" is **unsolvable as written** (its bottom-center
  vertical dominoes can never move, so the boss can never reach the exit;
  the solver proves this by exhaustive search — only 16 reachable states).
  It is allowlisted in `test/solver.test.ts` (`KNOWN_UNSOLVABLE`) pending a
  corrected layout.
- `games.txt` "Century 100" had a dangling `V` (odd count of vertical cells,
  impossible to tile); changed one `V` to `S` to make it a valid board.
  Optimal solution: 58 moves.
- Puzzle names like "Classic 81" refer to move counts under a different
  counting convention than ours (we count every single-cell slide as one
  move; Classic 81 is 116 under our convention).
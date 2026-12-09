import {
  type Grid,
  type Move,
  applyMove,
  buildGrid,
  canonicalKey,
  isWin,
  legalMoves,
  parsePuzzle,
} from "../engine/board";

export interface SolveResult {
  solved: boolean;
  /** Optimal number of single-cell slides, if solved. */
  moves?: number;
  /** The solution as a sequence of moves, if solved. */
  solution?: Move[];
  /** States visited (canonical), for diagnostics. */
  visited?: number;
}

/**
 * Breadth-first search over board states, deduplicating by canonical key
 * (pieces of the same shape are interchangeable). Returns the optimal
 * solution in single-cell slides, or { solved: false }.
 *
 * `maxStates` guards against runaway searches on malformed puzzles.
 */
export function solveGrid(
  grid: Grid,
  opts: { maxStates?: number } = {},
): SolveResult {
  const maxStates = opts.maxStates ?? 500_000;

  if (isWin(grid)) {
    return { solved: true, moves: 0, solution: [], visited: 1 };
  }

  const startKey = canonicalKey(grid);
  interface Entry { parentKey: string | null; move: Move | null }
  const seen = new Map<string, Entry>();
  seen.set(startKey, { parentKey: null, move: null });

  // Queue of [canonicalKey, grid] pairs, BFS order.
  let frontier: Array<[string, Grid]> = [[startKey, grid]];
  let visited = 1;

  while (frontier.length) {
    const nextFrontier: Array<[string, Grid]> = [];
    for (const [key, g] of frontier) {
      for (const move of legalMoves(g)) {
        const ng = applyMove(g, move);
        const nKey = canonicalKey(ng);
        if (seen.has(nKey)) continue;
        seen.set(nKey, { parentKey: key, move });
        visited++;
        if (isWin(ng)) {
          // Reconstruct the solution path.
          const path: Move[] = [];
          let cur: string | null = nKey;
          while (cur !== null) {
            const entry: Entry = seen.get(cur)!;
            if (entry.move) path.push(entry.move);
            cur = entry.parentKey;
          }
          path.reverse();
          return { solved: true, moves: path.length, solution: path, visited };
        }
        if (visited > maxStates) {
          return { solved: false, visited };
        }
        nextFrontier.push([nKey, ng]);
      }
    }
    frontier = nextFrontier;
  }

  return { solved: false, visited };
}

export interface Puzzle {
  name: string;
  grid: Grid;
}

/**
 * Parse a puzzle file in the games.txt format:
 *
 *   Level 1
 *
 *   S B B S
 *   S B B S
 *   . H H .
 *   V V V V
 *   V V V V
 *
 * Names are non-grid lines; grid lines are 4 characters from {B,V,H,S,.}
 * (spaces between characters are allowed).
 */
export function parsePuzzleFile(text: string): Puzzle[] {
  const puzzles: Puzzle[] = [];
  let name: string | null = null;
  let rows: string[] = [];

  const flush = () => {
    if (rows.length === 5) {
      const joined = rows.map((r) => r.replace(/\s+/g, ""));
      puzzles.push({ name: name ?? `Puzzle ${puzzles.length + 1}`, grid: buildGrid(parsePuzzle(joined)) });
    }
    rows = [];
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "") {
      // Blank line: could end a grid block; keep accumulating conservatively.
      continue;
    }
    const compact = line.replace(/\s+/g, "");
    if (compact.length === 4 && /^[BVHS.]{4}$/.test(compact) && /[BVHS]/.test(compact)) {
      rows.push(compact);
      if (rows.length === 5) {
        flush();
        name = null;
      }
      continue;
    }
    // Otherwise it's a name line.
    flush();
    name = line;
  }
  flush();
  return puzzles;
}
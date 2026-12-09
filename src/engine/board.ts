import {
  COLS,
  ROWS,
  DIRS,
  CHAR_KIND,
  KIND_SHAPE,
  type Piece,
  type PieceKind,
  type Dir,
  type Move,
} from "./types";

export { COLS, ROWS };
export type { Move, Dir, Piece, PieceKind } from "./types";

/**
 * A position on the board: which piece occupies each cell, or null for empty.
 * Pieces are identified by index into the pieces array.
 */
export type Grid = (number | null)[]; // length COLS * ROWS, row-major

export function idx(x: number, y: number): number {
  return y * COLS + x;
}

export interface Position {
  pieces: Piece[];
}

/**
 * Parse puzzle text (rows of 4 characters using B/V/H/S/.) into a Position.
 *
 * Every piece of a kind is an exact w×h rectangle tiling the board, so a
 * greedy row-major scan is exact: the first unoccupied cell in scan order
 * must be the top-left corner of the piece covering it (any cell above or
 * left of it in scan order would belong to the same piece and would have
 * been scanned first). We place a rectangle of the kind's shape there and
 * verify all its cells carry the matching character.
 */
export function parsePuzzle(rows: string[]): Position {
  if (rows.length !== ROWS) {
    throw new Error(`Puzzle must have ${ROWS} rows, got ${rows.length}`);
  }
  const chars: (string | null)[] = [];
  for (let y = 0; y < ROWS; y++) {
    const row = rows[y].trimEnd();
    if (row.length !== COLS) {
      throw new Error(`Row ${y} must have ${COLS} cells, got ${row.length}: "${row}"`);
    }
    for (let x = 0; x < COLS; x++) {
      const ch = row[x];
      if (ch === ".") {
        chars.push(null);
        continue;
      }
      if (!(ch in CHAR_KIND)) {
        throw new Error(`Unknown piece character "${ch}" at (${x},${y})`);
      }
      chars.push(ch);
    }
  }

  const assigned = new Array(COLS * ROWS).fill(false);
  const pieces: Piece[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = chars[idx(x, y)];
      if (ch === null || assigned[idx(x, y)]) continue;
      const kind = CHAR_KIND[ch];
      const { w, h } = KIND_SHAPE[kind];
      // The rectangle anchored at (x,y) must fit and match the character.
      if (x + w > COLS || y + h > ROWS) {
        throw new Error(`Piece "${ch}" at (${x},${y}) does not fit as a ${w}x${h} rectangle`);
      }
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const c = idx(x + dx, y + dy);
          if (chars[c] !== ch || assigned[c]) {
            throw new Error(
              `Invalid puzzle: character "${ch}" at (${x},${y}) is not part of a clean ${w}x${h} rectangle`,
            );
          }
          assigned[c] = true;
        }
      }
      pieces.push({ id: pieces.length, kind, w, h, x, y });
    }
  }

  // Sort pieces deterministically: by kind (boss first), then position.
  const kindOrder: Record<PieceKind, number> = { boss: 0, vert: 1, horiz: 2, single: 3 };
  pieces.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.y - b.y || a.x - b.x);
  pieces.forEach((p, i) => (p.id = i));

  return { pieces };
}

/** Build the cell occupancy grid from a position. */
export function buildGrid(pos: Position): Grid {
  const grid: Grid = new Array(COLS * ROWS).fill(null);
  for (const p of pos.pieces) {
    for (let dy = 0; dy < p.h; dy++) {
      for (let dx = 0; dx < p.w; dx++) {
        grid[idx(p.x + dx, p.y + dy)] = p.id;
      }
    }
  }
  return grid;
}

/** Can piece `pieceId` slide one cell in direction `dir`? */
export function canMove(grid: Grid, pieceId: number, dir: Dir): boolean {
  const { dx, dy } = DIRS[dir];
  // Find the piece's extent by scanning the grid.
  let minX = COLS, maxX = -1, minY = ROWS, maxY = -1;
  for (let c = 0; c < grid.length; c++) {
    if (grid[c] !== pieceId) continue;
    const x = c % COLS;
    const y = Math.floor(c / COLS);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (minX > maxX) return false; // piece not found

  // Leading edge cells must be in bounds and empty.
  if (dx !== 0) {
    const edgeX = dx > 0 ? maxX + 1 : minX - 1;
    if (edgeX < 0 || edgeX >= COLS) return false;
    for (let y = minY; y <= maxY; y++) {
      if (grid[idx(edgeX, y)] !== null) return false;
    }
  } else {
    const edgeY = dy > 0 ? maxY + 1 : minY - 1;
    if (edgeY < 0 || edgeY >= ROWS) return false;
    for (let x = minX; x <= maxX; x++) {
      if (grid[idx(x, edgeY)] !== null) return false;
    }
  }
  return true;
}

/** Apply a single-cell slide, returning a new grid. Throws if illegal. */
export function applyMove(grid: Grid, move: Move): Grid {
  if (!canMove(grid, move.pieceId, move.dir)) {
    throw new Error(`Illegal move: piece ${move.pieceId} ${move.dir}`);
  }
  const next = grid.slice();
  const { dx, dy } = DIRS[move.dir];

  // Collect the piece's cells, clear them, then re-place shifted.
  const cells: number[] = [];
  for (let c = 0; c < next.length; c++) {
    if (next[c] === move.pieceId) cells.push(c);
  }
  for (const c of cells) next[c] = null;
  for (const c of cells) {
    const x = (c % COLS) + dx;
    const y = Math.floor(c / COLS) + dy;
    next[idx(x, y)] = move.pieceId;
  }
  return next;
}

/** All legal single-cell moves for the position encoded in `grid`. */
export function legalMoves(grid: Grid): Move[] {
  const moves: Move[] = [];
  const seen = new Set<number>();
  for (let c = 0; c < grid.length; c++) {
    const pid = grid[c];
    if (pid === null || seen.has(pid)) continue;
    seen.add(pid);
    for (const dir of Object.keys(DIRS) as Dir[]) {
      if (canMove(grid, pid, dir)) moves.push({ pieceId: pid, dir });
    }
  }
  return moves;
}

/**
 * Win: the boss (2x2) occupies the bottom-middle exit cells
 * (1,3), (2,3), (1,4), (2,4). In the classic game the player then
 * slides it out over the border; the UI treats reaching the exit as a win.
 */
export function isWin(grid: Grid): boolean {
  const a = grid[idx(1, 3)];
  if (a === null) return false;
  return grid[idx(2, 3)] === a && grid[idx(1, 4)] === a && grid[idx(2, 4)] === a;
}

/**
 * The piece id occupying the exit cells, or null if the board is not won.
 * This is the boss piece whenever isWin() is true.
 */
export function exitPieceId(grid: Grid): number | null {
  return isWin(grid) ? grid[idx(1, 3)] : null;
}

/**
 * Canonical key for a grid, treating pieces of the same shape as
 * interchangeable. Used for solver dedup.
 */
export function canonicalKey(grid: Grid): string {
  const byShape = new Map<string, number[]>();
  for (let c = 0; c < grid.length; c++) {
    const pid = grid[c];
    if (pid === null) continue;
    // Determine shape of this piece.
    let w = 0, h = 0;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let cc = 0; cc < grid.length; cc++) {
      if (grid[cc] !== pid) continue;
      xs.push(cc % COLS);
      ys.push(Math.floor(cc / COLS));
    }
    w = Math.max(...xs) - Math.min(...xs) + 1;
    h = Math.max(...ys) - Math.min(...ys) + 1;
    const shape = `${w}x${h}`;
    if (!byShape.has(shape)) byShape.set(shape, []);
    byShape.get(shape)!.push(Math.min(...xs) + Math.min(...ys) * COLS);
  }
  const parts: string[] = [];
  for (const shape of [...byShape.keys()].sort()) {
    const cells = byShape.get(shape)!.sort((a, b) => a - b);
    parts.push(`${shape}:${cells.join(",")}`);
  }
  return parts.join("|");
}

/** Render a grid as puzzle text rows (for debugging / round-trip tests). */
export function renderGrid(grid: Grid): string[] {
  const rows: string[] = [];
  for (let y = 0; y < ROWS; y++) {
    let row = "";
    for (let x = 0; x < COLS; x++) {
      const pid = grid[idx(x, y)];
      row += pid === null ? "." : pieceChar(grid, pid);
    }
    rows.push(row);
  }
  return rows;
}

function pieceChar(grid: Grid, pid: number): string {
  let count = 0;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let c = 0; c < grid.length; c++) {
    if (grid[c] !== pid) continue;
    count++;
    xs.push(c % COLS);
    ys.push(Math.floor(c / COLS));
  }
  const w = Math.max(...xs) - Math.min(...xs) + 1;
  const h = Math.max(...ys) - Math.min(...ys) + 1;
  if (w === 2 && h === 2) return "B";
  if (w === 1 && h === 2) return "V";
  if (w === 2 && h === 1) return "H";
  return "S";
}
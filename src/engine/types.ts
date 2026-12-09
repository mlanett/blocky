/** Board geometry: classic Klotski is 4 columns x 5 rows. */
export const COLS = 4;
export const ROWS = 5;

export type PieceKind = "boss" | "vert" | "horiz" | "single";

export interface Piece {
  id: number;
  kind: PieceKind;
  /** Width in cells. */
  w: number;
  /** Height in cells. */
  h: number;
  /** Column of the piece's top-left cell. */
  x: number;
  /** Row of the piece's top-left cell. */
  y: number;
}

export type Dir = "up" | "down" | "left" | "right";

export const DIRS: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

/** A Move is one single-cell slide of one piece. */
export interface Move {
  pieceId: number;
  dir: Dir;
}

/** Grid characters used by puzzle definition files. */
export const CHAR_KIND: Record<string, PieceKind> = {
  B: "boss", // 2x2
  V: "vert", // 1 wide x 2 tall
  H: "horiz", // 2 wide x 1 tall
  S: "single", // 1x1
};

export const KIND_SHAPE: Record<PieceKind, { w: number; h: number }> = {
  boss: { w: 2, h: 2 },
  vert: { w: 1, h: 2 },
  horiz: { w: 2, h: 1 },
  single: { w: 1, h: 1 },
};
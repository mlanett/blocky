import { describe, expect, test } from "bun:test";
import {
  buildGrid,
  canMove,
  applyMove,
  legalMoves,
  isWin,
  canonicalKey,
  parsePuzzle,
  renderGrid,
  idx,
} from "../src/engine/board";
import { COLS, ROWS } from "../src/engine/types";

const CLASSIC = [
  "V B B V",
  "V B B V",
  "V H H V",
  "V S S V",
  "S . . S",
].map((r) => r.replace(/\s+/g, ""));

describe("parsePuzzle", () => {
  test("parses the classic layout into expected pieces", () => {
    const pos = parsePuzzle(CLASSIC);
    const byKind = (k: string) => pos.pieces.filter((p) => p.kind === k).length;
    expect(byKind("boss")).toBe(1);
    expect(byKind("vert")).toBe(4);
    expect(byKind("horiz")).toBe(1);
    expect(byKind("single")).toBe(4);
    const boss = pos.pieces.find((p) => p.kind === "boss")!;
    expect(boss).toMatchObject({ x: 1, y: 0, w: 2, h: 2 });
  });

  test("round-trips through renderGrid", () => {
    const grid = buildGrid(parsePuzzle(CLASSIC));
    expect(renderGrid(grid)).toEqual(CLASSIC);
  });

  test("rejects malformed grids", () => {
    expect(() => parsePuzzle(["BBBB", "...."])).toThrow();
    expect(() => parsePuzzle(CLASSIC.slice(0, 4))).toThrow();
  });
});

describe("moves", () => {
  test("boss cannot move up out of the board", () => {
    const grid = buildGrid(parsePuzzle(CLASSIC));
    const bossId = grid[idx(1, 0)]!;
    expect(canMove(grid, bossId, "up")).toBe(false);
  });

  test("single cells can slide into empty space", () => {
    const grid = buildGrid(parsePuzzle(CLASSIC));
    // Bottom row: S . . S — the left S can move right.
    const leftS = grid[idx(0, 4)]!;
    expect(canMove(grid, leftS, "right")).toBe(true);
    expect(canMove(grid, leftS, "left")).toBe(false); // wall
  });

  test("applyMove shifts exactly one cell and stays consistent", () => {
    const grid = buildGrid(parsePuzzle(CLASSIC));
    const leftS = grid[idx(0, 4)]!;
    const next = applyMove(grid, { pieceId: leftS, dir: "right" });
    expect(next[idx(1, 4)]).toBe(leftS);
    expect(next[idx(0, 4)]).toBeNull();
    // Original untouched (immutability).
    expect(grid[idx(0, 4)]).toBe(leftS);
  });

  test("applyMove throws on illegal moves", () => {
    const grid = buildGrid(parsePuzzle(CLASSIC));
    const bossId = grid[idx(1, 0)]!;
    expect(() => applyMove(grid, { pieceId: bossId, dir: "up" })).toThrow();
  });

  test("legalMoves never proposes out-of-bounds moves", () => {
    const grid = buildGrid(parsePuzzle(CLASSIC));
    for (const m of legalMoves(grid)) {
      expect(() => applyMove(grid, m)).not.toThrow();
    }
  });
});

describe("win detection", () => {
  test("classic start is not a win", () => {
    expect(isWin(buildGrid(parsePuzzle(CLASSIC)))).toBe(false);
  });

  test("boss at bottom-middle is a win", () => {
    // Hand-built: boss at (1,3)-(2,4).
    const grid: (number | null)[] = new Array(COLS * ROWS).fill(null);
    for (let y = 3; y <= 4; y++)
      for (let x = 1; x <= 2; x++) grid[idx(x, y)] = 99;
    expect(isWin(grid)).toBe(true);
  });
});

describe("canonicalKey", () => {
  test("is invariant to piece identity permutation", () => {
    const g1 = buildGrid(parsePuzzle(CLASSIC));
    // Swap the two single pieces' cells: relabel them.
    const g2 = g1.slice();
    const s1 = g2[idx(0, 4)]!;
    const s2 = g2[idx(3, 4)]!;
    if (s1 !== null && s2 !== null) {
      g2[idx(0, 4)] = s2;
      g2[idx(3, 4)] = s1;
    }
    expect(canonicalKey(g2)).toBe(canonicalKey(g1));
  });

  test("differs for genuinely different positions", () => {
    const g1 = buildGrid(parsePuzzle(CLASSIC));
    const leftS = g1[idx(0, 4)]!;
    const g2 = applyMove(g1, { pieceId: leftS, dir: "right" });
    expect(canonicalKey(g2)).not.toBe(canonicalKey(g1));
  });
});
import { COLS, ROWS, type Dir, type Move } from "../engine/types";
import type { Grid } from "../engine/board";
import {
  buildGrid,
  applyMove,
  canMove,
  isWin,
  exitPieceId,
  parsePuzzle,
} from "../engine/board";
import { solveGrid } from "../solver/solve";

interface PuzzleRecord {
  name: string;
  rows: string[];
  solved: boolean;
  optimalMoves: number | null;
}

// ---- State ----
let puzzles: PuzzleRecord[] = [];
let puzzleIdx = 0;
let grid: Grid = [];
let history: Grid[] = [];
let moveCount = 0;
let selected: number | null = null;
let won = false;

// ---- DOM ----
const boardEl = document.getElementById("board") as HTMLDivElement;
const selectEl = document.getElementById("puzzle-select") as HTMLSelectElement;
const moveCountEl = document.getElementById("move-count") as HTMLElement;
const parEl = document.getElementById("par") as HTMLElement;
const overlayEl = document.getElementById("overlay") as HTMLDivElement;
const overlayTitle = document.getElementById("overlay-title") as HTMLHeadingElement;
const overlayText = document.getElementById("overlay-text") as HTMLParagraphElement;
const overlayNext = document.getElementById("overlay-next") as HTMLButtonElement;

const pieceEls = new Map<number, HTMLDivElement>();

// ---- Boot ----
async function boot() {
  const res = await fetch("/puzzles.json");
  const data = await res.json();
  puzzles = data.puzzles.filter((p: PuzzleRecord) => p.solved);
  if (puzzles.length === 0) {
    boardEl.textContent = "No puzzles found. Run `bun run harness` first.";
    return;
  }
  for (const [i, p] of puzzles.entries()) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = p.optimalMoves != null ? `${p.name} (${p.optimalMoves})` : p.name;
    selectEl.appendChild(opt);
  }
  selectEl.addEventListener("change", () => loadPuzzle(Number(selectEl.value)));
  loadPuzzle(0);
}

function loadPuzzle(i: number) {
  puzzleIdx = i;
  selectEl.value = String(i);
  const p = puzzles[i];
  grid = buildGrid(parsePuzzle(p.rows));
  history = [];
  moveCount = 0;
  selected = null;
  won = false;
  overlayEl.classList.add("hidden");
  parEl.textContent = p.optimalMoves != null ? `par ${p.optimalMoves}` : "";
  // Rebuild piece elements from scratch: elements carry per-puzzle state
  // (exiting class, inline styles) that must not leak across puzzles.
  for (const el of pieceEls.values()) el.remove();
  pieceEls.clear();
  render();
  renderStats();
}

// ---- Rendering ----
function pieceAt(g: Grid, pid: number): { x: number; y: number; w: number; h: number } {
  let minX = COLS, minY = ROWS, maxX = -1, maxY = -1;
  for (let c = 0; c < g.length; c++) {
    if (g[c] !== pid) continue;
    const x = c % COLS;
    const y = Math.floor(c / COLS);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function render() {
  // Create/update piece elements.
  const present = new Set<number>();
  for (let c = 0; c < grid.length; c++) {
    const pid = grid[c];
    if (pid === null) continue;
    if (present.has(pid)) continue;
    present.add(pid);
    let el = pieceEls.get(pid);
    if (!el) {
      el = document.createElement("div");
      el.className = "piece";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        selected = selected === pid ? null : pid;
        renderSelection();
      });
      boardEl.appendChild(el);
      pieceEls.set(pid, el);
    }
    const { x, y, w, h } = pieceAt(grid, pid);
    el.style.left = `calc(${x} * var(--cell))`;
    el.style.top = `calc(${y} * var(--cell))`;
    el.style.width = `calc(${w} * var(--cell))`;
    el.style.height = `calc(${h} * var(--cell))`;
    el.classList.toggle("boss", w === 2 && h === 2);
  }
  // Remove stale elements.
  for (const [pid, el] of pieceEls) {
    if (!present.has(pid)) {
      el.remove();
      pieceEls.delete(pid);
    }
  }
  renderSelection();
}

function renderSelection() {
  for (const [pid, el] of pieceEls) {
    el.classList.toggle("selected", pid === selected);
    el.classList.remove("hint");
  }
}

function renderStats() {
  moveCountEl.textContent = String(moveCount);
}

// ---- Input ----
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right",
  W: "up", S: "down", A: "left", D: "right",
};

window.addEventListener("keydown", (e) => {
  if (won) return;
  if (e.key === "u" || e.key === "U") { undo(); return; }
  if (e.key === "r" || e.key === "R") { loadPuzzle(puzzleIdx); return; }
  if (e.key === "h" || e.key === "H") { hint(); return; }
  const dir = KEY_DIRS[e.key];
  if (!dir || selected === null) return;
  e.preventDefault();
  doMove({ pieceId: selected, dir });
});

boardEl.addEventListener("click", () => {
  selected = null;
  renderSelection();
});

document.getElementById("undo-btn")!.addEventListener("click", undo);
document.getElementById("reset-btn")!.addEventListener("click", () => loadPuzzle(puzzleIdx));
document.getElementById("hint-btn")!.addEventListener("click", hint);
overlayNext.addEventListener("click", () => loadPuzzle((puzzleIdx + 1) % puzzles.length));

function undo() {
  if (history.length === 0 || won) return;
  grid = history.pop()!;
  moveCount = Math.max(0, moveCount - 1);
  renderStats();
  render();
}

function doMove(move: Move) {
  if (!canMove(grid, move.pieceId, move.dir)) return;
  history.push(grid);
  grid = applyMove(grid, move);
  moveCount++;
  renderStats();
  render();
  if (isWin(grid)) onWin();
}

function hint() {
  if (won) return;
  const result = solveGrid(grid);
  if (!result.solved || !result.solution || result.solution.length === 0) return;
  const move = result.solution[0];
  const el = pieceEls.get(move.pieceId);
  if (el) {
    el.classList.add("hint");
    setTimeout(() => el.classList.remove("hint"), 2000);
  }
  selected = move.pieceId;
  renderSelection();
}

function onWin() {
  won = true;
  // Animate the boss (the piece occupying the exit cells) sliding out.
  const bossId = exitPieceId(grid);
  const el = bossId !== null ? pieceEls.get(bossId) : null;
  const finish = () => {
    const p = puzzles[puzzleIdx];
    const par = p.optimalMoves;
    overlayTitle.textContent = par != null && moveCount === par ? "Perfect!" : "Solved!";
    overlayText.textContent =
      par != null
        ? `${moveCount} moves (par ${par}) — ${p.name}`
        : `${moveCount} moves — ${p.name}`;
    overlayEl.classList.remove("hidden");
  };
  if (el) {
    el.classList.add("exiting");
    el.style.top = "calc(5 * var(--cell) + 40px)";
    setTimeout(finish, 550);
  } else {
    finish();
  }
}

boot();
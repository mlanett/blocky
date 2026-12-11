import { COLS, ROWS, DIRS, type Dir, type Move } from "../engine/types";
import type { Grid } from "../engine/board";
import {
  buildGrid,
  applyMove,
  canMove,
  isWin,
  exitPieceId,
  legalMoves,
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

// ---- Geometry helpers ----
function cellSize(): number {
  return boardEl.clientWidth / COLS;
}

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

/** Simulate up to `maxCells` single-cell slides of `pid` in `dir`; return the legal ones. */
function slideMoves(g: Grid, pid: number, dir: Dir, maxCells: number): Move[] {
  const moves: Move[] = [];
  let cur = g;
  for (let i = 0; i < maxCells; i++) {
    if (!canMove(cur, pid, dir)) break;
    moves.push({ pieceId: pid, dir });
    cur = applyMove(cur, { pieceId: pid, dir });
  }
  return moves;
}

// ---- Rendering ----
function render() {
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
      el.addEventListener("pointerdown", (e) => onPiecePointerDown(e, pid, el!));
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
  renderMoveTargets();
}

/**
 * When a selected piece has more than one legal move, highlight the empty
 * cells it could slide into so they can be clicked/tapped directly.
 * (A piece with exactly one legal move needs no targets: clicking it moves it.)
 */
function renderMoveTargets() {
  for (const el of boardEl.querySelectorAll(".move-target")) el.remove();
  if (selected === null || won) return;
  const moves = legalMoves(grid).filter((m) => m.pieceId === selected);
  if (moves.length <= 1) return;
  const box = pieceAt(grid, selected);
  for (const m of moves) {
    const { dx, dy } = DIRS[m.dir];
    const target = document.createElement("div");
    target.className = "move-target";
    if (dx !== 0) {
      target.style.left = `calc(${dx > 0 ? box.x + box.w : box.x - 1} * var(--cell))`;
      target.style.top = `calc(${box.y} * var(--cell))`;
      target.style.width = "var(--cell)";
      target.style.height = `calc(${box.h} * var(--cell))`;
    } else {
      target.style.left = `calc(${box.x} * var(--cell))`;
      target.style.top = `calc(${dy > 0 ? box.y + box.h : box.y - 1} * var(--cell))`;
      target.style.width = `calc(${box.w} * var(--cell))`;
      target.style.height = "var(--cell)";
    }
    target.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      e.preventDefault();
      doMove(m);
    });
    boardEl.appendChild(target);
  }
}

function renderStats() {
  moveCountEl.textContent = String(moveCount);
}

// ---- Pointer input: drag to slide, click to move ----
const DRAG_THRESHOLD = 6; // px of travel before a press becomes a drag

interface DragState {
  pid: number;
  el: HTMLElement;
  pointerId: number;
  startX: number;
  startY: number;
  axis: "x" | "y" | null;
}
let drag: DragState | null = null;

function detachDragListeners() {
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("pointercancel", onPointerUp);
}

function onPiecePointerDown(e: PointerEvent, pid: number, el: HTMLDivElement) {
  if (won) return;
  e.preventDefault();
  e.stopPropagation();
  // A previous gesture may have been orphaned (e.g. pointerup lost while
  // the pointer was outside the window). Clean it up before starting.
  if (drag) {
    drag.el.classList.remove("dragging");
    drag = null;
    detachDragListeners();
  }
  drag = {
    pid,
    el,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    axis: null,
  };
  el.classList.add("dragging");
  // Capture so move/up keep arriving even if the pointer leaves the window;
  // otherwise a release outside can orphan the drag and strand a piece.
  try {
    el.setPointerCapture(e.pointerId);
  } catch {
    /* pointer already gone; window listeners are the fallback */
  }
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
}

function onPointerMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (drag.axis === null) {
    if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
    // Lock to the dominant axis once the drag starts.
    drag.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    selected = drag.pid;
    renderSelection();
  }
  const delta = drag.axis === "x" ? dx : dy;
  const cell = cellSize();
  const maxCells = Math.max(COLS, ROWS);
  // How far can the piece actually slide in the direction of travel?
  const posDir: Dir =
    drag.axis === "x" ? (delta >= 0 ? "right" : "left") : delta >= 0 ? "down" : "up";
  const negDir: Dir =
    drag.axis === "x" ? (delta >= 0 ? "left" : "right") : delta >= 0 ? "up" : "down";
  const reach =
    delta >= 0
      ? slideMoves(grid, drag.pid, posDir, maxCells).length
      : -slideMoves(grid, drag.pid, negDir, maxCells).length;
  const clamped =
    delta >= 0 ? Math.min(delta, reach * cell) : Math.max(delta, reach * cell);
  // Offset via transform only: layout positions (left/top) stay owned by
  // render(), so no gesture can ever strand a piece at a stale position.
  drag.el.style.transform =
    drag.axis === "x"
      ? `translate(${clamped}px, 0)`
      : `translate(0, ${clamped}px)`;
}

function onPointerUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const { pid, el, axis, startX, startY } = drag;
  drag = null;
  detachDragListeners();
  // Clear the drag offset while transitions are still disabled (.dragging)
  // so the piece snaps back instantly; render() then owns all positioning.
  el.style.transform = "";
  el.classList.remove("dragging");

  if (axis === null) {
    // Click/tap: move immediately if there is exactly one legal move,
    // otherwise select the piece (its targets get highlighted).
    const options = legalMoves(grid).filter((m) => m.pieceId === pid);
    if (options.length === 1) {
      doMove(options[0]);
    } else {
      selected = selected === pid ? null : pid;
      render(); // full resync: positions + selection + targets
    }
    return;
  }

  // Drag release: snap to the nearest legal number of cells along the axis.
  const delta = axis === "x" ? e.clientX - startX : e.clientY - startY;
  const n = Math.round(delta / cellSize());
  const dir: Dir =
    axis === "x" ? (n > 0 ? "right" : "left") : n > 0 ? "down" : "up";
  const moves = n === 0 ? [] : slideMoves(grid, pid, dir, Math.abs(n));
  if (moves.length > 0) {
    commitMoves(moves); // render() happens inside; may trigger onWin
    return;
  }
  render(); // snap back
}

// ---- Moves ----
function doMove(move: Move) {
  commitMoves([move]);
}

function commitMoves(moves: Move[]) {
  if (moves.length === 0 || won) return;
  history.push(grid);
  for (const m of moves) grid = applyMove(grid, m);
  moveCount += moves.length;
  renderStats();
  render();
  if (isWin(grid)) onWin();
}

function undo() {
  if (history.length === 0 || won) return;
  grid = history.pop()!;
  moveCount = Math.max(0, moveCount - 1);
  renderStats();
  render();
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
  selected = null;
  renderSelection(); // clears move-target overlays; no more input after win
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

// ---- Keyboard shortcuts (movement is by drag/click) ----
window.addEventListener("keydown", (e) => {
  if (won) return;
  if (e.key === "u" || e.key === "U") { undo(); return; }
  if (e.key === "r" || e.key === "R") { loadPuzzle(puzzleIdx); return; }
  if (e.key === "h" || e.key === "H") { hint(); return; }
});

// Clicking empty board space deselects.
boardEl.addEventListener("pointerdown", (e) => {
  if (e.target === boardEl) {
    selected = null;
    renderSelection();
  }
});

document.getElementById("undo-btn")!.addEventListener("click", undo);
document.getElementById("reset-btn")!.addEventListener("click", () => loadPuzzle(puzzleIdx));
document.getElementById("hint-btn")!.addEventListener("click", hint);
overlayNext.addEventListener("click", () => loadPuzzle((puzzleIdx + 1) % puzzles.length));

boot();
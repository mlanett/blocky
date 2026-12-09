#!/usr/bin/env bun
/**
 * Test harness: solves every puzzle in a puzzle file and writes
 * data/puzzles.json with verified optimal move counts.
 *
 * Usage: bun run harness [puzzleFile] [--out data/puzzles.json]
 */
import { renderGrid } from "../engine/board";
import { parsePuzzleFile, solveGrid } from "../solver/solve";

const args = process.argv.slice(2);
const puzzleFile = args.find((a) => !a.startsWith("--")) ?? "games.txt";
const outIdx = args.indexOf("--out");
const outFile = outIdx !== -1 ? args[outIdx + 1] : "data/puzzles.json";

const text = await Bun.file(puzzleFile).text();
const puzzles = parsePuzzleFile(text);

if (puzzles.length === 0) {
  console.error(`No puzzles found in ${puzzleFile}`);
  process.exit(1);
}

console.log(`Solving ${puzzles.length} puzzles from ${puzzleFile}\n`);

interface PuzzleRecord {
  name: string;
  rows: string[];
  solved: boolean;
  optimalMoves: number | null;
  statesVisited: number;
}

const records: PuzzleRecord[] = [];
let allSolved = true;

for (const p of puzzles) {
  const t0 = performance.now();
  const result = solveGrid(p.grid);
  const ms = (performance.now() - t0).toFixed(1);
  if (!result.solved) {
    allSolved = false;
    console.log(`  ✗ ${p.name}: UNSOLVED (visited ${result.visited} states)`);
    records.push({
      name: p.name,
      rows: renderGrid(p.grid),
      solved: false,
      optimalMoves: null,
      statesVisited: result.visited ?? 0,
    });
    continue;
  }
  console.log(
    `  ✓ ${p.name}: optimal ${result.moves} moves (${result.visited} states, ${ms}ms)`,
  );
  records.push({
    name: p.name,
    rows: renderGrid(p.grid),
    solved: true,
    optimalMoves: result.moves!,
    statesVisited: result.visited ?? 0,
  });
}

await Bun.write(
  outFile,
  JSON.stringify({ generated: new Date().toISOString(), source: puzzleFile, puzzles: records }, null, 2) + "\n",
);
console.log(`\nWrote ${outFile}`);
process.exit(allSolved ? 0 : 2);
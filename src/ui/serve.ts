#!/usr/bin/env bun
/** Tiny static server for the built UI + puzzle data. */
const root = new URL("../../dist", import.meta.url).pathname;
const dataFile = new URL("../../data/puzzles.json", import.meta.url).pathname;

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/puzzles.json") {
      return new Response(Bun.file(dataFile), {
        headers: { "Content-Type": "application/json" },
      });
    }
    let path = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = Bun.file(root + path);
    if (await file.exists()) return new Response(file);
    return new Response("Not found", { status: 404 });
  },
});

console.log(`Blocky running at http://localhost:${server.port}`);
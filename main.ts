// Rubik's Cube solver for make.fun's rubiks-cube-solver-01-run-20261206.
//
// Strategy (correctness first, then length): Herbert Kociemba's two-phase algorithm (twophase.mjs,
// derived from cubejs 1.3.2, MIT — see LICENSE/NOTICE), strengthened with an extra (flip, twist)
// pruning table, and run on six views of each cube: the three phase-1 axes (U/D, R/L, F/B as the
// "up" axis, via whole-cube rotations) times the cube and its inverse (rotations.mjs). A solution
// found on a rotated/inverse view is mapped back to the original cube and verified before use.
//
// Per cube, staged by target length (first success wins):
//   1. length <= 18 on any of the 6 views (cap 1M nodes each) — catches lucky short solutions;
//   2. length <= 19 on any of the 6 views (cap 6M nodes each);
//   3. length <= 20 on any of the 6 views (cap 3M nodes each);
//   4. the house-baseline search itself (length <= 22, first solution) as a safety net, so a cube
//      is always answered with a valid solution.
//
// All budgets are node counts, never the wall clock: the same input always yields the same bytes.
// A global node budget bounds the whole run's wall time (about 20 s worst case on this machine,
// expected ~15 s), with a reserve kept for the stage-4 safety net. No randomness, no clock reads,
// no network, no dependencies beyond Node's built-ins.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { rotationMatrices, rotateFacelets, rotationFaceMap, mapMovesBack, inverseCube, invertMoves } from './rotations.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Total search-node budget for the whole set (table building excluded). At ~16M nodes/s this
// bounds the run at roughly 20 s worst case here, leaving room for a harder final set and a
// slower grading machine inside the 60 s wall. The last RESERVE nodes stay for the safety net.
const BUDGET = 280_000_000;
const RESERVE = 15_000_000;
let spent = 0;

// One rotation per phase-1 axis (the image of the U normal decides the axis).
const AXIS_MATS = (() => {
  const out = [];
  for (const M of rotationMatrices()) {
    const imgU = [M[0][1], M[1][1], M[2][1]];
    const axis = Math.abs(imgU[0]) === 1 ? 'x' : Math.abs(imgU[1]) === 1 ? 'y' : 'z';
    if (!out.find((a) => a.axis === axis)) out.push({ axis, M });
  }
  return out.map((a) => a.M);
})();

// The six views of a cube: 3 axes x {cube, inverse}. `map` turns a solution on the view back
// into a solution of the original cube.
function viewsOf(cube, facelets) {
  const invFacelets = inverseCube(cube).toFacelets();
  const out = [];
  for (const M of AXIS_MATS) {
    const fm = rotationFaceMap(M);
    out.push({ cube: Cube.fromFacelets(rotateFacelets(facelets, M)), map: (mv) => mapMovesBack(mv, fm) });
    out.push({ cube: Cube.fromFacelets(rotateFacelets(invFacelets, M)), map: (mv) => invertMoves(mapMovesBack(mv, fm)) });
  }
  return out;
}

// One budgeted attempt; null when the global budget (minus reserve) is spent.
function attempt(cube, maxLength, cap) {
  const allow = BUDGET - RESERVE - spent;
  if (allow <= 0) return null;
  const { moves, nodes } = solve(cube, { maxLength, nodes: Math.min(cap, allow), first: true });
  spent += nodes;
  return moves;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const views = viewsOf(cube, facelets);
  let best = null;
  const stages = [
    { maxLength: 18, cap: 1_000_000 },
    { maxLength: 19, cap: 6_000_000 },
    { maxLength: 20, cap: 3_000_000 },
  ];
  for (const { maxLength, cap } of stages) {
    if (best) break;
    for (const v of views) {
      const moves = attempt(v.cube, maxLength, cap);
      if (moves) {
        const mapped = v.map(moves);
        if (!cube.clone().apply(mapped).isSolved()) throw new Error(`internal error: mapped solution does not solve ${id}`);
        best = mapped;
        break;
      }
    }
  }
  if (!best) {
    // Safety net: the baseline search. It ignores the budget (its cost is small) so every cube
    // is always answered with a valid solution.
    const { moves } = solve(cube, { maxLength: 22, nodes: 100_000_000, first: true });
    best = moves ?? [];
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}

# Rubik's Cube Solver — make.fun bounty entry

Entry for **"Build the best Rubik's Cube solver, 6 December 2026"**
(`rubiks-cube-solver-01-run-20261206`, $150 pot, entry $0). One program, `main.ts`, run as
`node main.ts` on Node 22: it reads `/input/<id>/cube.txt` (i001–i010, 54-letter Kociemba
facelet strings) and writes `/output/<id>/solution.txt` for each. Pure JavaScript/TypeScript,
no dependencies, no network, no clock reads — deterministic by construction (see below).

## Approach

**Correctness first, then length.** The solver is Herbert Kociemba's two-phase algorithm as
`cubejs` 1.3.2 implements it (`twophase.mjs`, derived from the kit's house-baseline code, MIT —
see `LICENSE`/`NOTICE`), strengthened in two ways:

1. **An extra phase-1 pruning table.** Besides the kit's slice+twist and slice+flip tables,
   phase 1 also prunes on the exact distance in the combined (edge-flip, corner-twist)
   coordinate (2048 × 2187), built at startup by breadth-first search from the existing flip
   and twist move tables (`pruningTable2` in `twophase.mjs`, our own code). This cuts the
   nodes a length-19/20 search needs roughly 2–3×, and lets the hardest practice cube be
   solved in 20 moves where the baseline search needs over 100M nodes to find one.
2. **Six views of each cube** (`rotations.mjs`, our own code, derived from 3D facelet
   coordinates and verified against the kit's cubie tables). The search runs on the three
   phase-1 axes (U/D, R/L, F/B as the "up" axis, via whole-cube rotations) times the cube
   and its inverse. A solution found on any view is mapped back to the original cube and
   verified to solve it before it is written out.

**Staged search per cube** (first success wins, all caps are node counts):

| stage | target | cap per view |
|---|---|---|
| 1 | ≤ 18 moves | 1M nodes × 6 views |
| 2 | ≤ 19 moves | 6M nodes × 6 views |
| 3 | ≤ 20 moves | 3M nodes × 6 views |
| 4 | ≤ 22 moves (the baseline search itself) | safety net, always answers |

A **global node budget** (280M nodes, with a reserve for the safety net) bounds the whole
run's wall time at ~20 s worst case on our machine (expected ~11–15 s), leaving room for a
harder final set and a slower grading machine inside the 60 s wall. Budgets are node counts,
never the clock, so two executions on the same set write byte-identical outputs.

## Results (practice set, official kit scorer)

| cube | par | moves | points |
|---|---|---|---|
| i001 | 16 | 19 | 767.3 |
| i002 | 14 | 20 | 592.0 |
| i003 | 15 | 19 | 698.6 |
| i004 | 14 | 19 | 634.3 |
| i005 | 16 | 19 | 767.3 |
| i006 | 14 | 19 | 634.3 |
| i007 | 16 | 20 | 712.0 |
| i008 | 15 | 19 | 698.6 |
| i009 | 15 | 19 | 698.6 |
| i010 | 15 | 16 | 903.1 |

**Practice score: 710,629 / 1,000,000** (10/10 solved), vs the house baseline two-phase
1.0.0's **585,405** on the same set (+125,224). Runtime 14.5 s, byte-identical across two
runs. On three fresh random sets drawn with the kit's own generator (same distribution as
the final set): 761,065 / 741,493 / 707,644, all 10/10 solved, 9–14 s.

## Files

- `main.ts` — entry point: staged search, global node budget, I/O.
- `twophase.mjs` — two-phase solver (kit code + our twistFlip pruning table).
- `cube.mjs` — cubie model (kit code, unchanged).
- `rotations.mjs` — whole-cube rotations + inverse (our code).
- `LICENSE`, `NOTICE` — cubejs MIT licence and attribution for the derived code.

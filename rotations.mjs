// Whole-cube rotations + inverse, derived from 3D facelet coordinates.
// Verified against the kit's CORNER_FACELET / EDGE_FACELET tables (all 8 corners match).
// A rotation R is a 3x3 signed-permutation matrix (det +1). rotateFacelets(s, M) returns the
// facelet string of the cube after physically rotating it by M. A move on face g of the rotated
// cube is a move on face Mt*g (M transpose) of the original cube, same power.
import { Cube } from './cube.mjs';

const FACES = 'URFDLB';
// facelet index 9*f+r*3+c (f face 0..5, r,c 0..2). Positions per the net in cube.mjs.
const POS = [];
const NRM = [];
{
  const facePos = [
    (r, c) => [c - 1, 1, r - 1],      // U
    (r, c) => [1, 1 - r, 1 - c],      // R
    (r, c) => [c - 1, 1 - r, 1],      // F
    (r, c) => [c - 1, -1, 1 - r],     // D
    (r, c) => [-1, 1 - r, c - 1],     // L
    (r, c) => [1 - c, 1 - r, -1],     // B
  ];
  const faceNrm = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    POS.push(facePos[f](r, c));
    NRM.push(faceNrm[f]);
  }
}
const keyOf = (p, n) => p.join(',') + '|' + n.join(',');
const BY_KEY = new Map();
for (let i = 0; i < 54; i++) BY_KEY.set(keyOf(POS[i], NRM[i]), i);

const matVec = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
const transpose = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];

// All 24 proper rotation matrices: columns are images of e1,e2,e3, each a signed axis, det +1.
export function rotationMatrices() {
  const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const out = [];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  for (const u of axes) for (const v of axes) {
    if (u[0] * v[0] + u[1] * v[1] + u[2] * v[2] !== 0) continue;
    const w = cross(u, v);
    // columns: images of e1,e2,e3 are u,v,w
    out.push([[u[0], v[0], w[0]], [u[1], v[1], w[1]], [u[2], v[2], w[2]]]);
  }
  return out;
}

// facelet permutation for rotation M: rotated[j] = original[i] where i is the facelet that
// M sends to j's (position, normal). Returns perm array with rotated[j] = s[perm[j]].
export function rotationPerm(M) {
  const Mt = transpose(M);
  const perm = new Array(54);
  for (let j = 0; j < 54; j++) {
    const i = BY_KEY.get(keyOf(matVec(Mt, POS[j]), matVec(Mt, NRM[j])));
    if (i === undefined) throw new Error('no facelet maps to ' + j);
    perm[j] = i;
  }
  return perm;
}

export function rotateFacelets(s, M) {
  const perm = rotationPerm(M);
  const rotated = perm.map((i) => s[i]);
  // Relabel colours so centres match their faces: the centre now at face f holds the colour
  // of the original face that rotated there; rename that colour to f. (The kit's facelet
  // strings keep centres fixed, so a raw rotation is not a valid cube string.)
  const relabel = {};
  for (let f = 0; f < 6; f++) relabel[rotated[9 * f + 4]] = FACES[f];
  return rotated.map((ch) => relabel[ch]).join('');
}

// Face mapping for moves: move on face g of the rotated cube == move on face faceMap[g] of the original.
export function rotationFaceMap(M) {
  const Mt = transpose(M);
  // NRM entries repeat per face; use the 6 face normals:
  const faceNrm = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  const map = [];
  for (let g = 0; g < 6; g++) {
    const orig = matVec(Mt, faceNrm[g]);
    const f = faceNrm.findIndex((n) => n[0] === orig[0] && n[1] === orig[1] && n[2] === orig[2]);
    map.push(f);
  }
  return map;
}

export function mapMovesBack(moves, faceMap) {
  return moves.map((m) => faceMap[(m / 3) | 0] * 3 + (m % 3));
}

// The inverse cube: cp/co/ep/eo inverted.
export function inverseCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[cube.cp[i]] = i;
    inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[cube.ep[i]] = i;
    inv.eo[cube.ep[i]] = cube.eo[i];
  }
  return inv;
}

// Invert a move sequence: reverse order, invert each move (quarter <-> counter-quarter, half stays).
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const p = m % 3;
    return (m / 3 | 0) * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}

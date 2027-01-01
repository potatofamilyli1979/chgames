/**
 * Exact 17-plane feature encoder and output decoder for mini-alphazero-go ONNX models.
 * Mirrors cpp/go_board.hpp:extract_features() and azgo/model.py:AlphaZeroNet.forward().
 * Zero DOM dependencies — runs identically in browsers, Web Workers, and Node.js.
 */

import { BLACK, EMPTY, MAX_CELLS, getNeighbors, opponent } from "./go_board.js";

export const AZGO_FEATURE_PLANES = 17;

// Module-local scratch buffers (must NOT share with go_board.js because board.isLegal() uses those).
const _stoneVisited = new Uint8Array(MAX_CELLS);
const _libStamp = new Uint16Array(MAX_CELLS);
const _stack = new Int16Array(MAX_CELLS);
const _group = new Int16Array(MAX_CELLS);

/**
 * Detect whether an ONNX session uses the mini-alphazero-go tensor schema.
 */
export function isAzgoSchema(inputNames = [], outputNames = []) {
  const ins = new Set(inputNames);
  const outs = new Set(outputNames);
  return ins.has("features") && outs.has("policy_logits") && outs.has("value");
}

/**
 * Extract 17 binary feature planes of shape (17, N, N) in bottom-up row order (r=0 is row 1)
 * from `board.toPlay`'s perspective:
 *   0: self stones
 *   1: opp stones
 *   2: empty
 *   3: self groups with 1 liberty
 *   4: self groups with 2 liberties
 *   5: self groups with 3+ liberties
 *   6: opp groups with 1 liberty
 *   7: opp groups with 2 liberties
 *   8: opp groups with 3+ liberties
 *   9: simple ko point
 *  10..13: last 4 on-board moves (most recent first)
 *  14: constant 1.0 if previous move was PASS else 0.0
 *  15: constant 1.0 if toPlay == BLACK else 0.0
 *  16: legal on-board move mask for toPlay
 */
export function encodeAzgoFeatures(board) {
  const n = board.boardSize;
  const nc = n * n;
  const grid = board.grid;
  const out = new Float32Array(AZGO_FEATURE_PLANES * nc);

  const selfC = board.toPlay;
  const oppC = opponent(selfC);

  const pSelf = 0 * nc;
  const pOpp = 1 * nc;
  const pEmp = 2 * nc;

  for (let i = 0; i < nc; i++) {
    const s = grid[i];
    if (s === selfC) out[pSelf + i] = 1.0;
    else if (s === oppC) out[pOpp + i] = 1.0;
    else out[pEmp + i] = 1.0;
  }

  // Group liberty counts (single pass over all stones)
  const { nb, count } = getNeighbors(n);
  _stoneVisited.fill(0, 0, nc);
  _libStamp.fill(0, 0, nc);
  let curStamp = 1;

  for (let i = 0; i < nc; i++) {
    const color = grid[i];
    if (color === EMPTY || _stoneVisited[i]) continue;

    let sp = 0;
    let gcount = 0;
    let libs = 0;
    _stack[sp++] = i;
    _stoneVisited[i] = 1;

    while (sp > 0) {
      const cur = _stack[--sp];
      _group[gcount++] = cur;
      const cb = cur * 4;
      const cnc = count[cur];
      for (let j = 0; j < cnc; j++) {
        const n2 = nb[cb + j];
        const st2 = grid[n2];
        if (st2 === EMPTY) {
          if (_libStamp[n2] !== curStamp) {
            _libStamp[n2] = curStamp;
            libs++;
          }
        } else if (st2 === color && !_stoneVisited[n2]) {
          _stoneVisited[n2] = 1;
          _stack[sp++] = n2;
        }
      }
    }
    curStamp++;

    const planeOffset = libs === 1 ? 0 : libs === 2 ? 1 : 2;
    const basePlane = color === selfC ? 3 : 6;
    const dst = (basePlane + planeOffset) * nc;
    for (let k = 0; k < gcount; k++) {
      out[dst + _group[k]] = 1.0;
    }
  }

  // Plane 9: simple ko point
  if (board.simpleKo >= 0 && board.simpleKo < nc) {
    out[9 * nc + board.simpleKo] = 1.0;
  }

  // Planes 10..13: last 4 on-board moves
  for (let m = 0; m < 4; m++) {
    const pos = board.lastMoves[m];
    if (pos >= 0 && pos < nc) {
      out[(10 + m) * nc + pos] = 1.0;
    }
  }

  // Plane 14: previous move was PASS
  if (board.consecutivePasses > 0) {
    out.fill(1.0, 14 * nc, 15 * nc);
  }

  // Plane 15: side to play is BLACK
  if (selfC === BLACK) {
    out.fill(1.0, 15 * nc, 16 * nc);
  }

  // Plane 16: legal on-board moves
  if (!board.gameOver) {
    const pLeg = 16 * nc;
    for (let i = 0; i < nc; i++) {
      if (board.isLegal(i)) out[pLeg + i] = 1.0;
    }
  }

  return out;
}

/**
 * Decode mini-alphazero-go ONNX output buffers for sample `batchIdx`.
 * Coordinates stay bottom-up (no Y-flip). All metrics are from side-to-play perspective.
 */
export function decodeAzgoOutputs(outputs, boardSize, batchIdx = 0) {
  const nc = boardSize * boardSize;
  const numActions = nc + 1;

  const pBase = batchIdx * numActions;
  const policyLogits = Float32Array.from(
    outputs.policy_logits.subarray(pBase, pBase + numActions)
  );

  const rawValue = Number(outputs.value[batchIdx]);
  const value = Math.max(-1, Math.min(1, rawValue));
  const winrate = Math.max(0, Math.min(1, value * 0.5 + 0.5));

  const scoreLead = outputs.score ? Number(outputs.score[batchIdx]) * nc : null;

  let ownership = null;
  if (outputs.ownership) {
    const oBase = batchIdx * nc;
    ownership = Float32Array.from(outputs.ownership.subarray(oBase, oBase + nc));
  }

  return { policyLogits, value, winrate, scoreLead, ownership };
}

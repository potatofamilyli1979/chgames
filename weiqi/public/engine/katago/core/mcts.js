/**
 * Batched PUCT MCTS for KataGo neural network evaluation.
 * Zero DOM dependencies — runs in both Web Workers and Node.js.
 */

import { BLACK, actionToGtp } from "./go_board.js";

function computeCpuct(parentVisits, cInit, cBase) {
  return cInit + Math.log((1.0 + parentVisits + cBase) / cBase);
}

function sampleFromDistribution(probs, temperature) {
  if (temperature <= 1e-4) {
    let bestIdx = 0;
    let bestVal = -1;
    for (let i = 0; i < probs.length; i++) {
      if (probs[i] > bestVal) {
        bestVal = probs[i];
        bestIdx = i;
      }
    }
    return bestIdx;
  }
  const scaled = new Float64Array(probs.length);
  const invT = 1.0 / temperature;
  let sum = 0;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] > 0) {
      const w = Math.pow(probs[i], invT);
      scaled[i] = w;
      sum += w;
    }
  }
  if (sum <= 0) return probs.length - 1;
  let r = Math.random() * sum;
  for (let i = 0; i < scaled.length; i++) {
    r -= scaled[i];
    if (r <= 0) return i;
  }
  return scaled.length - 1;
}

function maskedSoftmax(logits, legalMask) {
  let maxLogit = -1e30;
  let legalCount = 0;
  for (let a = 0; a < logits.length; a++) {
    if (legalMask[a]) {
      legalCount++;
      if (logits[a] > maxLogit) maxLogit = logits[a];
    }
  }
  const priors = new Float32Array(logits.length);
  let sumExp = 0;
  for (let a = 0; a < logits.length; a++) {
    if (!legalMask[a]) continue;
    const p = Math.exp(logits[a] - maxLogit);
    priors[a] = p;
    sumExp += p;
  }
  const inv = sumExp > 1e-12 ? 1.0 / sumExp : 1.0 / Math.max(1, legalCount);
  for (let a = 0; a < logits.length; a++) {
    if (legalMask[a]) priors[a] *= inv;
  }
  return priors;
}

function buildTopMoves(boardSize, rootColor, visits, qValues, priors, maxCount = 5, usePrior = false) {
  const numActions = boardSize * boardSize + 1;
  const indices = [];
  for (let a = 0; a < numActions; a++) {
    if (usePrior ? priors[a] > 1e-5 : visits[a] > 0) {
      indices.push(a);
    }
  }
  indices.sort((a, b) => {
    if (usePrior) return priors[b] - priors[a];
    if (visits[b] !== visits[a]) return visits[b] - visits[a];
    return priors[b] - priors[a];
  });
  const top = [];
  for (let i = 0; i < Math.min(maxCount, indices.length); i++) {
    const a = indices[i];
    const qPla = qValues[a];
    const wrPla = Math.max(0, Math.min(1, qPla * 0.5 + 0.5));
    const blackWinrate = rootColor === BLACK ? wrPla : 1.0 - wrPla;
    top.push({
      action: a,
      coord: actionToGtp(a, boardSize),
      visits: Math.round(visits[a]),
      prior: Number(priors[a].toFixed(4)),
      blackWinrate: Number(blackWinrate.toFixed(4)),
    });
  }
  return top;
}

function toBlackOwnership(ownPla, rootColor) {
  if (!ownPla) return null;
  const out = new Float32Array(ownPla.length);
  const sign = rootColor === BLACK ? 1.0 : -1.0;
  for (let i = 0; i < ownPla.length; i++) {
    out[i] = Math.max(-1, Math.min(1, ownPla[i] * sign));
  }
  return out;
}

/**
 * Run batched PUCT MCTS using an async evaluator:
 *   evaluateBatch(boards: GoBoard[]) => Promise<Array<{ policyLogits, value, scoreLead?, ownership? }>>
 *
 * Returns move + analysis standardized to Black's perspective.
 */
export async function runBatchedPuctMcts(rootBoard, evaluateBatch, options = {}) {
  const numSims = Math.max(1, Math.trunc(options.numSims ?? 8));
  const batchSize = Math.max(1, Math.trunc(options.batchSize ?? 2));
  const cInit = options.cInit ?? 1.25;
  const cBase = options.cBase ?? 19652.0;
  const fpuReduction = options.fpuReduction ?? 0.2;
  const virtualLoss = options.virtualLoss ?? 1.0;
  const temperature = options.temperature ?? 0.0;
  const shouldAbort = options.shouldAbort || (() => false);
  const onProgress = options.onProgress || null;

  const t0 = performance.now();
  const n = rootBoard.boardSize;
  const numActions = rootBoard.numActions;
  const rootColor = rootBoard.toPlay;
  const passAction = rootBoard.passAction;

  if (rootBoard.gameOver) {
    const { winner } = rootBoard.computeScoreAndOwnership();
    const bwr = winner === BLACK ? 1.0 : winner === 0 ? 0.5 : 0.0;
    return {
      action: passAction,
      blackWinrate: bwr,
      blackScoreLead: null,
      blackOwnership: null,
      topMoves: [],
      simsCompleted: 0,
      evals: 0,
      elapsedMs: performance.now() - t0,
    };
  }

  // Raw policy fast path (numSims <= 1)
  if (numSims <= 1) {
    const [res] = await evaluateBatch([rootBoard]);
    if (shouldAbort()) return null;
    const legal = rootBoard.getLegalMask();
    const priors = maskedSoftmax(res.policyLogits, legal);
    const action = sampleFromDistribution(priors, temperature);
    const qValues = new Float32Array(numActions);
    qValues.fill(res.value);
    const visits = new Float32Array(numActions);
    visits[action] = 1;
    const wrPla = Math.max(0, Math.min(1, res.value * 0.5 + 0.5));
    const blackWinrate = rootColor === BLACK ? wrPla : 1.0 - wrPla;
    const blackScoreLead =
      res.scoreLead != null ? (rootColor === BLACK ? res.scoreLead : -res.scoreLead) : null;
    return {
      action,
      blackWinrate,
      blackScoreLead,
      blackOwnership: toBlackOwnership(res.ownership, rootColor),
      topMoves: buildTopMoves(n, rootColor, visits, qValues, priors, 5, true),
      simsCompleted: 1,
      evals: 1,
      elapsedMs: performance.now() - t0,
    };
  }

  // Arena-style node/edge arrays
  const nodes = [];
  const edges = [];

  const allocNode = () => {
    const idx = nodes.length;
    nodes.push({
      edgeStart: 0,
      edgeCount: 0,
      visits: 0,
      nnValue: 0.0,
      expanded: false,
      terminal: false,
      inFlight: false,
      terminalValue: 0.0,
    });
    return idx;
  };

  const selectEdge = (nodeIdx) => {
    const node = nodes[nodeIdx];
    const start = node.edgeStart;
    const count = node.edgeCount;
    const cPuct = computeCpuct(node.visits, cInit, cBase);
    const sqrtN = Math.sqrt(Math.max(1, node.visits));

    let visitedPolicy = 0.0;
    for (let i = 0; i < count; i++) {
      if (edges[start + i].N > 0) visitedPolicy += edges[start + i].P;
    }
    const fpuQ = node.nnValue - fpuReduction * Math.sqrt(Math.max(0, visitedPolicy));

    let bestEdge = start;
    let bestScore = -1e30;
    for (let i = 0; i < count; i++) {
      const e = edges[start + i];
      const q = e.N > 0 ? e.W / e.N : fpuQ;
      const u = (cPuct * e.P * sqrtN) / (1.0 + e.N);
      const score = q + u;
      if (score > bestScore) {
        bestScore = score;
        bestEdge = start + i;
      }
    }
    return bestEdge;
  };

  const expandNode = (nodeIdx, board, policyLogits, nnValue) => {
    const node = nodes[nodeIdx];
    if (node.expanded) return;
    if (board.gameOver) {
      const { winner } = board.computeScoreAndOwnership();
      const tv = winner === board.toPlay ? 1.0 : winner !== 0 ? -1.0 : 0.0;
      node.expanded = true;
      node.terminal = true;
      node.terminalValue = tv;
      node.nnValue = tv;
      node.inFlight = false;
      return;
    }
    const legal = board.getLegalMask();
    const priors = maskedSoftmax(policyLogits, legal);
    const start = edges.length;
    let count = 0;
    for (let a = 0; a < numActions; a++) {
      if (!legal[a]) continue;
      edges.push({
        childIdx: -1,
        action: a,
        N: 0,
        W: 0.0,
        P: priors[a],
      });
      count++;
    }
    node.edgeStart = start;
    node.edgeCount = count;
    node.nnValue = nnValue;
    node.expanded = true;
    node.terminal = false;
    node.inFlight = false;
  };

  const backup = (path, leafValue) => {
    let v = leafValue;
    for (let i = path.length - 1; i >= 0; i--) {
      v = -v;
      const step = path[i];
      const e = edges[step.edgeIdx];
      e.W += v;
      e.N += 1;
      nodes[step.nodeIdx].visits += 1;
    }
  };

  const undoVirtualLoss = (path) => {
    for (let i = 0; i < path.length; i++) {
      const step = path[i];
      const e = edges[step.edgeIdx];
      e.N -= 1;
      e.W += virtualLoss;
      nodes[step.nodeIdx].visits -= 1;
    }
  };

  const extractRootStats = () => {
    const root = nodes[0];
    const visits = new Float32Array(numActions);
    const qValues = new Float32Array(numActions);
    const priors = new Float32Array(numActions);
    qValues.fill(root.nnValue);
    let totalW = 0;
    let totalN = 0;
    for (let i = 0; i < root.edgeCount; i++) {
      const e = edges[root.edgeStart + i];
      visits[e.action] = e.N;
      priors[e.action] = e.P;
      qValues[e.action] = e.N > 0 ? e.W / e.N : root.nnValue;
      totalW += e.W;
      totalN += e.N;
    }
    const rootQ = totalN > 0 ? totalW / totalN : root.nnValue;
    const wrPla = Math.max(0, Math.min(1, rootQ * 0.5 + 0.5));
    const blackWinrate = rootColor === BLACK ? wrPla : 1.0 - wrPla;
    return { visits, qValues, priors, rootQ, blackWinrate };
  };

  allocNode(); // root = 0
  let rootOwnership = null;
  let rootScoreLead = null;
  let simsDone = 0;
  let nnEvals = 0;
  let lastProgressTs = 0;

  while (simsDone < numSims) {
    if (shouldAbort()) return null;

    const want = Math.min(batchSize, numSims - simsDone);
    const pending = [];
    const pendingBoards = [];

    for (let attempt = 0; attempt < want * 2 && pending.length < want; attempt++) {
      const path = [];
      const curBoard = rootBoard.clone();
      let cur = 0;
      let hitInFlight = false;
      let hitTerminal = false;

      while (nodes[cur].expanded) {
        if (nodes[cur].terminal) {
          undoVirtualLoss(path);
          backup(path, nodes[cur].terminalValue);
          simsDone++;
          hitTerminal = true;
          break;
        }
        const eIdx = selectEdge(cur);
        const e = edges[eIdx];
        curBoard.play(e.action);
        if (e.childIdx < 0) {
          e.childIdx = allocNode();
        }
        e.N += 1;
        e.W -= virtualLoss;
        nodes[cur].visits += 1;
        path.push({ nodeIdx: cur, edgeIdx: eIdx });
        cur = e.childIdx;

        if (nodes[cur].inFlight) {
          hitInFlight = true;
          break;
        }
      }

      if (hitTerminal) {
        if (simsDone >= numSims) break;
        continue;
      }
      if (hitInFlight) {
        undoVirtualLoss(path);
        continue;
      }
      if (curBoard.gameOver) {
        undoVirtualLoss(path);
        const { winner } = curBoard.computeScoreAndOwnership();
        const tv = winner === curBoard.toPlay ? 1.0 : winner !== 0 ? -1.0 : 0.0;
        const nd = nodes[cur];
        nd.expanded = true;
        nd.terminal = true;
        nd.terminalValue = tv;
        nd.nnValue = tv;
        backup(path, tv);
        simsDone++;
        if (simsDone >= numSims) break;
        continue;
      }

      nodes[cur].inFlight = true;
      pending.push({ nodeIdx: cur, board: curBoard, path });
      pendingBoards.push(curBoard);

      // Expand root alone first
      if (cur === 0) break;
    }

    if (pending.length === 0) {
      if (simsDone >= numSims) break;
      continue;
    }

    const evals = await evaluateBatch(pendingBoards);
    if (shouldAbort()) return null;
    nnEvals += evals.length;

    for (let i = 0; i < pending.length; i++) {
      const pl = pending[i];
      const ev = evals[i];
      undoVirtualLoss(pl.path);
      expandNode(pl.nodeIdx, pl.board, ev.policyLogits, ev.value);
      backup(pl.path, ev.value);
      simsDone++;
      if (pl.nodeIdx === 0) {
        rootOwnership = ev.ownership || null;
        rootScoreLead = ev.scoreLead != null ? ev.scoreLead : null;
      }
    }

    const now = performance.now();
    if (onProgress && (now - lastProgressTs > 80 || simsDone >= numSims)) {
      lastProgressTs = now;
      const stats = extractRootStats();
      const elapsedSec = Math.max(0.001, (now - t0) / 1000);
      onProgress({
        simsCompleted: simsDone,
        simsTarget: numSims,
        evalsPerSec: Math.round(nnEvals / elapsedSec),
        blackWinrate: stats.blackWinrate,
        blackScoreLead:
          rootScoreLead != null ? (rootColor === BLACK ? rootScoreLead : -rootScoreLead) : null,
        topMoves: buildTopMoves(n, rootColor, stats.visits, stats.qValues, stats.priors, 5, false),
      });
    }
  }

  const finalStats = extractRootStats();
  let action = passAction;
  if (temperature <= 1e-4) {
    let bestVisits = -1;
    let bestPrior = -1;
    for (let a = 0; a < numActions; a++) {
      const v = finalStats.visits[a];
      if (v > bestVisits || (v === bestVisits && finalStats.priors[a] > bestPrior)) {
        bestVisits = v;
        bestPrior = finalStats.priors[a];
        action = a;
      }
    }
  } else {
    let sumV = 0;
    const probs = new Float32Array(numActions);
    for (let a = 0; a < numActions; a++) sumV += finalStats.visits[a];
    if (sumV > 0) {
      for (let a = 0; a < numActions; a++) probs[a] = finalStats.visits[a] / sumV;
      action = sampleFromDistribution(probs, temperature);
    }
  }

  return {
    action,
    blackWinrate: finalStats.blackWinrate,
    blackScoreLead:
      rootScoreLead != null ? (rootColor === BLACK ? rootScoreLead : -rootScoreLead) : null,
    blackOwnership: toBlackOwnership(rootOwnership, rootColor),
    topMoves: buildTopMoves(
      n,
      rootColor,
      finalStats.visits,
      finalStats.qValues,
      finalStats.priors,
      5,
      false
    ),
    simsCompleted: simsDone,
    evals: nnEvals,
    elapsedMs: performance.now() - t0,
  };
}

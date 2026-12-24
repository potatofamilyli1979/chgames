import { describe, expect, it } from "vitest";
import { choosePlay } from "../src/bot/bot";
import { buildContext } from "../src/bot/context";
import { searchEndgameMinimax, type EndgameSearchResult } from "../src/bot/endgame";
import { evaluateCandidate } from "../src/bot/evaluation";
import { HandPlanSolver } from "../src/bot/handPlan";
import { countRanks, createDeck } from "../src/core/cards";
import { generatePlays } from "../src/core/generate";
import { parsePattern } from "../src/core/pattern";
import { mulberry32 } from "../src/core/rng";
import { customPlayingState, viewOf } from "./helpers";

function consistentEndgame(swapFarmers: boolean) {
  const landlord = [1, 3, 49, 4, 16];
  const farmerA = [5, 10, 15, 20, 25];
  const farmerB = [30, 35, 40, 45, 50];
  const hands: [number[], number[], number[]] = swapFarmers
    ? [landlord, farmerB, farmerA]
    : [landlord, farmerA, farmerB];
  const used = new Set(hands.flat());
  const extras = createDeck().filter((card) => !used.has(card));
  const single = (card: number) => parsePattern([card])!;
  const history = extras.map((card, index) => ({
    player: index % 3,
    kind: "play" as const,
    cards: [card],
    pattern: single(card),
  }));
  return customPlayingState({
    hands,
    landlord: 0,
    currentPlayer: 0,
    history,
  });
}

function runSolver(swapFarmers: boolean): EndgameSearchResult[] {
  const view = viewOf(consistentEndgame(swapFarmers), 0);
  const solver = new HandPlanSolver();
  solver.prime(countRanks(view.hand));
  const context = buildContext(view, solver);
  const pool = generatePlays(view.hand, null).map((option) =>
    evaluateCandidate(context, option, false),
  );
  return searchEndgameMinimax(context, pool, {
    samples: 4,
    maxCandidates: 3,
    maxDepth: 6,
    nodeBudget: 400,
    timeLimitMs: 1000,
    rng: mulberry32(1234),
  });
}

describe("残局 Min-Max 原型", () => {
  it("采样和结果只由公共信息决定，真实隐藏手牌互换不影响", () => {
    const left = runSolver(false);
    const right = runSolver(true);
    expect(right).toEqual(left);
    expect(left.some((result) => result.samples > 0)).toBe(true);
    expect(left.every((result) => result.value >= -1 && result.value <= 1)).toBe(true);
    expect(left.every((result) => result.nodes > 0)).toBe(true);
  });

  it("可以通过 endgameSolver=minimax 接入出牌决策", () => {
    const state = consistentEndgame(false);
    const action = choosePlay(viewOf(state, 0), {
      endgameSolver: "minimax",
      minimax: { samples: 3, maxCandidates: 3, maxDepth: 5, nodeBudget: 300 },
      rng: mulberry32(7),
    });
    expect(action.type).toBe("play");
    if (action.type === "play") {
      expect(parsePattern(action.cards)).not.toBeNull();
    }
  });
});

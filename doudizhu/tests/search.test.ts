import { describe, expect, it } from "vitest";
import { countRanks } from "../src/core/cards";
import { applyAction, createGame, getObservation } from "../src/core/engine";
import { parsePattern } from "../src/core/pattern";
import { generatePlays } from "../src/core/generate";
import { mulberry32 } from "../src/core/rng";
import { buildContext } from "../src/bot/context";
import { evaluateCandidate } from "../src/bot/evaluation";
import { HandPlanSolver } from "../src/bot/handPlan";
import { buildCardMemory } from "../src/bot/memory";
import {
  fastChoosePlay,
  sampleWorld,
  searchCandidates,
  shouldSearchEndgame,
} from "../src/bot/search";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

function playingState() {
  let state = applyAction(createGame(7, 0), { type: "bid", score: 3 });
  state = applyAction(state, { type: "double", doubled: false });
  return state;
}

describe("公共信息确定化与轻量搜索", () => {
  it("采样结果只由 PlayerView 决定，隐藏手牌互换也不影响", () => {
    const state = playingState();
    const view = getObservation(state, 0);
    const swapped = {
      ...state,
      hands: [state.hands[0].slice(), state.hands[2].slice(), state.hands[1].slice()] as [
        number[],
        number[],
        number[],
      ],
    };
    const swappedView = getObservation(swapped, 0);
    expect(swappedView).toEqual(view);
    const memory = buildCardMemory(view);
    const a = sampleWorld(view, memory, mulberry32(1234));
    const b = sampleWorld(swappedView, buildCardMemory(swappedView), mulberry32(1234));
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(a!.state.hands).toEqual(b!.state.hands);
  });

  it("每份采样都满足张数、无重复牌和已知底牌归地主", () => {
    const state = playingState();
    for (let player = 0; player < 3; player++) {
      const view = getObservation(state, player);
      const memory = buildCardMemory(view);
      const sampled = sampleWorld(view, memory, mulberry32(7 + player));
      expect(sampled).not.toBeNull();
      const hands = sampled!.state.hands;
      expect(hands[player]).toEqual(view.hand);
      for (let p = 0; p < 3; p++) expect(hands[p]!.length).toBe(view.handCounts[p]);
      const all = hands.flat();
      expect(new Set(all).size).toBe(all.length);
      const playedCount = view.history
        .filter((entry) => entry.kind === "play")
        .reduce((sum, entry) => sum + (entry.cards?.length ?? 0), 0);
      expect(all.length + playedCount).toBe(54);
      for (const card of memory.knownCardsByPlayer[view.landlord!] ?? []) {
        expect(hands[view.landlord!]).toContain(card);
      }
    }
  });

  it("rollout 快速策略也会封堵地主报单，不因队友剩两张而让牌", () => {
    const lastPlay = parsePattern(c(4))!;
    const state = customPlayingState({
      hands: [c(6), c(8, 9), c(1, 1, 2, 3, 7, 7, 9, 10, 10)],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: c(4), pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: c(4), pattern: lastPlay }],
    });
    const action = fastChoosePlay(getObservation(state, 2));
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      expect(pattern.mainRank).toBe(10);
    }
  });

  it("rollout 快速策略也不会硬拆已经压住牌权的队友单牌", () => {
    const lastPlay = parsePattern([33])!; // 队友出 J
    const state = customPlayingState({
      hands: [
        [32], // 地主：J
        [40], // 队友：剩 K
        [4, 16, 48], // 自己：4、7、2
      ],
      landlord: 0,
      currentPlayer: 2,
      lastPlay: { player: 1, cards: [33], pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: [33], pattern: lastPlay }],
    });
    expect(fastChoosePlay(getObservation(state, 2))).toEqual({ type: "pass" });
  });

  it("rollout 快速策略在对手快走完时也会拆 A 抢单牌牌权", () => {
    const lastPlay = parsePattern([16])!; // 农民出 7
    const state = customPlayingState({
      hands: [
        [0, 1, 2, 4, 44, 45, 46, 48, 49], // 333、4、AAA、22
        [52, 8, 9, 12, 13], // 小王、55、66
        [20, 21, 24, 25, 28, 29, 32, 33, 36, 37], // 88、99、1010、JJ、QQ
      ],
      landlord: 0,
      currentPlayer: 0,
      lastPlay: { player: 1, cards: [16], pattern: lastPlay },
      history: [{ player: 1, kind: "play", cards: [16], pattern: lastPlay }],
    });
    const action = fastChoosePlay(getObservation(state, 0));
    expect(action.type).toBe("play");
    if (action.type === "play") {
      const pattern = parsePattern(action.cards)!;
      expect(pattern.type).toBe("single");
      expect(pattern.mainRank).toBe(11);
    }
  });

  it("残局搜索在任意一家剩 <=6 张或全桌剩 <=10 张时触发", () => {
    expect(shouldSearchEndgame([7, 7, 7])).toBe(false);
    expect(shouldSearchEndgame([8, 8, 8])).toBe(false);
    expect(shouldSearchEndgame([6, 16, 16])).toBe(true);
    expect(shouldSearchEndgame([3, 16, 16])).toBe(true);
    expect(shouldSearchEndgame([4, 3, 3])).toBe(true);
  });

  it("rollout 搜索遵守节点和时间预算", () => {
    const state = playingState();
    const view = getObservation(state, state.currentPlayer);
    const solver = new HandPlanSolver();
    solver.prime(countRanks(view.hand));
    const context = buildContext(view, solver);
    const options = generatePlays(view.hand, null);
    const pool = options.slice(0, 3).map((option) => evaluateCandidate(context, option, false));

    const noNodes = searchCandidates(context, pool, {
      rng: mulberry32(99),
      rollouts: 4,
      maxCandidates: 2,
      nodeBudget: 0,
    });
    expect(noNodes.every((result) => result.rollouts === 0)).toBe(true);
    expect(noNodes.every((result) => result.winRate === 0.5)).toBe(true);

    const noTime = searchCandidates(context, pool, {
      rng: mulberry32(99),
      rollouts: 4,
      maxCandidates: 2,
      timeLimitMs: 0,
    });
    expect(noTime.every((result) => result.rollouts === 0)).toBe(true);
    expect(noTime.every((result) => result.winRate === 0.5)).toBe(true);
  });

  it("搜索时间预算使用注入的时间源", () => {
    const state = playingState();
    const view = getObservation(state, state.currentPlayer);
    const solver = new HandPlanSolver();
    solver.prime(countRanks(view.hand));
    const context = buildContext(view, solver);
    const options = generatePlays(view.hand, null);
    const pool = options.slice(0, 3).map((option) => evaluateCandidate(context, option, false));

    let calls = 0;
    const results = searchCandidates(context, pool, {
      rng: mulberry32(99),
      rollouts: 4,
      maxCandidates: 2,
      timeLimitMs: 10,
      now: () => {
        calls++;
        return calls * 100;
      },
    });
    expect(calls).toBeGreaterThan(0);
    expect(results.every((result) => result.rollouts === 0)).toBe(true);
  });

  it("搜索返回前两名候选的合法 rollout 统计", () => {
    const state = playingState();
    const view = getObservation(state, state.currentPlayer);
    const solver = new HandPlanSolver();
    solver.prime(countRanks(view.hand));
    const context = buildContext(view, solver);
    const options = generatePlays(view.hand, null);
    const pool = options.slice(0, 3).map((option) => evaluateCandidate(context, option, false));
    const results = searchCandidates(context, pool, {
      rng: mulberry32(99),
      rollouts: 4,
      maxCandidates: 2,
    });
    expect(results).toHaveLength(2);
    expect(results.every((result) => result.rollouts === 2)).toBe(true);
    for (const result of results) {
      expect(result.winRate).toBeGreaterThanOrEqual(0);
      expect(result.winRate).toBeLessThanOrEqual(1);
    }
  });
});

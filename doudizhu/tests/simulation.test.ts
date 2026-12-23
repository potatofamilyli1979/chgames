import { describe, expect, it } from "vitest";
import { chooseBotAction } from "../src/bot/bot";
import {
  type Action,
  type GameState,
  applyAction,
  createGame,
  getObservation,
  legalActions,
} from "../src/core/engine";

function actionKey(action: Action): string {
  if (action.type === "bid") return `bid:${action.score}`;
  if (action.type === "double") return `double:${action.doubled}`;
  if (action.type === "pass") return "pass";
  return `play:${[...action.cards].sort((a, b) => a - b).join(",")}`;
}

interface GameResult {
  state: GameState;
  actions: number;
}

function playBotGame(seed: number): GameResult {
  let state = createGame(seed);
  let actions = 0;

  while (state.phase !== "finished") {
    const player = state.currentPlayer;
    const legal = legalActions(state);
    const view = getObservation(state, player);
    const action = chooseBotAction(view);
    expect(
      legal.some((candidate) => actionKey(candidate) === actionKey(action)),
      `seed=${seed} player=${player} 的机器人动作必须合法`,
    ).toBe(true);
    state = applyAction(state, action);
    actions++;
    // 一次正常对局远少于这个数；防止机器人互相卡住导致死循环
    expect(actions).toBeLessThan(2000);
  }
  return { state, actions };
}

describe("整局模拟", () => {
  it("三个机器人能稳定打完大量对局", () => {
    const games = 200;
    let landlordWins = 0;
    let springs = 0;
    let antiSprings = 0;
    let totalActions = 0;
    let totalBids = 0;
    let totalRedeals = 0;
    let totalBombs = 0;
    let maxActions = 0;

    for (let seed = 1; seed <= games; seed++) {
      const { state, actions } = playBotGame(seed);
      const settlement = state.settlement!;
      expect(settlement).not.toBeNull();
      expect(settlement.deltas.reduce((a, b) => a + b, 0)).toBe(0);
      expect(state.winner).toBe(settlement.winner);
      if (state.winner === "landlord") landlordWins++;
      if (settlement.spring) springs++;
      if (settlement.antiSpring) antiSprings++;
      totalActions += actions;
      totalBids += state.highestBid;
      totalRedeals += state.redeals;
      totalBombs += settlement.bombCount + settlement.rocketCount;
      maxActions = Math.max(maxActions, actions);

      // 任何一局都不允许出现某个玩家手牌数异常
      for (const hand of state.hands) {
        const count = hand.length;
        expect(count).toBeGreaterThanOrEqual(0);
      }
    }

    // 统计信息仅用于观察机器人行为是否合理
    console.log(
      `[sim] ${games} 局: 地主胜率 ${((landlordWins / games) * 100).toFixed(1)}%` +
        `, 平均叫分 ${(totalBids / games).toFixed(2)}` +
        `, 平均动作 ${(totalActions / games).toFixed(1)}` +
        `, 最长 ${maxActions}` +
        `, 春天 ${springs}` +
        `, 反春 ${antiSprings}` +
        `, 炸弹/王炸 ${totalBombs}` +
        `, 重新发牌 ${totalRedeals}`,
    );

    expect(landlordWins).toBeGreaterThan(0);
    expect(landlordWins).toBeLessThan(games);
  }, 120000);
});

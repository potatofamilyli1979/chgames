import { describe, expect, it } from "vitest";
import { type AppState, appReducer, createInitialAppState } from "../src/appState";
import { type GameState, applyAction } from "../src/core/engine";
import {
  type SessionState,
  createSession,
  settleRound,
} from "../src/core/session";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

function finishedGame(): { playing: GameState; finished: GameState } {
  const playing = customPlayingState({
    hands: [c(0), c(1, 2), c(3, 4)],
    highestBid: 1,
  });
  const finished = applyAction(playing, { type: "play", cards: c(0) });
  expect(finished.phase).toBe("finished");
  return { playing, finished };
}

function appWith(session: SessionState = createSession(), dealId = 5): AppState {
  return { game: finishedGame().playing, session, dealId };
}

describe("App 状态流", () => {
  it("初始状态：第 1 张牌局、每人 200 分、处于叫分阶段", () => {
    const state = createInitialAppState();
    expect(state.dealId).toBe(1);
    expect(state.session).toEqual(createSession());
    expect(state.game.phase).toBe("bidding");
  });

  it("一局结束且结算成功时，恰好把分数和战绩记入牌局一次", () => {
    const { finished } = finishedGame();
    const before = appWith();
    const after = appReducer(before, { type: "game", dealId: before.dealId, game: finished });

    expect(after.game).toBe(finished);
    // 地主春天获胜：底分 1 × 倍数 2 × 2 = 每份 2 分
    expect(after.session).toMatchObject({
      balances: [204, 198, 198],
      wins: [1, 0, 0],
      losses: [0, 1, 1],
      rounds: 1,
      ended: false,
    });

    const again = appReducer(after, { type: "game", dealId: after.dealId, game: finished });
    expect(again.session).toBe(after.session);
    expect(again.session.rounds).toBe(1);
  });

  it("过期的机器人动作会被丢弃", () => {
    const { finished } = finishedGame();
    const before = appWith(createSession(), 5);
    const stale = appReducer(before, { type: "game", dealId: 4, game: finished });
    expect(stale).toBe(before);
  });

  it("下一局保留积分和战绩，但换一副新牌", () => {
    const { playing, finished } = finishedGame();
    let state: AppState = { game: playing, session: createSession(), dealId: 5 };
    state = appReducer(state, { type: "game", dealId: state.dealId, game: finished });
    const scored = state.session;

    const next = appReducer(state, { type: "next-round" });
    expect(next.session).toBe(scored);
    expect(next.dealId).toBe(6);
    expect(next.game.phase).toBe("bidding");
    expect(next.game.hands[0]).toHaveLength(17);

    // 新一局里的旧动作也要被 dealId 拦掉
    const stale = appReducer(next, { type: "game", dealId: state.dealId, game: finished });
    expect(stale).toBe(next);
  });

  it("重新开局会清零积分与战绩；已结束的牌局不能直接下一局", () => {
    const { finished } = finishedGame();
    const session = settleRound(createSession(), finished.settlement!);
    const endedSession: SessionState = { ...session, balances: [0, 300, 300], ended: true };
    const ended: AppState = { game: finished, session: endedSession, dealId: 5 };

    expect(appReducer(ended, { type: "next-round" })).toBe(ended);

    const restarted = appReducer(ended, { type: "restart-session" });
    expect(restarted.session).toEqual(createSession());
    expect(restarted.dealId).toBe(6);
    expect(restarted.game.phase).toBe("bidding");
  });
});

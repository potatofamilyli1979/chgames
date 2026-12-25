import { describe, expect, it } from "vitest";
import {
  type AppState,
  appReducer,
  createInitialAppState,
  createPlayerProfiles,
  voiceIdForPlayer,
} from "../src/appState";
import { WATER_MARGIN_NAMES, characterAssetId } from "../src/characters";
import { type GameState, applyAction } from "../src/core/engine";
import { mulberry32 } from "../src/core/rng";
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
  return { game: finishedGame().playing, session, players: seedPlayers(), dealId };
}

function seedPlayers() {
  return createPlayerProfiles(mulberry32(20261223));
}

describe("App 状态流", () => {
  it("初始状态：第 1 张牌局、每人 200 分、处于叫分阶段，机器人有水浒名字", () => {
    const state = createInitialAppState();
    expect(state.dealId).toBe(1);
    expect(state.session).toEqual(createSession());
    expect(state.game.phase).toBe("bidding");
    expect(state.players).toHaveLength(3);
    expect(state.players[0].name).toBe("你");
    expect(state.players[1].name).not.toBe(state.players[2].name);
    for (const player of state.players.slice(1)) {
      expect(WATER_MARGIN_NAMES).toContain(player.name);
      expect(player.voiceId).toBe(characterAssetId(player.name));
    }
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
    let state: AppState = {
      game: playing,
      session: createSession(),
      players: seedPlayers(),
      dealId: 5,
    };
    const playersBefore = state.players;
    state = appReducer(state, { type: "game", dealId: state.dealId, game: finished });
    const scored = state.session;

    const next = appReducer(state, { type: "next-round" });
    expect(next.session).toBe(scored);
    expect(next.players).toBe(playersBefore);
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
    const ended: AppState = {
      game: finished,
      session: endedSession,
      players: seedPlayers(),
      dealId: 5,
    };

    expect(appReducer(ended, { type: "next-round" })).toBe(ended);

    const restarted = appReducer(ended, { type: "restart-session" });
    expect(restarted.session).toEqual(createSession());
    expect(restarted.dealId).toBe(6);
    expect(restarted.game.phase).toBe("bidding");
    expect(restarted.players[0].name).toBe("你");
    expect(restarted.players[1].name).not.toBe(restarted.players[2].name);
  });

  it("播报用声：人类可设置，AI 用各自角色的专属声线", () => {
    const players = [
      { name: "你", voiceId: null },
      { name: "扈三娘", voiceId: "stella" },
      { name: "宋江", voiceId: "tide" },
    ] as const;
    // 设置里把“我”的声音改成女声，不影响两个 AI 角色。
    expect(voiceIdForPlayer(0, players, "stella")).toBe("stella");
    expect(voiceIdForPlayer(1, players, "tide")).toBe("husanniang");
    expect(voiceIdForPlayer(2, players, "stella")).toBe("songjiang");
  });

  it("旧存档里 AI 还写着 tide/stella 时，也按角色名改用专用声线", () => {
    const players = [
      { name: "你", voiceId: null },
      { name: "扈三娘", voiceId: "stella" },
      { name: "宋江", voiceId: "tide" },
    ] as const;
    expect(voiceIdForPlayer(1, players, "tide")).toBe("husanniang");
  });
});

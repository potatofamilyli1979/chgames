import { describe, expect, it } from "vitest";
import {
  createGame,
  createNextHand,
  declareSelfKong,
  declareWin,
  discardTile,
  getSelfKongOptions,
  getSelfWin,
  respondHuman,
  resetToNewGame,
} from "../src/core/game";
import type { GameResult, GameState, Meld } from "../src/core/types";

const HAND_A_13 = [
  "1m",
  "2m",
  "4m",
  "5m",
  "6m",
  "7m",
  "8m",
  "9m",
  "5p",
  "5p",
  "7s",
  "7s",
  "7s",
];
const HAND_B_13 = [
  "1m",
  "2m",
  "4m",
  "5m",
  "6m",
  "7m",
  "8m",
  "9m",
  "5p",
  "5p",
  "8s",
  "8s",
  "8s",
];

function stateWith(
  setup: (state: GameState) => void,
  options: { seed?: number } = {},
): GameState {
  const state = createGame({ seed: options.seed ?? 17, humanSeat: 0 });
  for (const player of state.players) {
    player.hand = [];
    player.melds = [];
    player.discards = [];
    player.flowers = [];
    player.score = 0;
  }
  state.wall = ["9p", "9p", "9p", "9p"];
  state.phase = "discard";
  state.current = 0;
  state.drawnTile = null;
  state.drawInfo = null;
  state.pending = null;
  state.lastDiscard = null;
  state.result = null;
  state.dealer = 0;
  state.roundWind = 0;
  setup(state);
  return state;
}

function resultWith(partial: Partial<GameResult>): GameResult {
  return {
    kind: "win",
    winner: 0,
    fromSeat: null,
    winKind: "self-draw",
    evaluation: null,
    deltas: [0, 0, 0, 0],
    scores: [0, 0, 0, 0],
    reason: "自摸",
    snapshot: null,
    ...partial,
  };
}

describe("国标麻将完整对局流程", () => {
  it("自摸：八番起和、结算分数与累计分", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = [...HAND_A_13, "3m"];
      draft.drawnTile = "3m";
      draft.drawInfo = {
        source: "normal",
        kongReplacement: false,
        lastTile: false,
        flowersReplaced: 0,
      };
    });
    const evaluation = getSelfWin(state, 0);
    expect(evaluation).not.toBeNull();
    expect(evaluation!.fans.some((fan) => fan.name === "清龙")).toBe(true);
    const finished = declareWin(state, 0);
    expect(finished.phase).toBe("ended");
    expect(finished.result?.kind).toBe("win");
    expect(finished.result?.winner).toBe(0);
    expect(finished.result?.winKind).toBe("self-draw");
    expect(finished.result?.snapshot?.winningTile).toBe("3m");
    expect(finished.result?.evaluation?.totalFan).toBe(evaluation!.totalFan);
    const points = 8 + evaluation!.totalFan;
    expect(finished.result?.deltas).toEqual([points * 3, -points, -points, -points]);
    expect(finished.players[0].score).toBe(points * 3);
  });

  it("截和：离出牌者更近的玩家优先，过牌后下一家才和", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = HAND_A_13;
      draft.players[1].hand = HAND_B_13;
      draft.players[3].hand = ["3m"];
      draft.current = 3;
      draft.drawnTile = "3m";
    });
    const afterDiscard = discardTile(state, "3m");
    expect(afterDiscard.phase).toBe("claim");
    expect(afterDiscard.pending?.fromSeat).toBe(3);
    expect(afterDiscard.pending?.tile).toBe("3m");
    expect(afterDiscard.pending?.canHu).toBe(true);
    expect(afterDiscard.pending?.aiHuSeats).toEqual([1]);
    expect(afterDiscard.pending?.options).toEqual([]);

    const humanWins = respondHuman(afterDiscard, { type: "hu" });
    expect(humanWins.result?.winner).toBe(0);
    expect(humanWins.result?.winKind).toBe("ron");
    expect(humanWins.result?.fromSeat).toBe(3);

    const aiWins = respondHuman(afterDiscard, { type: "pass" });
    expect(aiWins.result?.winner).toBe(1);
    expect(aiWins.result?.winKind).toBe("ron");
    expect(aiWins.result?.fromSeat).toBe(3);
    expect(aiWins.phase).toBe("ended");
  });

  it("截和：AI 比人类更近时直接由 AI 和牌，不弹出人的选择", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = HAND_A_13;
      draft.players[3].hand = HAND_B_13;
      draft.players[2].hand = ["3m"];
      draft.current = 2;
      draft.drawnTile = "3m";
    });
    const afterDiscard = discardTile(state, "3m");
    expect(afterDiscard.pending).toBeNull();
    expect(afterDiscard.result?.winner).toBe(3);
    expect(afterDiscard.result?.winKind).toBe("ron");
    expect(afterDiscard.phase).toBe("ended");
  });

  it("点和计分：点炮者付底分+番，另两家各付 8 分", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = HAND_A_13;
      draft.players[1].hand = HAND_B_13;
      draft.players[3].hand = ["3m"];
      draft.current = 3;
      draft.drawnTile = "3m";
    });
    const afterDiscard = discardTile(state, "3m");
    const humanWins = respondHuman(afterDiscard, { type: "hu" });
    const total = humanWins.result!.evaluation!.totalFan;
    expect(humanWins.result?.deltas).toEqual([total + 24, -8, -8, -(8 + total)]);
    expect(humanWins.result!.deltas.reduce((sum, value) => sum + value, 0)).toBe(0);
  });

  it("补杠被抢：人类可以抢杠和；过牌后补杠完成并补牌", () => {
    const meld: Meld = {
      id: 1,
      kind: "peng",
      tiles: ["3m", "3m", "3m"],
      from: 2,
      claimedTile: "3m",
    };
    const base = stateWith((draft) => {
      draft.players[0].hand = HAND_A_13;
      draft.players[1].hand = [
        "3m",
        "1p",
        "1p",
        "2p",
        "2p",
        "4p",
        "4p",
        "5p",
        "5p",
        "6p",
        "6p",
      ];
      draft.players[1].melds = [meld];
      draft.current = 1;
      draft.drawnTile = "3m";
      draft.wall = ["2s", "3s"];
    });
    expect(getSelfKongOptions(base, 1).some((option) => option.type === "added")).toBe(true);
    const robbed = declareSelfKong(base, {
      type: "added",
      tile: "3m",
      label: "补杠",
      meldId: 1,
    });
    expect(robbed.phase).toBe("claim");
    expect(robbed.pending?.kind).toBe("robbed-kong");
    expect(robbed.pending?.canHu).toBe(true);
    expect(robbed.pending?.meldId).toBe(1);
    const humanWins = respondHuman(robbed, { type: "hu" });
    expect(humanWins.result?.winner).toBe(0);
    expect(humanWins.result?.winKind).toBe("robbed-kong");
    expect(humanWins.result?.fromSeat).toBe(1);
    expect(
      humanWins.result?.evaluation?.fans.some((fan) => fan.name === "抢杠和"),
    ).toBe(true);

    const passed = respondHuman(robbed, { type: "pass" });
    expect(passed.pending).toBeNull();
    expect(passed.players[1].melds[0].kind).toBe("gang");
    expect(passed.players[1].melds[0].gangKind).toBe("added");
    expect(passed.players[1].hand.includes("3m")).toBe(false);
    expect(passed.drawnTile).toBe("3s");
    expect(passed.current).toBe(1);
  });

  it("暗杠后补牌自摸：杠上开花", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = [
        "1m",
        "1m",
        "1m",
        "1m",
        "2m",
        "3m",
        "4m",
        "5m",
        "6m",
        "7m",
        "7m",
        "8m",
        "9m",
        "8m",
      ];
      draft.drawnTile = "1m";
      draft.wall = ["2p", "2p", "8m"];
    });
    const options = getSelfKongOptions(state, 0);
    expect(options.some((option) => option.type === "concealed" && option.tile === "1m")).toBe(true);
    const kong = declareSelfKong(state, {
      type: "concealed",
      tile: "1m",
      label: "暗杠",
    });
    expect(kong.drawnTile).toBe("8m");
    expect(kong.drawInfo?.kongReplacement).toBe(true);
    const evaluation = getSelfWin(kong, 0);
    expect(evaluation).not.toBeNull();
    expect(evaluation!.fans.some((fan) => fan.name === "杠上开花")).toBe(true);
    const finished = declareWin(kong, 0);
    expect(finished.result?.winKind).toBe("self-draw");
    expect(finished.result?.evaluation?.fans.some((fan) => fan.name === "杠上开花")).toBe(true);
  });

  it("牌墙摸尽且无人和牌时流局", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = ["1m"];
      draft.drawnTile = "1m";
      draft.wall = [];
    });
    const finished = discardTile(state, "1m");
    expect(finished.phase).toBe("ended");
    expect(finished.result?.kind).toBe("draw");
    expect(finished.result?.winner).toBeNull();
    expect(finished.result?.deltas).toEqual([0, 0, 0, 0]);
  });

  it("下一局：庄家和牌连庄，闲家和牌或流局轮庄，轮过北家进圈风", () => {
    const base = createGame({ seed: 1, dealer: 0, roundWind: 0, humanSeat: 0 });
    base.result = resultWith({ winner: 0, scores: [10, 20, 30, 40] });
    const stays = createNextHand(base, { seed: 2 });
    expect(stays.dealer).toBe(0);
    expect(stays.roundWind).toBe(0);
    expect(stays.players.map((player) => player.score)).toEqual([10, 20, 30, 40]);
    expect(stays.handNumber).toBe(base.handNumber + 1);

    const nextDealer = createGame({ seed: 1, dealer: 0, roundWind: 0, humanSeat: 0 });
    nextDealer.result = resultWith({ winner: 2, scores: [0, 0, 0, 0] });
    const rotated = createNextHand(nextDealer, { seed: 2 });
    expect(rotated.dealer).toBe(1);
    expect(rotated.roundWind).toBe(0);

    const northDealer = createGame({ seed: 1, dealer: 3, roundWind: 0, humanSeat: 0 });
    northDealer.result = resultWith({ winner: 0, scores: [0, 0, 0, 0] });
    const newRound = createNextHand(northDealer, { seed: 2 });
    expect(newRound.dealer).toBe(0);
    expect(newRound.roundWind).toBe(1);
  });

  it("重置比分：回到东场东家、四家重新从 1000 分开始", () => {
    const state = createGame({ seed: 1, dealer: 2, roundWind: 3, humanSeat: 0, scores: [10, 20, 30, 40] });
    state.result = resultWith({ scores: [10, 20, 30, 40] });
    const reset = resetToNewGame(state, 4);
    expect(reset.dealer).toBe(0);
    expect(reset.roundWind).toBe(0);
    expect(reset.handNumber).toBe(1);
    expect(reset.players.map((player) => player.score)).toEqual([1000, 1000, 1000, 1000]);
    expect(reset.players[0].isHuman).toBe(true);
  });

  it("人类出牌落在牌河，随后按顺序进入下一家摸牌", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = ["1m", "2m", "3m", "4m", "5m", "6m", "7m", "8m", "9m", "1p", "2p", "3p", "4p", "5p"];
      draft.drawnTile = "5p";
      draft.players[1].hand = ["1s"];
    });
    // 让其他家无法和牌，并给下一家留一张可摸的牌。
    state.players[1].hand = [];
    state.wall = ["6p"];
    const afterDiscard = discardTile(state, "5p");
    expect(afterDiscard.pending).toBeNull();
    expect(afterDiscard.current).toBe(1);
    expect(afterDiscard.players[0].discards).toContain("5p");
    expect(afterDiscard.players[1].hand).toEqual(["6p"]);
    expect(afterDiscard.drawnTile).toBe("6p");
    expect(afterDiscard.players[1].melds).toEqual([]);
  });

  it("人类打出的牌不能给自己生成吃碰杠胡选项", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = [
        "3m",
        "3m",
        "3m",
        "1p",
        "4p",
        "7p",
        "2s",
        "5s",
        "8s",
        "1z",
        "2z",
        "4z",
        "5z",
        "6z",
      ];
      draft.drawnTile = "6z";
      draft.current = 0;
      draft.wall = ["9p"];
    });
    const afterDiscard = discardTile(state, "3m");
    // 自己的弃牌不会再弹回给自己碰/杠；下一家正常摸牌。
    expect(afterDiscard.pending).toBeNull();
    expect(afterDiscard.players[0].discards).toContain("3m");
    expect(afterDiscard.current).toBe(1);
    expect(afterDiscard.phase).toBe("discard");
  });

  it("其他家打出的牌仍然可以碰", () => {
    const state = stateWith((draft) => {
      draft.players[0].hand = [
        "3m",
        "3m",
        "1p",
        "2p",
        "4p",
        "5p",
        "7p",
        "8p",
        "1s",
        "2s",
        "4s",
        "5s",
        "7s",
      ];
      draft.players[1].hand = ["3m"];
      draft.current = 1;
      draft.drawnTile = "3m";
      draft.wall = ["9p", "9p"];
    });
    const afterDiscard = discardTile(state, "3m");
    expect(afterDiscard.pending?.fromSeat).toBe(1);
    expect(
      afterDiscard.pending?.options.some((option) => option.type === "peng"),
    ).toBe(true);
  });
});

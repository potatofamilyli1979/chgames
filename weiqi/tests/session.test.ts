import { describe, expect, it } from "vitest";
import {
  confirmScoring,
  createGame,
  playMove,
  resignGame,
} from "../src/core/game";
import { humanTurn, undoForMode } from "../src/core/session";
import { BLACK, WHITE } from "../src/core/types";

describe("按模式悔棋", () => {
  it("人机模式：电脑思考中撤回玩家刚落的一手", () => {
    const start = createGame(9);
    const afterHuman = playMove(start, 4 * 9 + 4);
    expect(afterHuman.turn).toBe(WHITE);
    const undone = undoForMode(afterHuman, "ai");
    expect(undone.turn).toBe(BLACK);
    expect(undone.moves).toHaveLength(0);
    expect(undone.board).toEqual(start.board);
  });

  it("人机模式：电脑应手后撤回电脑一手和玩家上一手", () => {
    const start = createGame(9);
    const afterHuman = playMove(start, 4 * 9 + 4);
    const afterAi = playMove(afterHuman, 4 * 9 + 5);
    expect(afterAi.turn).toBe(BLACK);
    const undone = undoForMode(afterAi, "ai");
    expect(undone.turn).toBe(BLACK);
    expect(undone.moves).toHaveLength(0);
    expect(undone.board).toEqual(start.board);
  });

  it("人机模式：玩家停一手、电脑也停一手后，撤回两手回到玩家落子前", () => {
    const start = createGame(9);
    const afterHumanPass = playMove(start, null);
    const afterAiPass = playMove(afterHumanPass, null);
    expect(afterAiPass.phase).toBe("scoring");
    expect(afterAiPass.turn).toBe(BLACK);
    const undone = undoForMode(afterAiPass, "ai");
    expect(undone.phase).toBe("playing");
    expect(undone.turn).toBe(BLACK);
    expect(undone.passStreak).toBe(0);
    expect(undone.moves).toHaveLength(0);
  });

  it("本地双人模式只撤回一手", () => {
    const start = createGame(9);
    const afterBlack = playMove(start, 40);
    const afterWhite = playMove(afterBlack, 41);
    const undone = undoForMode(afterWhite, "local");
    expect(undone.moves).toHaveLength(1);
    expect(undone.turn).toBe(WHITE);
    expect(undone.board).toEqual(afterBlack.board);
    // 本地双人连续两手停一手后，撤回第二手
    const afterTwoPasses = playMove(playMove(start, null), null);
    expect(afterTwoPasses.phase).toBe("scoring");
    const oneBack = undoForMode(afterTwoPasses, "local");
    expect(oneBack.phase).toBe("playing");
    expect(oneBack.passStreak).toBe(1);
    expect(oneBack.turn).toBe(WHITE);
  });

  it("已结束的对局不提供悔棋", () => {
    const ended = resignGame(createGame(9), BLACK);
    expect(undoForMode(ended, "ai")).toBe(ended);
  });

  it("确认数目后也不提供悔棋（界面会先让玩家继续对局）", () => {
    const scoring = playMove(playMove(createGame(9), null), null);
    const ended = confirmScoring(scoring);
    expect(ended.phase).toBe("ended");
    expect(undoForMode(ended, "ai")).toBe(ended);
  });

  it("humanTurn：人机模式只有黑方（玩家）能落子，双人模式双方都能", () => {
    const start = createGame(9);
    const afterBlack = playMove(start, 40);
    expect(humanTurn(start, "ai")).toBe(true);
    expect(humanTurn(afterBlack, "ai")).toBe(false);
    expect(humanTurn(afterBlack, "local")).toBe(true);
    const scoring = playMove(playMove(start, null), null);
    expect(humanTurn(scoring, "local")).toBe(false);
  });
});

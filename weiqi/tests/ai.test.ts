import { describe, expect, it } from "vitest";
import {
  buildSyncCommands,
  DIFFICULTY_LEVELS,
  EngineError,
  gtpBody,
} from "../src/ai/gnugoClient";
import { difficultyOption } from "../src/ai/difficulty";
import { findFallbackMove } from "../src/ai/fallback";
import { katagoActions, parseKataGoAction } from "../src/ai/katagoClient";
import { createGame, isLegalMove, playMove } from "../src/core/game";
import { BLACK } from "../src/core/types";
import { position } from "./helpers";

describe("GNU Go Worker 客户端（纯协议部分）", () => {
  it("每次请求都从规则层重建盘面，跳过停一手", () => {
    let state = createGame(9);
    state = playMove(state, 4 * 9 + 4); // 黑 E5
    state = playMove(state, null); // 白停一手
    const commands = buildSyncCommands(state, 5);
    expect(commands).toEqual([
      "boardsize 9",
      "clear_board",
      "komi 7.5",
      "level 5",
      "play B E5",
    ]);
  });

  it("每次请求重建后会带上当前所有落子；19 路坐标使用 GTP 字母", () => {
    let state = createGame(19);
    state = playMove(state, 3 * 19 + 15); // 白 Q16? 先黑
    state = playMove(state, 15 * 19 + 3); // 白 D4
    const commands = buildSyncCommands(state, 10);
    expect(commands.slice(0, 4)).toEqual([
      "boardsize 19",
      "clear_board",
      "komi 7.5",
      "level 10",
    ]);
    expect(commands.slice(4)).toEqual(["play B Q16", "play W D4"]);
  });

  it("解析 GTP 响应：= 正文、PASS、错误响应", () => {
    expect(gtpBody("= D4\n\n", "genmove W")).toBe("D4");
    expect(gtpBody("= PASS\n\n", "genmove W")).toBe("PASS");
    expect(gtpBody("=\n\n", "clear_board")).toBe("");
    expect(gtpBody("=1 T19\n\n", "genmove B")).toBe("T19");
    expect(() => gtpBody("? illegal move\n\n", "play B D4")).toThrow(EngineError);
    expect(() => gtpBody("?1 unknown command\n\n", "bad")).toThrow(/bad 失败/);
  });

  it("三档难度对应 GNU Go 1 / 5 / 10 级", () => {
    expect(DIFFICULTY_LEVELS).toEqual({ easy: 1, normal: 5, hard: 10 });
  });

  it("难度引擎：入门/普通 GNU Go，高手 KataGo 8 次模拟", () => {
    expect(difficultyOption("easy")).toMatchObject({ engine: "gnugo", level: 1 });
    expect(difficultyOption("normal")).toMatchObject({ engine: "gnugo", level: 5 });
    expect(difficultyOption("hard")).toMatchObject({
      engine: "katago",
      level: 10,
      sims: 8,
    });
  });
});

describe("KataGo 盘面转换（纯协议部分）", () => {
  it("把规则层棋谱压成 action 列表，停一手用 size²", () => {
    let state = createGame(9);
    state = playMove(state, 4 * 9 + 4);
    state = playMove(state, null);
    state = playMove(state, 4 * 9 + 5);
    expect(katagoActions(state)).toEqual([4 * 9 + 4, 9 * 9, 4 * 9 + 5]);
  });

  it("解析 action：合法顶点、size² 停一手、无效值", () => {
    expect(parseKataGoAction(40, 9)).toEqual({ kind: "move", vertex: 40 });
    expect(parseKataGoAction(9 * 9, 9)).toEqual({ kind: "pass" });
    expect(parseKataGoAction(9 * 9 + 1, 9)).toBeNull();
    expect(parseKataGoAction(-1, 9)).toBeNull();
    expect(parseKataGoAction(1.5, 9)).toBeNull();
    expect(parseKataGoAction("40", 9)).toBeNull();
  });

  it("空盘/提子后仍能按顺序重建 action", () => {
    const state = createGame(19);
    expect(katagoActions(state)).toEqual([]);
    const afterPass = playMove(state, null);
    expect(katagoActions(afterPass)).toEqual([19 * 19]);
  });
});

describe("引擎不可用时的本地简化 AI", () => {
  it("空盘也会返回一个合法落点", () => {
    const game = createGame(9);
    const move = findFallbackMove(game, { rng: () => 0.5 });
    expect(move).not.toBeNull();
    expect(isLegalMove(game, move as number)).toBe(true);
  });

  it("优先提掉对方只剩一气的棋组", () => {
    const game = position(
      9,
      [
        ".........",
        ".........",
        ".........",
        "....X....",
        "...XO....",
        "....X....",
        ".........",
        ".........",
        ".........",
      ],
      BLACK,
    );
    // 白 (4,4) 只剩 (4,5) 一气。
    expect(findFallbackMove(game, { rng: () => 0 })).toBe(4 * 9 + 5);
  });

  it("避免在自杀点落子，始终返回合法着法", () => {
    const game = position(
      9,
      [
        ".........",
        ".........",
        ".........",
        "....O....",
        "...O.O...",
        "....O....",
        ".........",
        ".........",
        ".........",
      ],
      BLACK,
    );
    const move = findFallbackMove(game, { rng: () => 0 });
    expect(move).not.toBe(4 * 9 + 4);
    if (move !== null) expect(isLegalMove(game, move)).toBe(true);
  });

  it("在真实对局中返回的着法能被规则层接受", () => {
    let state = createGame(9);
    state = playMove(state, 4 * 9 + 4);
    state = playMove(state, 4 * 9 + 5);
    const move = findFallbackMove(state, { rng: () => 0.25 });
    expect(move).not.toBeNull();
    expect(isLegalMove(state, move as number)).toBe(true);
    expect(() => playMove(state, move)).not.toThrow();
  });

  it("数目/结束阶段不再落子", () => {
    const scoring = playMove(playMove(createGame(9), null), null);
    expect(findFallbackMove(scoring)).toBeNull();
    const ended = { ...scoring, phase: "ended" as const };
    expect(findFallbackMove(ended)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { findWinningLine } from "../src/core/board";
import { createGame, playMove, resignGame } from "../src/core/game";
import { BLACK, WHITE, type GameState } from "../src/core/types";
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_OPTIONS,
  difficultyOption,
} from "../src/ai/difficulty";
import { findFallbackMove, scoreFallbackPlacement } from "../src/ai/fallback";
import {
  buildRapfiCommands,
  engineOutputError,
  parseEngineMove,
} from "../src/ai/protocol";
import { line, positionWithStones } from "./helpers";

function play(state: GameState, row: number, col: number): GameState {
  return playMove(state, row * state.size + col);
}

describe("Rapfi 命令序列与输出解析", () => {
  it("空盘请求以 BEGIN 开局，三档参数分别写入 INFO", () => {
    const game = createGame();
    for (const [id, time, strength, depth, maxNode, caution] of [
      ["easy", 80, 20, 4, 3000, 1],
      ["normal", 250, 65, 12, 50000, 2],
      ["hard", 800, 100, 64, 0, 3],
    ] as const) {
      const commands = buildRapfiCommands(game, difficultyOption(id));
      expect(commands[0]).toBe("INFO RULE 0");
      expect(commands[1]).toBe("START 15");
      expect(commands).toContain(`INFO TIMEOUT_TURN ${time}`);
      expect(commands).toContain(`INFO STRENGTH ${strength}`);
      expect(commands).toContain(`INFO MAX_DEPTH ${depth}`);
      expect(commands).toContain(`INFO MAX_NODE ${maxNode}`);
      expect(commands).toContain(`INFO CAUTION_FACTOR ${caution}`);
      expect(commands).toContain("INFO SHOW_DETAIL 0");
      expect(commands[commands.length - 1]).toBe("BEGIN");
    }
  });

  it("有棋谱时用 BOARD 重放，颜色是相对引擎的", () => {
    const afterOne = play(createGame(), 7, 7); // 轮到白方，引擎执白
    let commands = buildRapfiCommands(afterOne, difficultyOption("normal"));
    expect(commands[commands.length - 1]).toBe("BOARD\n7,7,2\nDONE");

    const afterTwo = play(afterOne, 7, 8); // 轮到黑方，引擎执黑
    commands = buildRapfiCommands(afterTwo, difficultyOption("normal"));
    expect(commands[commands.length - 1]).toBe("BOARD\n7,7,1\n8,7,2\nDONE");
  });

  it("对局已结束时拒绝生成引擎命令", () => {
    const won = play(positionWithStones(15, line(7, 7, 0, 1, 4, BLACK), BLACK), 7, 11);
    expect(() => buildRapfiCommands(won, difficultyOption("normal"))).toThrow();
    const resigned = resignGame(createGame(), BLACK);
    expect(() => buildRapfiCommands(resigned, difficultyOption("normal"))).toThrow();
  });

  it("解析输出里的最后一条 x,y，忽略 MESSAGE 与 OK", () => {
    expect(
      parseEngineMove([
        "MESSAGE Depth 8-12 | Eval 10 | Time 30ms | H7 H9",
        "OK",
        "9,6",
      ]),
    ).toEqual({ x: 9, y: 6 });
    expect(parseEngineMove(["MESSAGE 7,7 H8", "OK"])).toBeNull();
    expect(parseEngineMove(["9,6", "MESSAGE ...", "7,7"])).toEqual({ x: 7, y: 7 });
    expect(parseEngineMove([])).toBeNull();
  });

  it("识别 ERROR 行", () => {
    expect(
      engineOutputError(["MESSAGE ...", "ERROR Coord is not valid or empty."]),
    ).toBe("ERROR Coord is not valid or empty.");
    expect(engineOutputError(["OK", "9,6"])).toBeNull();
    expect(engineOutputError(["MESSAGE Load config from /config.toml"])).toBeNull();
  });
});

describe("难度档位", () => {
  it("三档名称、默认值与搜索参数", () => {
    expect(DIFFICULTY_OPTIONS.map((option) => option.label)).toEqual([
      "入门",
      "普通",
      "高手",
    ]);
    expect(DEFAULT_DIFFICULTY).toBe("normal");
    const easy = difficultyOption("easy");
    const normal = difficultyOption("normal");
    const hard = difficultyOption("hard");
    expect(easy).toMatchObject({ timeMs: 80, strength: 20, maxDepth: 4, maxNode: 3000, caution: 1 });
    expect(normal).toMatchObject({ timeMs: 250, strength: 65, maxDepth: 12, maxNode: 50000, caution: 2 });
    expect(hard).toMatchObject({ timeMs: 800, strength: 100, maxDepth: 64, maxNode: 0, caution: 3 });
    for (const option of DIFFICULTY_OPTIONS) expect(option.detail.length).toBeGreaterThan(4);
  });
});

describe("本地简化 AI（Rapfi 不可用时的降级）", () => {
  it("空盘下天元", () => {
    expect(findFallbackMove(createGame())).toBe(112);
  });

  it("自己能成五时直接取胜", () => {
    const state = positionWithStones(
      15,
      [
        ...line(7, 3, 0, 1, 4, WHITE),
        ...line(0, 0, 0, 1, 2, BLACK),
      ],
      WHITE,
    );
    const move = findFallbackMove(state);
    expect(move).not.toBeNull();
    expect([107, 112]).toContain(move);
    expect(findWinningLine(state.board, 15, move as number, WHITE)).not.toBeNull();
  });

  it("对方能成五时必须堵住", () => {
    const state = positionWithStones(
      15,
      [
        ...line(7, 3, 0, 1, 4, BLACK),
        { row: 0, col: 0, color: WHITE },
        { row: 0, col: 1, color: WHITE },
      ],
      WHITE,
    );
    const move = findFallbackMove(state);
    expect(move).not.toBeNull();
    expect([107, 112]).toContain(move);
  });

  it("双方都能成五时优先自己取胜而不是堵", () => {
    const state = positionWithStones(
      15,
      [
        ...line(7, 3, 0, 1, 4, WHITE),
        ...line(0, 0, 0, 1, 4, BLACK),
      ],
      WHITE,
    );
    const move = findFallbackMove(state);
    expect(move).not.toBeNull();
    expect([107, 112]).toContain(move);
    expect(move).not.toBe(4);
  });

  it("有棋子之后只落在空点，且规则层接受", () => {
    const state = play(play(play(createGame(), 7, 7), 7, 8), 8, 8);
    const move = findFallbackMove(state);
    expect(move).not.toBeNull();
    expect(state.board[move as number]).toBe(0);
    expect(() => playMove(state, move as number)).not.toThrow();
  });

  it("对局结束后不再落子", () => {
    expect(findFallbackMove(resignGame(createGame(), BLACK))).toBeNull();
  });

  it("形态分：成五点远高于孤立点", () => {
    const stones = line(7, 3, 0, 1, 4, WHITE);
    const board = new Array(225).fill(0);
    for (const stone of stones) board[stone.row * 15 + stone.col] = WHITE;
    const winning = scoreFallbackPlacement(board, 15, 7 * 15 + 2, WHITE);
    const isolated = scoreFallbackPlacement(board, 15, 0, BLACK);
    expect(winning).toBeGreaterThan(1_000_000);
    expect(isolated).toBeLessThan(1000);
  });
});

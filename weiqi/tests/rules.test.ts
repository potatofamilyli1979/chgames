import { describe, expect, it } from "vitest";
import {
  confirmScoring,
  createGame,
  IllegalMoveError,
  isLegalMove,
  legalMoveList,
  playMove,
  resignGame,
  toggleDeadStone,
  undoMove,
} from "../src/core/game";
import { boardKey, simulateMove } from "../src/core/board";
import { computeScore } from "../src/core/scoring";
import { BLACK, WHITE, type BoardSize } from "../src/core/types";
import { position } from "./helpers";

// 更标准的十字劫：A=(4,4) 白子，B=(4,5) 空；A 其余三邻为黑，
// B 其余三邻为白。
const KO_CROSS: readonly string[] = [
  ".........",
  ".........",
  ".........",
  "....XO...",
  "...XO.O..",
  "....XO...",
  ".........",
  ".........",
  ".........",
];

describe("围棋规则核心", () => {
  it("支持 9、13、19 路，默认贴目 7.5", () => {
    for (const size of [9, 13, 19] as BoardSize[]) {
      const game = createGame(size);
      expect(game.board).toHaveLength(size * size);
      expect(game.positions).toHaveLength(1);
      expect(game.turn).toBe(BLACK);
      expect(game.komi).toBe(7.5);
      expect(game.phase).toBe("playing");
      expect(legalMoveList(game)).toHaveLength(size * size);
    }
  });

  it("提子：提掉对方无气棋组并累计提子数", () => {
    // 白 (4,4) 只剩 (4,5) 一口气，黑在 (4,5) 提子。
    const setup = position(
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
    const captured = playMove(setup, 4 * 9 + 5);
    expect(captured.captures.black).toBe(1);
    expect(captured.board[4 * 9 + 4]).toBe(0);
    expect(captured.board[4 * 9 + 5]).toBe(BLACK);
    expect(captured.moves[0].captured).toEqual([4 * 9 + 4]);
    expect(captured.turn).toBe(WHITE);
  });

  it("禁着/自杀：无气且不能提子时非法，在有气或提子处合法", () => {
    const surrounded = position(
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
    const bad = simulateMove(surrounded, 4 * 9 + 4);
    expect(bad.legal).toBe(false);
    expect(bad.reason).toBe("suicide");
    expect(isLegalMove(surrounded, 4 * 9 + 4)).toBe(false);
    expect(() => playMove(surrounded, 4 * 9 + 4)).toThrow(IllegalMoveError);

    // 有气：空盘任意落子合法
    expect(isLegalMove(createGame(9), 0)).toBe(true);
  });

  it("劫争：提子后不能立即回提，连续停一手进入数目", () => {
    const game = position(9, KO_CROSS, BLACK);
    // 黑在 (4,5) 提掉 (4,4) 的白子
    const captured = playMove(game, 4 * 9 + 5);
    expect(captured.captures.black).toBe(1);
    expect(captured.board[4 * 9 + 4]).toBe(0);
    expect(captured.board[4 * 9 + 5]).toBe(BLACK);
    // 白立即在 (4,4) 回提，盘面会回到劫前 → 超级劫禁着
    const recapture = simulateMove(captured, 4 * 9 + 4);
    expect(recapture.legal).toBe(false);
    expect(recapture.reason).toBe("superko");
    // 停一手后对手也停一手会终局；此时不能再落子。
    const afterPass = playMove(captured, null);
    const afterPassPass = playMove(afterPass, null);
    expect(afterPassPass.phase).toBe("scoring");
  });

  it("停一手：连续两手停一手进入数目阶段，期间不能落子", () => {
    const game = createGame(9);
    const one = playMove(game, null);
    expect(one.phase).toBe("playing");
    expect(one.turn).toBe(WHITE);
    expect(one.lastMove).toBeNull();
    expect(one.moves[0].kind).toBe("pass");
    const two = playMove(one, null);
    expect(two.phase).toBe("scoring");
    expect(two.passStreak).toBe(2);
    expect(simulateMove(two, 40).reason).toBe("phase");
    expect(() => playMove(two, 40)).toThrow(IllegalMoveError);
  });

  it("落子后停一手计数清零，未结束", () => {
    const game = createGame(9);
    const passed = playMove(game, null);
    const moved = playMove(passed, 4 * 9 + 4);
    expect(moved.passStreak).toBe(0);
    expect(moved.phase).toBe("playing");
  });

  it("数目：数子法、贴目 7.5、地域标记与死子", () => {
    const rows = [
      ".........",
      ".........",
      "..XXXXX..",
      "..X...X..",
      "..X...X..",
      "..X...X..",
      "..XXXXX..",
      ".........",
      "........O",
    ];
    const game = { ...position(9, rows, BLACK), phase: "playing" as const };
    const score = computeScore(game);
    // 黑：16 子 + 5×5 内部 9 空 = 25；白：1 子 + 0 地 + 贴目 7.5 = 8.5。
    expect(score.blackStones).toBe(16);
    expect(score.blackTerritory).toBe(9);
    expect(score.whiteStones).toBe(1);
    expect(score.whiteTerritory).toBe(0);
    expect(score.blackScore).toBe(25);
    expect(score.whiteScore).toBe(8.5);
    expect(score.margin).toBe(16.5);
    expect(score.winner).toBe(BLACK);
    expect(score.territory[4 * 9 + 4]).toBe(BLACK);
    expect(score.neutral).toBeGreaterThan(0);
  });

  it("数目：标记死子后按死子移除重算，确认数目产生结果", () => {
    const rows = [
      ".........",
      ".........",
      "..XXXXX..",
      "..X...X..",
      "..X.O.X..",
      "..X...X..",
      "..XXXXX..",
      ".........",
      "........O",
    ];
    let game = position(9, rows, BLACK);
    const before = computeScore(game);
    // 白子未标死时，内部空域同时接触黑白，属于公共气，黑地暂为 0。
    expect(before.blackTerritory).toBe(0);
    expect(before.whiteStones).toBe(2);
    expect(before.blackScore).toBe(16);
    expect(before.whiteScore).toBe(9.5);
    game = { ...game, phase: "scoring" };
    game = toggleDeadStone(game, 4 * 9 + 4);
    expect(game.deadStones).toEqual([4 * 9 + 4]);
    const after = computeScore(game);
    expect(after.blackTerritory).toBe(9);
    expect(after.whiteStones).toBe(1);
    expect(after.blackScore).toBe(25);
    const ended = confirmScoring(game);
    expect(ended.phase).toBe("ended");
    expect(ended.result?.method).toBe("area");
    expect(ended.result?.winner).toBe(BLACK);
    expect(ended.result?.margin).toBe(16.5);
    // 再点一次整组取消死子标记
    const toggledBack = toggleDeadStone(game, 4 * 9 + 4);
    expect(toggledBack.deadStones).toEqual([]);
  });

  it("数目：空盘只有贴目，白胜 7.5", () => {
    const game = createGame(19);
    const score = computeScore(game);
    expect(score.blackScore).toBe(0);
    expect(score.whiteScore).toBe(7.5);
    expect(score.winner).toBe(WHITE);
    expect(score.margin).toBe(-7.5);
  });

  it("认输 → 对方中盘胜，状态结束", () => {
    const game = createGame(19);
    const ended = resignGame(game, BLACK);
    expect(ended.phase).toBe("ended");
    expect(ended.result?.method).toBe("resign");
    expect(ended.result?.winner).toBe(WHITE);
    expect(ended.moves.at(-1)?.kind).toBe("resign");
    // 结束后不能再落子
    expect(() => playMove(ended, 0)).toThrow(IllegalMoveError);
  });

  it("悔棋恢复盘面、轮次、提子数、手数与超级劫历史", () => {
    const game = createGame(9);
    const first = playMove(game, 4 * 9 + 4);
    const second = playMove(first, 4 * 9 + 5);
    const undoOnce = undoMove(second);
    expect(undoOnce.board).toEqual(first.board);
    expect(undoOnce.turn).toBe(WHITE);
    expect(undoOnce.moves).toHaveLength(1);
    expect(undoOnce.positions).toHaveLength(2);
    const undoTwice = undoMove(undoOnce);
    expect(undoTwice.board).toEqual(game.board);
    expect(undoTwice.moves).toHaveLength(0);
    expect(undoTwice.positions).toHaveLength(1);
    expect(undoMove(undoTwice)).toBe(undoTwice);
  });

  it("悔棋可撤回到停一手之前", () => {
    const game = createGame(9);
    let state = playMove(game, null);
    state = playMove(state, null);
    expect(state.phase).toBe("scoring");
    const undone = undoMove(state);
    expect(undone.phase).toBe("playing");
    expect(undone.passStreak).toBe(1);
    expect(undone.turn).toBe(WHITE);
  });

  it("占点非法、越界非法", () => {
    const game = createGame(9);
    const moved = playMove(game, 0);
    expect(simulateMove(moved, 0).reason).toBe("occupied");
    expect(simulateMove(moved, -1).reason).toBe("out-of-range");
    expect(simulateMove(moved, 81).reason).toBe("out-of-range");
  });

  it("位置超级劫：回提重复历史盘面时拒绝", () => {
    // 用一个“结果盘面早已在历史中，但不是当前盘面”的例子，
    // 确认判定依据是完整历史而不是只比较上一手。
    const empty = position(9, [
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
    ]);
    const centerBoard = empty.board.slice();
    centerBoard[4 * 9 + 4] = BLACK;
    const state = {
      ...empty,
      positions: [boardKey(empty.board), boardKey(centerBoard)],
    };
    const simulation = simulateMove(state, 4 * 9 + 4);
    expect(simulation.legal).toBe(false);
    expect(simulation.reason).toBe("superko");
  });
});

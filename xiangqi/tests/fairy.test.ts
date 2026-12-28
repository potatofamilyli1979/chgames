import { describe, expect, it } from "vitest";
import {
  parseEngineMove,
  parseEngineSquare,
} from "../src/ai/fairyClient";
import { encodeMove, square } from "../src/core/types";

describe("Fairy-Stockfish 走法坐标", () => {
  it("将 ICCS 坐标转换为项目格子", () => {
    expect(parseEngineSquare("a10")).toBe(square(0, 0));
    expect(parseEngineSquare("a9")).toBe(square(1, 0));
    expect(parseEngineSquare("b1")).toBe(square(9, 1));
    expect(parseEngineSquare("h3")).toBe(square(7, 7));
    expect(parseEngineSquare("e3")).toBe(square(7, 4));
    expect(parseEngineSquare("i1")).toBe(square(9, 8));
  });

  it("解析 UCI 走法", () => {
    expect(parseEngineMove("h3e3")).toBe(
      encodeMove(square(7, 7), square(7, 4)),
    );
    expect(parseEngineMove("b1c3")).toBe(
      encodeMove(square(9, 1), square(7, 2)),
    );
    expect(parseEngineMove("a10a9")).toBe(
      encodeMove(square(0, 0), square(1, 0)),
    );
  });

  it("拒绝未知格式或越界坐标", () => {
    expect(parseEngineSquare("a0")).toBeNull();
    expect(parseEngineSquare("a11")).toBeNull();
    expect(parseEngineSquare("z1")).toBeNull();
    expect(parseEngineMove("bestmove")).toBeNull();
    expect(parseEngineMove("h3e3 extra")).toBeNull();
    expect(parseEngineMove("h3h3prom")).toBeNull();
  });
});

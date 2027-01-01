import { describe, expect, it } from "vitest";
import {
  colOf,
  parseGtpMove,
  rowOf,
  vertexAt,
  vertexLabel,
  vertexToGtp,
} from "../src/core/coords";

describe("棋盘坐标", () => {
  it("GTP 坐标跳过 I，行号从下往上", () => {
    expect(vertexToGtp(0, 19)).toBe("A19");
    expect(vertexToGtp(360, 19)).toBe("T1");
    // D4 = 第 16 行、第 4 列（0 起）
    expect(vertexToGtp(15 * 19 + 3, 19)).toBe("D4");
    expect(vertexToGtp(3 * 19 + 15, 19)).toBe("Q16");
    expect(colOf(72, 19)).toBe(15);
    expect(rowOf(72, 19)).toBe(3);
    expect(vertexAt(3, 15, 19)).toBe(72);
    expect(vertexLabel(72, 19)).toBe("Q16");
  });

  it("9 路与 13 路坐标同样正确", () => {
    expect(vertexToGtp(0, 9)).toBe("A9");
    expect(vertexToGtp(80, 9)).toBe("J1");
    expect(vertexToGtp(6 * 13 + 6, 13)).toBe("G7");
  });

  it("解析引擎 GTP 着法，支持 PASS/resign 与大小写", () => {
    expect(parseGtpMove("D4", 19)).toEqual({ kind: "move", vertex: 15 * 19 + 3 });
    expect(parseGtpMove("q16", 19)).toEqual({ kind: "move", vertex: 3 * 19 + 15 });
    expect(parseGtpMove("pass", 19)).toEqual({ kind: "pass" });
    expect(parseGtpMove("PASS", 9)).toEqual({ kind: "pass" });
    expect(parseGtpMove("resign", 9)).toEqual({ kind: "resign" });
    expect(parseGtpMove("A9", 9)).toEqual({ kind: "move", vertex: 0 });
    expect(parseGtpMove("J1", 9)).toEqual({ kind: "move", vertex: 80 });
    // 9 路没有 K 列及其以后
    expect(parseGtpMove("K1", 9)).toBeNull();
    expect(parseGtpMove("T1", 13)).toBeNull();
  });

  it("拒绝非法/越界坐标（I 列、0、超过棋盘大小、空串）", () => {
    expect(parseGtpMove("I5", 19)).toBeNull();
    expect(parseGtpMove("A0", 9)).toBeNull();
    expect(parseGtpMove("A10", 9)).toBeNull();
    expect(parseGtpMove("A20", 19)).toBeNull();
    expect(parseGtpMove("Z1", 19)).toBeNull();
    expect(parseGtpMove("", 19)).toBeNull();
    expect(parseGtpMove("D", 19)).toBeNull();
  });
});

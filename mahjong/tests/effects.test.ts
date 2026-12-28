import { describe, expect, it } from "vitest";
import type { LogEntry } from "../src/core/types";
import { effectFromLog } from "../src/ui/effects";

const players = [
  { name: "你", seat: 0 as const },
  { name: "宋江", seat: 1 as const },
  { name: "李逵", seat: 2 as const },
  { name: "武松", seat: 3 as const },
];

function log(text: string, tone: LogEntry["tone"] = "action"): LogEntry {
  return { id: 1, text, tone };
}

describe("吃、碰、杠、胡、流局特效解析", () => {
  it("识别吃、碰和三种杠", () => {
    expect(effectFromLog(log("宋江 吃 三条"), players)).toMatchObject({
      kind: "chi",
      word: "吃",
      actor: "宋江",
      seat: 1,
    });
    expect(effectFromLog(log("李逵 碰 白板"), players)).toMatchObject({
      kind: "peng",
      word: "碰",
      actor: "李逵",
      seat: 2,
    });
    expect(effectFromLog(log("武松 明杠 东风"), players)).toMatchObject({
      kind: "gang",
      word: "杠",
      sub: "明杠",
      seat: 3,
    });
    expect(effectFromLog(log("你 暗杠 五筒"), players)).toMatchObject({
      kind: "gang",
      sub: "暗杠",
      seat: 0,
    });
    expect(effectFromLog(log("宋江 补杠 九万"), players)).toMatchObject({
      kind: "gang",
      sub: "补杠",
      seat: 1,
    });
  });

  it("识别自摸、点和、抢杠和与荒牌流局", () => {
    expect(effectFromLog(log("宋江 自摸 九万，8 番", "win"), players)).toMatchObject({
      kind: "hu",
      word: "胡",
      sub: "自摸",
      seat: 1,
    });
    expect(
      effectFromLog(log("李逵 和 你 打出的 九万，8 番", "win"), players),
    ).toMatchObject({ kind: "hu", sub: "点和", seat: 2 });
    expect(
      effectFromLog(log("武松 抢杠和 九万，8 番", "win"), players),
    ).toMatchObject({ kind: "hu", sub: "抢杠和", seat: 3 });
    expect(effectFromLog(log("荒牌流局：牌墙摸完", "win"), players)).toMatchObject({
      kind: "liuju",
      word: "流局",
      sub: "牌墙摸完",
      actor: "",
      seat: null,
    });
  });

  it("普通出牌、补花、开局信息和过牌不触发动作特效", () => {
    for (const text of [
      "宋江 打出 九万",
      "宋江 补花 2 张",
      "第 1 局开始：东家坐庄，圈风东",
      "掷骰：2 + 5 = 7，从武松起牌",
      "过",
    ]) {
      expect(effectFromLog(log(text), players)).toBeNull();
    }
    expect(effectFromLog(log("你 打出 九万", "normal"), players)).toBeNull();
  });
});

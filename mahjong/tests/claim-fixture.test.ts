import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { aiStep } from "../src/ai/ai";
import { respondHuman } from "../src/core/game";
import { createMotionTrace } from "../src/core/motion";
import type { GameState } from "../src/core/types";
import { isGameState } from "../src/persistence";

describe("浏览器鸣牌动画测试夹具", () => {
  const fixture = JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures/claim-state.json"), "utf8"),
  ) as GameState;

  it("是合法存档，轮到电脑出牌，出牌后人类可以碰", () => {
    expect(isGameState(fixture)).toBe(true);
    expect(fixture.phase).toBe("discard");
    expect(fixture.current).not.toBe(0);
    const trace = createMotionTrace();
    const after = aiStep(fixture, trace);
    expect(trace.steps.map((step) => step.event.kind)).toEqual(["discard", "pending"]);
    expect(after.pending?.kind).toBe("discard");
    expect(after.pending?.canHu).toBe(false);
    expect(after.pending?.aiClaim).toBeNull();
    expect(after.pending?.options.some((option) => option.type === "peng")).toBe(true);
    expect(trace.steps[trace.steps.length - 1].state).toEqual(after);
  });

  it("碰牌轨迹先记录吃碰后的副露状态", () => {
    const pending = aiStep(fixture);
    expect(pending.pending).not.toBeNull();
    const trace = createMotionTrace();
    const claimed = respondHuman(pending, { type: "peng" }, trace);
    expect(trace.steps[0].event.kind).toBe("claim");
    const event = trace.steps[0].event;
    if (event.kind !== "claim") throw new Error("expected claim");
    expect(event.fromSeat).toBe(pending.pending!.fromSeat);
    expect(event.tile).toBe(pending.pending!.tile);
    const meld = claimed.players[0].melds.find((candidate) => candidate.id === event.meldId);
    expect(meld).toBeDefined();
    expect(meld?.kind).toBe("peng");
    expect(meld?.tiles).toHaveLength(3);
    expect(claimed.players[0].hand.length).toBe(pending.players[0].hand.length - 2);
    expect(trace.steps[trace.steps.length - 1].state).toEqual(claimed);
  });
});

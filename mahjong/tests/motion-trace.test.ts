import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { aiStep } from "../src/ai/ai";
import {
  createGame,
  declareSelfKong,
  declareWin,
  discardTile,
  getHumanSeat,
  getSelfKongOptions,
  getSelfWin,
  respondHuman,
} from "../src/core/game";
import { createMotionTrace, type MotionTrace } from "../src/core/motion";
import type { GameState, HumanAction, Meld } from "../src/core/types";

function fixture(name: string): GameState {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "tests/fixtures", name), "utf8"),
  ) as GameState;
}

function totalTiles(state: GameState): number {
  return (
    state.wall.length +
    state.players.reduce(
      (sum, player) =>
        sum +
        player.hand.length +
        player.flowers.length +
        player.discards.length +
        player.melds.reduce((meldSum, meld) => meldSum + meld.tiles.length, 0),
      0,
    )
  );
}

function expectTraceMatches(trace: MotionTrace, finalState: GameState): void {
  expect(trace.steps.length).toBeGreaterThan(0);
  expect(trace.steps[trace.steps.length - 1].state).toEqual(finalState);
  const kinds = trace.steps.map((step) => step.event.kind);
  const terminalIndex = kinds.findIndex(
    (kind) => kind === "win" || kind === "draw-end",
  );
  if (terminalIndex >= 0) expect(terminalIndex).toBe(kinds.length - 1);
  let previousLogId = 0;
  for (const step of trace.steps) {
    expect(totalTiles(step.state)).toBe(144);
    const lastLogId = step.state.log[step.state.log.length - 1]?.id ?? 0;
    expect(lastLogId).toBeGreaterThanOrEqual(previousLogId);
    previousLogId = lastLogId;
    if (step.event.kind === "discard") {
      expect(step.state.players[step.event.seat].discards.at(-1)).toBe(step.event.tile);
    }
    if (step.event.kind === "draw") {
      expect(step.state.players[step.event.seat].hand).toContain(step.event.tile);
      expect(step.state.drawnTile).toBe(step.event.tile);
      expect(step.state.current).toBe(step.event.seat);
    }
    if (step.event.kind === "flower") {
      expect(step.state.players[step.event.seat].flowers).toContain(step.event.tile);
    }
    if (step.event.kind === "claim") {
      const meld = step.state.players[step.event.seat].melds.find(
        (candidate) => candidate.id === step.event.meldId,
      );
      expect(meld).toBeDefined();
      expect(meld?.kind).toBe(step.event.claim);
      expect(meld?.tiles).toContain(step.event.tile);
    }
    if (step.event.kind === "kong") {
      const meld = step.state.players[step.event.seat].melds.find(
        (candidate) => candidate.id === step.event.meldId,
      );
      expect(meld?.kind).toBe("gang");
      expect(meld?.gangKind).toBe(step.event.kind === "kong" ? step.event.kongKind : undefined);
    }
    if (step.event.kind === "pending") {
      expect(step.state.pending).not.toBeNull();
    }
    if (step.event.kind === "win") {
      expect(step.state.result?.winner).toBe(step.event.winner);
      expect(step.state.result?.winKind).toBe(step.event.winKind);
    }
    if (step.event.kind === "draw-end") {
      expect(step.state.result?.kind).toBe("draw");
    }
  }
}

function humanAction(state: GameState): HumanAction | null {
  const pending = state.pending;
  if (!pending) return null;
  if (pending.canHu) return { type: "hu" };
  const option = pending.options[0];
  if (!option) return { type: "pass" };
  if (option.type === "peng") return { type: "peng" };
  if (option.type === "gang") return { type: "gang" };
  return { type: "chi", tiles: option.tiles };
}

function autoplayWithTrace(seed: number): {
  state: GameState;
  kinds: Set<string>;
  steps: number;
} {
  let state = createGame({ seed, humanSeat: 0 });
  const kinds = new Set<string>();
  let steps = 0;
  while (!state.result && steps < 2000) {
    const trace = createMotionTrace();
    const human = getHumanSeat(state);
    let next: GameState;
    if (human !== null && state.phase === "claim" && state.pending) {
      next = respondHuman(state, humanAction(state) ?? { type: "pass" }, trace);
    } else if (
      human !== null &&
      state.phase === "discard" &&
      state.current === human
    ) {
      if (getSelfWin(state, human)) {
        next = declareWin(state, human, trace);
      } else {
        const kongs = getSelfKongOptions(state, human);
        const hand = state.players[human].hand;
        next = kongs.length
          ? declareSelfKong(state, kongs[0], trace)
          : discardTile(state, hand[hand.length - 1], trace);
      }
    } else {
      next = aiStep(state, trace);
    }
    expect(next).not.toBe(state);
    expectTraceMatches(trace, next);
    for (const step of trace.steps) kinds.add(step.event.kind);
    steps += 1;
    state = next;
  }
  expect(state.result).not.toBeNull();
  return { state, kinds, steps };
}

describe("动作轨迹：每个原子动作都有状态快照", () => {
  it("人类出牌后，先记录打出的牌，再记录下一家抓牌", () => {
    const state = fixture("discard-state.json");
    const trace = createMotionTrace();
    const next = discardTile(state, "1z", trace);
    expectTraceMatches(trace, next);
    expect(trace.steps.map((step) => step.event.kind)).toEqual(["discard", "draw"]);
    expect(trace.steps[0].state.players[0].discards).toEqual(["1z"]);
    expect(trace.steps[1].state.current).toBe(1);
  });

  it("自摸只有一步和牌记录，但状态与最终结算一致", () => {
    const state = fixture("win-state.json");
    const trace = createMotionTrace();
    const next = declareWin(state, 0, trace);
    expectTraceMatches(trace, next);
    expect(trace.steps.map((step) => step.event.kind)).toEqual(["win"]);
  });

  it("人类与电脑自动对局时，出牌、鸣牌、抓牌、杠、待响应、和牌与流局都能记住最后一步", () => {
    const observed = new Set<string>();
    for (const seed of [1, 2, 3]) {
      const result = autoplayWithTrace(seed);
      for (const kind of result.kinds) observed.add(kind);
    }
    expect([...observed]).toEqual(
      expect.arrayContaining(["discard", "draw", "claim", "pending", "win", "kong", "flower"]),
    );
  }, 60_000);

  it("牌墙被摸完时记录流局步骤", () => {
    const state = createGame({ seed: 17, humanSeat: 0 });
    for (const player of state.players) {
      player.hand = [];
      player.melds = [];
      player.discards = [];
      player.flowers = [];
    }
    state.players[0].hand = ["1m"];
    state.wall = [];
    state.phase = "discard";
    state.current = 0;
    state.drawnTile = "1m";
    state.drawInfo = {
      source: "normal",
      kongReplacement: false,
      lastTile: false,
      flowersReplaced: 0,
    };
    state.pending = null;
    state.lastDiscard = null;
    state.result = null;
    const trace = createMotionTrace();
    const next = discardTile(state, "1m", trace);
    expect(next.result?.kind).toBe("draw");
    expect(trace.steps.map((step) => step.event.kind)).toEqual(["discard", "draw-end"]);
    expect(trace.steps[trace.steps.length - 1].state).toEqual(next);
  });

  it("补杠被抢时先记录补杠动作，再记录待响应或和牌", () => {
    const hand = [
      "1m", "2m", "4m", "5m", "6m", "7m", "8m", "9m", "5p", "5p", "7s", "7s", "7s",
    ];
    const meld: Meld = {
      id: 1,
      kind: "peng",
      tiles: ["3m", "3m", "3m"],
      from: 2,
      claimedTile: "3m",
    };
    const base = createGame({ seed: 17, humanSeat: 0 });
    for (const player of base.players) {
      player.hand = [];
      player.melds = [];
      player.discards = [];
      player.flowers = [];
      player.score = 0;
    }
    base.players[0].hand = hand;
    base.players[1].hand = [
      "3m", "1p", "1p", "2p", "2p", "4p", "4p", "5p", "5p", "6p", "6p",
    ];
    base.players[1].melds = [meld];
    base.current = 1;
    base.drawnTile = "3m";
    base.wall = ["2s", "3s"];
    base.phase = "discard";
    base.pending = null;
    base.lastDiscard = null;
    base.result = null;

    const attemptTrace = createMotionTrace();
    const pending = declareSelfKong(
      base,
      { type: "added", tile: "3m", label: "补杠", meldId: 1 },
      attemptTrace,
    );
    expect(attemptTrace.steps.map((step) => step.event.kind)).toEqual([
      "kong-attempt",
      "pending",
    ]);
    expect(attemptTrace.steps[attemptTrace.steps.length - 1].state).toEqual(pending);

    const winTrace = createMotionTrace();
    const won = respondHuman(pending, { type: "hu" }, winTrace);
    expect(winTrace.steps.map((step) => step.event.kind)).toEqual(["win"]);
    expect(winTrace.steps[winTrace.steps.length - 1].state).toEqual(won);

    const passTrace = createMotionTrace();
    const passed = respondHuman(pending, { type: "pass" }, passTrace);
    expect(passTrace.steps.map((step) => step.event.kind)).toEqual(["kong", "draw"]);
    expect(passTrace.steps[passTrace.steps.length - 1].state).toEqual(passed);
  });
});

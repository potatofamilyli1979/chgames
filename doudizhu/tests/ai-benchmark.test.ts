import { describe, expect, it } from "vitest";
import { chooseBotAction, type PlayOptions } from "../src/bot/bot";
import {
  type Action,
  type GameState,
  applyAction,
  createGame,
  getObservation,
  legalActions,
} from "../src/core/engine";
import { mulberry32 } from "../src/core/rng";

const ENABLED = process.env.BENCHMARK_AI === "1";
const GAMES = Number(process.env.BENCHMARK_GAMES ?? 200);

type Mode = "rollout" | "minimaxLandlord" | "minimaxFarmers";

function actionKey(action: Action): string {
  if (action.type === "bid") return `bid:${action.score}`;
  if (action.type === "double") return `double:${action.doubled}`;
  if (action.type === "pass") return "pass";
  return `play:${[...action.cards].sort((a, b) => a - b).join(",")}`;
}

function solverFor(mode: Mode, landlord: number, player: number): "rollout" | "minimax" {
  if (mode === "minimaxLandlord") return player === landlord ? "minimax" : "rollout";
  if (mode === "minimaxFarmers") return player === landlord ? "rollout" : "minimax";
  return "rollout";
}

function playGame(seed: number, mode: Mode): { state: GameState; actions: number } {
  let state = createGame(seed);
  let actions = 0;
  while (state.phase !== "finished") {
    const player = state.currentPlayer;
    const legal = legalActions(state);
    const rng = mulberry32((seed * 100000 + actions) >>> 0);
    const options: PlayOptions =
      state.phase === "playing" && state.landlord !== null
        ? { rng, endgameSolver: solverFor(mode, state.landlord, player) }
        : { rng };
    const action = chooseBotAction(getObservation(state, player), options);
    if (!legal.some((candidate) => actionKey(candidate) === actionKey(action))) {
      throw new Error(`非法动作 seed=${seed} mode=${mode} player=${player}`);
    }
    state = applyAction(state, action);
    actions++;
    if (actions > 2000) throw new Error(`对局未结束 seed=${seed} mode=${mode}`);
  }
  return { state, actions };
}

describe.skipIf(!ENABLED)("AI 残局搜索 A/B 基准", () => {
  it(
    "rollout 与 Min-Max 交叉对局",
    () => {
      const modes: Mode[] = ["rollout", "minimaxLandlord", "minimaxFarmers"];
      const results = new Map<Mode, boolean[]>();
      for (const mode of modes) {
        const start = Date.now();
        const wins: boolean[] = [];
        for (let seed = 1; seed <= GAMES; seed++) {
          wins.push(playGame(seed, mode).state.winner === "landlord");
        }
        results.set(mode, wins);
        console.log(
          `[bench] ${mode}: ${GAMES}局 地主胜率 ${((wins.filter(Boolean).length / GAMES) * 100).toFixed(1)}% 用时 ${((Date.now() - start) / 1000).toFixed(1)}s`,
        );
      }
      const baseline = results.get("rollout")!;
      for (const mode of ["minimaxLandlord", "minimaxFarmers"] as const) {
        const current = results.get(mode)!;
        let gains = 0;
        let losses = 0;
        for (let index = 0; index < GAMES; index++) {
          if (current[index] && !baseline[index]) gains++;
          if (!current[index] && baseline[index]) losses++;
        }
        console.log(`[bench] ${mode} vs rollout: gains=${gains} losses=${losses} net=${gains - losses}`);
      }
      expect(results.get("rollout")?.length).toBe(GAMES);
    },
    600000,
  );
});

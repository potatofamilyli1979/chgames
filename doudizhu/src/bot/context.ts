import { countRanks } from "../core/cards";
import type { PlayerView } from "../core/engine";
import { HandPlanBudgetError, type HandPlan, type HandPlanSolver } from "./handPlan";
import { estimateTurns } from "./heuristic";
import { buildCardMemory, pairProbability, type CardMemory } from "./memory";

export type Role = "landlord" | "farmer";
/** 以地主为参照：before = 座位在地主之前（下一位是地主），after = 座位在地主之后。 */
export type FarmerPosition = "before-landlord" | "after-landlord" | null;

export interface TacticalContext {
  view: PlayerView;
  memory: CardMemory;
  role: Role;
  landlord: number;
  teammate: number | null;
  opponents: number[];
  nextPlayer: number;
  farmerPosition: FarmerPosition;
  teammateNext: boolean;
  teammateCount: number | null;
  minOpponent: number;
  minOpponentCount: number;
  endgameLevel: 0 | 1 | 2;
  beforePlan: HandPlan;
  beforeTurns: number;
  beforeCounts: number[];
  teammatePairProbability: number;
  minOpponentPairProbability: number;
  solver: HandPlanSolver;
}

export function nextPlayer(player: number): number {
  return (player + 1) % 3;
}

function opponentOfFarmer(view: PlayerView): number {
  return view.landlord!;
}

function teammateOfFarmer(view: PlayerView): number {
  for (let player = 0; player < 3; player++) {
    if (player !== view.landlord && player !== view.player) return player;
  }
  throw new Error("找不到农民队友");
}

/** 从 PlayerView + 记牌器生成一次出牌决策的上下文。 */
export function buildContext(view: PlayerView, solver: HandPlanSolver): TacticalContext {
  if (view.landlord === null) throw new Error("还没有确定地主");
  const memory = buildCardMemory(view);
  const role: Role = view.landlord === view.player ? "landlord" : "farmer";
  const landlord = view.landlord;
  const teammate = role === "farmer" ? teammateOfFarmer(view) : null;
  const opponentList: number[] =
    role === "landlord"
      ? [0, 1, 2].filter((player) => player !== landlord)
      : [opponentOfFarmer(view)];
  const next = nextPlayer(view.player);

  let farmerPosition: FarmerPosition = null;
  if (role === "farmer") {
    if (next === landlord) farmerPosition = "before-landlord";
    else if (nextPlayer(landlord) === view.player) farmerPosition = "after-landlord";
  }

  let minOpponent = opponentList[0]!;
  for (const player of opponentList) {
    if (view.handCounts[player]! < view.handCounts[minOpponent]!) minOpponent = player;
  }

  const beforeCounts = countRanks(view.hand);
  let beforePlan: HandPlan;
  try {
    beforePlan = solver.plan(beforeCounts);
  } catch (error) {
    if (error instanceof HandPlanBudgetError) {
      beforePlan = { turns: estimateTurns(beforeCounts), groups: [] };
    } else {
      throw error;
    }
  }
  const minOpponentCount = view.handCounts[minOpponent]!;
  const teammateCount = teammate === null ? null : view.handCounts[teammate]!;
  const endgameLevel: TacticalContext["endgameLevel"] =
    minOpponentCount <= 1 || teammateCount === 1
      ? 2
      : minOpponentCount <= 2 || teammateCount === 2
        ? 1
        : 0;

  return {
    view,
    memory,
    role,
    landlord,
    teammate,
    opponents: opponentList,
    nextPlayer: next,
    farmerPosition,
    teammateNext: teammate !== null && next === teammate,
    teammateCount,
    minOpponent,
    minOpponentCount,
    endgameLevel,
    beforePlan,
    beforeTurns: beforePlan.turns,
    beforeCounts,
    teammatePairProbability:
      teammate === null ? 0 : pairProbability(teammate, memory),
    minOpponentPairProbability:
      minOpponentCount === 2 ? pairProbability(minOpponent, memory) : 0,
    solver,
  };
}

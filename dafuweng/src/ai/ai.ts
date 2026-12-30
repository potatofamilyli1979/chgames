import {
  MAX_ROUNDS,
  ownedCount,
  ownedCountInWard,
  upgradeCostFor,
  wardOwnedGroup,
} from "../core/board";
import { TILE_BY_INDEX } from "../core/board";
import {
  buyProperty,
  canBuyTile,
  canUpgradeTile,
  dismissCard,
  endTurn,
  rollDice,
  skipPurchase,
  upgradeProperty,
} from "../core/game";
import type { GameState } from "../core/types";

/**
 * 三档电脑的置地策略：现金余量（买后还剩多少）与是否即将集齐一坊是主要变量。
 * 所有判断都从 GameState 推导，不读取外部时钟或随机数，便于重复模拟。
 */
export function aiShouldBuy(state: GameState): boolean {
  if (!canBuyTile(state) || state.pendingTile === null) return false;
  const tile = TILE_BY_INDEX[state.pendingTile];
  if (!tile?.wardId || !tile.price) return false;
  const player = state.players[state.current];
  const cushion = player.cash - tile.price;
  const ownedInWard = ownedCountInWard(state.ownership, tile.wardId, player.seat);
  const completesWard = ownedInWard === 3;
  const groupOwned = wardOwnedGroup(state.ownership, tile.wardId, player.seat);
  const lateGame = state.round >= MAX_ROUNDS - 5;

  if (state.difficulty === "easy") {
    if (completesWard) return cushion >= 1_800;
    if (lateGame) return cushion >= 15_000;
    return cushion >= 5_500;
  }
  if (state.difficulty === "normal") {
    if (completesWard) return cushion >= 1_000;
    if (lateGame) return cushion >= 8_000;
    return cushion >= 3_000;
  }
  // 困难：优先补齐街坊，仍保留一部分过路费与升级现金。
  if (completesWard) return cushion >= 400;
  if (groupOwned) return cushion >= 2_000;
  if (lateGame) return cushion >= 4_000;
  return cushion >= 1_600;
}

export function aiShouldUpgrade(state: GameState): boolean {
  if (!canUpgradeTile(state) || state.pendingTile === null) return false;
  const tile = TILE_BY_INDEX[state.pendingTile];
  const property = state.ownership[String(state.pendingTile)];
  if (!tile?.wardId || !property) return false;
  const player = state.players[state.current];
  const cost = upgradeCostFor(state.pendingTile, property.level);
  const cushion = player.cash - cost;
  const groupOwned = wardOwnedGroup(state.ownership, tile.wardId, player.seat);
  const wardCount = ownedCountInWard(state.ownership, tile.wardId, player.seat);
  const totalOwned = ownedCount(state.ownership, player.seat);
  const lateGame = state.round >= MAX_ROUNDS - 3;

  if (state.difficulty === "easy") {
    if (groupOwned) return cushion >= 6_000;
    return cushion >= 9_000 && property.level < 2;
  }
  if (state.difficulty === "normal") {
    if (groupOwned) return cushion >= 3_000;
    if (wardCount >= 2 && cushion >= 4_200) return true;
    if (lateGame && cushion >= 2_000) return true;
    return cushion >= 5_500;
  }
  if (groupOwned) return cushion >= 1_800;
  if (wardCount >= 2) return cushion >= 2_200;
  if (lateGame) return cushion >= 1_000;
  return cushion >= 3_000 && totalOwned > 0;
}

/** 当前 AI 意图，用于界面上的简短提示；不参与规则结算。 */
export function aiIntent(state: GameState): "roll" | "buy" | "skip" | "upgrade" | "end" | "card" | "idle" {
  if (state.result || state.phase === "ended") return "idle";
  if (state.phase === "await-roll") return "roll";
  if (state.phase === "await-buy") return aiShouldBuy(state) ? "buy" : "skip";
  if (state.phase === "await-upgrade") return aiShouldUpgrade(state) ? "upgrade" : "end";
  if (state.phase === "await-card") return "card";
  if (state.phase === "await-end") return "end";
  return "idle";
}

/** 推进一步电脑操作。人类回合或终局直接原样返回。 */
export function aiStep(state: GameState): GameState {
  if (state.result || state.phase === "ended") return state;
  const current = state.players[state.current];
  if (current.isHuman) return state;

  switch (state.phase) {
    case "await-roll":
      return rollDice(state);
    case "await-buy":
      return aiShouldBuy(state) ? buyProperty(state) : skipPurchase(state);
    case "await-upgrade":
      return aiShouldUpgrade(state) ? upgradeProperty(state) : endTurn(state);
    case "await-card":
      return dismissCard(state);
    case "await-end":
      return endTurn(state);
    default:
      return state;
  }
}

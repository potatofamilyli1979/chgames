import type { Difficulty, GameState, Meld } from "../core/types";
import type { TileId } from "../core/tiles";
import {
  countTiles,
  isHonor,
  isTerminal,
  removeTiles,
  sortTiles,
  tileName,
  tileRank,
  tileSuit,
  uniqueTiles,
} from "../core/tiles";
import type { RawClaimOptions } from "../core/claims";
import { shantenOf } from "./shanten";

export interface AiClaimDecision {
  action: "peng" | "gang" | "chi";
  tiles?: TileId[];
}

function visibleCopies(state: GameState, tile: TileId): number {
  let count = 0;
  for (const player of state.players) {
    count += player.discards.filter((candidate) => candidate === tile).length;
    for (const meld of player.melds) {
      count += meld.tiles.filter((candidate) => candidate === tile).length;
    }
  }
  return count;
}

function keepValue(hand: readonly TileId[], tile: TileId): number {
  const counts = countTiles(hand);
  const same = counts.get(tile) ?? 0;
  let value = same >= 2 ? 2 : 0;
  if (isHonor(tile)) return value;
  if (isTerminal(tile)) value -= 0.5;
  const rank = tileRank(tile);
  const suit = tileSuit(tile);
  for (let delta = -2; delta <= 2; delta += 1) {
    if (delta === 0) continue;
    const otherRank = rank + delta;
    if (otherRank < 1 || otherRank > 9) continue;
    const other = `${otherRank}${suit}`;
    value += (counts.get(other) ?? 0) * (Math.abs(delta) === 1 ? 0.7 : 0.35);
  }
  return value;
}

function bestAfterDiscard(
  hand: readonly TileId[],
  melds: readonly Meld[],
): { shanten: number; discard: TileId } | null {
  let best: { shanten: number; discard: TileId } | null = null;
  for (const tile of uniqueTiles(hand)) {
    const after = removeTiles(hand, [tile]);
    const shanten = shantenOf(after, melds);
    if (!best || shanten < best.shanten) {
      best = { shanten, discard: tile };
    }
  }
  return best;
}

/**
 * 三档 AI 共用的出牌启发式：
 * - 用向听数选择最不破坏牌型的弃牌；
 * - 向听数相同时优先弃孤张字牌/幺九、已有较多可见的同种牌；
 * - 简单/普通加入少量随机性，避免三个电脑每局都走同一路线。
 */
export function chooseAiDiscard(
  state: GameState,
  seat: number,
  difficulty: Difficulty,
  roll: number,
): TileId {
  const player = state.players[seat];
  const candidates = uniqueTiles(player.hand).map((tile) => {
    const shanten = shantenOf(removeTiles(player.hand, [tile]), player.melds);
    return {
      tile,
      shanten,
      visible: visibleCopies(state, tile),
      keep: keepValue(player.hand, tile),
    };
  });
  candidates.sort(
    (a, b) =>
      a.shanten - b.shanten ||
      b.visible - a.visible ||
      a.keep - b.keep ||
      tileName(a.tile).localeCompare(tileName(b.tile), "zh-CN"),
  );

  const randomChance = difficulty === "easy" ? 0.45 : difficulty === "normal" ? 0.15 : 0;
  if (roll < randomChance && candidates.length > 1) {
    const index = Math.min(candidates.length - 1, Math.floor((roll / randomChance) * candidates.length));
    return candidates[index].tile;
  }
  return candidates[0].tile;
}

function claimCandidate(
  state: GameState,
  seat: number,
  tile: TileId,
  raw: RawClaimOptions,
): { result: AiClaimDecision; shanten: number }[] {
  const player = state.players[seat];
  const candidates: { result: AiClaimDecision; shanten: number }[] = [];

  if (raw.peng) {
    const meld: Meld = {
      id: -1,
      kind: "peng",
      tiles: [tile, tile, tile],
      from: null,
      claimedTile: tile,
    };
    const after = removeTiles(player.hand, [tile, tile]);
    const best = bestAfterDiscard(after, [...player.melds, meld]);
    if (best) candidates.push({ result: { action: "peng" }, shanten: best.shanten });
  }

  for (const sequence of raw.chi) {
    const consumed = sequence.filter((candidate) => candidate !== tile);
    const meld: Meld = {
      id: -1,
      kind: "chi",
      tiles: sortTiles(sequence),
      from: null,
      claimedTile: tile,
    };
    const after = removeTiles(player.hand, consumed);
    const best = bestAfterDiscard(after, [...player.melds, meld]);
    if (best) {
      candidates.push({ result: { action: "chi", tiles: sequence }, shanten: best.shanten });
    }
  }

  // 向听数优先；同向听时保留碰（碰后弃牌更灵活）。
  candidates.sort(
    (a, b) =>
      a.shanten - b.shanten ||
      (a.result.action === b.result.action ? 0 : a.result.action === "peng" ? -1 : 1),
  );
  return candidates;
}

export function decideAiClaim(
  state: GameState,
  seat: number,
  tile: TileId,
  raw: RawClaimOptions,
  difficulty: Difficulty,
  roll: number,
): AiClaimDecision | null {
  if (raw.gang && state.wall.length > 0) {
    // 明杠多摸一张、番数不低；困难/普通必杠，简单偶尔也会放过。
    if (difficulty !== "easy" || roll < 0.85) return { action: "gang" };
  }
  if (!raw.peng && raw.chi.length === 0) return null;

  const player = state.players[seat];
  const before = shantenOf(player.hand, player.melds);
  const candidates = claimCandidate(state, seat, tile, raw);
  if (candidates.length === 0) return null;
  const best = candidates[0];
  if (best.shanten > before) return null;
  if (best.shanten === before) {
    if (difficulty === "easy" && roll > 0.35) return null;
    if (difficulty === "normal" && roll > 0.8) return null;
  }
  return best.result;
}

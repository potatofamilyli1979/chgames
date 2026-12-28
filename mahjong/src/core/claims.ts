import { chiSequencesFor, countTiles } from "./tiles";
import type { TileId } from "./tiles";

export interface RawClaimOptions {
  peng: boolean;
  gang: boolean;
  chi: TileId[][];
}

/** 计算某一手牌对一张打出牌的全部吃、碰、明杠可能。 */
export function rawClaimOptions(
  hand: readonly TileId[],
  tile: TileId,
  canChi: boolean,
): RawClaimOptions {
  const counts = countTiles(hand);
  const same = counts.get(tile) ?? 0;
  const chi: TileId[][] = [];
  if (canChi) {
    for (const sequence of chiSequencesFor(tile)) {
      const need = new Map<TileId, number>();
      for (const candidate of sequence) {
        if (candidate === tile) continue;
        need.set(candidate, (need.get(candidate) ?? 0) + 1);
      }
      if ([...need].every(([candidate, amount]) => (counts.get(candidate) ?? 0) >= amount)) {
        chi.push(sequence);
      }
    }
  }
  return {
    peng: same >= 2,
    gang: same >= 3,
    chi,
  };
}

export function claimPriority(action: "peng" | "gang" | "chi"): number {
  return action === "chi" ? 1 : 2;
}

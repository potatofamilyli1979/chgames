import constants from "gb-mahjong-js/lib/core/constants.js";
import GbTile from "gb-mahjong-js/lib/core/tile.js";
import GbPack from "gb-mahjong-js/lib/core/pack.js";
import Handtiles from "gb-mahjong-js/lib/core/handtiles.js";
import { Step as normalStep } from "gb-mahjong-js/lib/solver/shanten/normal.js";
import { PairStep } from "gb-mahjong-js/lib/solver/shanten/qidui.js";
import { OrphanStep } from "gb-mahjong-js/lib/solver/shanten/shisanyao.js";
import { Bukao16Count } from "gb-mahjong-js/lib/solver/shanten/quanbukao.js";
import { KnitDragonStep } from "gb-mahjong-js/lib/solver/shanten/zuhelong.js";
import type { Meld } from "../core/types";
import type { TileId } from "../core/tiles";
import { sortTiles, toGbTileId } from "../core/tiles";

function toGbPack(meld: Meld): GbPack {
  const tiles = sortTiles(meld.tiles);
  if (meld.kind === "chi") {
    return new GbPack(
      constants.PACK_TYPE_SHUNZI,
      new GbTile(toGbTileId(tiles[1])),
      0,
      1,
    );
  }
  if (meld.kind === "peng") {
    return new GbPack(constants.PACK_TYPE_KEZI, new GbTile(toGbTileId(tiles[0])), 0, 1);
  }
  return new GbPack(
    constants.PACK_TYPE_GANG,
    new GbTile(toGbTileId(tiles[0])),
    0,
    meld.gangKind === "concealed" ? 0 : 1,
  );
}

export function toShantenHand(
  hand: readonly TileId[],
  melds: readonly Meld[],
): Handtiles {
  const handtiles = new Handtiles();
  handtiles.lipai = hand.map((tile) => new GbTile(toGbTileId(tile)));
  handtiles.fulu = melds.map(toGbPack);
  return handtiles;
}

function testIndex(gbId: number): number {
  if (gbId >= 1 && gbId <= 9) return gbId - 1;
  if (gbId >= 10 && gbId <= 18) return gbId - 1;
  if (gbId >= 19 && gbId <= 27) return gbId - 1;
  return gbId - 1;
}

/**
 * 返回标准型/七对/十三幺/全不靠/组合龙中的最低向听数。
 *
 * 这里直接调用 gb-mahjong-js 的纯 JS 向听子函数，而不是 calcAll：
 * calcAll 会顺带枚举所有进张（waits/details），出牌搜索里每个候选都算一遍会慢很多。
 * 子函数的输入与 calcAll 完全相同（51 格计数表，前 34 格为有效牌）。
 */
export function shantenOf(hand: readonly TileId[], melds: readonly Meld[]): number {
  const tiles = new Array<number>(51).fill(0);
  for (const tile of hand) {
    tiles[testIndex(toGbTileId(tile))] += 1;
  }
  const tcnt = hand.length;
  const opened = melds.length > 0;
  const values = [normalStep(tiles, tcnt)];
  if (!opened) {
    values.push(PairStep(tiles), OrphanStep(tiles));
    if (tcnt === 14) values.push(tcnt - 1 - Bukao16Count(tiles));
  }
  if (tcnt >= 9) values.push(KnitDragonStep(tiles, tcnt));
  return Math.min(...values);
}

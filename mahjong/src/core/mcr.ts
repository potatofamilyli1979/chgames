import constants from "gb-mahjong-js/lib/core/constants.js";
import GbTile from "gb-mahjong-js/lib/core/tile.js";
import GbPack from "gb-mahjong-js/lib/core/pack.js";
import Hand from "gb-mahjong-js/lib/model/hand.js";
import WinContext from "gb-mahjong-js/lib/model/win-context.js";
import { evaluateFanRules } from "gb-mahjong-js/lib/solver/fan-rules/index.js";
import type { FanEntry, FanEvaluation, Meld, WinScoreInput } from "./types";
import {
  isFlower,
  sortTiles,
  tileName,
  toGbTileId,
  windTile,
} from "./tiles";

const EMPTY_EVALUATION: FanEvaluation = {
  shapeValid: false,
  canWin: false,
  totalFan: 0,
  nonFlowerFan: 0,
  flowerCount: 0,
  fans: [],
};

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
    return new GbPack(constants.PACK_TYPE_KEZI, new GbTile(toGbTileId(meld.tiles[0])), 0, 1);
  }
  return new GbPack(
    constants.PACK_TYPE_GANG,
    new GbTile(toGbTileId(meld.tiles[0])),
    0,
    meld.gangKind === "concealed" ? 0 : 1,
  );
}

function groupFans(raw: Array<{ fanId: number; score: number }>): FanEntry[] {
  const grouped = new Map<string, FanEntry>();
  for (const fan of raw) {
    const name = constants.FAN_NAME[fan.fanId] ?? `番种 ${fan.fanId}`;
    const existing = grouped.get(name);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.set(name, {
        name,
        fan: fan.score,
        count: 1,
      });
    }
  }
  return [...grouped.values()].sort((a, b) => b.fan - a.fan || a.name.localeCompare(b.name, "zh-CN"));
}

/**
 * 调用开源 gb-mahjong-js 的纯 JS 计番层（MIT）。
 *
 * 8 番起和的“起和番”不含花牌：花牌每张 1 番，只从和牌后的总分里加，
 * 不能帮助一手 7 番的牌达到起和线。这一点与《中国麻将竞赛规则》一致。
 */
export function scoreMcr(input: WinScoreInput): FanEvaluation {
  const { concealed, winningTile, melds, flowers, flags } = input;
  if (isFlower(winningTile) || !concealed.includes(winningTile)) {
    return { ...EMPTY_EVALUATION, flowerCount: flowers.length };
  }

  // gb-mahjong-js 的和牌方式判定（边张/嵌张/单钓将）默认最后一张立牌是和牌张。
  const sorted = sortTiles(concealed);
  const winIndex = sorted.indexOf(winningTile);
  if (winIndex < 0) return { ...EMPTY_EVALUATION, flowerCount: flowers.length };
  sorted.splice(winIndex, 1);
  sorted.push(winningTile);

  const tiles = sorted.map((tile) => new GbTile(toGbTileId(tile)));
  const packs = melds.map(toGbPack);
  const gbFlowers = flowers.filter((tile) => isFlower(tile)).map((tile) => new GbTile(toGbTileId(tile)));
  const context = new WinContext({
    quanfeng: toGbTileId(windTile(input.roundWind)),
    menfeng: toGbTileId(windTile(input.seatWind)),
    zimo: flags.selfDraw,
    juezhang: flags.lastCopy,
    haidi: flags.lastTile,
    gang: flags.kongReplacement || flags.robbedKong,
  });

  try {
    const hand = new Hand({
      tiles,
      packs,
      winningTile: tiles[tiles.length - 1],
      flowers: gbFlowers,
      context,
    });
    const result = evaluateFanRules(hand);
    if (!result.isHu) {
      return { ...EMPTY_EVALUATION, flowerCount: gbFlowers.length };
    }
    const fans = groupFans(result.fans);
    const totalFan = fans.reduce((sum, fan) => sum + fan.fan * fan.count, 0);
    const flowerFan = fans
      .filter((fan) => fan.name === "花牌")
      .reduce((sum, fan) => sum + fan.fan * fan.count, 0);
    const nonFlowerFan = totalFan - flowerFan;
    return {
      shapeValid: true,
      canWin: nonFlowerFan >= 8,
      totalFan,
      nonFlowerFan,
      flowerCount: gbFlowers.length,
      fans,
    };
  } catch {
    // 不合法的手牌结构不应让整局崩掉；按尚未和牌处理。
    return { ...EMPTY_EVALUATION, flowerCount: gbFlowers.length };
  }
}

/** 给界面/日志用的番种摘要，便于做纯数据测试。 */
export function describeFans(evaluation: FanEvaluation): string {
  if (evaluation.fans.length === 0) return "无番";
  return evaluation.fans
    .map((fan) => `${fan.name}${fan.count > 1 ? `×${fan.count}` : ""} ${fan.fan}番`)
    .join(" · ");
}

/** 导出一个便于排错的牌名列表。 */
export function nameTiles(tiles: readonly string[]): string {
  return tiles.map((tile) => tileName(tile)).join("、");
}

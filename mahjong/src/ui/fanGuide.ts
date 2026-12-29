import constants from "gb-mahjong-js/lib/core/constants.js";
import type { TileId } from "../core/tiles";
import type { WinFlags } from "../core/types";
import rawExamples from "./fanGuideExamples.json";
import { FAN_DESCRIPTIONS } from "./fanGuideDescriptions";

export interface FanGuideMeld {
  kind: "chi" | "peng" | "gang";
  gangKind?: "concealed" | "exposed";
  tiles: TileId[];
}

export interface FanGuideExample {
  id: number;
  concealed: TileId[];
  winningTile: TileId;
  melds: FanGuideMeld[];
  flowers: TileId[];
  flags: WinFlags;
  seatWind: 0 | 1 | 2 | 3;
  roundWind: 0 | 1 | 2 | 3;
}

export interface FanGuideEntry {
  id: number;
  name: string;
  fan: number;
  description: string;
  example: FanGuideExample;
}

const examplesById = new Map(
  (rawExamples as FanGuideExample[]).map((example) => [example.id, example]),
);

const entries: FanGuideEntry[] = [];
for (let id = 1; id <= 81; id += 1) {
  const name = constants.FAN_NAME[id] as string | undefined;
  const fan = constants.FAN_SCORE[id] as number | undefined;
  const description = FAN_DESCRIPTIONS[id];
  const example = examplesById.get(id);
  if (!name || typeof fan !== "number" || !description || !example) {
    throw new Error(`番种图鉴缺少第 ${id} 项数据`);
  }
  entries.push({ id, name, fan, description, example });
}

/** 81 个官方番种；顺序与 MCR 分值表一致，分值从大到小。 */
export const FAN_GUIDE: readonly FanGuideEntry[] = entries;

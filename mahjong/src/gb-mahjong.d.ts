declare module "gb-mahjong-js/lib/core/constants.js" {
  const constants: {
    PACK_TYPE_SHUNZI: number;
    PACK_TYPE_KEZI: number;
    PACK_TYPE_GANG: number;
    PACK_TYPE_JIANG: number;
    TILE_E: number;
    TILE_S: number;
    TILE_W: number;
    TILE_N: number;
    FAN_NAME: string[];
    FAN_SCORE: number[];
    FAN_HUAPAI: number;
    [key: string]: unknown;
  };
  export default constants;
}

declare module "gb-mahjong-js/lib/core/tile.js" {
  export default class GbTile {
    constructor(tile?: number, drawflag?: number);
    GetId(): number;
  }
}

declare module "gb-mahjong-js/lib/core/pack.js" {
  import type GbTile from "gb-mahjong-js/lib/core/tile.js";
  export default class GbPack {
    constructor(type?: number, tile?: GbTile, zuhelongType?: number, offer?: number);
  }
}

declare module "gb-mahjong-js/lib/core/handtiles.js" {
  import type GbTile from "gb-mahjong-js/lib/core/tile.js";
  import type GbPack from "gb-mahjong-js/lib/core/pack.js";
  export default class Handtiles {
    lipai: GbTile[];
    fulu: GbPack[];
    huapai: GbTile[];
  }
}

declare module "gb-mahjong-js/lib/model/hand.js" {
  import type GbTile from "gb-mahjong-js/lib/core/tile.js";
  import type GbPack from "gb-mahjong-js/lib/core/pack.js";
  export default class Hand {
    constructor(overrides?: {
      tiles?: GbTile[];
      packs?: GbPack[];
      winningTile?: GbTile | null;
      flowers?: GbTile[];
      context?: unknown;
    });
  }
}

declare module "gb-mahjong-js/lib/model/win-context.js" {
  export default class WinContext {
    constructor(overrides?: {
      quanfeng?: number;
      menfeng?: number;
      zimo?: boolean;
      juezhang?: boolean;
      haidi?: boolean;
      gang?: boolean;
    });
  }
}

declare module "gb-mahjong-js/lib/solver/fan-rules/index.js" {
  export interface GbFanResult {
    isHu: boolean;
    totalFan: number;
    fanIds: number[];
    fans: Array<{ fanId: number; score: number; matchedPacks: number[] }>;
  }
  export function evaluateFanRules(input: unknown, overrides?: Record<string, unknown>): GbFanResult;
}

declare module "gb-mahjong-js/lib/solver/shanten/index.js" {
  export interface ShantenResult {
    normal: number;
    qidui: number;
    shisanyao: number;
    quanbukao: number;
    zuhelong: number;
    waits: Array<{
      discard: number;
      tiles: number[];
      count: number;
      shanten: number;
    }>;
  }
  export class Shanten {
    static calcAll(
      handtiles: unknown,
      opt?: { modes?: string[]; remain?: number[] },
    ): ShantenResult;
  }
}

declare module "gb-mahjong-js/lib/solver/shanten/normal.js" {
  export function Step(tiles: number[], tcnt: number): number;
}

declare module "gb-mahjong-js/lib/solver/shanten/qidui.js" {
  export function PairStep(tiles: number[]): number;
}

declare module "gb-mahjong-js/lib/solver/shanten/shisanyao.js" {
  export function OrphanStep(tiles: number[]): number;
}

declare module "gb-mahjong-js/lib/solver/shanten/quanbukao.js" {
  export function Bukao16Count(tiles: number[]): number;
}

declare module "gb-mahjong-js/lib/solver/shanten/zuhelong.js" {
  export function KnitDragonStep(tiles: number[], tcnt: number): number;
}

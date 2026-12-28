export type Suit = "m" | "p" | "s" | "z" | "f";
export type TileId = string;

export const NUMBERED_SUITS = ["m", "p", "s"] as const;
export const HONOR_TILES = ["1z", "2z", "3z", "4z", "5z", "6z", "7z"] as const;
export const WIND_TILES = ["1z", "2z", "3z", "4z"] as const;
export const DRAGON_TILES = ["5z", "6z", "7z"] as const;
export const FLOWER_TILES = ["1f", "2f", "3f", "4f", "5f", "6f", "7f", "8f"] as const;
export const WIND_NAMES = ["东", "南", "西", "北"] as const;
export const FLOWER_NAMES = ["梅", "兰", "竹", "菊", "春", "夏", "秋", "冬"] as const;
/** 一副牌共 34 种普通牌 × 4 张 + 8 张花牌。 */
export const TOTAL_TILES = 34 * 4 + FLOWER_TILES.length;

const NUMBER_ORDER: Record<Suit, number> = { m: 0, p: 1, s: 2, z: 3, f: 4 };
const CHINESE_NUMBERS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const HONOR_NAMES: Record<string, string> = {
  "1z": "东",
  "2z": "南",
  "3z": "西",
  "4z": "北",
  "5z": "白",
  "6z": "发",
  "7z": "中",
};

export function tileSuit(tile: TileId): Suit {
  const suit = tile.charAt(1);
  if (suit === "m" || suit === "p" || suit === "s" || suit === "z" || suit === "f") {
    return suit;
  }
  throw new Error(`未知的牌：${tile}`);
}

export function tileRank(tile: TileId): number {
  return Number(tile.charAt(0));
}

export function isFlower(tile: TileId): boolean {
  return tileSuit(tile) === "f";
}

export function isHonor(tile: TileId): boolean {
  return tileSuit(tile) === "z";
}

export function isSuited(tile: TileId): boolean {
  const suit = tileSuit(tile);
  return suit === "m" || suit === "p" || suit === "s";
}

export function isTerminal(tile: TileId): boolean {
  if (!isSuited(tile)) return false;
  const rank = tileRank(tile);
  return rank === 1 || rank === 9;
}

export function isTerminalOrHonor(tile: TileId): boolean {
  return isHonor(tile) || isTerminal(tile);
}

export function suitLabel(tile: TileId): string {
  switch (tileSuit(tile)) {
    case "m":
      return "万";
    case "p":
      return "筒";
    case "s":
      return "条";
    case "z":
      return "";
    default:
      return "";
  }
}

export function rankLabel(tile: TileId): string {
  if (isHonor(tile)) return HONOR_NAMES[tile] ?? tile;
  if (isFlower(tile)) return FLOWER_NAMES[tileRank(tile) - 1] ?? tile;
  return CHINESE_NUMBERS[tileRank(tile)] ?? String(tileRank(tile));
}

export function tileName(tile: TileId): string {
  if (isFlower(tile)) return `${rankLabel(tile)}花`;
  if (isHonor(tile)) return rankLabel(tile);
  return `${rankLabel(tile)}${suitLabel(tile)}`;
}

export function windName(wind: number): string {
  return WIND_NAMES[wind] ?? "东";
}

export function windTile(wind: number): TileId {
  return `${((wind % 4) + 4) % 4 + 1}z`;
}

/** 从座位 0 到 3 依次为东、南、西、北；庄家为东。 */
export function seatWind(seat: number, dealer: number): number {
  return ((seat - dealer + 4) % 4 + 4) % 4;
}

export function turnDistance(fromSeat: number, toSeat: number): number {
  return ((toSeat - fromSeat + 4) % 4 + 4) % 4;
}

/** 桌面牌总数：万/筒/条各 36 张，风/箭 28 张，花 8 张，共 144 张。 */
export function createTileSet(): TileId[] {
  const tiles: TileId[] = [];
  for (const suit of NUMBERED_SUITS) {
    for (let rank = 1; rank <= 9; rank += 1) {
      for (let copy = 0; copy < 4; copy += 1) tiles.push(`${rank}${suit}`);
    }
  }
  for (const honor of HONOR_TILES) {
    for (let copy = 0; copy < 4; copy += 1) tiles.push(honor);
  }
  for (const flower of FLOWER_TILES) tiles.push(flower);
  return tiles;
}

function sortKey(tile: TileId): number {
  const suit = tileSuit(tile);
  return NUMBER_ORDER[suit] * 100 + tileRank(tile) * 10 + (isFlower(tile) ? 0 : 1);
}

export function sortTiles(tiles: readonly TileId[]): TileId[] {
  return tiles.slice().sort((a, b) => sortKey(a) - sortKey(b));
}

export function countTiles(tiles: readonly TileId[]): Map<TileId, number> {
  const counts = new Map<TileId, number>();
  for (const tile of tiles) counts.set(tile, (counts.get(tile) ?? 0) + 1);
  return counts;
}

export function removeTiles(hand: readonly TileId[], removed: readonly TileId[]): TileId[] {
  const remaining = hand.slice();
  for (const tile of removed) {
    const index = remaining.indexOf(tile);
    if (index < 0) throw new Error(`手牌中没有 ${tile}`);
    remaining.splice(index, 1);
  }
  return remaining;
}

export function removeOneTile(hand: readonly TileId[], tile: TileId): TileId[] {
  return removeTiles(hand, [tile]);
}

export function uniqueTiles(tiles: readonly TileId[]): TileId[] {
  return [...new Set(tiles)];
}

/** 返回以 tile 为其中一张的吃牌方案（未检查手牌是否足够）。 */
export function chiSequencesFor(tile: TileId): TileId[][] {
  if (!isSuited(tile)) return [];
  const rank = tileRank(tile);
  const suit = tileSuit(tile);
  const sequences: TileId[][] = [];
  if (rank >= 3) {
    sequences.push([`${rank - 2}${suit}`, `${rank - 1}${suit}`, tile]);
  }
  if (rank >= 2 && rank <= 8) {
    sequences.push([`${rank - 1}${suit}`, tile, `${rank + 1}${suit}`]);
  }
  if (rank <= 7) {
    sequences.push([tile, `${rank + 1}${suit}`, `${rank + 2}${suit}`]);
  }
  return sequences;
}

/** 把一个中文序号转成牌面需要的 1-9 数字。 */
export function tileIndexFromId(tile: TileId): number {
  return tileRank(tile);
}

/** 本项目的牌 id 与开源计番库 gb-mahjong-js 的牌编号互转。 */
export function toGbTileId(tile: TileId): number {
  const suit = tileSuit(tile);
  const rank = tileRank(tile);
  if (suit === "m") return rank;
  if (suit === "s") return 9 + rank;
  if (suit === "p") return 18 + rank;
  if (suit === "z") return 27 + rank;
  if (suit === "f") return 34 + rank;
  throw new Error(`无法转换的牌：${tile}`);
}

export function fromGbTileId(id: number): TileId | null {
  if (id >= 1 && id <= 9) return `${id}m`;
  if (id >= 10 && id <= 18) return `${id - 9}s`;
  if (id >= 19 && id <= 27) return `${id - 18}p`;
  if (id >= 28 && id <= 34) return `${id - 27}z`;
  if (id >= 35 && id <= 42) return `${id - 34}f`;
  return null;
}

export function isTileSuitChar(value: string): value is "m" | "p" | "s" | "z" | "f" {
  return value === "m" || value === "p" || value === "s" || value === "z" || value === "f";
}

export interface MapCell {
  tile: number;
  x: number;
  y: number;
}

/**
 * 长安城的固定 48 格道路：14×10 外廓，四角切角、右侧一处 2 格内凹，
 * 0/13/26/39 为驿站、税关、监牢、庙会四个特殊格。
 * 每个坐标是网格 cell 的逻辑坐标（x 向右、y 向下），不是屏幕像素；
 * 等距渲染器再把它投影成 2:1 的菱形地图。
 * 棋子沿这些道路格行走；地标建筑和招牌放在旁边的 SITE_CELLS 地块上。
 */
export const MAP_CELLS: readonly MapCell[] = [
  { tile: 0, x: 1, y: 1 },
  { tile: 1, x: 1, y: 0 },
  { tile: 2, x: 2, y: 0 },
  { tile: 3, x: 3, y: 0 },
  { tile: 4, x: 4, y: 0 },
  { tile: 5, x: 5, y: 0 },
  { tile: 6, x: 6, y: 0 },
  { tile: 7, x: 7, y: 0 },
  { tile: 8, x: 8, y: 0 },
  { tile: 9, x: 9, y: 0 },
  { tile: 10, x: 10, y: 0 },
  { tile: 11, x: 11, y: 0 },
  { tile: 12, x: 12, y: 0 },
  { tile: 13, x: 12, y: 1 },
  { tile: 14, x: 13, y: 1 },
  { tile: 15, x: 13, y: 2 },
  { tile: 16, x: 13, y: 3 },
  { tile: 17, x: 12, y: 3 },
  { tile: 18, x: 11, y: 3 },
  { tile: 19, x: 11, y: 4 },
  { tile: 20, x: 11, y: 5 },
  { tile: 21, x: 12, y: 5 },
  { tile: 22, x: 13, y: 5 },
  { tile: 23, x: 13, y: 6 },
  { tile: 24, x: 13, y: 7 },
  { tile: 25, x: 13, y: 8 },
  { tile: 26, x: 12, y: 8 },
  { tile: 27, x: 12, y: 9 },
  { tile: 28, x: 11, y: 9 },
  { tile: 29, x: 10, y: 9 },
  { tile: 30, x: 9, y: 9 },
  { tile: 31, x: 8, y: 9 },
  { tile: 32, x: 7, y: 9 },
  { tile: 33, x: 6, y: 9 },
  { tile: 34, x: 5, y: 9 },
  { tile: 35, x: 4, y: 9 },
  { tile: 36, x: 3, y: 9 },
  { tile: 37, x: 2, y: 9 },
  { tile: 38, x: 1, y: 9 },
  { tile: 39, x: 1, y: 8 },
  { tile: 40, x: 0, y: 8 },
  { tile: 41, x: 0, y: 7 },
  { tile: 42, x: 0, y: 6 },
  { tile: 43, x: 0, y: 5 },
  { tile: 44, x: 0, y: 4 },
  { tile: 45, x: 0, y: 3 },
  { tile: 46, x: 0, y: 2 },
  { tile: 47, x: 0, y: 1 },
];

/**
 * 48 块独立的路边地块：44 处地标 + 4 个角点各一块。
 * 每块地块都与同编号道路格上下左右相邻，不占道路，也不与景区重叠。
 * 地块偏向道路外侧形成街面；四个角点和右侧内凹处的个别地块落在环路内侧。
 */
export const SITE_CELLS: readonly MapCell[] = [
  { tile: 0, x: 1, y: 2 },
  { tile: 1, x: 1, y: -1 },
  { tile: 2, x: 2, y: -1 },
  { tile: 3, x: 3, y: -1 },
  { tile: 4, x: 4, y: -1 },
  { tile: 5, x: 5, y: -1 },
  { tile: 6, x: 6, y: -1 },
  { tile: 7, x: 7, y: -1 },
  { tile: 8, x: 8, y: -1 },
  { tile: 9, x: 9, y: -1 },
  { tile: 10, x: 10, y: -1 },
  { tile: 11, x: 11, y: -1 },
  { tile: 12, x: 12, y: -1 },
  { tile: 13, x: 11, y: 1 },
  { tile: 14, x: 13, y: 0 },
  { tile: 15, x: 14, y: 2 },
  { tile: 16, x: 14, y: 3 },
  { tile: 17, x: 12, y: 2 },
  { tile: 18, x: 10, y: 3 },
  { tile: 19, x: 10, y: 4 },
  { tile: 20, x: 10, y: 5 },
  { tile: 21, x: 12, y: 4 },
  { tile: 22, x: 14, y: 5 },
  { tile: 23, x: 14, y: 6 },
  { tile: 24, x: 14, y: 7 },
  { tile: 25, x: 14, y: 8 },
  { tile: 26, x: 12, y: 7 },
  { tile: 27, x: 12, y: 10 },
  { tile: 28, x: 11, y: 10 },
  { tile: 29, x: 10, y: 10 },
  { tile: 30, x: 9, y: 10 },
  { tile: 31, x: 8, y: 10 },
  { tile: 32, x: 7, y: 10 },
  { tile: 33, x: 6, y: 10 },
  { tile: 34, x: 5, y: 10 },
  { tile: 35, x: 4, y: 10 },
  { tile: 36, x: 3, y: 10 },
  { tile: 37, x: 2, y: 10 },
  { tile: 38, x: 1, y: 10 },
  { tile: 39, x: 2, y: 8 },
  { tile: 40, x: -1, y: 8 },
  { tile: 41, x: -1, y: 7 },
  { tile: 42, x: -1, y: 6 },
  { tile: 43, x: -1, y: 5 },
  { tile: 44, x: -1, y: 4 },
  { tile: 45, x: -1, y: 3 },
  { tile: 46, x: -1, y: 2 },
  { tile: 47, x: -1, y: 1 },
];

/**
 * 长安八处「名胜大盘」：大雁塔、曲江池、小雁塔、大唐西市、东市、大明宫、
 * 兴庆宫、青龙寺。地价为普通地标的 1.45 倍，并各配一块 2×2 景区。
 * 键为地标格号，值为景区块左上角坐标；景区块与行进格不相交，彼此也不重叠。
 */
export const MAJOR_ZONES: Readonly<Record<string, readonly [number, number]>> = {
  1: [2, 1],
  3: [4, 1],
  5: [6, 1],
  14: [14, 0],
  18: [9, 1],
  27: [10, 7],
  31: [7, 7],
  40: [1, 6],
};

export const MAP_TILE_BY_INDEX = Object.fromEntries(
  MAP_CELLS.map((cell) => [cell.tile, cell]),
) as Record<number, MapCell>;

export const MAP_TILE_COUNT = MAP_CELLS.length;
export const MAP_SITE_COUNT = SITE_CELLS.length;
export const MAP_ZONE_COUNT = Object.keys(MAJOR_ZONES).length;

export const SITE_TILE_BY_INDEX = Object.fromEntries(
  SITE_CELLS.map((cell) => [cell.tile, cell]),
) as Record<number, MapCell>;

export function tileMapPosition(tile: number): { x: number; y: number } {
  const cell = MAP_TILE_BY_INDEX[tile];
  if (!cell) throw new Error(`地图上不存在第 ${tile} 格`);
  return { x: cell.x, y: cell.y };
}

export function siteMapPosition(tile: number): { x: number; y: number } {
  const cell = SITE_TILE_BY_INDEX[tile];
  if (!cell) throw new Error(`地图上不存在第 ${tile} 格的路边地块`);
  return { x: cell.x, y: cell.y };
}

export function majorZone(tile: number): readonly [number, number] | null {
  return MAJOR_ZONES[String(tile)] ?? null;
}

export interface MapBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** 道路格、路边地块与 2×2 景区块的完整包围盒（不含建筑高度）。 */
export function mapGridBounds(): MapBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const cell of MAP_CELLS) {
    minX = Math.min(minX, cell.x);
    maxX = Math.max(maxX, cell.x);
    minY = Math.min(minY, cell.y);
    maxY = Math.max(maxY, cell.y);
  }
  for (const cell of SITE_CELLS) {
    minX = Math.min(minX, cell.x);
    maxX = Math.max(maxX, cell.x);
    minY = Math.min(minY, cell.y);
    maxY = Math.max(maxY, cell.y);
  }
  for (const [bx, by] of Object.values(MAJOR_ZONES)) {
    minX = Math.min(minX, bx);
    maxX = Math.max(maxX, bx + 1);
    minY = Math.min(minY, by);
    maxY = Math.max(maxY, by + 1);
  }
  return { minX, maxX, minY, maxY };
}

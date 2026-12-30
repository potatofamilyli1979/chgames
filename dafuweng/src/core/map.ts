export interface MapCell {
  tile: number;
  x: number;
  y: number;
}

/**
 * 固定的一张不规则名城地图：9×5 外廓，两处内凹、四个切角，共 28 个行进格。
 * 每个坐标是网格 cell 的逻辑坐标（x 向右、y 向下），不是屏幕像素；
 * 等距渲染器再把它投影成 2:1 的菱形地图。
 */
export const MAP_CELLS: readonly MapCell[] = [
  { tile: 0, x: 1, y: 1 },
  { tile: 1, x: 1, y: 0 },
  { tile: 2, x: 2, y: 0 },
  { tile: 3, x: 2, y: 1 },
  { tile: 4, x: 3, y: 1 },
  { tile: 5, x: 4, y: 1 },
  { tile: 6, x: 4, y: 0 },
  { tile: 7, x: 5, y: 0 },
  { tile: 8, x: 6, y: 0 },
  { tile: 9, x: 7, y: 0 },
  { tile: 10, x: 7, y: 1 },
  { tile: 11, x: 8, y: 1 },
  { tile: 12, x: 8, y: 2 },
  { tile: 13, x: 8, y: 3 },
  { tile: 14, x: 7, y: 3 },
  { tile: 15, x: 7, y: 4 },
  { tile: 16, x: 6, y: 4 },
  { tile: 17, x: 6, y: 3 },
  { tile: 18, x: 5, y: 3 },
  { tile: 19, x: 4, y: 3 },
  { tile: 20, x: 4, y: 4 },
  { tile: 21, x: 3, y: 4 },
  { tile: 22, x: 2, y: 4 },
  { tile: 23, x: 1, y: 4 },
  { tile: 24, x: 1, y: 3 },
  { tile: 25, x: 0, y: 3 },
  { tile: 26, x: 0, y: 2 },
  { tile: 27, x: 0, y: 1 },
];

/**
 * 每座城的一处地标（大雁塔、龙门石窟、故宫、清明上河园、西湖、都江堰、
 * 崇圣寺三塔、布达拉宫）为「名胜大盘」，地价更高，并在棋盘旁配 2×2 的景区块。
 * 键为地标格号，值为景区块左上角坐标；景区块与行进格不相交，彼此也不重叠。
 */
export const MAJOR_ZONES: Readonly<Record<string, readonly [number, number]>> = {
  1: [-1, -2],
  4: [2, 2],
  8: [4, -2],
  11: [8, -1],
  15: [5, 5],
  18: [5, 1],
  23: [-1, 4],
  25: [-2, 1],
};

export const MAP_TILE_BY_INDEX = Object.fromEntries(
  MAP_CELLS.map((cell) => [cell.tile, cell]),
) as Record<number, MapCell>;

export const MAP_TILE_COUNT = MAP_CELLS.length;
export const MAP_ZONE_COUNT = Object.keys(MAJOR_ZONES).length;

export function tileMapPosition(tile: number): { x: number; y: number } {
  const cell = MAP_TILE_BY_INDEX[tile];
  if (!cell) throw new Error(`地图上不存在第 ${tile} 格`);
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

/** 行进格与 2×2 景区块的完整包围盒（不含建筑高度）。 */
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
  for (const [bx, by] of Object.values(MAJOR_ZONES)) {
    minX = Math.min(minX, bx);
    maxX = Math.max(maxX, bx + 1);
    minY = Math.min(minY, by);
    maxY = Math.max(maxY, by + 1);
  }
  return { minX, maxX, minY, maxY };
}

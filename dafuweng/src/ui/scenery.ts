import type { ChanganPropId } from "./artAssets";

export interface ZonePropPlacement {
  prop: ChanganPropId;
  /** 相对 2×2 景区左上角 (bx, by) 的网格坐标。 */
  dx: number;
  dy: number;
  scale: number;
}

/**
 * 长安 8 处 2×2 景区的透明高件摆放。
 *
 * 键是名胜大盘所在的地标格号，与 src/core/map.ts 的 MAJOR_ZONES 一致。
 * 位置避开中心水池、建筑底盘与道路，按 sortY 和建筑/棋子一起排序遮挡。
 */
export const CHANGAN_ZONE_PROPS: Readonly<Record<number, readonly ZonePropPlacement[]>> = {
  1: [
    { prop: "incense-burner", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "stone-lantern", dx: 1.72, dy: 0.42, scale: 0.78 },
    { prop: "tree-pine", dx: 0.35, dy: 1.68, scale: 0.78 },
  ],
  3: [
    { prop: "waterside-pavilion", dx: 0.3, dy: 0.32, scale: 0.74 },
    { prop: "reeds", dx: 1.7, dy: 0.4, scale: 0.8 },
    { prop: "tree-willow", dx: 0.35, dy: 1.68, scale: 0.78 },
    { prop: "bridge-small", dx: 1.32, dy: 1.22, scale: 0.8 },
  ],
  5: [
    { prop: "tree-huai", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "stone-lantern", dx: 1.72, dy: 0.42, scale: 0.78 },
    { prop: "rock-group", dx: 0.35, dy: 1.68, scale: 0.8 },
  ],
  14: [
    { prop: "tree-huai", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "stone-lantern", dx: 1.72, dy: 0.42, scale: 0.78 },
    { prop: "pavilion-small", dx: 0.35, dy: 1.68, scale: 0.74 },
  ],
  18: [
    { prop: "tree-pine", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "incense-burner", dx: 1.72, dy: 0.42, scale: 0.78 },
    { prop: "stone-lantern", dx: 0.35, dy: 1.68, scale: 0.78 },
  ],
  27: [
    { prop: "tree-huai", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "incense-burner", dx: 1.72, dy: 0.42, scale: 0.78 },
    { prop: "stone-lantern", dx: 0.35, dy: 1.68, scale: 0.78 },
  ],
  31: [
    { prop: "tree-willow", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "pavilion-small", dx: 1.72, dy: 0.42, scale: 0.74 },
    { prop: "stone-lantern", dx: 0.35, dy: 1.68, scale: 0.78 },
  ],
  40: [
    { prop: "tree-willow", dx: 0.28, dy: 0.32, scale: 0.78 },
    { prop: "pavilion-small", dx: 1.72, dy: 0.42, scale: 0.74 },
    { prop: "rock-group", dx: 0.35, dy: 1.68, scale: 0.8 },
  ],
};

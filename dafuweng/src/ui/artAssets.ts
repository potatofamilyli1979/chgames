/**
 * 长安 v3 运行时美术资源的路径与帧顺序。
 *
 * 源文件在 public/art/incoming/（不进入构建/版本），运行时读取的资源由
 * art-source/build_runtime_assets.py 生成：
 * - maps/changan-base.webp: 6000×4000 空棋盘底图（1× 世界 3000×2000）。
 * - art/changan/major-landmarks.webp: 8 个独立名胜 × L1–L4，共 32 帧。
 * - art/changan/corners.webp: start / tax / jail / event 4 帧。
 * - art/changan/props.webp: 10 个透明高件。
 * 每帧均为 192×224，锚点 (96,206)。
 */
export const CHANGAN_BASE_MAP = {
  path: "maps/changan-base.webp",
  x: -1250,
  y: -650,
  width: 3000,
  height: 2000,
} as const;

export const CHANGAN_MAJOR_LANDMARKS_PATH = "art/changan/major-landmarks.webp";
export const CHANGAN_CORNERS_PATH = "art/changan/corners.webp";
export const CHANGAN_PROPS_PATH = "art/changan/props.webp";

export const CHANGAN_MAJOR_LANDMARK_IDS = [
  "dayanta",
  "xiaoyanta",
  "daminggong",
  "xingqinggong",
  "daxishi",
  "dongshi",
  "qujiangchi",
  "qinglongsi",
] as const;

export const CHANGAN_CORNER_IDS = ["start", "tax", "jail", "event"] as const;

export const CHANGAN_PROP_IDS = [
  "tree-pine",
  "tree-huai",
  "tree-willow",
  "rock-group",
  "reeds",
  "pavilion-small",
  "waterside-pavilion",
  "bridge-small",
  "stone-lantern",
  "incense-burner",
] as const;

export type ChanganMajorLandmarkId = (typeof CHANGAN_MAJOR_LANDMARK_IDS)[number];
export type ChanganCornerId = (typeof CHANGAN_CORNER_IDS)[number];
export type ChanganPropId = (typeof CHANGAN_PROP_IDS)[number];

const MAJOR_LANDMARK_INDEX = new Map<string, number>(
  CHANGAN_MAJOR_LANDMARK_IDS.map((id, index) => [id, index]),
);
const CORNER_INDEX = new Map<string, number>(
  CHANGAN_CORNER_IDS.map((id, index) => [id, index]),
);
const PROP_INDEX = new Map<string, number>(
  CHANGAN_PROP_IDS.map((id, index) => [id, index]),
);

/** 地名名胜（8 处）的 L1–L4 帧号；非这 8 处或等级非法时返回 null。 */
export function majorLandmarkFrameIndex(
  landmarkId: string | undefined,
  level: number,
): number | null {
  if (!landmarkId || !Number.isInteger(level) || level < 1 || level > 4) return null;
  const index = MAJOR_LANDMARK_INDEX.get(landmarkId);
  return index === undefined ? null : index * 4 + (level - 1);
}

/** 四角格对应的角点帧号。 */
export function cornerFrameIndex(kind: string): number | null {
  const index = CORNER_INDEX.get(kind);
  return index === undefined ? null : index;
}

/** 透明高件的帧号。 */
export function propFrameIndex(prop: string): number | null {
  const index = PROP_INDEX.get(prop);
  return index === undefined ? null : index;
}

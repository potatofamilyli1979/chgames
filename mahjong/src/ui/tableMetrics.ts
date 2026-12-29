import { useEffect, useState } from "react";

/** 每侧最多显示 20 摞；四家牌墙共最多显示 40 摞（80 张牌）。 */
export const WALL_SIDE_CAPACITY = 20;
/** 牌墙方块之间的间距，与 CSS 的 wall gap 一致。 */
export const WALL_GAP = 2;
/** 竖屏牌墙上下两排的牌更紧凑，短边间距 1px。 */
export const PORTRAIT_WALL_GAP = 1;

/** 机器玩家立牌的宽长比：短边 28、长边 60。 */
export const ROBOT_TILE_RATIO = 28 / 60;

export type TableOrientation = "portrait" | "landscape";

export interface TableMetrics {
  orientation: TableOrientation;
  /** 机器玩家手牌（也是对家那排）的长边，作为牌墙与竖屏侧家手牌的尺寸基准。 */
  long: number;
  /** 机器玩家手牌的短边。 */
  short: number;
  /** 牌墙每侧在当前屏幕最多显示的摞数。 */
  capacity: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 机器手牌与牌墙的布局尺寸。
 *
 * 对家手牌一排最多 14 张，所以按 14 张牌与 13 个间距计算单张长边：
 * - 横屏宽屏：min(860px, 100vw - 420px)，间距 3px，长边上限 60px；
 * - 矮横屏：min(860px, 100vw - 150px)，间距 1px，长边上限 26px；
 * - 竖屏：min(420px, 100vw - 60px)，间距 1px，长边上限 26px。
 * 牌墙短边沿用对家手牌短边，长边在 CSS 中按牌面比例计算；尺寸可与手牌不同。
 * 竖屏时旋转 90° 后按短边相接排成上下两排；牌墙放不下时减少显示摞数，不缩小牌。
 */
export function tableMetricsFor(width: number, height: number): TableMetrics {
  const portrait = height >= width;
  const compactLandscape = !portrait && height <= 560;
  let available: number;
  let gap: number;
  let maxLong: number;
  if (portrait) {
    available = Math.min(420, width - 60);
    gap = 1;
    maxLong = 26;
  } else if (compactLandscape) {
    available = Math.min(860, width - 150);
    gap = 1;
    maxLong = 26;
  } else {
    available = Math.min(860, width - 420);
    gap = 3;
    maxLong = 60;
  }
  let rawLong = (available - 13 * gap) / 14;
  if (portrait) {
    // 对家手牌少于 12 张时不进入 crowded 布局，容器会收窄为 100vw - 132px，
    // 此时最多 11 张牌；同样要保证这个状态下不会溢出。
    rawLong = Math.min(rawLong, (width - 132 - 10 * gap) / 11);
  }
  const long = clamp(rawLong, 8, maxLong);
  const short = long * ROBOT_TILE_RATIO;

  // 横屏牌墙是左右两列，受高度约束；竖屏牌墙是上下两排，受宽度约束。
  const availableSpan = portrait ? width - 50 : height - 104;
  const wallGap = portrait ? PORTRAIT_WALL_GAP : WALL_GAP;
  const capacity = clamp(
    Math.floor((availableSpan + wallGap) / (short + wallGap)),
    1,
    WALL_SIDE_CAPACITY,
  );

  return {
    orientation: portrait ? "portrait" : "landscape",
    long,
    short,
    capacity,
  };
}

function browserMetrics(): TableMetrics {
  if (typeof window === "undefined") return tableMetricsFor(1280, 800);
  return tableMetricsFor(window.innerWidth, window.innerHeight);
}

function sameMetrics(a: TableMetrics, b: TableMetrics): boolean {
  return (
    a.orientation === b.orientation &&
    a.long === b.long &&
    a.short === b.short &&
    a.capacity === b.capacity
  );
}

/** 随视口尺寸更新的机器手牌/牌墙尺寸。 */
export function useTableMetrics(): TableMetrics {
  const [metrics, setMetrics] = useState(browserMetrics);
  useEffect(() => {
    const update = () => {
      const next = browserMetrics();
      setMetrics((previous) => (sameMetrics(previous, next) ? previous : next));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  return metrics;
}

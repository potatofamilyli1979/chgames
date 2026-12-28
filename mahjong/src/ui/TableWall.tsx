import { useEffect, useState } from "react";
import { TOTAL_TILES } from "../core/tiles";

/** 每侧最多显示 20 摞；四家牌墙共最多显示 40 摞（80 张牌）。 */
export const WALL_SIDE_CAPACITY = 20;

export interface WallStats {
  /** 全副牌张数。 */
  total: number;
  /** 已经从牌墙摸走的张数（含手牌、副露、弃牌、已补花牌）。 */
  drawn: number;
  /** 牌墙剩余张数。 */
  remaining: number;
  /** 实际剩余摞数；两张一摞，最后一摞可能只有一张。 */
  stacks: number;
  /** 当前实际绘制的摞数，超出两侧上限时截断。 */
  displayed: number;
  /** 两侧各自绘制的摞数。 */
  sideA: number;
  sideB: number;
  /** 因为两侧显示上限而隐藏的摞数。 */
  hidden: number;
}

/**
 * 牌墙数量口径：每 2 张组成一摞，俯视只画一层；每抓 2 张少一摞。
 * 如果实际摞数超过两侧容量，只绘制容量上限，多出的摞隐藏；
 * 等剩余牌降到容量以内，恢复按实际摞数显示。
 */
export function wallStats(
  remaining: number,
  capacity = WALL_SIDE_CAPACITY,
): WallStats {
  const stacks = Math.ceil(Math.max(0, remaining) / 2);
  const displayed = Math.min(stacks, capacity * 2);
  const sideA = Math.ceil(displayed / 2);
  return {
    total: TOTAL_TILES,
    drawn: TOTAL_TILES - remaining,
    remaining,
    stacks,
    displayed,
    sideA,
    sideB: displayed - sideA,
    hidden: stacks - displayed,
  };
}

/**
 * 当前屏幕能完整放下的每侧摞数：
 * - 竖屏的牌墙是上下两条横排，受屏幕宽度限制；
 * - 横屏的牌墙是左右两列，受屏幕高度限制。
 * 上限仍是每侧 20 摞，放不下的部分按规则隐藏。
 */
function fitCapacity(): number {
  if (typeof window === "undefined") return WALL_SIDE_CAPACITY;
  const portrait = window.innerHeight >= window.innerWidth;
  const fitted = portrait
    ? Math.floor((window.innerWidth - 50) / 15)
    : Math.floor((window.innerHeight - 104) / 28);
  return Math.max(1, Math.min(WALL_SIDE_CAPACITY, fitted));
}

export function useWallCapacity(): number {
  const [capacity, setCapacity] = useState(fitCapacity);
  useEffect(() => {
    const update = () => setCapacity(fitCapacity());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  return capacity;
}

function WallGroup({ count, side }: { count: number; side: "a" | "b" }) {
  return (
    <span className={`mj-wall-group mj-wall-group--${side}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <span className="mj-wall-stack" key={index} />
      ))}
    </span>
  );
}

/**
 * 桌面上未抓的牌墙。横屏放在左右两侧，竖屏放在上下两侧；
 * 每侧最多显示 20 摞，超出部分隐藏。
 */
export function TableWall({ remaining }: { remaining: number }) {
  const capacity = useWallCapacity();
  const stats = wallStats(remaining, capacity);
  const caption = `总${stats.total} · 已抓${stats.drawn} · 未抓${stats.remaining}张 · ${stats.stacks}摞`;
  return (
    <div
      className="mj-wall"
      data-testid="wall"
      data-remaining={stats.remaining}
      data-stacks={stats.stacks}
      data-displayed={stats.displayed}
      data-capacity={capacity}
      role="group"
      aria-label={`牌墙未抓 ${stats.remaining} 张，共 ${stats.stacks} 摞${
        stats.hidden > 0 ? `，当前显示 ${stats.displayed} 摞` : ""
      }`}
    >
      <WallGroup count={stats.sideA} side="a" />
      <WallGroup count={stats.sideB} side="b" />
      <span className="mj-wall-summary" aria-hidden="true">
        {caption}
      </span>
    </div>
  );
}

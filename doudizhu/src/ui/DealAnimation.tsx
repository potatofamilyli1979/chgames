import { type CSSProperties, useEffect, useMemo, useState } from "react";

interface Target {
  x: number;
  y: number;
  width: number;
}

interface Targets {
  origin: Target;
  left: Target;
  right: Target;
  human: Target;
  bottom: Target;
}

interface FlightCard {
  index: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  rotation: number;
  delay: number;
}

const CARD_COUNT = 54;
const PLAYER_CARD_COUNT = 51;
const CARD_DELAY_MS = 28;

function centerOf(selector: string): Target | null {
  const element = document.querySelector(selector);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width };
}

function fallbackTargets(): Targets {
  const width = window.innerWidth;
  const height = window.innerHeight;
  return {
    origin: { x: width / 2, y: height * 0.48, width: 80 },
    left: { x: width * 0.09, y: height * 0.22, width: 80 },
    right: { x: width * 0.91, y: height * 0.22, width: 80 },
    human: { x: width / 2, y: height * 0.82, width: width * 0.55 },
    bottom: { x: width / 2, y: height * 0.16, width: 180 },
  };
}

/**
 * 快速发牌动画：54 张牌从牌桌中央一张张飞到三家手牌区和底牌区，约 2 秒发完。
 * 实际手牌在动画期间由 App 的 is-dealing 类隐藏，结束后再出现。
 */
export function DealAnimation() {
  const [targets, setTargets] = useState<Targets | null>(null);

  useEffect(() => {
    const measured: Targets = {
      origin: centerOf(".table-center") ?? fallbackTargets().origin,
      left: centerOf(".opponent--left .card-back-stack") ?? fallbackTargets().left,
      right: centerOf(".opponent--right .card-back-stack") ?? fallbackTargets().right,
      human: centerOf(".hand") ?? fallbackTargets().human,
      bottom: centerOf(".bottom-card-row") ?? fallbackTargets().bottom,
    };
    setTargets(measured);
  }, []);

  const cards = useMemo<FlightCard[]>(() => {
    if (!targets) return [];
    const flights: FlightCard[] = [];
    for (let index = 0; index < CARD_COUNT; index++) {
      const isBottom = index >= PLAYER_CARD_COUNT;
      const player = index % 3;
      const groupIndex = isBottom ? index - PLAYER_CARD_COUNT : Math.floor(index / 3);
      const count = isBottom ? 3 : 17;
      const target = isBottom
        ? targets.bottom
        : player === 0
          ? targets.human
          : player === 1
            ? targets.right
            : targets.left;
      const spread = Math.max(0, target.width * 0.84);
      const offset = count > 1 ? (groupIndex - (count - 1) / 2) * (spread / count) : 0;
      const startJitter = index % 2 === 0 ? -2 : 2;
      flights.push({
        index,
        x0: targets.origin.x + startJitter,
        y0: targets.origin.y + (index % 3) - 1,
        x1: target.x + offset,
        y1: target.y + ((groupIndex % 2) * 2 - 1),
        rotation: ((index * 37) % 21) - 10,
        delay: index * CARD_DELAY_MS,
      });
    }
    return flights;
  }, [targets]);

  if (!targets) return null;

  return (
    <div className="deal-overlay" aria-hidden="true">
      <div
        className="deal-pile"
        style={{ left: `${targets.origin.x}px`, top: `${targets.origin.y}px` }}
      />
      {cards.map((card) => (
        <span
          key={card.index}
          className="deal-flight-card"
          style={
            {
              "--x0": `${card.x0}px`,
              "--y0": `${card.y0}px`,
              "--x1": `${card.x1}px`,
              "--y1": `${card.y1}px`,
              "--rot": `${card.rotation}deg`,
              animationDelay: `${card.delay}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

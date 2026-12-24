import { type CSSProperties, useEffect, useMemo, useState } from "react";

interface Slot {
  /** 牌的中心点，相对于视口。 */
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Targets {
  origin: Slot;
  left: Slot[];
  right: Slot[];
  human: Slot[];
  bottom: Slot[];
}

interface FlightCard {
  index: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  height: number;
  rotation: number;
  delay: number;
  fromScale: number;
  zoom: number;
}

const CARD_COUNT = 54;
const PLAYER_CARD_COUNT = 51;
const OPPONENT_CARD_COUNT = 17;
const CARD_DELAY_MS = 28;
const FLIGHT_START_WIDTH = 51;

function rectCenter(element: Element): Slot {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: rect.width,
    height: rect.height,
  };
}

function centerOf(selector: string): Slot | null {
  const element = document.querySelector(selector);
  return element ? rectCenter(element) : null;
}

function slotsOf(selector: string): Slot[] {
  return Array.from(document.querySelectorAll(selector), (element) => rectCenter(element));
}

/**
 * 对手只显示一叠牌背，并没有 17 个真实卡牌节点。
 * 用这一叠牌的宽度铺出 17 个落点：发完后宽度与真实牌堆一致。
 */
function opponentSlots(side: "left" | "right"): Slot[] {
  const stack = document.querySelector(`.opponent--${side} .card-back-stack`);
  const card = stack?.querySelector(".card");
  if (!stack || !card) return [];
  const stackRect = stack.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const span = Math.max(cardRect.width, stackRect.width);
  const step = (span - cardRect.width) / (OPPONENT_CARD_COUNT - 1);
  const centerX = stackRect.left + stackRect.width / 2;
  const centerY = cardRect.top + cardRect.height / 2;
  return Array.from({ length: OPPONENT_CARD_COUNT }, (_, index) => ({
    x: centerX + (index - (OPPONENT_CARD_COUNT - 1) / 2) * step,
    y: centerY,
    width: cardRect.width,
    height: cardRect.height,
  }));
}

function rowSlots(
  count: number,
  centerX: number,
  centerY: number,
  span: number,
  width: number,
  height: number,
): Slot[] {
  const step = count > 1 ? (span - width) / (count - 1) : 0;
  return Array.from({ length: count }, (_, index) => ({
    x: centerX + (index - (count - 1) / 2) * step,
    y: centerY,
    width,
    height,
  }));
}

function fallbackTargets(): Targets {
  const width = window.innerWidth;
  const height = window.innerHeight;
  return {
    origin: { x: width / 2, y: height * 0.48, width: 57, height: 81 },
    left: rowSlots(17, width * 0.09, height * 0.22, 114, 54, 75),
    right: rowSlots(17, width * 0.91, height * 0.22, 114, 54, 75),
    human: rowSlots(17, width / 2, height * 0.82, width * 0.825, 99, 139.5),
    bottom: rowSlots(3, width / 2, height * 0.16, 270, 87, 123),
  };
}

function measureTargets(): Targets {
  const fallback = fallbackTargets();
  const human = slotsOf(".hand .card");
  const bottom = slotsOf(".bottom-card-row .card");
  return {
    origin: centerOf(".table-center") ?? fallback.origin,
    left: opponentSlots("left").length > 0 ? opponentSlots("left") : fallback.left,
    right: opponentSlots("right").length > 0 ? opponentSlots("right") : fallback.right,
    human: human.length > 0 ? human : fallback.human,
    bottom: bottom.length > 0 ? bottom : fallback.bottom,
  };
}

/**
 * 快速发牌动画：54 张牌从牌桌中央一张张飞到三家手牌区和底牌区。
 * 每张牌到达后停在落点并显示牌背，牌背会在动画结束时正好铺满；
 * 随后 App 移除 is-dealing，真实手牌翻开显示正面。
 */
export function DealAnimation() {
  const [targets, setTargets] = useState<Targets | null>(null);

  useEffect(() => {
    setTargets(measureTargets());
  }, []);

  const cards = useMemo<FlightCard[]>(() => {
    if (!targets) return [];
    const flights: FlightCard[] = [];
    for (let index = 0; index < CARD_COUNT; index++) {
      const isBottom = index >= PLAYER_CARD_COUNT;
      const player = index % 3;
      const groupIndex = isBottom ? index - PLAYER_CARD_COUNT : Math.floor(index / 3);
      const slots = isBottom
        ? targets.bottom
        : player === 0
          ? targets.human
          : player === 1
            ? targets.right
            : targets.left;
      const target = slots[groupIndex % slots.length]!;
      const startJitter = index % 2 === 0 ? -1 : 1;
      flights.push({
        index,
        x0: targets.origin.x + startJitter,
        y0: targets.origin.y + ((index % 3) - 1) * 1.5,
        x1: target.x,
        y1: target.y,
        width: target.width,
        height: target.height,
        rotation: ((index * 37) % 21) - 10,
        delay: index * CARD_DELAY_MS,
        fromScale: Math.min(1, FLIGHT_START_WIDTH / target.width),
        zoom: groupIndex + 1,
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
        <div
          key={card.index}
          className="card card--back deal-flight-card"
          style={
            {
              "--card-w": `${card.width}px`,
              "--card-h": `${card.height}px`,
              "--x0": `${card.x0}px`,
              "--y0": `${card.y0}px`,
              "--x1": `${card.x1}px`,
              "--y1": `${card.y1}px`,
              "--rot": `${card.rotation}deg`,
              "--from-scale": card.fromScale,
              animationDelay: `${card.delay}ms`,
              zIndex: card.zoom,
            } as CSSProperties
          }
        >
          <span className="card-back-emblem">斗</span>
        </div>
      ))}
    </div>
  );
}

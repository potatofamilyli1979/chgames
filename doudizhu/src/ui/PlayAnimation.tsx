import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PlayingCard } from "./CardView";

export interface PlaySource {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlayFlight {
  id: string;
  player: number;
  cards: number[];
  sources: PlaySource[];
}

interface Point {
  x: number;
  y: number;
  width: number;
  height: number;
}

const FLIGHT_MS = 380;
const HOLD_MS = 40;
const STAGGER_MS = 18;
const STAGGER_CAP_MS = 90;

function rectCenter(element: Element): Point {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: rect.width,
    height: rect.height,
  };
}

function fallbackTargets(count: number): Point[] {
  const center = document.querySelector(".table-center");
  const rect = center?.getBoundingClientRect();
  const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const centerY = rect ? rect.top + rect.height / 2 + 13 : window.innerHeight / 2;
  return Array.from({ length: count }, (_, index) => ({
    x: centerX + (index - (count - 1) / 2) * 96,
    y: centerY,
    width: 87,
    height: 123,
  }));
}

/**
 * 出牌飞行动画。目标位置直接从中央已经渲染的 played-cards 读取，
 * 飞行期间由 App 用 is-play-flying 隐藏真实牌，等飞行结束再显示。
 */
export function PlayAnimation({
  flight,
  onDone,
}: {
  flight: PlayFlight;
  onDone: () => void;
}) {
  const [targets, setTargets] = useState<Point[] | null>(null);
  const doneRef = useRef(onDone);

  useEffect(() => {
    doneRef.current = onDone;
  });

  useLayoutEffect(() => {
    const nodes = Array.from(document.querySelectorAll(".last-play .played-cards .card"));
    const measured = nodes.map((node) => rectCenter(node));
    setTargets(measured.length === flight.cards.length ? measured : fallbackTargets(flight.cards.length));
  }, [flight.id, flight.cards.length]);

  const delays = useMemo(
    () => flight.cards.map((_, index) => Math.min(index * STAGGER_MS, STAGGER_CAP_MS)),
    [flight.cards],
  );

  useEffect(() => {
    if (!targets) return;
    const lastDelay = delays.length > 0 ? delays[delays.length - 1]! : 0;
    const timer = window.setTimeout(() => doneRef.current(), lastDelay + FLIGHT_MS + HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [targets, delays]);

  if (!targets) return null;

  return (
    <div className="play-flight-overlay" aria-hidden="true">
      {flight.cards.map((card, index) => {
        const source = flight.sources[index];
        const target = targets[index] ?? targets[targets.length - 1]!;
        if (!source) return null;
        return (
          <div
            key={`${flight.id}-${card}-${index}`}
            className="play-flight-card"
            style={
              {
                "--x0": `${source.x}px`,
                "--y0": `${source.y}px`,
                "--x1": `${target.x}px`,
                "--y1": `${target.y}px`,
                "--rot": `${((index * 31) % 15) - 7}deg`,
                "--from-scale": Math.max(0.45, Math.min(1.4, source.width / 87)),
                animationDelay: `${delays[index]}ms`,
                zIndex: index + 1,
              } as CSSProperties
            }
          >
            <PlayingCard card={card} size="sm" />
          </div>
        );
      })}
    </div>
  );
}

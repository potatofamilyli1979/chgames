import type { CSSProperties } from "react";

interface Burst {
  x: number;
  y: number;
  color: string;
  delay: number;
  rotation: number;
}

const BURSTS: readonly Burst[] = [
  { x: 10, y: 28, color: "#ffd45c", delay: 0, rotation: 0 },
  { x: 91, y: 25, color: "#ff7b7b", delay: 140, rotation: 18 },
  { x: 14, y: 68, color: "#7ee6ff", delay: 250, rotation: 30 },
  { x: 86, y: 65, color: "#ffd45c", delay: 360, rotation: 12 },
  { x: 27, y: 10, color: "#ff9fd8", delay: 480, rotation: 40 },
  { x: 73, y: 9, color: "#fff2b3", delay: 580, rotation: 20 },
  { x: 50, y: 6, color: "#ffd45c", delay: 680, rotation: 0 },
];

/** 赢牌时的烟花粒子。奖章在结算弹窗里显示。 */
export function VictoryEffect() {
  return (
    <div className="victory-overlay" aria-hidden="true">
      {BURSTS.map((burst, burstIndex) => (
        <div
          key={burstIndex}
          className="victory-burst"
          style={{ left: `${burst.x}%`, top: `${burst.y}%` }}
        >
          <span
            className="victory-flash"
            style={{ "--delay": `${burst.delay}ms` } as CSSProperties}
          />
          {Array.from({ length: 14 }, (_, particleIndex) => (
            <span
              key={particleIndex}
              className="victory-particle"
              style={
                {
                  "--color": burst.color,
                  "--angle": `${particleIndex * (360 / 14) + burst.rotation}deg`,
                  "--distance": `${54 + (particleIndex % 4) * 24}px`,
                  "--delay": `${burst.delay + (particleIndex % 3) * 35}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}

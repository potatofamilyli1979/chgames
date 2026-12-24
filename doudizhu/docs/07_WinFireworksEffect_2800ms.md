# 07. 赢牌烟花特效 `WinFireworksEffect`（2800ms）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`，默认**不含遮挡居中的文字**，直接叠加在你的胜利结算弹窗或牌桌上方即可，不与游戏自带的胜利界面冲突。
- **精确时长**：`2800ms`（5 波错峰礼花弹升空绽放 + 22 枚彩色飘带与星光飘落，播完自动触发 `onComplete`）

## 1. `WinFireworksEffect.css`

```css
.ddz-fw-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
}

.ddz-fw-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-fw-shell svg,
.ddz-fw-confetti svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.ddz-fw-rocket {
  position: absolute;
  left: -4px;
  top: 0;
  width: 8px;
  height: 220px;
  border-radius: 999px;
  transform-origin: center bottom;
  box-shadow: 0 -4px 18px rgba(255, 238, 150, 0.72);
  animation: ddz-fw-launch 420ms cubic-bezier(0.24, 0.72, 0.36, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-fw-launch {
  0% { opacity: 0; transform: translate3d(var(--bx), calc(var(--by) + 280px), 0) scaleY(0.4); }
  25% { opacity: 1; transform: translate3d(var(--bx), calc(var(--by) + 150px), 0) scaleY(1.0); }
  88% { opacity: 0.95; transform: translate3d(var(--bx), var(--by), 0) scaleY(0.65); }
  100% { opacity: 0; transform: translate3d(var(--bx), calc(var(--by) - 18px), 0) scaleY(0.2); }
}

.ddz-fw-shell {
  position: absolute;
  left: -240px;
  top: -240px;
  width: 480px;
  height: 480px;
  animation: ddz-fw-bloom 1380ms cubic-bezier(0.14, 0.84, 0.28, 1) var(--bloom-delay, 0ms) 1 both;
}

@keyframes ddz-fw-bloom {
  0% { opacity: 0; transform: translate3d(var(--bx), var(--by), 0) scale(0.08) rotate(0deg); }
  14% { opacity: 1; transform: translate3d(var(--bx), var(--by), 0) scale(0.86) rotate(4deg); }
  58% { opacity: 0.92; transform: translate3d(var(--bx), calc(var(--by) + 18px), 0) scale(var(--s, 1.05)) rotate(10deg); }
  100% { opacity: 0; transform: translate3d(var(--bx), calc(var(--by) + 64px), 0) scale(calc(var(--s, 1.05) * 1.18)) rotate(16deg); }
}

.ddz-fw-confetti {
  position: absolute;
  left: -14px;
  top: -14px;
  width: 28px;
  height: 28px;
  animation: ddz-fw-fall 1960ms cubic-bezier(0.2, 0.56, 0.34, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-fw-fall {
  0% { opacity: 0; transform: translate3d(var(--sx), var(--sy), 0) rotate(0deg) scale(0.35); }
  14% { opacity: 1; transform: translate3d(calc(var(--sx) + var(--dx) * 0.35), calc(var(--sy) + 36px), 0) rotate(120deg) scale(1.0); }
  74% { opacity: 0.9; transform: translate3d(calc(var(--sx) + var(--dx)), calc(var(--sy) + 270px), 0) rotate(420deg) scale(0.95); }
  100% { opacity: 0; transform: translate3d(calc(var(--sx) + var(--dx) * 1.18), calc(var(--sy) + 390px), 0) rotate(560deg) scale(0.6); }
}
```

## 2. `WinFireworksEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./WinFireworksEffect.css";

export interface WinFireworksEffectProps {
  active: boolean;
  playKey?: string | number;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const SHELLS = [
  { bx: -310, by: -135, launch: 0, bloom: 340, s: 1.05, rays: 16, c1: "#FF4A4A", c2: "#FFE066" },
  { bx: 315, by: -155, launch: 260, bloom: 600, s: 1.08, rays: 16, c1: "#36E5B2", c2: "#FFF4B8" },
  { bx: 0, by: -215, launch: 520, bloom: 860, s: 1.28, rays: 20, c1: "#FFD23F", c2: "#FFFFFF" },
  { bx: -435, by: 20, launch: 840, bloom: 1180, s: 0.96, rays: 14, c1: "#FF5CC8", c2: "#FFE89E" },
  { bx: 430, by: 10, launch: 1060, bloom: 1400, s: 0.98, rays: 14, c1: "#58C8FF", c2: "#FFE47A" },
] as const;

const CONFETTI_COLORS = ["#FF4A4A", "#FFD84D", "#36E5B2", "#FF66CC", "#58C8FF", "#FFF3B0"] as const;

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  sx: -520 + i * 49 + (i % 3 === 0 ? -18 : 16),
  sy: -290 + (i % 4) * 38,
  dx: (i % 2 === 0 ? 1 : -1) * (42 + (i % 5) * 18),
  delay: 420 + (i % 7) * 62,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  isStar: i % 3 === 0,
}));

export const WinFireworksEffect: React.FC<WinFireworksEffectProps> = ({
  active,
  playKey,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 2800);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;

  return (
    <div
      key={playKey}
      className={`ddz-fw-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <div className="ddz-fw-anchor">
        {SHELLS.map((sh, sIdx) => {
          const glowId = `${uid}-glow-${sIdx}`;
          return (
            <React.Fragment key={sIdx}>
              <div
                className="ddz-fw-rocket"
                style={
                  {
                    "--bx": `${sh.bx}px`,
                    "--by": `${sh.by}px`,
                    "--delay": `${sh.launch}ms`,
                    background: `linear-gradient(to bottom, #FFFFFF 0%, ${sh.c2} 28%, ${sh.c1} 68%, transparent 100%)`,
                  } as React.CSSProperties
                }
              />
              <div
                className="ddz-fw-shell"
                style={
                  {
                    "--bx": `${sh.bx}px`,
                    "--by": `${sh.by}px`,
                    "--bloom-delay": `${sh.bloom}ms`,
                    "--s": sh.s,
                  } as React.CSSProperties
                }
              >
                <svg viewBox="0 0 480 480">
                  <defs>
                    <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <stop offset="32%" stopColor={sh.c2} stopOpacity="0.72" />
                      <stop offset="70%" stopColor={sh.c1} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={sh.c1} stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <g transform="translate(240 240)">
                    <circle cx="0" cy="0" r="108" fill={`url(#${glowId})`} />
                    {Array.from({ length: sh.rays }, (_, i) => {
                      const deg = (360 / sh.rays) * i;
                      const outerLen = i % 2 === 0 ? 210 : 168;
                      const color = i % 2 === 0 ? sh.c1 : sh.c2;
                      return (
                        <React.Fragment key={i}>
                          <line
                            x1="0"
                            y1="-34"
                            x2="0"
                            y2={-outerLen}
                            stroke={color}
                            strokeWidth={i % 2 === 0 ? 6.5 : 4.5}
                            strokeLinecap="round"
                            strokeDasharray="42 14 24 12"
                            transform={`rotate(${deg})`}
                          />
                          <circle cx="0" cy={-(outerLen + 10)} r={i % 2 === 0 ? 7.5 : 5} fill={i % 2 === 0 ? "#FFFDF2" : sh.c2} transform={`rotate(${deg})`} />
                          <circle cx="0" cy="-98" r="4" fill="#FFFFFF" fillOpacity="0.88" transform={`rotate(${deg + 180 / sh.rays})`} />
                        </React.Fragment>
                      );
                    })}
                  </g>
                </svg>
              </div>
            </React.Fragment>
          );
        })}

        {CONFETTI.map((c, idx) => (
          <div
            key={idx}
            className="ddz-fw-confetti"
            style={{ "--sx": `${c.sx}px`, "--sy": `${c.sy}px`, "--dx": `${c.dx}px`, "--delay": `${c.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 28 28">
              {c.isStar ? (
                <path d="M 14 2 L 17 11 L 26 14 L 17 17 L 14 26 L 11 17 L 2 14 L 11 11 Z" fill={c.color} />
              ) : (
                <rect x="6" y="3" width="16" height="22" rx="4" fill={c.color} />
              )}
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
};
```

## 3. 使用示例

```tsx
<WinFireworksEffect active={showWin} playKey={seq} scale={0.9} onComplete={() => setShowWin(false)} />
```

# 02. 连对特效 `ConsecutivePairsEffect`（1100ms）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`
- **精确时长**：`1100ms`（播完自动触发 `onComplete`）

## 1. `ConsecutivePairsEffect.css`

```css
.ddz-pairs-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
  --ddz-font-title: "Alimama ShuHeiTi", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.ddz-pairs-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-pairs-rails {
  position: absolute;
  left: -480px;
  top: -170px;
  width: 960px;
  height: 340px;
}

.ddz-pairs-rails svg,
.ddz-pairs-ring svg,
.ddz-pair-chevron svg,
.ddz-pairs-title svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.ddz-pairs-rail-top {
  stroke-dasharray: 100;
  animation: ddz-pair-rail 860ms cubic-bezier(0.18, 0.86, 0.3, 1) 0ms 1 both;
}

.ddz-pairs-rail-bot {
  stroke-dasharray: 100;
  animation: ddz-pair-rail 860ms cubic-bezier(0.18, 0.86, 0.3, 1) 60ms 1 both;
}

@keyframes ddz-pair-rail {
  0% { stroke-dashoffset: 100; opacity: 0; }
  22% { stroke-dashoffset: 0; opacity: 1; }
  74% { stroke-dashoffset: 0; opacity: 0.85; }
  100% { stroke-dashoffset: -100; opacity: 0; }
}

.ddz-pair-chevron {
  position: absolute;
  left: -42px;
  top: -42px;
  width: 84px;
  height: 84px;
  animation: ddz-pair-pulse 780ms cubic-bezier(0.16, 0.86, 0.3, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-pair-pulse {
  0% { opacity: 0; transform: translate3d(calc(var(--x) - 110px), var(--y), 0) scale(0.45); }
  26% { opacity: 1; transform: translate3d(var(--x), var(--y), 0) scale(1.12); }
  68% { opacity: 0.86; transform: translate3d(calc(var(--x) + 28px), var(--y), 0) scale(0.96); }
  100% { opacity: 0; transform: translate3d(calc(var(--x) + 120px), var(--y), 0) scale(0.5); }
}

.ddz-pairs-ring {
  position: absolute;
  left: -260px;
  top: -260px;
  width: 520px;
  height: 520px;
  animation: ddz-pair-ring-pop 760ms cubic-bezier(0.14, 0.86, 0.28, 1) 140ms 1 both;
}

@keyframes ddz-pair-ring-pop {
  0% { opacity: 0; transform: scale(0.24) rotate(-14deg); }
  24% { opacity: 0.92; transform: scale(0.96) rotate(4deg); }
  100% { opacity: 0; transform: scale(1.42) rotate(22deg); }
}

.ddz-pairs-title {
  position: absolute;
  left: -370px;
  top: -135px;
  width: 740px;
  height: 270px;
  animation: ddz-pairs-slam 960ms cubic-bezier(0.18, 0.88, 0.28, 1) 140ms 1 both;
}

@keyframes ddz-pairs-slam {
  0% { opacity: 0; transform: scale(1.9) translate3d(0, -18px, 0); }
  18% { opacity: 1; transform: scale(0.88) translate3d(0, 6px, 0); }
  28% { opacity: 1; transform: scale(1.06) translate3d(0, -2px, 0); }
  38% { opacity: 1; transform: scale(1.0) translate3d(0, 0, 0); }
  80% { opacity: 1; transform: scale(1.02) translate3d(0, 0, 0); }
  100% { opacity: 0; transform: scale(1.12) translate3d(0, -24px, 0); }
}

.ddz-pairs-glint {
  animation: ddz-pairs-glint-sweep 540ms ease-out 340ms 1 both;
}

@keyframes ddz-pairs-glint-sweep {
  0% { transform: translate3d(-340px, 0, 0); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.95; }
  100% { transform: translate3d(820px, 0, 0); opacity: 0; }
}
```

## 2. `ConsecutivePairsEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./ConsecutivePairsEffect.css";

export interface ConsecutivePairsEffectProps {
  active: boolean;
  playKey?: string | number;
  label?: string;
  showText?: boolean;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const PAIR_ITEMS = [
  { x: -250, y: -64, delay: 0, top: true },
  { x: -250, y: 64, delay: 0, top: false },
  { x: 0, y: -64, delay: 75, top: true },
  { x: 0, y: 64, delay: 75, top: false },
  { x: 250, y: -64, delay: 150, top: true },
  { x: 250, y: 64, delay: 150, top: false },
] as const;

export const ConsecutivePairsEffect: React.FC<ConsecutivePairsEffectProps> = ({
  active,
  playKey,
  label = "连对",
  showText = true,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 1100);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;
  const id = (name: string) => `${uid}-${name}`;

  return (
    <div
      key={playKey}
      className={`ddz-pairs-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <linearGradient id={id("gold")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFF4B0" />
            <stop offset="55%" stopColor="#FFC22E" />
            <stop offset="100%" stopColor="#FF7D1A" />
          </linearGradient>
          <linearGradient id={id("coral")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFE184" />
            <stop offset="55%" stopColor="#FF6D26" />
            <stop offset="100%" stopColor="#E62A19" />
          </linearGradient>
          <linearGradient id={id("text")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF0" />
            <stop offset="32%" stopColor="#FFE366" />
            <stop offset="68%" stopColor="#FF921F" />
            <stop offset="100%" stopColor="#E63612" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-pairs-anchor">
        <div className="ddz-pairs-rails">
          <svg viewBox="0 0 960 340">
            <path className="ddz-pairs-rail-top" pathLength={100} d="M 60 112 L 900 112" fill="none" stroke={`url(#${id("gold")})`} strokeWidth="14" strokeLinecap="round" />
            <path className="ddz-pairs-rail-bot" pathLength={100} d="M 60 228 L 900 228" fill="none" stroke={`url(#${id("coral")})`} strokeWidth="14" strokeLinecap="round" />
          </svg>
        </div>

        <div className="ddz-pairs-ring">
          <svg viewBox="0 0 520 520">
            <circle cx="260" cy="260" r="195" fill="none" stroke="#FFD95A" strokeWidth="14" strokeDasharray="76 28" />
            <circle cx="260" cy="260" r="162" fill="none" stroke="#FF6A2B" strokeWidth="8" />
          </svg>
        </div>

        {PAIR_ITEMS.map((item, idx) => (
          <div
            key={idx}
            className="ddz-pair-chevron"
            style={{ "--x": `${item.x}px`, "--y": `${item.y}px`, "--delay": `${item.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 84 84">
              <polygon
                points="18,16 50,16 68,42 50,68 18,68 36,42"
                fill={`url(#${id(item.top ? "gold" : "coral")})`}
                stroke="#FFF8D6"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        ))}

        {showText && label && (
          <div className="ddz-pairs-title">
            <svg viewBox="0 0 740 270">
              <defs>
                <clipPath id={id("clip")}>
                  <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12">{label}</text>
                </clipPath>
              </defs>
              <text x="370" y="207" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#3D1008" stroke="#3D1008" strokeWidth="32" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#D93D0B" stroke="#D93D0B" strokeWidth="24" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#FFF4C2" stroke="#FFF4C2" strokeWidth="7" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill={`url(#${id("text")})`}>{label}</text>
              <g clipPath={`url(#${id("clip")})`}>
                <polygon className="ddz-pairs-glint" points="0,0 110,0 32,270 -78,270" fill={`url(#${id("glint")})`} />
              </g>
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};
```

## 3. 使用示例

```tsx
<ConsecutivePairsEffect active={show} playKey={seq} scale={0.85} onComplete={() => setShow(false)} />
```

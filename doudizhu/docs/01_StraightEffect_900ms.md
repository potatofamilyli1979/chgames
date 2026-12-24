# 01. 顺子特效 `StraightEffect`（900ms）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`，不阻挡游戏点击与选牌
- **精确时长**：`900ms`（播完自动触发 `onComplete`）

## 1. `StraightEffect.css`

```css
.ddz-straight-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
  --ddz-font-title: "Alimama ShuHeiTi", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.ddz-straight-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-straight-ribbon {
  position: absolute;
  left: -490px;
  top: -155px;
  width: 980px;
  height: 310px;
}

.ddz-straight-ribbon svg,
.ddz-straight-card svg,
.ddz-straight-title svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.ddz-straight-path-1 {
  stroke-dasharray: 100;
  animation: ddz-str-draw 680ms cubic-bezier(0.16, 0.84, 0.3, 1) 0ms 1 both;
}

.ddz-straight-path-2 {
  stroke-dasharray: 100;
  animation: ddz-str-draw 660ms cubic-bezier(0.16, 0.84, 0.3, 1) 55ms 1 both;
}

@keyframes ddz-str-draw {
  0% { stroke-dashoffset: 100; opacity: 0; }
  18% { stroke-dashoffset: 25; opacity: 1; }
  58% { stroke-dashoffset: 0; opacity: 0.95; }
  100% { stroke-dashoffset: -100; opacity: 0; }
}

.ddz-straight-card {
  position: absolute;
  left: -34px;
  top: -48px;
  width: 68px;
  height: 96px;
  animation: ddz-str-card-fan 660ms cubic-bezier(0.18, 0.88, 0.32, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-str-card-fan {
  0% { opacity: 0; transform: translate3d(calc(var(--x) - 180px), calc(var(--y) + 34px), 0) rotate(-18deg) scale(0.55); }
  26% { opacity: 0.96; transform: translate3d(var(--x), var(--y), 0) rotate(var(--rot)) scale(1.04); }
  66% { opacity: 0.82; transform: translate3d(calc(var(--x) + 34px), calc(var(--y) - 6px), 0) rotate(var(--rot)) scale(0.98); }
  100% { opacity: 0; transform: translate3d(calc(var(--x) + 190px), calc(var(--y) - 24px), 0) rotate(calc(var(--rot) + 14deg)) scale(0.6); }
}

.ddz-straight-title {
  position: absolute;
  left: -370px;
  top: -135px;
  width: 740px;
  height: 270px;
  animation: ddz-str-title-whip 820ms cubic-bezier(0.16, 0.88, 0.28, 1) 80ms 1 both;
}

@keyframes ddz-str-title-whip {
  0% { opacity: 0; transform: translate3d(-260px, 10px, 0) skewX(-18deg) scale(0.68); }
  22% { opacity: 1; transform: translate3d(18px, 0, 0) skewX(-6deg) scale(1.08); }
  36% { opacity: 1; transform: translate3d(0, 0, 0) skewX(-4deg) scale(1.0); }
  78% { opacity: 1; transform: translate3d(8px, 0, 0) skewX(-4deg) scale(1.02); }
  100% { opacity: 0; transform: translate3d(210px, -12px, 0) skewX(-14deg) scale(0.88); }
}

.ddz-straight-glint {
  animation: ddz-str-glint 480ms ease-out 230ms 1 both;
}

@keyframes ddz-str-glint {
  0% { transform: translate3d(-340px, 0, 0); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.95; }
  100% { transform: translate3d(820px, 0, 0); opacity: 0; }
}
```

## 2. `StraightEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./StraightEffect.css";

export interface StraightEffectProps {
  active: boolean;
  playKey?: string | number;
  label?: string;
  showText?: boolean;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const FAN_CARDS = [
  { x: -240, y: 18, rot: -14, delay: 0 },
  { x: -120, y: -12, rot: -7, delay: 42 },
  { x: 0, y: -22, rot: 0, delay: 84 },
  { x: 120, y: -12, rot: 7, delay: 126 },
  { x: 240, y: 18, rot: 14, delay: 168 },
] as const;

export const StraightEffect: React.FC<StraightEffectProps> = ({
  active,
  playKey,
  label = "顺子",
  showText = true,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 900);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;
  const id = (name: string) => `${uid}-${name}`;

  return (
    <div
      key={playKey}
      className={`ddz-straight-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <linearGradient id={id("jade")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2CE8C6" stopOpacity="0" />
            <stop offset="32%" stopColor="#5CFCE6" />
            <stop offset="74%" stopColor="#FFE680" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("gold")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFBB2E" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFF3B0" />
            <stop offset="100%" stopColor="#2CE8C6" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("card")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF4" />
            <stop offset="100%" stopColor="#D7FFF6" />
          </linearGradient>
          <linearGradient id={id("text")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="36%" stopColor="#A8FFF0" />
            <stop offset="72%" stopColor="#FFD84D" />
            <stop offset="100%" stopColor="#FF9A1F" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-straight-anchor">
        <div className="ddz-straight-ribbon">
          <svg viewBox="0 0 980 310">
            <path className="ddz-straight-path-1" pathLength={100} d="M 40 215 Q 290 60 540 148 T 940 90" fill="none" stroke={`url(#${id("jade")})`} strokeWidth="22" strokeLinecap="round" />
            <path className="ddz-straight-path-2" pathLength={100} d="M 70 250 Q 340 120 570 190 T 920 135" fill="none" stroke={`url(#${id("gold")})`} strokeWidth="12" strokeLinecap="round" />
          </svg>
        </div>

        {FAN_CARDS.map((c, idx) => (
          <div
            key={idx}
            className="ddz-straight-card"
            style={{ "--x": `${c.x}px`, "--y": `${c.y}px`, "--rot": `${c.rot}deg`, "--delay": `${c.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 68 96">
              <rect x="4" y="4" width="60" height="88" rx="10" fill={`url(#${id("card")})`} stroke="#FFF4B8" strokeWidth="3" />
              <path d="M 34 24 L 46 48 L 34 72 L 22 48 Z" fill="#13B8A6" fillOpacity="0.72" />
            </svg>
          </div>
        ))}

        {showText && label && (
          <div className="ddz-straight-title">
            <svg viewBox="0 0 740 270">
              <defs>
                <clipPath id={id("clip")}>
                  <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12">{label}</text>
                </clipPath>
              </defs>
              <text x="370" y="207" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#063638" stroke="#063638" strokeWidth="32" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#0E8E88" stroke="#0E8E88" strokeWidth="24" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#E6FFF9" stroke="#E6FFF9" strokeWidth="7" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill={`url(#${id("text")})`}>{label}</text>
              <g clipPath={`url(#${id("clip")})`}>
                <polygon className="ddz-straight-glint" points="0,0 110,0 32,270 -78,270" fill={`url(#${id("glint")})`} />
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
<StraightEffect active={show} playKey={seq} scale={0.85} onComplete={() => setShow(false)} />
```

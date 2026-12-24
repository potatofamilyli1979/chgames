# 05. 四带特效 `FourWithEffect`（1100ms，四带二 / 四带两对共用）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`
- **默认文案**：`四带`（四带二与四带两对共用同一组件）
- **精确时长**：`1100ms`（播完自动触发 `onComplete`）

## 1. `FourWithEffect.css`

```css
.ddz-four-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
  --ddz-font-title: "Alimama ShuHeiTi", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.ddz-four-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-four-burst svg,
.ddz-four-shard svg,
.ddz-four-title svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.ddz-four-shard {
  position: absolute;
  left: -52px;
  top: -52px;
  width: 104px;
  height: 104px;
  animation: ddz-four-converge 740ms cubic-bezier(0.16, 0.88, 0.3, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-four-converge {
  0% { opacity: 0; transform: translate3d(var(--sx), var(--sy), 0) rotate(var(--rot)) scale(0.45); }
  26% { opacity: 1; transform: translate3d(calc(var(--sx) * 0.18), calc(var(--sy) * 0.18), 0) rotate(var(--rot)) scale(1.18); }
  60% { opacity: 0.92; transform: translate3d(calc(var(--sx) * 0.78), calc(var(--sy) * 0.78), 0) rotate(calc(var(--rot) + 45deg)) scale(0.95); }
  100% { opacity: 0; transform: translate3d(calc(var(--sx) * 1.2), calc(var(--sy) * 1.2), 0) rotate(calc(var(--rot) + 90deg)) scale(0.35); }
}

.ddz-four-burst {
  position: absolute;
  left: -300px;
  top: -300px;
  width: 600px;
  height: 600px;
  animation: ddz-four-cross-pop 820ms cubic-bezier(0.14, 0.86, 0.28, 1) 140ms 1 both;
}

@keyframes ddz-four-cross-pop {
  0% { opacity: 0; transform: scale(0.16) rotate(0deg); }
  22% { opacity: 0.96; transform: scale(1.0) rotate(22deg); }
  100% { opacity: 0; transform: scale(1.48) rotate(56deg); }
}

.ddz-four-title {
  position: absolute;
  left: -370px;
  top: -135px;
  width: 740px;
  height: 270px;
  animation: ddz-four-title-slam 960ms cubic-bezier(0.18, 0.88, 0.28, 1) 140ms 1 both;
}

@keyframes ddz-four-title-slam {
  0% { opacity: 0; transform: scale(2.1) translate3d(0, -24px, 0) rotate(-4deg); }
  18% { opacity: 1; transform: scale(0.86) translate3d(0, 8px, 0) rotate(2deg); }
  28% { opacity: 1; transform: scale(1.07) translate3d(0, -3px, 0) rotate(-1deg); }
  38% { opacity: 1; transform: scale(1.0) translate3d(0, 0, 0) rotate(0deg); }
  80% { opacity: 1; transform: scale(1.03) translate3d(0, -2px, 0) rotate(0deg); }
  100% { opacity: 0; transform: scale(1.14) translate3d(0, -28px, 0) rotate(0deg); }
}

.ddz-four-glint {
  animation: ddz-four-glint-sweep 520ms ease-out 340ms 1 both;
}

@keyframes ddz-four-glint-sweep {
  0% { transform: translate3d(-340px, 0, 0); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.95; }
  100% { transform: translate3d(820px, 0, 0); opacity: 0; }
}
```

## 2. `FourWithEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./FourWithEffect.css";

export interface FourWithEffectProps {
  active: boolean;
  playKey?: string | number;
  label?: string;
  showText?: boolean;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const CORNERS = [
  { sx: -245, sy: -190, rot: -45, delay: 0 },
  { sx: 245, sy: -190, rot: 45, delay: 25 },
  { sx: 245, sy: 190, rot: 135, delay: 50 },
  { sx: -245, sy: 190, rot: -135, delay: 75 },
] as const;

export const FourWithEffect: React.FC<FourWithEffectProps> = ({
  active,
  playKey,
  label = "四带",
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
      className={`ddz-four-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <radialGradient id={id("aura")} cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor="#FFF5B8" stopOpacity="0.88" />
            <stop offset="48%" stopColor="#C85BFF" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#5B14B8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("shard")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF4B5" />
            <stop offset="52%" stopColor="#FFB92E" />
            <stop offset="100%" stopColor="#9A36F0" />
          </linearGradient>
          <linearGradient id={id("text")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF2" />
            <stop offset="30%" stopColor="#FFE370" />
            <stop offset="68%" stopColor="#FFA524" />
            <stop offset="100%" stopColor="#D948FF" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-four-anchor">
        <div className="ddz-four-burst">
          <svg viewBox="0 0 600 600">
            <polygon points="300,28 364,236 572,300 364,364 300,572 236,364 28,300 236,236" fill={`url(#${id("aura")})`} stroke="#FFE580" strokeWidth="8" strokeLinejoin="round" />
            <rect x="132" y="132" width="336" height="336" rx="26" fill="none" stroke="#C76BFF" strokeWidth="12" transform="rotate(45 300 300)" />
          </svg>
        </div>

        {CORNERS.map((c, idx) => (
          <div
            key={idx}
            className="ddz-four-shard"
            style={{ "--sx": `${c.sx}px`, "--sy": `${c.sy}px`, "--rot": `${c.rot}deg`, "--delay": `${c.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 104 104">
              <polygon points="52,8 86,52 52,96 18,52" fill={`url(#${id("shard")})`} stroke="#FFF2B2" strokeWidth="4" />
            </svg>
          </div>
        ))}

        {showText && label && (
          <div className="ddz-four-title">
            <svg viewBox="0 0 740 270">
              <defs>
                <clipPath id={id("clip")}>
                  <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12">{label}</text>
                </clipPath>
              </defs>
              <text x="370" y="207" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill="#26084D" stroke="#26084D" strokeWidth="32" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill="#7A22D9" stroke="#7A22D9" strokeWidth="24" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill="#FFF3C4" stroke="#FFF3C4" strokeWidth="7" strokeLinejoin="round">{label}</text>
              <text x="370" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill={`url(#${id("text")})`}>{label}</text>
              <g clipPath={`url(#${id("clip")})`}>
                <polygon className="ddz-four-glint" points="0,0 110,0 32,270 -78,270" fill={`url(#${id("glint")})`} />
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
<FourWithEffect active={show} playKey={seq} scale={0.85} onComplete={() => setShow(false)} />
```

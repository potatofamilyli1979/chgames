# 04. 三带特效 `TripleWithEffect`（900ms，三带一 / 三带对共用）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`
- **默认文案**：`三带`（三带一与三带对共用同一组件）
- **精确时长**：`900ms`（播完自动触发 `onComplete`）

## 1. `TripleWithEffect.css`

```css
.ddz-triple-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
  --ddz-font-title: "Alimama ShuHeiTi", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.ddz-triple-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-triple-burst svg,
.ddz-triple-shard svg,
.ddz-triple-title svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.ddz-triple-shard {
  position: absolute;
  left: -48px;
  top: -48px;
  width: 96px;
  height: 96px;
  animation: ddz-tri-converge 580ms cubic-bezier(0.18, 0.88, 0.3, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-tri-converge {
  0% { opacity: 0; transform: translate3d(var(--sx), var(--sy), 0) rotate(var(--rot)) scale(0.5); }
  30% { opacity: 1; transform: translate3d(calc(var(--sx) * 0.25), calc(var(--sy) * 0.25), 0) rotate(var(--rot)) scale(1.12); }
  60% { opacity: 0.92; transform: translate3d(calc(var(--sx) * 0.72), calc(var(--sy) * 0.72), 0) rotate(calc(var(--rot) + 28deg)) scale(0.95); }
  100% { opacity: 0; transform: translate3d(calc(var(--sx) * 1.15), calc(var(--sy) * 1.15), 0) rotate(calc(var(--rot) + 52deg)) scale(0.35); }
}

.ddz-triple-burst {
  position: absolute;
  left: -260px;
  top: -260px;
  width: 520px;
  height: 520px;
  animation: ddz-tri-hex-pop 680ms cubic-bezier(0.14, 0.86, 0.28, 1) 110ms 1 both;
}

@keyframes ddz-tri-hex-pop {
  0% { opacity: 0; transform: scale(0.18) rotate(-25deg); }
  22% { opacity: 0.96; transform: scale(0.98) rotate(8deg); }
  100% { opacity: 0; transform: scale(1.42) rotate(36deg); }
}

.ddz-triple-title {
  position: absolute;
  left: -360px;
  top: -135px;
  width: 720px;
  height: 270px;
  animation: ddz-tri-title-pop 790ms cubic-bezier(0.18, 0.88, 0.28, 1) 110ms 1 both;
}

@keyframes ddz-tri-title-pop {
  0% { opacity: 0; transform: scale(1.85) rotate(-5deg); }
  20% { opacity: 1; transform: scale(0.88) rotate(2deg); }
  32% { opacity: 1; transform: scale(1.06) rotate(-1deg); }
  44% { opacity: 1; transform: scale(1.0) rotate(0deg); }
  80% { opacity: 1; transform: scale(1.02) rotate(0deg); }
  100% { opacity: 0; transform: scale(1.12) translate3d(0, -22px, 0); }
}

.ddz-triple-glint {
  animation: ddz-tri-glint-sweep 460ms ease-out 270ms 1 both;
}

@keyframes ddz-tri-glint-sweep {
  0% { transform: translate3d(-340px, 0, 0); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.95; }
  100% { transform: translate3d(820px, 0, 0); opacity: 0; }
}
```

## 2. `TripleWithEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./TripleWithEffect.css";

export interface TripleWithEffectProps {
  active: boolean;
  playKey?: string | number;
  label?: string;
  showText?: boolean;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const SHARDS = [
  { sx: 0, sy: -230, rot: 0, delay: 0, kicker: false },
  { sx: 215, sy: 135, rot: 120, delay: 25, kicker: false },
  { sx: -215, sy: 135, rot: 240, delay: 50, kicker: false },
  { sx: 250, sy: -140, rot: 45, delay: 75, kicker: true },
] as const;

export const TripleWithEffect: React.FC<TripleWithEffectProps> = ({
  active,
  playKey,
  label = "三带",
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
      className={`ddz-triple-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <linearGradient id={id("gold")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF7BA" />
            <stop offset="55%" stopColor="#FFC933" />
            <stop offset="100%" stopColor="#E87D0E" />
          </linearGradient>
          <linearGradient id={id("text")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF0" />
            <stop offset="34%" stopColor="#FFE66D" />
            <stop offset="72%" stopColor="#48E5A3" />
            <stop offset="100%" stopColor="#17B87B" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-triple-anchor">
        <div className="ddz-triple-burst">
          <svg viewBox="0 0 520 520">
            <polygon points="260,36 454,148 454,372 260,484 66,372 66,148" fill="none" stroke={`url(#${id("gold")})`} strokeWidth="16" strokeLinejoin="round" />
            <polygon points="260,82 414,171 414,349 260,438 106,349 106,171" fill="none" stroke="#2CE59B" strokeWidth="7" strokeDasharray="42 20" strokeLinejoin="round" />
          </svg>
        </div>

        {SHARDS.map((s, idx) => (
          <div
            key={idx}
            className="ddz-triple-shard"
            style={{ "--sx": `${s.sx}px`, "--sy": `${s.sy}px`, "--rot": `${s.rot}deg`, "--delay": `${s.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 96 96">
              <polygon points="48,10 82,76 48,60 14,76" fill={s.kicker ? "#3DF2A8" : `url(#${id("gold")})`} stroke="#FFF8D6" strokeWidth="3.5" strokeLinejoin="round" />
            </svg>
          </div>
        ))}

        {showText && label && (
          <div className="ddz-triple-title">
            <svg viewBox="0 0 720 270">
              <defs>
                <clipPath id={id("clip")}>
                  <text x="360" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12">{label}</text>
                </clipPath>
              </defs>
              <text x="360" y="207" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#0B3A26" stroke="#0B3A26" strokeWidth="32" strokeLinejoin="round">{label}</text>
              <text x="360" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#168F5E" stroke="#168F5E" strokeWidth="24" strokeLinejoin="round">{label}</text>
              <text x="360" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill="#FFF5C8" stroke="#FFF5C8" strokeWidth="7" strokeLinejoin="round">{label}</text>
              <text x="360" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="174" fontWeight="700" letterSpacing="12" fill={`url(#${id("text")})`}>{label}</text>
              <g clipPath={`url(#${id("clip")})`}>
                <polygon className="ddz-triple-glint" points="0,0 110,0 32,270 -78,270" fill={`url(#${id("glint")})`} />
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
<TripleWithEffect active={show} playKey={seq} scale={0.85} onComplete={() => setShow(false)} />
```

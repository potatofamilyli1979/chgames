# 03. 飞机特效 `PlaneEffect`（1600ms）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`
- **精确时长**：`1600ms`（播完自动触发 `onComplete`）

## 1. `PlaneEffect.css`

```css
.ddz-plane-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
  --ddz-font-title: "Alimama ShuHeiTi", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.ddz-plane-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-plane-trail {
  position: absolute;
  left: -760px;
  top: -360px;
  width: 1520px;
  height: 720px;
}

.ddz-plane-trail svg,
.ddz-plane-cloud svg,
.ddz-plane-actor svg,
.ddz-plane-title svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.ddz-plane-contrail {
  stroke-dasharray: 100;
  animation: ddz-contrail-sweep 1160ms cubic-bezier(0.18, 0.78, 0.3, 1) 40ms 1 both;
}

@keyframes ddz-contrail-sweep {
  0% { stroke-dashoffset: 100; opacity: 0; }
  16% { stroke-dashoffset: 38; opacity: 0.95; }
  54% { stroke-dashoffset: 0; opacity: 0.85; }
  100% { stroke-dashoffset: -100; opacity: 0; }
}

.ddz-plane-cloud {
  position: absolute;
  left: -80px;
  top: -80px;
  width: 160px;
  height: 160px;
  animation: ddz-cloud-puff 980ms cubic-bezier(0.16, 0.82, 0.3, 1) var(--delay, 0ms) 1 both;
}

@keyframes ddz-cloud-puff {
  0% { opacity: 0; transform: translate3d(var(--x), var(--y), 0) scale(0.28); }
  22% { opacity: 0.9; transform: translate3d(calc(var(--x) - 26px), calc(var(--y) + 12px), 0) scale(var(--s, 1)); }
  100% { opacity: 0; transform: translate3d(calc(var(--x) - 96px), calc(var(--y) + 34px), 0) scale(calc(var(--s, 1) * 1.48)); }
}

.ddz-plane-actor {
  position: absolute;
  left: -250px;
  top: -155px;
  width: 500px;
  height: 310px;
  animation: ddz-jet-flyby 1180ms cubic-bezier(0.24, 0.14, 0.22, 1) 0ms 1 both;
}

@keyframes ddz-jet-flyby {
  0% { opacity: 0; transform: translate3d(-780px, 250px, 0) rotate(-18deg) scale(0.72); }
  12% { opacity: 1; transform: translate3d(-470px, 150px, 0) rotate(-15deg) scale(0.92); }
  48% { opacity: 1; transform: translate3d(20px, -24px, 0) rotate(-13deg) scale(1.22); }
  84% { opacity: 1; transform: translate3d(580px, -215px, 0) rotate(-18deg) scale(0.96); }
  100% { opacity: 0; transform: translate3d(840px, -315px, 0) rotate(-22deg) scale(0.74); }
}

.ddz-plane-flame {
  transform-box: fill-box;
  transform-origin: right center;
  animation: ddz-flame-pulse 120ms linear 0ms 9 both;
}

@keyframes ddz-flame-pulse {
  0% { transform: scaleX(0.78) scaleY(0.9); opacity: 0.85; }
  50% { transform: scaleX(1.26) scaleY(1.12); opacity: 1; }
  100% { transform: scaleX(0.82) scaleY(0.92); opacity: 0.88; }
}

.ddz-plane-title {
  position: absolute;
  left: -380px;
  top: -135px;
  width: 760px;
  height: 270px;
  animation: ddz-plane-title-in 1240ms cubic-bezier(0.16, 0.88, 0.28, 1) 340ms 1 both;
}

@keyframes ddz-plane-title-in {
  0% { opacity: 0; transform: translate3d(-180px, 30px, 0) skewX(-12deg) scale(0.62); }
  18% { opacity: 1; transform: translate3d(12px, -4px, 0) skewX(-4deg) scale(1.08); }
  28% { opacity: 1; transform: translate3d(0, 0, 0) skewX(-3deg) scale(1.0); }
  80% { opacity: 1; transform: translate3d(10px, -4px, 0) skewX(-3deg) scale(1.02); }
  100% { opacity: 0; transform: translate3d(160px, -28px, 0) skewX(-10deg) scale(0.94); }
}

.ddz-plane-glint {
  animation: ddz-plane-glint-sweep 600ms ease-out 640ms 1 both;
}

@keyframes ddz-plane-glint-sweep {
  0% { transform: translate3d(-340px, 0, 0); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.95; }
  100% { transform: translate3d(820px, 0, 0); opacity: 0; }
}
```

## 2. `PlaneEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./PlaneEffect.css";

export interface PlaneEffectProps {
  active: boolean;
  playKey?: string | number;
  label?: string;
  showText?: boolean;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const CLOUDS = [
  { x: -340, y: 120, s: 0.9, delay: 140 },
  { x: -190, y: 65, s: 1.08, delay: 220 },
  { x: -45, y: 10, s: 1.15, delay: 300 },
  { x: 110, y: -48, s: 1.02, delay: 380 },
  { x: 260, y: -102, s: 0.94, delay: 460 },
  { x: 400, y: -158, s: 0.85, delay: 540 },
] as const;

const CLOUD_PUFFS = [
  [80, 86, 36],
  [52, 90, 26],
  [108, 90, 26],
  [68, 66, 26],
  [96, 68, 24],
] as const;

export const PlaneEffect: React.FC<PlaneEffectProps> = ({
  active,
  playKey,
  label = "飞机",
  showText = true,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 1600);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;
  const id = (name: string) => `${uid}-${name}`;

  return (
    <div
      key={playKey}
      className={`ddz-plane-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <linearGradient id={id("trail")} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#69B8FF" stopOpacity="0" />
            <stop offset="45%" stopColor="#CBEAFF" stopOpacity="0.9" />
            <stop offset="88%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("trailSub")} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFE27A" stopOpacity="0" />
            <stop offset="55%" stopColor="#A8DAFF" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id("cloud")} cx="42%" cy="32%" r="64%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="62%" stopColor="#DCEEFF" />
            <stop offset="100%" stopColor="#9AC6F0" />
          </radialGradient>
          <linearGradient id={id("body")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="48%" stopColor="#B9D9FF" />
            <stop offset="100%" stopColor="#4A82D8" />
          </linearGradient>
          <linearGradient id={id("wing")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E3F1FF" />
            <stop offset="60%" stopColor="#5B95EC" />
            <stop offset="100%" stopColor="#2252A8" />
          </linearGradient>
          <linearGradient id={id("glass")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D8FFFF" />
            <stop offset="100%" stopColor="#1EA4E8" />
          </linearGradient>
          <linearGradient id={id("text")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="34%" stopColor="#B8E4FF" />
            <stop offset="70%" stopColor="#4FA4FF" />
            <stop offset="100%" stopColor="#1B56CC" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-plane-anchor">
        <div className="ddz-plane-trail">
          <svg viewBox="0 0 1520 720">
            <path className="ddz-plane-contrail" pathLength={100} d="M 40 580 Q 680 390 1480 65" fill="none" stroke={`url(#${id("trail")})`} strokeWidth="26" strokeLinecap="round" />
            <path className="ddz-plane-contrail" pathLength={100} d="M 90 635 Q 720 440 1500 118" fill="none" stroke={`url(#${id("trailSub")})`} strokeWidth="14" strokeLinecap="round" />
          </svg>
        </div>

        {CLOUDS.map((cl, idx) => (
          <div
            key={idx}
            className="ddz-plane-cloud"
            style={{ "--x": `${cl.x}px`, "--y": `${cl.y}px`, "--s": cl.s, "--delay": `${cl.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 160 160">
              {CLOUD_PUFFS.map(([cx, cy, r], pIdx) => (
                <circle key={pIdx} cx={cx} cy={cy} r={r} fill={`url(#${id("cloud")})`} />
              ))}
            </svg>
          </div>
        ))}

        <div className="ddz-plane-actor">
          <svg viewBox="0 0 420 260">
            <g className="ddz-plane-flame">
              <polygon points="18,132 108,112 108,152" fill="#FF7B1C" />
              <polygon points="46,132 108,120 108,144" fill="#FFF7B2" />
            </g>
            <polygon points="178,108 118,24 166,24 252,108" fill={`url(#${id("wing")})`} stroke="#10316B" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="96,114 70,58 104,58 140,114" fill="#E63822" stroke="#5E0E06" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M 98 114 Q 210 92 344 114 Q 396 124 402 132 Q 396 142 344 150 Q 210 164 98 148 Z" fill={`url(#${id("body")})`} stroke="#10316B" strokeWidth="4.5" />
            <path d="M 110 132 L 368 130 L 352 140 L 110 140 Z" fill="#E63822" />
            <path d="M 250 112 Q 294 94 334 115 Q 296 122 250 118 Z" fill={`url(#${id("glass")})`} stroke="#0F2F66" strokeWidth="3" />
            <polygon points="172,146 112,232 162,232 254,146" fill={`url(#${id("wing")})`} stroke="#10316B" strokeWidth="4" strokeLinejoin="round" />
            <polygon points="164,182 170,196 185,196 173,205 177,219 164,210 151,219 155,205 143,196 158,196" fill="#FFE26A" />
          </svg>
        </div>

        {showText && label && (
          <div className="ddz-plane-title">
            <svg viewBox="0 0 760 270">
              <defs>
                <clipPath id={id("clip")}>
                  <text x="380" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12">{label}</text>
                </clipPath>
              </defs>
              <text x="380" y="207" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill="#0B204A" stroke="#0B204A" strokeWidth="32" strokeLinejoin="round">{label}</text>
              <text x="380" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill="#1D5ED6" stroke="#1D5ED6" strokeWidth="24" strokeLinejoin="round">{label}</text>
              <text x="380" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill="#EBF6FF" stroke="#EBF6FF" strokeWidth="7" strokeLinejoin="round">{label}</text>
              <text x="380" y="194" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="178" fontWeight="700" letterSpacing="12" fill={`url(#${id("text")})`}>{label}</text>
              <g clipPath={`url(#${id("clip")})`}>
                <polygon className="ddz-plane-glint" points="0,0 110,0 32,270 -78,270" fill={`url(#${id("glint")})`} />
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
<PlaneEffect active={show} playKey={seq} scale={0.85} onComplete={() => setShow(false)} />
```

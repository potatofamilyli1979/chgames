# 06. 王炸特效 `RocketEffect`（1800ms）

- **技术栈**：React + 纯 CSS `@keyframes` + 内联 `<svg>`（零第三方依赖、无音频、无背景）
- **透明防遮挡**：`background: transparent; pointer-events: none;`
- **差异化升级设计**：区别于普通铁球炸弹，采用**红金皇冠火箭竖直升空 -> 6 道青白雷电裂空 + 紫金超新星闪爆 + 三重等离子冲击波 + 24 道三色火星 + 镶宝黄金皇冠与「王炸!」立体字**，视觉冲击力明显高一档。
- **精确时长**：`1800ms`（播完自动触发 `onComplete`）

## 1. `RocketEffect.css`

```css
.ddz-rocket-overlay {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  overflow: visible;
  user-select: none;
  --ddz-scale: 1;
  --ddz-font-title: "Alimama ShuHeiTi", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.ddz-rocket-anchor {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  transform: scale(var(--ddz-scale));
  transform-origin: 0 0;
}

.ddz-rocket-shake {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  animation: ddz-rkt-shake 480ms cubic-bezier(0.22, 0.61, 0.36, 1) 460ms 1 both;
}

@keyframes ddz-rkt-shake {
  0% { transform: translate3d(0, 0, 0) rotate(0deg); }
  10% { transform: translate3d(-26px, 18px, 0) rotate(-1.6deg); }
  22% { transform: translate3d(24px, -20px, 0) rotate(1.5deg); }
  36% { transform: translate3d(-18px, -14px, 0) rotate(-1.0deg); }
  52% { transform: translate3d(14px, 12px, 0) rotate(0.7deg); }
  70% { transform: translate3d(-8px, 6px, 0) rotate(-0.3deg); }
  100% { transform: translate3d(0, 0, 0) rotate(0deg); }
}

.ddz-rocket-missile {
  position: absolute;
  left: -120px;
  top: -190px;
  width: 240px;
  height: 380px;
  animation: ddz-rkt-launch 470ms cubic-bezier(0.24, 0.72, 0.36, 1) 0ms 1 both;
}

.ddz-rocket-missile svg,
.ddz-rkt-lightning svg,
.ddz-rkt-ring svg,
.ddz-rkt-fire svg,
.ddz-rkt-smoke svg,
.ddz-rkt-spark svg,
.ddz-rkt-title svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

@keyframes ddz-rkt-launch {
  0% { opacity: 0; transform: translate3d(0, 420px, 0) scale(0.62); }
  6% { opacity: 1; transform: translate3d(0, 320px, 0) scale(0.8); }
  45% { opacity: 1; transform: translate3d(0, 36px, 0) scale(1.08); }
  84% { opacity: 1; transform: translate3d(0, -18px, 0) scale(1.26); }
  96% { opacity: 1; transform: translate3d(0, -24px, 0) scale(1.44); }
  100% { opacity: 0; transform: translate3d(0, -26px, 0) scale(1.62); }
}

.ddz-rkt-thruster {
  transform-box: fill-box;
  transform-origin: center top;
  animation: ddz-rkt-thrust 90ms linear 0ms 6 both;
}

@keyframes ddz-rkt-thrust {
  0% { transform: scaleY(0.84) scaleX(0.92); }
  50% { transform: scaleY(1.32) scaleX(1.14); }
  100% { transform: scaleY(0.88) scaleX(0.95); }
}

.ddz-rkt-flash {
  position: absolute;
  left: -560px;
  top: -560px;
  width: 1120px;
  height: 1120px;
  border-radius: 50%;
  background: radial-gradient(
    circle at center,
    rgba(255, 255, 255, 1) 0%,
    rgba(255, 240, 145, 0.96) 20%,
    rgba(255, 92, 34, 0.72) 44%,
    rgba(206, 20, 118, 0.34) 64%,
    rgba(206, 20, 118, 0) 76%
  );
  animation: ddz-rkt-nova 560ms cubic-bezier(0.14, 0.88, 0.28, 1) 450ms 1 both;
}

@keyframes ddz-rkt-nova {
  0% { opacity: 0; transform: scale(0.14); }
  14% { opacity: 1; transform: scale(1.12); }
  36% { opacity: 0.92; transform: scale(1.26); }
  100% { opacity: 0; transform: scale(1.42); }
}

.ddz-rkt-lightning {
  position: absolute;
  left: -460px;
  top: -460px;
  width: 920px;
  height: 920px;
  animation: ddz-rkt-bolts 640ms cubic-bezier(0.14, 0.86, 0.28, 1) 455ms 1 both;
}

@keyframes ddz-rkt-bolts {
  0% { opacity: 0; transform: scale(0.28) rotate(-14deg); }
  14% { opacity: 1; transform: scale(0.96) rotate(4deg); }
  34% { opacity: 0.72; transform: scale(1.12) rotate(12deg); }
  48% { opacity: 1; transform: scale(1.18) rotate(18deg); }
  100% { opacity: 0; transform: scale(1.36) rotate(28deg); }
}

.ddz-rkt-ring {
  position: absolute;
  left: -470px;
  top: -470px;
  width: 940px;
  height: 940px;
}

.ddz-rkt-ring-1 { animation: ddz-rkt-wave-1 620ms cubic-bezier(0.12, 0.88, 0.22, 1) 460ms 1 both; }
.ddz-rkt-ring-2 { animation: ddz-rkt-wave-2 720ms cubic-bezier(0.14, 0.84, 0.24, 1) 500ms 1 both; }
.ddz-rkt-ring-3 { animation: ddz-rkt-wave-3 680ms cubic-bezier(0.16, 0.82, 0.28, 1) 540ms 1 both; }

@keyframes ddz-rkt-wave-1 {
  0% { opacity: 0; transform: scale(0.12) rotate(0deg); }
  14% { opacity: 1; transform: scale(0.64) rotate(6deg); }
  100% { opacity: 0; transform: scale(1.62) rotate(22deg); }
}

@keyframes ddz-rkt-wave-2 {
  0% { opacity: 0; transform: scale(0.12) rotate(0deg); }
  18% { opacity: 0.96; transform: scale(0.58) rotate(-14deg); }
  100% { opacity: 0; transform: scale(1.46) rotate(-34deg); }
}

@keyframes ddz-rkt-wave-3 {
  0% { opacity: 0; transform: scale(0.1) rotate(0deg); }
  20% { opacity: 0.9; transform: scale(0.52) rotate(10deg); }
  100% { opacity: 0; transform: scale(1.32) rotate(28deg); }
}

.ddz-rkt-fire {
  position: absolute;
  left: -450px;
  top: -450px;
  width: 900px;
  height: 900px;
}

.ddz-rkt-fire-outer { animation: ddz-rkt-crown-1 740ms cubic-bezier(0.14, 0.86, 0.26, 1) 460ms 1 both; }
.ddz-rkt-fire-inner { animation: ddz-rkt-crown-2 620ms cubic-bezier(0.16, 0.88, 0.28, 1) 470ms 1 both; }

@keyframes ddz-rkt-crown-1 {
  0% { opacity: 0; transform: scale(0.14) rotate(-22deg); }
  16% { opacity: 1; transform: scale(1.06) rotate(4deg); }
  40% { opacity: 0.94; transform: scale(1.24) rotate(16deg); }
  100% { opacity: 0; transform: scale(1.48) rotate(28deg); }
}

@keyframes ddz-rkt-crown-2 {
  0% { opacity: 0; transform: scale(0.1) rotate(18deg); }
  18% { opacity: 1; transform: scale(0.96) rotate(-6deg); }
  46% { opacity: 0.86; transform: scale(1.14) rotate(-18deg); }
  100% { opacity: 0; transform: scale(1.32) rotate(-30deg); }
}

.ddz-rkt-smoke {
  position: absolute;
  left: -115px;
  top: -115px;
  width: 230px;
  height: 230px;
  animation: ddz-rkt-smoke-out 1120ms cubic-bezier(0.16, 0.78, 0.28, 1) calc(520ms + var(--delay, 0ms)) 1 both;
}

@keyframes ddz-rkt-smoke-out {
  0% { opacity: 0; transform: translate3d(calc(var(--tx) * 0.25), calc(var(--ty) * 0.25), 0) scale(0.32) rotate(var(--rs)); }
  18% { opacity: 0.92; transform: translate3d(calc(var(--tx) * 0.74), calc(var(--ty) * 0.74), 0) scale(var(--s)) rotate(var(--rm)); }
  100% { opacity: 0; transform: translate3d(calc(var(--tx) * 1.24), calc(var(--ty) * 1.24 - 44px), 0) scale(calc(var(--s) * 1.48)) rotate(var(--re)); }
}

.ddz-rkt-spark {
  position: absolute;
  left: -38px;
  top: -13px;
  width: 76px;
  height: 26px;
  animation: ddz-rkt-spark-out 960ms cubic-bezier(0.14, 0.86, 0.28, 1) calc(465ms + var(--delay, 0ms)) 1 both;
}

@keyframes ddz-rkt-spark-out {
  0% { opacity: 0; transform: translate3d(0, 0, 0) rotate(var(--angle)) scaleX(0.4) scaleY(0.5); }
  16% { opacity: 1; transform: translate3d(calc(var(--tx) * 0.5), calc(var(--ty) * 0.5), 0) rotate(var(--angle)) scaleX(1.4) scaleY(1.05); }
  100% { opacity: 0; transform: translate3d(calc(var(--tx) * 1.15), calc(var(--ty) * 1.15 + 32px), 0) rotate(var(--angle)) scaleX(0.28) scaleY(0.28); }
}

.ddz-rkt-title {
  position: absolute;
  left: -460px;
  top: -220px;
  width: 920px;
  height: 410px;
  transform-origin: 50% 56%;
  animation: ddz-rkt-title-slam 1260ms cubic-bezier(0.18, 0.88, 0.28, 1) 520ms 1 both;
}

@keyframes ddz-rkt-title-slam {
  0% { opacity: 0; transform: scale(2.65) rotate(-8deg) translate3d(0, -30px, 0); }
  14% { opacity: 1; transform: scale(0.84) rotate(2.6deg) translate3d(0, 10px, 0); }
  24% { opacity: 1; transform: scale(1.08) rotate(-1.2deg) translate3d(0, -4px, 0); }
  34% { opacity: 1; transform: scale(1.0) rotate(0deg) translate3d(0, 0, 0); }
  78% { opacity: 1; transform: scale(1.04) rotate(0.4deg) translate3d(0, -4px, 0); }
  100% { opacity: 0; transform: scale(1.16) rotate(0deg) translate3d(0, -40px, 0); }
}

.ddz-rkt-glint {
  animation: ddz-rkt-glint-sweep 560ms ease-out 780ms 2 both;
}

@keyframes ddz-rkt-glint-sweep {
  0% { transform: translate3d(-340px, 0, 0); opacity: 0; }
  20% { opacity: 0.95; }
  80% { opacity: 0.95; }
  100% { transform: translate3d(880px, 0, 0); opacity: 0; }
}
```

## 2. `RocketEffect.tsx`

```tsx
import React, { useEffect, useId } from "react";
import "./RocketEffect.css";

export interface RocketEffectProps {
  active: boolean;
  playKey?: string | number;
  label?: string;
  showText?: boolean;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const BOLT_ANGLES = [18, 78, 138, 198, 258, 318] as const;

const SMOKES = [
  { tx: -410, ty: -165, s: 1.18, d: 0, rs: -20, rm: 8, re: 28 },
  { tx: -265, ty: -295, s: 0.92, d: 24, rs: 12, rm: 26, re: 44 },
  { tx: 0, ty: -330, s: 1.08, d: 10, rs: -10, rm: 12, re: 26 },
  { tx: 270, ty: -290, s: 0.96, d: 30, rs: 16, rm: -8, re: -26 },
  { tx: 420, ty: -155, s: 1.2, d: 14, rs: -16, rm: -32, re: -48 },
  { tx: 405, ty: 105, s: 1.02, d: 28, rs: 8, rm: 22, re: 36 },
  { tx: 265, ty: 265, s: 1.08, d: 42, rs: -12, rm: -24, re: -38 },
  { tx: 0, ty: 295, s: 0.9, d: 18, rs: 14, rm: 4, re: -14 },
  { tx: -275, ty: 260, s: 1.1, d: 36, rs: -16, rm: 8, re: 24 },
  { tx: -415, ty: 95, s: 0.98, d: 20, rs: 10, rm: -14, re: -30 },
] as const;

const SMOKE_SHADOW_CIRCLES = [[108, 126, 54], [66, 128, 38], [152, 124, 40], [88, 90, 38], [134, 96, 34]] as const;
const SMOKE_LIT_CIRCLES = [[106, 114, 44], [68, 118, 29], [146, 114, 32], [90, 84, 30], [130, 88, 26]] as const;

const SPARKS = Array.from({ length: 24 }, (_, i) => {
  const deg = i * 15 + (i % 2 === 0 ? -3 : 4);
  const rad = (deg * Math.PI) / 180;
  const dist = i % 3 === 0 ? 600 : i % 3 === 1 ? 490 : 390;
  return {
    tx: Math.round(Math.cos(rad) * dist),
    ty: Math.round(Math.sin(rad) * dist * 0.8),
    angle: deg,
    delay: (i % 4) * 18,
    colorKey: i % 3 === 0 ? "sparkCyan" : i % 3 === 1 ? "sparkGold" : "sparkMagenta",
  };
});

export const RocketEffect: React.FC<RocketEffectProps> = ({
  active,
  playKey,
  label = "王炸!",
  showText = true,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 1800);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;
  const id = (name: string) => `${uid}-${name}`;

  return (
    <div
      key={playKey}
      className={`ddz-rocket-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <linearGradient id={id("gold")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF9C7" />
            <stop offset="48%" stopColor="#FFD038" />
            <stop offset="100%" stopColor="#CC6B08" />
          </linearGradient>
          <linearGradient id={id("body")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9B0B2A" />
            <stop offset="38%" stopColor="#F2294B" />
            <stop offset="65%" stopColor="#FF5A42" />
            <stop offset="100%" stopColor="#750620" />
          </linearGradient>
          <radialGradient id={id("fireOuter")} cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="34%" stopColor="#FFDF5A" />
            <stop offset="70%" stopColor="#FF471A" />
            <stop offset="100%" stopColor="#B80E56" />
          </radialGradient>
          <radialGradient id={id("fireInner")} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="46%" stopColor="#FFF6A8" />
            <stop offset="82%" stopColor="#FF9C1F" />
            <stop offset="100%" stopColor="#FF3D4E" />
          </radialGradient>
          <radialGradient id={id("smokeShadow")} cx="50%" cy="62%" r="58%">
            <stop offset="0%" stopColor="#5E3648" />
            <stop offset="65%" stopColor="#3B1D2E" />
            <stop offset="100%" stopColor="#220E1A" />
          </radialGradient>
          <radialGradient id={id("smokeLit")} cx="44%" cy="34%" r="60%">
            <stop offset="0%" stopColor="#FFEAD9" />
            <stop offset="56%" stopColor="#E8A99A" />
            <stop offset="100%" stopColor="#9E566A" />
          </radialGradient>
          <linearGradient id={id("sparkGold")} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FF6A14" stopOpacity="0" />
            <stop offset="55%" stopColor="#FFCE3D" />
            <stop offset="100%" stopColor="#FFFDF0" />
          </linearGradient>
          <linearGradient id={id("sparkCyan")} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#1AB8FF" stopOpacity="0" />
            <stop offset="55%" stopColor="#6BF7FF" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
          <linearGradient id={id("sparkMagenta")} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#B8126E" stopOpacity="0" />
            <stop offset="55%" stopColor="#FF54A8" />
            <stop offset="100%" stopColor="#FFF5D6" />
          </linearGradient>
          <linearGradient id={id("titleGold")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="26%" stopColor="#FFEE73" />
            <stop offset="62%" stopColor="#FF9C14" />
            <stop offset="100%" stopColor="#E81E4C" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-rocket-anchor">
        <div className="ddz-rocket-shake">
          <div className="ddz-rocket-missile">
            <svg viewBox="0 0 240 380">
              <g className="ddz-rkt-thruster">
                <polygon points="120,372 78,266 162,266" fill="#FF5E1A" />
                <polygon points="120,340 94,266 146,266" fill="#FFF3A1" />
                <polygon points="120,308 106,266 134,266" fill="#FFFFFF" />
              </g>
              <polygon points="82,202 32,276 82,264" fill={`url(#${id("gold")})`} stroke="#4F0A06" strokeWidth="4" strokeLinejoin="round" />
              <polygon points="158,202 208,276 158,264" fill={`url(#${id("gold")})`} stroke="#4F0A06" strokeWidth="4" strokeLinejoin="round" />
              <path d="M 120 18 Q 168 82 162 244 L 146 268 L 94 268 L 78 244 Q 72 82 120 18 Z" fill={`url(#${id("body")})`} stroke="#3D050B" strokeWidth="5" />
              <path d="M 120 18 Q 146 56 152 94 L 88 94 Q 94 56 120 18 Z" fill={`url(#${id("gold")})`} stroke="#4F0A06" strokeWidth="3.5" />
              <circle cx="120" cy="162" r="34" fill="#280518" stroke="#FFE47A" strokeWidth="4.5" />
              <polygon points="98,174 102,150 112,162 120,144 128,162 138,150 142,174" fill="#FFE47A" />
            </svg>
          </div>

          <div className="ddz-rkt-flash" />

          <div className="ddz-rkt-lightning">
            <svg viewBox="0 0 920 920">
              <g transform="translate(460 460)">
                {BOLT_ANGLES.map((rot) => (
                  <React.Fragment key={rot}>
                    <polyline points="0,-50 -24,-155 22,-235 -28,-335 16,-430" fill="none" stroke="#4CF2FF" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.65" transform={`rotate(${rot})`} />
                    <polyline points="0,-50 -24,-155 22,-235 -28,-335 16,-430" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${rot})`} />
                  </React.Fragment>
                ))}
              </g>
            </svg>
          </div>

          <div className="ddz-rkt-ring ddz-rkt-ring-1">
            <svg viewBox="0 0 600 600"><circle cx="300" cy="300" r="264" fill="none" stroke={`url(#${id("gold")})`} strokeWidth="28" strokeLinecap="round" /></svg>
          </div>
          <div className="ddz-rkt-ring ddz-rkt-ring-2">
            <svg viewBox="0 0 600 600"><circle cx="300" cy="300" r="248" fill="none" stroke="#FF2A85" strokeWidth="20" strokeDasharray="98 32 46 32" strokeLinecap="round" /></svg>
          </div>
          <div className="ddz-rkt-ring ddz-rkt-ring-3">
            <svg viewBox="0 0 600 600"><circle cx="300" cy="300" r="222" fill="none" stroke="#5BF5FF" strokeWidth="12" strokeDasharray="58 22" strokeLinecap="round" /></svg>
          </div>

          <div className="ddz-rkt-fire ddz-rkt-fire-outer">
            <svg viewBox="0 0 500 500">
              <polygon fill={`url(#${id("fireOuter")})`} stroke="#FFF3B0" strokeWidth="4.5" strokeLinejoin="round" points="250,8 282,110 356,28 338,136 446,96 382,190 492,226 392,276 474,360 356,342 384,458 288,386 250,492 212,386 116,458 144,342 26,360 108,276 8,226 118,190 54,96 162,136 144,28 218,110" />
            </svg>
          </div>
          <div className="ddz-rkt-fire ddz-rkt-fire-inner">
            <svg viewBox="0 0 500 500">
              <polygon fill={`url(#${id("fireInner")})`} points="250,54 282,148 364,90 336,184 434,178 360,248 440,316 340,310 368,406 286,348 250,442 214,348 132,406 160,310 60,316 140,248 66,178 164,184 136,90 218,148" />
            </svg>
          </div>

          {SMOKES.map((p, idx) => (
            <div
              key={idx}
              className="ddz-rkt-smoke"
              style={{ "--tx": `${p.tx}px`, "--ty": `${p.ty}px`, "--s": p.s, "--delay": `${p.d}ms`, "--rs": `${p.rs}deg`, "--rm": `${p.rm}deg`, "--re": `${p.re}deg` } as React.CSSProperties}
            >
              <svg viewBox="0 0 220 220">
                {SMOKE_SHADOW_CIRCLES.map(([cx, cy, r], cIdx) => (
                  <circle key={`s-${cIdx}`} cx={cx} cy={cy} r={r} fill={`url(#${id("smokeShadow")})`} />
                ))}
                {SMOKE_LIT_CIRCLES.map(([cx, cy, r], cIdx) => (
                  <circle key={`l-${cIdx}`} cx={cx} cy={cy} r={r} fill={`url(#${id("smokeLit")})`} />
                ))}
              </svg>
            </div>
          ))}

          {SPARKS.map((s, idx) => (
            <div
              key={idx}
              className="ddz-rkt-spark"
              style={{ "--tx": `${s.tx}px`, "--ty": `${s.ty}px`, "--angle": `${s.angle}deg`, "--delay": `${s.delay}ms` } as React.CSSProperties}
            >
              <svg viewBox="0 0 76 26">
                <path d="M 2 13 L 50 3 L 74 13 L 50 23 Z" fill={`url(#${id(s.colorKey)})`} />
              </svg>
            </div>
          ))}

          {showText && label && (
            <div className="ddz-rkt-title">
              <svg viewBox="0 0 920 410">
                <defs>
                  <clipPath id={id("clip")}>
                    <text x="460" y="332" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="212" fontWeight="700" letterSpacing="12">{label}</text>
                  </clipPath>
                </defs>
                <g>
                  <polygon points="348,116 362,36 416,80 460,18 504,80 558,36 572,116" fill={`url(#${id("gold")})`} stroke="#5E071B" strokeWidth="8" strokeLinejoin="round" />
                  <rect x="344" y="104" width="232" height="24" rx="10" fill={`url(#${id("gold")})`} stroke="#5E071B" strokeWidth="6" />
                  <circle cx="460" cy="18" r="10" fill="#5CF5FF" stroke="#FFF8C8" strokeWidth="3" />
                  <circle cx="362" cy="36" r="8" fill="#FF3B7F" stroke="#FFF8C8" strokeWidth="2.5" />
                  <circle cx="558" cy="36" r="8" fill="#FF3B7F" stroke="#FFF8C8" strokeWidth="2.5" />
                  <circle cx="460" cy="116" r="7" fill="#E61B48" />
                </g>
                <text x="460" y="348" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="212" fontWeight="700" letterSpacing="12" fill="#2E0318" stroke="#2E0318" strokeWidth="40" strokeLinejoin="round">{label}</text>
                <text x="460" y="332" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="212" fontWeight="700" letterSpacing="12" fill="#C80F3E" stroke="#C80F3E" strokeWidth="30" strokeLinejoin="round">{label}</text>
                <text x="460" y="332" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="212" fontWeight="700" letterSpacing="12" fill="#FFF7C4" stroke="#FFF7C4" strokeWidth="10" strokeLinejoin="round">{label}</text>
                <text x="460" y="332" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="212" fontWeight="700" letterSpacing="12" fill={`url(#${id("titleGold")})`}>{label}</text>
                <g clipPath={`url(#${id("clip")})`}>
                  <polygon className="ddz-rkt-glint" points="0,120 130,120 40,410 -90,410" fill={`url(#${id("glint")})`} />
                </g>
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
```

## 3. 使用示例

```tsx
<RocketEffect active={show} playKey={seq} scale={0.85} onComplete={() => setShow(false)} />
```

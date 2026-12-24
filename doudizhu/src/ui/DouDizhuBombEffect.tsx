import React, { useEffect, useId } from "react";
import "./DouDizhuBombEffect.css";

export interface DouDizhuBombEffectProps {
  /** 是否播放特效；切换为 true 触发播放，false 卸载 */
  active: boolean;
  /** 连续触发炸弹时传入递增 key 强制重播 */
  playKey?: string | number;
  /** 爆炸标题文案，默认 "炸弹!"，可改为 "王炸!" */
  label?: string;
  /** 是否显示文字（false 时仅播放纯炸弹与爆炸特效） */
  showText?: boolean;
  /** 整体缩放比例（移动端可设 0.65~0.85，桌面端默认 1） */
  scale?: number;
  /** 图层层级，默认 999 */
  zIndex?: number;
  /** 额外容器类名 */
  className?: string;
  /** 3000ms 播放结束后回调 */
  onComplete?: () => void;
}

const SMOKE_VARIANTS = [
  {
    shadow: [[108, 126, 56], [64, 130, 38], [156, 124, 42], [86, 90, 40], [134, 96, 34]],
    lit: [[106, 114, 46], [66, 120, 30], [150, 114, 33], [88, 84, 32], [130, 88, 26]],
  },
  {
    shadow: [[116, 122, 50], [74, 112, 44], [154, 132, 36], [108, 84, 36], [146, 98, 30]],
    lit: [[114, 112, 41], [76, 102, 35], [148, 122, 28], [108, 78, 29], [142, 92, 23]],
  },
  {
    shadow: [[102, 120, 52], [62, 118, 34], [146, 112, 46], [92, 86, 34], [126, 138, 38]],
    lit: [[100, 110, 42], [65, 110, 26], [142, 102, 37], [94, 80, 27], [124, 126, 30]],
  },
] as const;

const SMOKE_PUFFS = [
  { tx: -365, ty: -140, s: 1.16, delay: 0, rs: -22, rm: 6, re: 24, v: 0 },
  { tx: -235, ty: -270, s: 0.86, delay: 30, rs: 14, rm: 28, re: 44, v: 1 },
  { tx: -30, ty: -295, s: 1.08, delay: 12, rs: -10, rm: 12, re: 26, v: 2 },
  { tx: 215, ty: -245, s: 0.88, delay: 38, rs: 16, rm: -6, re: -24, v: 0 },
  { tx: 375, ty: -125, s: 1.18, delay: 18, rs: -18, rm: -32, re: -48, v: 1 },
  { tx: 355, ty: 95, s: 0.94, delay: 28, rs: 8, rm: 24, re: 38, v: 2 },
  { tx: 240, ty: 235, s: 1.06, delay: 48, rs: -14, rm: -26, re: -40, v: 1 },
  { tx: -20, ty: 260, s: 0.82, delay: 22, rs: 18, rm: 4, re: -14, v: 0 },
  { tx: -275, ty: 215, s: 1.1, delay: 42, rs: -16, rm: 8, re: 24, v: 2 },
  { tx: -385, ty: 75, s: 0.92, delay: 15, rs: 10, rm: -14, re: -30, v: 1 },
] as const;

const SPARKS = Array.from({ length: 20 }, (_, i) => {
  const deg = i * 18 + (i % 2 === 0 ? -4 : 5);
  const rad = (deg * Math.PI) / 180;
  const dist = i % 3 === 0 ? 520 : i % 3 === 1 ? 430 : 350;
  return {
    tx: Math.round(Math.cos(rad) * dist),
    ty: Math.round(Math.sin(rad) * dist * 0.82),
    angle: deg,
    delay: (i % 4) * 22,
    gold: i % 2 === 0,
  };
});

const EMBERS = [
  { ex: -320, ey: 90, drift: 22, s: 1.0, delay: 0 },
  { ex: -250, ey: 135, drift: -18, s: 0.78, delay: 110 },
  { ex: -180, ey: 70, drift: 16, s: 1.12, delay: 190 },
  { ex: -115, ey: 140, drift: -20, s: 0.86, delay: 60 },
  { ex: -45, ey: 120, drift: 18, s: 0.92, delay: 260 },
  { ex: 35, ey: 145, drift: -16, s: 1.08, delay: 140 },
  { ex: 110, ey: 110, drift: 20, s: 0.84, delay: 40 },
  { ex: 185, ey: 135, drift: -18, s: 1.04, delay: 220 },
  { ex: 255, ey: 80, drift: 16, s: 0.9, delay: 90 },
  { ex: 325, ey: 125, drift: -22, s: 1.06, delay: 170 },
  { ex: -350, ey: 20, drift: -14, s: 0.84, delay: 310 },
  { ex: 355, ey: 25, drift: 18, s: 0.82, delay: 280 },
  { ex: -90, ey: 35, drift: 14, s: 0.74, delay: 340 },
  { ex: 95, ey: 30, drift: -14, s: 0.76, delay: 320 },
] as const;

const RAYS = Array.from({ length: 16 }, (_, i) => ({
  deg: i * 22.5,
  halfW: i % 2 === 0 ? 18 : 10,
  len: i % 2 === 0 ? 410 : 340,
}));

export const DouDizhuBombEffect: React.FC<DouDizhuBombEffectProps> = ({
  active,
  playKey,
  label = "炸弹!",
  showText = true,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 3000);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;

  const id = (name: string) => `${uid}-${name}`;

  return (
    <div
      key={playKey}
      className={`ddz-bomb-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      {/* 共享 SVG 渐变定义（使用独立前缀防止多特效冲突） */}
      <svg width="0" height="0" style={{ position: "absolute", overflow: "hidden" }}>
        <defs>
          <radialGradient id={id("metal")} cx="34%" cy="28%" r="68%">
            <stop offset="0%" stopColor="#76849E" />
            <stop offset="28%" stopColor="#363F52" />
            <stop offset="68%" stopColor="#191E2A" />
            <stop offset="100%" stopColor="#0B0D14" />
          </radialGradient>
          <radialGradient id={id("heat")} cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor="#FFF5B8" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#FF7B1C" stopOpacity="0.88" />
            <stop offset="72%" stopColor="#DF1D0C" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#DF1D0C" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("brass")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FCE39C" />
            <stop offset="45%" stopColor="#C88B36" />
            <stop offset="100%" stopColor="#5C3612" />
          </linearGradient>
          <radialGradient id={id("seal")} cx="36%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FF5238" />
            <stop offset="55%" stopColor="#CC170A" />
            <stop offset="100%" stopColor="#780904" />
          </radialGradient>
          <linearGradient id={id("ray")} x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#FFF1A8" stopOpacity="0.58" />
            <stop offset="55%" stopColor="#FFB938" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FF731C" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id("fireOuter")} cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor="#FFF3A1" />
            <stop offset="36%" stopColor="#FF9B1A" />
            <stop offset="74%" stopColor="#E63214" />
            <stop offset="100%" stopColor="#9A0F06" />
          </radialGradient>
          <radialGradient id={id("fireInner")} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="42%" stopColor="#FFF199" />
            <stop offset="78%" stopColor="#FFAE1F" />
            <stop offset="100%" stopColor="#FF6614" />
          </radialGradient>
          <linearGradient id={id("ringGold")} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF9D6" />
            <stop offset="48%" stopColor="#FFC738" />
            <stop offset="100%" stopColor="#FF581A" />
          </linearGradient>
          <radialGradient id={id("smokeShadow")} cx="50%" cy="62%" r="58%">
            <stop offset="0%" stopColor="#5E433A" />
            <stop offset="65%" stopColor="#3E2A24" />
            <stop offset="100%" stopColor="#281A17" />
          </radialGradient>
          <radialGradient id={id("smokeLit")} cx="44%" cy="34%" r="60%">
            <stop offset="0%" stopColor="#FFEAD4" />
            <stop offset="56%" stopColor="#E5B796" />
            <stop offset="100%" stopColor="#9C6A54" />
          </radialGradient>
          <linearGradient id={id("sparkGold")} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FF6A14" stopOpacity="0" />
            <stop offset="55%" stopColor="#FFCE3D" />
            <stop offset="100%" stopColor="#FFFDF0" />
          </linearGradient>
          <linearGradient id={id("sparkHot")} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#D91E0B" stopOpacity="0" />
            <stop offset="55%" stopColor="#FF8E1F" />
            <stop offset="100%" stopColor="#FFF5B5" />
          </linearGradient>
          <linearGradient id={id("titleGold")} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF0" />
            <stop offset="28%" stopColor="#FFE469" />
            <stop offset="64%" stopColor="#FFA014" />
            <stop offset="100%" stopColor="#E53512" />
          </linearGradient>
          <linearGradient id={id("glint")} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="46%" stopColor="#FFFDF2" stopOpacity="0.92" />
            <stop offset="54%" stopColor="#FFFDF2" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="ddz-bomb-anchor">
        <div className="ddz-bomb-shake">
          {/* 局部爆破射线 */}
          <div className="ddz-burst-rays">
            <svg viewBox="0 0 840 840">
              <g transform="translate(420 420)">
                {RAYS.map((r, idx) => (
                  <polygon
                    key={idx}
                    points={`0,0 -${r.halfW},-${r.len} ${r.halfW},-${r.len}`}
                    fill={`url(#${id("ray")})`}
                    transform={`rotate(${r.deg})`}
                  />
                ))}
              </g>
            </svg>
          </div>

          {/* 落地阴影 */}
          <div className="ddz-bomb-shadow" />

          {/* 铁球炸弹主体与燃烧引信 */}
          <div className="ddz-bomb-actor">
            <svg viewBox="0 0 260 260">
              <g transform="translate(174 96) rotate(36)">
                <rect x="-22" y="-16" width="44" height="28" rx="7" fill={`url(#${id("brass")})`} stroke="#3B2108" strokeWidth="3.5" />
                <line x1="-18" y1="-4" x2="18" y2="-4" stroke="#FFF1B8" strokeOpacity="0.55" strokeWidth="2.5" />
                <circle cx="-11" cy="4" r="3" fill="#47280B" />
                <circle cx="0" cy="4" r="3" fill="#47280B" />
                <circle cx="11" cy="4" r="3" fill="#47280B" />
              </g>
              <circle cx="124" cy="152" r="80" fill={`url(#${id("metal")})`} stroke="#07090F" strokeWidth="4" />
              <path d="M 76 116 A 60 60 0 0 1 124 88" fill="none" stroke="#D6E4FF" strokeOpacity="0.58" strokeWidth="11" strokeLinecap="round" />
              <circle cx="67" cy="136" r="5.5" fill="#D6E4FF" fillOpacity="0.55" />
              <path d="M 110 222 A 70 70 0 0 0 192 164" fill="none" stroke="#FFB23F" strokeOpacity="0.46" strokeWidth="6" strokeLinecap="round" />
              <circle cx="122" cy="158" r="36" fill={`url(#${id("seal")})`} stroke="#FFD966" strokeWidth="4.5" />
              <circle cx="122" cy="158" r="29" fill="none" stroke="#FFF2B8" strokeOpacity="0.65" strokeWidth="1.5" />
              <text
                x="122"
                y="174"
                textAnchor="middle"
                fontFamily="var(--ddz-font-title)"
                fontSize="44"
                fontWeight="700"
                fill="#FFE98A"
                stroke="#630803"
                strokeWidth="2"
              >
                炸
              </text>
              <circle className="ddz-bomb-heat" cx="124" cy="152" r="82" fill={`url(#${id("heat")})`} />
              <path className="ddz-fuse-burn" pathLength={100} d="M 224 34 Q 214 62 176 94" fill="none" stroke="#6A4420" strokeWidth="10" strokeLinecap="round" />
              <path className="ddz-fuse-burn" pathLength={100} d="M 224 34 Q 214 62 176 94" fill="none" stroke="#F2C97D" strokeWidth="5.5" strokeLinecap="round" />
              <g className="ddz-fuse-spark-pos">
                <g className="ddz-fuse-spark-spin">
                  <circle cx="224" cy="34" r="28" fill="#FF921F" fillOpacity="0.34" />
                  <polygon points="224,4 230,24 252,18 236,34 254,48 231,44 224,64 217,44 194,48 212,34 196,18 218,24" fill="#FF8C1A" />
                  <polygon points="224,13 228,28 244,24 232,34 244,44 228,40 224,55 220,40 204,44 216,34 204,24 220,28" fill="#FFF7A8" />
                  <circle cx="224" cy="34" r="8" fill="#FFFFFF" />
                  <circle cx="204" cy="14" r="3" fill="#FFE675" />
                  <circle cx="248" cy="20" r="2.8" fill="#FF9B24" />
                  <circle cx="246" cy="52" r="3.2" fill="#FFF7A8" />
                </g>
              </g>
            </svg>
          </div>

          {/* 局部核心闪白 */}
          <div className="ddz-flash-burst" />

          {/* 三层冲击波 */}
          <div className="ddz-shockwave ddz-shockwave-1">
            <svg viewBox="0 0 600 600">
              <circle cx="300" cy="300" r="250" fill="none" stroke={`url(#${id("ringGold")})`} strokeWidth="26" />
              <circle cx="300" cy="300" r="234" fill="none" stroke="#FFFDF2" strokeOpacity="0.85" strokeWidth="6" />
            </svg>
          </div>
          <div className="ddz-shockwave ddz-shockwave-2">
            <svg viewBox="0 0 600 600">
              <circle cx="300" cy="300" r="242" fill="none" stroke="#FF561B" strokeWidth="18" strokeDasharray="95 36 42 36" strokeLinecap="round" />
            </svg>
          </div>
          <div className="ddz-shockwave ddz-shockwave-3">
            <svg viewBox="0 0 600 600">
              <circle cx="300" cy="300" r="218" fill="none" stroke="#FFE17D" strokeOpacity="0.9" strokeWidth="12" />
            </svg>
          </div>

          {/* 双层火焰爆裂冠 */}
          <div className="ddz-fireball ddz-fireball-outer">
            <svg viewBox="0 0 500 500">
              <polygon
                fill={`url(#${id("fireOuter")})`}
                stroke="#FFF0A8"
                strokeOpacity="0.45"
                strokeWidth="4"
                strokeLinejoin="round"
                points="250,18 286,112 368,48 346,148 456,124 386,204 484,250 386,296 456,376 346,352 368,452 286,388 250,482 214,388 132,452 154,352 44,376 114,296 16,250 114,204 44,124 154,148 132,48 214,112"
              />
            </svg>
          </div>
          <div className="ddz-fireball ddz-fireball-inner">
            <svg viewBox="0 0 500 500">
              <polygon
                fill={`url(#${id("fireInner")})`}
                points="250,62 280,150 356,98 332,188 424,186 356,248 430,308 338,308 362,396 284,344 250,434 216,344 138,396 162,308 70,308 144,248 76,186 168,188 144,98 220,150"
              />
            </svg>
          </div>

          {/* 非对称卡通烟雾环 */}
          <div className="ddz-smoke-layer">
            {SMOKE_PUFFS.map((p, idx) => {
              const variant = SMOKE_VARIANTS[p.v];
              return (
                <div
                  key={idx}
                  className="ddz-smoke-puff"
                  style={
                    {
                      "--tx": `${p.tx}px`,
                      "--ty": `${p.ty}px`,
                      "--s": p.s,
                      "--delay": `${p.delay}ms`,
                      "--rot-start": `${p.rs}deg`,
                      "--rot-mid": `${p.rm}deg`,
                      "--rot-end": `${p.re}deg`,
                    } as React.CSSProperties
                  }
                >
                  <svg viewBox="0 0 220 220">
                    <g fill={`url(#${id("smokeShadow")})`}>
                      {variant.shadow.map(([cx, cy, r], cIdx) => (
                        <circle key={cIdx} cx={cx} cy={cy} r={r} />
                      ))}
                    </g>
                    <g fill={`url(#${id("smokeLit")})`}>
                      {variant.lit.map(([cx, cy, r], cIdx) => (
                        <circle key={cIdx} cx={cx} cy={cy} r={r} />
                      ))}
                    </g>
                  </svg>
                </div>
              );
            })}
          </div>

          {/* 放射状飞溅火花 */}
          <div className="ddz-sparks-layer">
            {SPARKS.map((s, idx) => (
              <div
                key={idx}
                className="ddz-spark"
                style={
                  {
                    "--tx": `${s.tx}px`,
                    "--ty": `${s.ty}px`,
                    "--angle": `${s.angle}deg`,
                    "--delay": `${s.delay}ms`,
                  } as React.CSSProperties
                }
              >
                <svg viewBox="0 0 52 20">
                  <path d="M 2 10 L 34 3 L 50 10 L 34 17 Z" fill={`url(#${id(s.gold ? "sparkGold" : "sparkHot")})`} />
                </svg>
              </div>
            ))}
          </div>

          {/* 上升金色余烬 */}
          <div className="ddz-ember-layer">
            {EMBERS.map((m, idx) => (
              <span
                key={idx}
                className="ddz-ember"
                style={
                  {
                    "--ex": `${m.ex}px`,
                    "--ey": `${m.ey}px`,
                    "--drift": `${m.drift}px`,
                    "--s": m.s,
                    "--delay": `${m.delay}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          {/* 可选金属立体「炸弹!」字标 */}
          {showText && label && (
            <div className="ddz-title-wrap">
              <svg viewBox="0 0 840 310">
                <defs>
                  <clipPath id={id("titleClip")}>
                    <text x="420" y="218" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="196" fontWeight="700" letterSpacing="10">
                      {label}
                    </text>
                  </clipPath>
                </defs>
                <text x="420" y="232" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="196" fontWeight="700" letterSpacing="10" fill="#380602" stroke="#380602" strokeWidth="34" strokeLinejoin="round">
                  {label}
                </text>
                <text x="420" y="218" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="196" fontWeight="700" letterSpacing="10" fill="#C91808" stroke="#C91808" strokeWidth="26" strokeLinejoin="round">
                  {label}
                </text>
                <text x="420" y="218" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="196" fontWeight="700" letterSpacing="10" fill="#FFF4B8" stroke="#FFF4B8" strokeWidth="8" strokeLinejoin="round">
                  {label}
                </text>
                <text x="420" y="218" textAnchor="middle" fontFamily="var(--ddz-font-title)" fontSize="196" fontWeight="700" letterSpacing="10" fill={`url(#${id("titleGold")})`}>
                  {label}
                </text>
                <g clipPath={`url(#${id("titleClip")})`}>
                  <polygon className="ddz-title-glint" points="0,0 120,0 36,310 -84,310" fill={`url(#${id("glint")})`} />
                </g>
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

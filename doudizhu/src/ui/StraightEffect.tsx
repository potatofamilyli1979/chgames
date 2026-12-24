import * as React from "react";
import { useEffect, useId } from "react";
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

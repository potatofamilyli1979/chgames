import * as React from "react";
import { useEffect, useId } from "react";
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

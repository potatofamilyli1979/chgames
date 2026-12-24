import * as React from "react";
import { useEffect, useId } from "react";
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

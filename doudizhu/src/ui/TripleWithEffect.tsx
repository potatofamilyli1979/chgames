import * as React from "react";
import { useEffect, useId } from "react";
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

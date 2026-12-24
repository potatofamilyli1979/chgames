import * as React from "react";
import { useEffect, useId } from "react";
import "./WinFireworksEffect.css";

export interface WinFireworksEffectProps {
  active: boolean;
  playKey?: string | number;
  scale?: number;
  zIndex?: number;
  className?: string;
  onComplete?: () => void;
}

const SHELLS = [
  { bx: -310, by: -135, launch: 0, bloom: 340, s: 1.05, rays: 16, c1: "#FF4A4A", c2: "#FFE066" },
  { bx: 315, by: -155, launch: 260, bloom: 600, s: 1.08, rays: 16, c1: "#36E5B2", c2: "#FFF4B8" },
  { bx: 0, by: -215, launch: 520, bloom: 860, s: 1.28, rays: 20, c1: "#FFD23F", c2: "#FFFFFF" },
  { bx: -435, by: 20, launch: 840, bloom: 1180, s: 0.96, rays: 14, c1: "#FF5CC8", c2: "#FFE89E" },
  { bx: 430, by: 10, launch: 1060, bloom: 1400, s: 0.98, rays: 14, c1: "#58C8FF", c2: "#FFE47A" },
] as const;

const CONFETTI_COLORS = ["#FF4A4A", "#FFD84D", "#36E5B2", "#FF66CC", "#58C8FF", "#FFF3B0"] as const;

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  sx: -520 + i * 49 + (i % 3 === 0 ? -18 : 16),
  sy: -290 + (i % 4) * 38,
  dx: (i % 2 === 0 ? 1 : -1) * (42 + (i % 5) * 18),
  delay: 420 + (i % 7) * 62,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  isStar: i % 3 === 0,
}));

export const WinFireworksEffect: React.FC<WinFireworksEffectProps> = ({
  active,
  playKey,
  scale = 1,
  zIndex = 999,
  className = "",
  onComplete,
}) => {
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    if (!active || !onComplete) return;
    const timer = window.setTimeout(onComplete, 2800);
    return () => window.clearTimeout(timer);
  }, [active, playKey, onComplete]);

  if (!active) return null;

  return (
    <div
      key={playKey}
      className={`ddz-fw-overlay ${className}`.trim()}
      style={{ zIndex, "--ddz-scale": scale } as React.CSSProperties}
      aria-hidden="true"
    >
      <div className="ddz-fw-anchor">
        {SHELLS.map((sh, sIdx) => {
          const glowId = `${uid}-glow-${sIdx}`;
          return (
            <React.Fragment key={sIdx}>
              <div
                className="ddz-fw-rocket"
                style={
                  {
                    "--bx": `${sh.bx}px`,
                    "--by": `${sh.by}px`,
                    "--delay": `${sh.launch}ms`,
                    background: `linear-gradient(to bottom, #FFFFFF 0%, ${sh.c2} 28%, ${sh.c1} 68%, transparent 100%)`,
                  } as React.CSSProperties
                }
              />
              <div
                className="ddz-fw-shell"
                style={
                  {
                    "--bx": `${sh.bx}px`,
                    "--by": `${sh.by}px`,
                    "--bloom-delay": `${sh.bloom}ms`,
                    "--s": sh.s,
                  } as React.CSSProperties
                }
              >
                <svg viewBox="0 0 480 480">
                  <defs>
                    <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                      <stop offset="32%" stopColor={sh.c2} stopOpacity="0.72" />
                      <stop offset="70%" stopColor={sh.c1} stopOpacity="0.24" />
                      <stop offset="100%" stopColor={sh.c1} stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <g transform="translate(240 240)">
                    <circle cx="0" cy="0" r="108" fill={`url(#${glowId})`} />
                    {Array.from({ length: sh.rays }, (_, i) => {
                      const deg = (360 / sh.rays) * i;
                      const outerLen = i % 2 === 0 ? 210 : 168;
                      const color = i % 2 === 0 ? sh.c1 : sh.c2;
                      return (
                        <React.Fragment key={i}>
                          <line
                            x1="0"
                            y1="-34"
                            x2="0"
                            y2={-outerLen}
                            stroke={color}
                            strokeWidth={i % 2 === 0 ? 6.5 : 4.5}
                            strokeLinecap="round"
                            strokeDasharray="42 14 24 12"
                            transform={`rotate(${deg})`}
                          />
                          <circle cx="0" cy={-(outerLen + 10)} r={i % 2 === 0 ? 7.5 : 5} fill={i % 2 === 0 ? "#FFFDF2" : sh.c2} transform={`rotate(${deg})`} />
                          <circle cx="0" cy="-98" r="4" fill="#FFFFFF" fillOpacity="0.88" transform={`rotate(${deg + 180 / sh.rays})`} />
                        </React.Fragment>
                      );
                    })}
                  </g>
                </svg>
              </div>
            </React.Fragment>
          );
        })}

        {CONFETTI.map((c, idx) => (
          <div
            key={idx}
            className="ddz-fw-confetti"
            style={{ "--sx": `${c.sx}px`, "--sy": `${c.sy}px`, "--dx": `${c.dx}px`, "--delay": `${c.delay}ms` } as React.CSSProperties}
          >
            <svg viewBox="0 0 28 28">
              {c.isStar ? (
                <path d="M 14 2 L 17 11 L 26 14 L 17 17 L 14 26 L 11 17 L 2 14 L 11 11 Z" fill={c.color} />
              ) : (
                <rect x="6" y="3" width="16" height="22" rx="4" fill={c.color} />
              )}
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
};

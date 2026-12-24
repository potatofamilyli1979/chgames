import type { CSSProperties } from "react";
import { SPECIAL_EFFECT_DURATION, type PlayEffect } from "../effects";
import { DouDizhuBombEffect } from "./DouDizhuBombEffect";

function AirplaneSvg() {
  return (
    <svg className="fx-plane-svg" viewBox="0 0 240 100" aria-hidden="true">
      <path d="M80 44 L66 12 L90 12 L112 44 Z" fill="#ffd76a" stroke="#8c5d1e" strokeWidth="2" />
      <path d="M80 56 L66 88 L90 88 L112 56 Z" fill="#ffd76a" stroke="#8c5d1e" strokeWidth="2" />
      <path d="M24 45 L8 25 L30 25 L42 44 Z" fill="#ffd76a" stroke="#8c5d1e" strokeWidth="2" />
      <path
        d="M10 50 Q80 37 150 41 L230 50 L150 59 Q80 63 10 50 Z"
        fill="#fff8e7"
        stroke="#5b3a14"
        strokeWidth="3"
      />
      <circle cx="180" cy="49" r="5" fill="#7bd9ff" stroke="#37657d" strokeWidth="1.5" />
      <path d="M45 50 H150" stroke="#e4b24d" strokeWidth="2" opacity="0.65" />
    </svg>
  );
}

function BombSvg() {
  return (
    <svg className="fx-bomb-svg" viewBox="0 0 100 110" aria-hidden="true">
      <circle cx="48" cy="64" r="28" fill="#16181c" stroke="#7b8a99" strokeWidth="2" />
      <ellipse cx="38" cy="53" rx="9" ry="6" fill="#9aa8b5" opacity="0.45" />
      <path d="M64 42 Q73 32 76 22" stroke="#b8894b" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M75 22 L81 13 L77 21 L84 20" stroke="#ffcc54" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="76" cy="18" r="4" fill="#ffb23f" />
    </svg>
  );
}

function RocketSvg() {
  return (
    <svg className="fx-rocket-svg" viewBox="0 0 120 160" aria-hidden="true">
      <path d="M60 8 C88 36 92 78 80 112 H40 C28 78 32 36 60 8 Z" fill="#fff2c7" stroke="#9b5b22" strokeWidth="3" />
      <path d="M43 105 L16 137 L42 132 Z" fill="#e04d3d" stroke="#7e2e24" strokeWidth="2" />
      <path d="M77 105 L104 137 L78 132 Z" fill="#e04d3d" stroke="#7e2e24" strokeWidth="2" />
      <path d="M50 112 Q60 164 70 112 Z" fill="#ffb43f" />
      <path d="M53 112 Q60 143 67 112 Z" fill="#fff0a8" />
      <path d="M40 75 Q60 84 80 75" stroke="#e04d3d" strokeWidth="3" fill="none" />
      <circle cx="60" cy="44" r="10" fill="#6fd8ff" stroke="#3b6e8c" strokeWidth="2" />
    </svg>
  );
}

function StraightEffect({ label }: { label: string }) {
  return (
    <div className="fx-shape fx-straight">
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          className="fx-slash"
          style={{ "--i": index } as CSSProperties}
        />
      ))}
      <div className="fx-label">{label}</div>
    </div>
  );
}

function ChainEffect({ label }: { label: string }) {
  return (
    <div className="fx-shape fx-chain">
      <div className="fx-chain-rail" />
      {Array.from({ length: 6 }, (_, index) => (
        <span
          key={index}
          className="fx-chain-pair"
          style={{ "--i": index } as CSSProperties}
        >
          ♥♥
        </span>
      ))}
      <div className="fx-label">{label}</div>
    </div>
  );
}

function PlaneEffect({ label }: { label: string }) {
  const wings = label.includes("翅膀");
  return (
    <div className={`fx-shape fx-plane${wings ? " is-winged" : ""}`}>
      <div className="fx-plane-trail" />
      <div className="fx-plane-flight">
        <AirplaneSvg />
        {wings && (
          <span className="fx-plane-wing fx-plane-wing--top" aria-hidden="true">
            ✦
          </span>
        )}
        {wings && (
          <span className="fx-plane-wing fx-plane-wing--bottom" aria-hidden="true">
            ✦
          </span>
        )}
      </div>
      <div className="fx-label">{label}</div>
    </div>
  );
}

function ComboEffect({ kind, label }: { kind: "triple" | "four"; label: string }) {
  const icons = kind === "triple" ? "♠ ♠ ♠" : "♠ ♥ ♣ ♦";
  return (
    <div className={`fx-shape fx-combo fx-combo--${kind}`}>
      <div className="fx-combo-burst" />
      <div className="fx-combo-icons">{icons}</div>
      <div className="fx-label">{label}</div>
    </div>
  );
}

function ExplosionEffect({ kind, label }: { kind: "bomb" | "rocket"; label: string }) {
  return (
    <div className={`fx-shape fx-explosion fx-explosion--${kind}`}>
      <div className="fx-flash" />
      {kind === "bomb" ? (
        <div className="fx-flying fx-flying--bomb">
          <BombSvg />
        </div>
      ) : (
        <>
          <div className="fx-flying fx-flying--rocket fx-flying--rocket-left">
            <RocketSvg />
          </div>
          <div className="fx-flying fx-flying--rocket fx-flying--rocket-right">
            <RocketSvg />
          </div>
        </>
      )}
      <div className="fx-ring fx-ring--one" />
      <div className="fx-ring fx-ring--two" />
      <div className="fx-ring fx-ring--three" />
      <div className="fx-label">{label}</div>
    </div>
  );
}

export function SpecialEffect({ effect }: { effect: PlayEffect }) {
  if (effect.kind === "bomb") {
    return (
      <DouDizhuBombEffect
        active
        playKey={effect.id}
        label={`${effect.label}!`}
        scale={0.85}
        zIndex={25}
      />
    );
  }

  return (
    <div
      className={`fx-overlay fx-overlay--${effect.kind}`}
      style={{ "--fx-duration": `${SPECIAL_EFFECT_DURATION[effect.kind]}ms` } as CSSProperties}
      aria-hidden="true"
    >
      {effect.kind === "straight" && <StraightEffect label={effect.label} />}
      {effect.kind === "chain" && <ChainEffect label={effect.label} />}
      {effect.kind === "plane" && <PlaneEffect label={effect.label} />}
      {(effect.kind === "triple" || effect.kind === "four") && (
        <ComboEffect kind={effect.kind} label={effect.label} />
      )}
      {effect.kind === "rocket" && (
        <ExplosionEffect kind={effect.kind} label={effect.label} />
      )}
    </div>
  );
}

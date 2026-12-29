import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { mahjongAudio } from "../audio/audio";
import { characterName } from "../characters";
import { openingDealOrder } from "../core/opening";
import { seatWind, windName } from "../core/tiles";
import type { GameState, Seat } from "../core/types";
import { PlayerAvatar } from "./PlayerAvatar";

const DICE_ROLL_MS = 680;
const DICE_HOLD_MS = 460;
const DEAL_STAGGER_MS = 18;
const DEAL_FLIGHT_MS = 430;
const EXTRA_REVEAL_MS = 140;
const DICE_FACE_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const SEAT_POSITION: Record<Seat, "top" | "right" | "bottom" | "left"> = {
  0: "bottom",
  1: "right",
  2: "top",
  3: "left",
};

const SEAT_TARGET: Record<Seat, { x: string; y: string }> = {
  0: { x: "50%", y: "82%" },
  1: { x: "83%", y: "50%" },
  2: { x: "50%", y: "18%" },
  3: { x: "17%", y: "50%" },
};

function randomDie(): number {
  return 1 + Math.floor(Math.random() * 6);
}

function Die({
  value,
  rolling,
}: {
  value: number;
  rolling: boolean;
}) {
  const pips = new Set(DICE_FACE_POSITIONS[value] ?? []);
  return (
    <span className={`mj-die ${rolling ? "is-rolling" : ""}`} aria-label={`${value}点`}>
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={`mj-die__cell ${pips.has(index) ? "has-pip" : ""}`}>
          {pips.has(index) ? <span className="mj-die__pip" /> : null}
        </span>
      ))}
    </span>
  );
}

/**
 * 每局开始的开局动画：先掷两枚骰子，再按点数决定起牌座位，最后把 53 张牌
 * 从牌墙中央依次发到四个方向。动画只是表现层；实际手牌已由 createGame 按同一起牌
 * 座位和相同顺序发好，动画结束后直接显示真实牌桌。
 */
export function TableIntro({
  state,
  onDone,
}: {
  state: GameState;
  onDone: () => void;
}) {
  const opening = state.opening ?? {
    dice: [1, 1] as [number, number],
    total: 2,
    startSeat: state.dealer,
  };
  const [phase, setPhase] = useState<"dice" | "deal">("dice");
  const [roller, setRoller] = useState<[number, number]>([randomDie(), randomDie()]);
  const [rolling, setRolling] = useState(true);
  const onDoneRef = useRef(onDone);
  const diceSoundPlayed = useRef(false);
  onDoneRef.current = onDone;

  const dealSequence = useMemo(() => {
    return openingDealOrder(opening, state.dealer);
  }, [opening, state.dealer]);

  useEffect(() => {
    if (phase !== "dice" || diceSoundPlayed.current) return;
    diceSoundPlayed.current = true;
    mahjongAudio.play("dice");
  }, [phase]);

  useEffect(() => {
    if (phase !== "dice") return;
    const interval = window.setInterval(() => {
      setRoller([randomDie(), randomDie()]);
    }, 70);
    const finishRoll = window.setTimeout(() => {
      window.clearInterval(interval);
      setRoller(opening.dice);
      setRolling(false);
    }, DICE_ROLL_MS);
    const toDeal = window.setTimeout(() => {
      setPhase("deal");
    }, DICE_ROLL_MS + DICE_HOLD_MS);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(finishRoll);
      window.clearTimeout(toDeal);
    };
  }, [phase, opening.dice]);

  useEffect(() => {
    if (phase !== "deal") return;
    const total =
      dealSequence.length * DEAL_STAGGER_MS + DEAL_FLIGHT_MS + EXTRA_REVEAL_MS;
    const timer = window.setTimeout(() => onDoneRef.current(), total);
    return () => window.clearTimeout(timer);
  }, [phase, dealSequence.length]);

  return (
    <div
      className="mj-intro"
      role="dialog"
      aria-modal="true"
      aria-label="开局掷骰与发牌"
      data-testid="intro"
      data-phase={phase}
    >
      <div className="mj-intro__top">
        <p className="mj-eyebrow">
          第 {state.handNumber} 局 · 圈风{windName(state.roundWind)}
        </p>
        <h2>{phase === "dice" ? "掷骰起牌" : "发牌中"}</h2>
        <div className="mj-intro__dice" aria-live="polite">
          <Die value={roller[0]} rolling={rolling} />
          <Die value={roller[1]} rolling={rolling} />
        </div>
        <p className="mj-intro__result">
          {rolling
            ? "两枚骰子决定起牌位置…"
            : `${opening.dice[0]} + ${opening.dice[1]} = ${opening.total} · 从${state.players[opening.startSeat].name}起牌`}
        </p>
      </div>

      <div className="mj-intro__stage">
        <div className="mj-intro__wall" aria-hidden="true">
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index} className="mj-intro__wall-tile" />
          ))}
        </div>
        {[0, 1, 2, 3].map((seat) => {
          const player = state.players[seat as Seat];
          const position = SEAT_POSITION[seat as Seat];
          return (
            <div
              key={seat}
              className={`mj-intro__seat mj-intro__seat--${position} ${
                opening.startSeat === seat ? "is-start" : ""
              }`}
            >
              <PlayerAvatar
                characterId={player.characterId}
                name={player.name}
                isHuman={player.isHuman}
                wind={seatWind(seat, state.dealer)}
                size="md"
              />
              <span className="mj-intro__seat-name">
                {player.name}
                {player.isHuman && player.characterId
                  ? ` · ${characterName(player.characterId)}`
                  : ""}
              </span>
            </div>
          );
        })}
        {phase === "deal" &&
          dealSequence.map((seat, index) => {
            const target = SEAT_TARGET[seat];
            return (
              <span
                key={index}
                className="mj-deal-card"
                style={
                  {
                    "--tx": target.x,
                    "--ty": target.y,
                    animationDelay: `${index * DEAL_STAGGER_MS}ms`,
                  } as CSSProperties
                }
                aria-hidden="true"
              />
            );
          })}
      </div>

      <button
        type="button"
        className="mj-btn mj-btn--small mj-intro__skip"
        onClick={() => onDone()}
        data-action="skip-intro"
      >
        跳过动画
      </button>
    </div>
  );
}

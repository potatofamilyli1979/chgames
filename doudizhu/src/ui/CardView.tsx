import {
  SUIT_SYMBOLS,
  cardLabel,
  isJoker,
  isRedCard,
  rankLabel,
  rankOf,
  suitOf,
} from "../core/cards";
import { CourtArt, type CourtKind, JokerCrown } from "./CardArt";
import { cardFaceKind, pipPositionsForRank } from "./cardFace";

export type CardSize = "md" | "sm" | "xs";

interface PlayingCardProps {
  card: number;
  size?: CardSize;
  selected?: boolean;
  interactive?: boolean;
  onClick?: (card: number) => void;
}

function CardIndex({ card, bottom = false }: { card: number; bottom?: boolean }) {
  const rank = rankOf(card);
  const joker = isJoker(card);
  const label = rankLabel(rank);
  const suit = joker ? "" : SUIT_SYMBOLS[suitOf(card)];
  return (
    <span
      className={[
        "card-corner",
        bottom ? "card-corner--bottom" : "",
        joker ? "card-corner--joker" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className={`card-rank ${label.length > 1 ? "is-wide" : ""}`}>{label}</span>
      {!joker && <span className="card-suit">{suit}</span>}
    </span>
  );
}

function CardCenter({ card }: { card: number }) {
  const rank = rankOf(card);
  const kind = cardFaceKind(rank);
  const suit = isJoker(card) ? "" : SUIT_SYMBOLS[suitOf(card)];

  if (kind === "joker") {
    return (
      <div className="card-center card-center--joker">
        <JokerCrown big={rank === 14} />
      </div>
    );
  }

  if (kind === "court") {
    const court: CourtKind = rank === 8 ? "prince" : rank === 9 ? "queen" : "king";
    return (
      <div className="card-center card-center--court">
        <CourtArt kind={court} suitSymbol={suit} />
      </div>
    );
  }

  if (kind === "ace") {
    return (
      <div className="card-center card-center--pip">
        <div className="card-pips card-pips--ace">
          <span className="card-pip card-pip--ace">{suit}</span>
        </div>
      </div>
    );
  }

  const positions = pipPositionsForRank(rank);
  return (
    <div className="card-center card-center--pip">
      <div className="card-pips">
        {positions.map((position, index) => (
          <span
            key={index}
            className={`card-pip ${position.rotate ? "is-upside-down" : ""}`}
            style={{
              left: `${50 + position.x * 50}%`,
              top: `${50 - position.y * 50}%`,
            }}
          >
            {suit}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PlayingCard({
  card,
  size = "md",
  selected = false,
  interactive = false,
  onClick,
}: PlayingCardProps) {
  const classes = [
    "card",
    size === "md" ? "" : `card--${size}`,
    isRedCard(card) ? "is-red" : "",
    isJoker(card) ? "is-joker" : "",
    selected ? "is-selected" : "",
    interactive ? "is-interactive" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const face = (
    <div className="card-face" aria-hidden="true">
      <CardIndex card={card} />
      <CardCenter card={card} />
      <CardIndex card={card} bottom />
    </div>
  );

  if (interactive) {
    return (
      <button
        type="button"
        className={classes}
        onClick={() => onClick?.(card)}
        aria-label={cardLabel(card)}
        aria-pressed={selected}
        data-card={card}
      >
        {face}
      </button>
    );
  }

  return (
    <div className={classes} aria-label={cardLabel(card)} data-card={card}>
      {face}
    </div>
  );
}

export function CardBack({ size = "xs" }: { size?: CardSize }) {
  return (
    <div
      className={["card", "card--back", size === "md" ? "" : `card--${size}`].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <span className="card-back-emblem">斗</span>
    </div>
  );
}

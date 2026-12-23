import {
  RANK_LABELS,
  SUIT_SYMBOLS,
  cardLabel,
  isJoker,
  isRedCard,
  rankLabel,
  rankOf,
  suitOf,
} from "../core/cards";

export type CardSize = "md" | "sm" | "xs";

interface PlayingCardProps {
  card: number;
  size?: CardSize;
  selected?: boolean;
  interactive?: boolean;
  onClick?: (card: number) => void;
}

function CardFace({ card }: { card: number }) {
  const joker = isJoker(card);
  const rank = rankOf(card);

  if (joker) {
    return (
      <>
        <span className="card-joker-label">{rankLabel(rank)}</span>
        <span className="card-joker-center">王</span>
      </>
    );
  }

  const suit = SUIT_SYMBOLS[suitOf(card)];
  return (
    <>
      <span className="card-corner">
        <span className="card-rank">{RANK_LABELS[rank]}</span>
        <span className="card-suit">{suit}</span>
      </span>
      <span className="card-pip" aria-hidden="true">
        {suit}
      </span>
    </>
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
        <CardFace card={card} />
      </button>
    );
  }

  return (
    <div className={classes} aria-label={cardLabel(card)} data-card={card}>
      <CardFace card={card} />
    </div>
  );
}

export function CardBack({ size = "xs" }: { size?: CardSize }) {
  return (
    <div
      className={["card", "card--back", size === "md" ? "" : `card--${size}`].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <span>斗</span>
    </div>
  );
}

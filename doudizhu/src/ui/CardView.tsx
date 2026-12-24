import { cardLabel } from "../core/cards";
import { cardFaceUrl } from "./cardAssets";

export type CardSize = "md" | "sm" | "xs";

interface PlayingCardProps {
  card: number;
  size?: CardSize;
  selected?: boolean;
  interactive?: boolean;
  onClick?: (card: number) => void;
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
    selected ? "is-selected" : "",
    interactive ? "is-interactive" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const face = (
    <img
      className="card-face"
      src={cardFaceUrl(card)}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="sync"
    />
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

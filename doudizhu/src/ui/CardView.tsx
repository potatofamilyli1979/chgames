import type { MouseEvent, PointerEvent } from "react";
import { cardLabel } from "../core/cards";
import { cardFaceUrl } from "./cardAssets";

export type CardSize = "md" | "sm" | "xs";

interface PlayingCardProps {
  card: number;
  size?: CardSize;
  selected?: boolean;
  preview?: boolean;
  anchor?: boolean;
  interactive?: boolean;
  onClick?: (card: number, event: MouseEvent<HTMLButtonElement>) => void;
  onPointerEnter?: (card: number, event: PointerEvent<HTMLButtonElement>) => void;
  onPointerDown?: (card: number, event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp?: (card: number, event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel?: (card: number, event: PointerEvent<HTMLButtonElement>) => void;
  onContextMenu?: (card: number, event: MouseEvent<HTMLButtonElement>) => void;
}

export function PlayingCard({
  card,
  size = "md",
  selected = false,
  preview = false,
  anchor = false,
  interactive = false,
  onClick,
  onPointerEnter,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onContextMenu,
}: PlayingCardProps) {
  const classes = [
    "card",
    size === "md" ? "" : `card--${size}`,
    selected ? "is-selected" : "",
    preview ? "is-preview" : "",
    anchor ? "is-anchor" : "",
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
        onClick={(event) => onClick?.(card, event)}
        onPointerEnter={(event) => onPointerEnter?.(card, event)}
        onPointerDown={(event) => onPointerDown?.(card, event)}
        onPointerUp={(event) => onPointerUp?.(card, event)}
        onPointerCancel={(event) => onPointerCancel?.(card, event)}
        onContextMenu={(event) => onContextMenu?.(card, event)}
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

export type CardBackTone = "blue" | "red";

export function CardBack({
  size = "xs",
  tone = "blue",
}: {
  size?: CardSize;
  tone?: CardBackTone;
}) {
  return (
    <div
      className={[
        "card",
        "card--back",
        size === "md" ? "" : `card--${size}`,
        tone === "red" ? "red" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-hidden="true"
    />
  );
}

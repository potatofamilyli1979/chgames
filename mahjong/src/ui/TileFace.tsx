import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  isFlower,
  isHonor,
  sortTiles,
  tileName,
  tileSuit,
} from "../core/tiles";
import type { TileId } from "../core/tiles";
import type { Meld } from "../core/types";
import { TileArt } from "./TileArt";

export function TileVisual({
  tile,
  faceDown = false,
  className = "",
}: {
  tile?: TileId;
  faceDown?: boolean;
  className?: string;
}) {
  if (faceDown || !tile) {
    return <span className={`mj-tile mj-tile--back ${className}`} aria-hidden="true" />;
  }
  const suit = tileSuit(tile);
  const honor = isHonor(tile) || isFlower(tile);
  return (
    <span
      className={`mj-tile mj-tile--${suit} mj-tile--${tile} ${honor ? "mj-tile--honor" : ""} ${className}`}
      role="img"
      aria-label={tileName(tile)}
    >
      <TileArt tile={tile} />
    </span>
  );
}

function meldLabel(meld: Meld): string {
  if (meld.kind === "chi") return "吃";
  if (meld.kind === "peng") return "碰";
  if (meld.gangKind === "concealed") return "暗杠";
  if (meld.gangKind === "added") return "补杠";
  return "明杠";
}

export function MeldRow({
  melds,
  hideConcealed = false,
}: {
  melds: Meld[];
  hideConcealed?: boolean;
}) {
  if (melds.length === 0) return null;
  return (
    <div className="mj-melds" aria-label="副露">
      {melds.map((meld) => {
        const hidden = hideConcealed && meld.kind === "gang" && meld.gangKind === "concealed";
        return (
          <div className={`mj-meld mj-meld--${meld.kind}`} key={meld.id}>
            <span className="mj-meld__label">{meldLabel(meld)}</span>
            <span className="mj-meld__tiles">
              {meld.tiles.map((tile, index) => (
                <TileVisual
                  key={`${meld.id}-${tile}-${index}`}
                  tile={hidden ? undefined : tile}
                  faceDown={hidden}
                />
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function RiverRow({
  tiles,
  label = "牌河",
  latestPosition,
}: {
  tiles: TileId[];
  label?: string;
  latestPosition?: "top" | "right" | "bottom" | "left" | null;
}) {
  if (tiles.length === 0) {
    return <div className="mj-river mj-river--empty" aria-label={`${label}为空`}>—</div>;
  }
  return (
    <div className="mj-river" aria-label={`${label}，共 ${tiles.length} 张`}>
      {tiles.map((tile, index) => (
        <TileVisual
          key={`${tile}-${index}`}
          tile={tile}
          className={
            latestPosition && index === tiles.length - 1
              ? `is-discard-latest is-discard-from-${latestPosition}`
              : ""
          }
        />
      ))}
    </div>
  );
}

export function movedToEnd(tiles: readonly TileId[], target: TileId | null): TileId[] {
  const sorted = sortTiles(tiles);
  if (!target) return sorted;
  const index = sorted.indexOf(target);
  if (index < 0) return sorted;
  sorted.splice(index, 1);
  sorted.push(target);
  return sorted;
}

export function StaticHand({
  tiles,
  winningTile,
  className = "",
}: {
  tiles: TileId[];
  winningTile?: TileId | null;
  className?: string;
}) {
  const display = movedToEnd(tiles, winningTile ?? null);
  return (
    <div className={`mj-hand mj-hand--static ${className}`} aria-label="和牌手牌">
      {display.map((tile, index) => {
        const isWinning = Boolean(
          winningTile && index === display.length - 1 && tile === winningTile,
        );
        return (
          <TileVisual
            key={`${tile}-${index}`}
            tile={tile}
            className={isWinning ? "is-winning" : ""}
          />
        );
      })}
    </div>
  );
}

export function HandTileButton({
  tile,
  selected,
  drawn,
  canDiscard,
  onSelect,
  onDiscard,
}: {
  tile: TileId;
  selected: boolean;
  drawn: boolean;
  canDiscard: boolean;
  onSelect: (tile: TileId) => void;
  onDiscard: (tile: TileId) => void;
}) {
  const startRef = useRef<{ x: number; y: number; pointerId: number; dragging: boolean } | null>(
    null,
  );
  const ignoreClickRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const reset = () => {
    startRef.current = null;
    setDragging(false);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!canDiscard || event.button !== 0) return;
    startRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      dragging: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* 某些 WebView 不支持指针捕获 */
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = startRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    if (!start.dragging && start.y - event.clientY > 18) {
      start.dragging = true;
      setDragging(true);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = startRef.current;
    reset();
    if (!start || start.pointerId !== event.pointerId) return;
    if (start.dragging && canDiscard) {
      ignoreClickRef.current = true;
      onDiscard(tile);
      window.setTimeout(() => {
        ignoreClickRef.current = false;
      }, 0);
    }
  };

  return (
    <button
      type="button"
      className={`mj-tile mj-tile--button mj-tile--${tileSuit(tile)} mj-tile--${tile} ${
        isHonor(tile) || isFlower(tile) ? "mj-tile--honor" : ""
      } ${selected ? "is-selected" : ""} ${drawn ? "is-drawn" : ""} ${
        dragging ? "is-dragging" : ""
      }`}
      aria-label={`${tileName(tile)}${drawn ? "，刚摸到" : ""}${selected ? "，已选中" : ""}`}
      aria-pressed={selected}
      disabled={!canDiscard}
      data-tile={tile}
      onClick={() => {
        if (ignoreClickRef.current || !canDiscard) return;
        onSelect(tile);
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
    >
      <TileArt tile={tile} />
    </button>
  );
}

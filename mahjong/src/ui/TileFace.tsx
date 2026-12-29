import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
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
  const riverRef = useRef<HTMLDivElement>(null);
  const { capacity, scale } = useRiverLayout(riverRef, tiles.length);
  if (tiles.length === 0) {
    return (
      <div ref={riverRef} className="mj-river mj-river--empty" aria-label={`${label}为空`}>
        —
      </div>
    );
  }
  const visible = latestRiverTiles(tiles, capacity);
  const offset = tiles.length - visible.length;
  return (
    <div
      ref={riverRef}
      className="mj-river"
      style={{ "--river-fit-scale": scale } as CSSProperties}
      aria-label={`${label}，共 ${tiles.length} 张${
        visible.length < tiles.length ? `，显示最近 ${visible.length} 张` : ""
      }`}
    >
      {visible.map((tile, index) => (
        <span
          className={`mj-river__slot ${
            offset + index === tiles.length - 1 ? "is-river-latest" : "is-river-old"
          }`}
          key={`${offset + index}-${tile}`}
        >
          <TileVisual
            tile={tile}
            className={
              latestPosition && offset + index === tiles.length - 1
                ? `is-discard-latest is-discard-from-${latestPosition}`
                : ""
            }
          />
        </span>
      ))}
    </div>
  );
}

export interface RiverCapacityInput {
  width: number;
  height: number;
  slotWidth: number;
  slotHeight: number;
  rowGap: number;
  columnGap: number;
}

/** 牌河牌在空间不足时可以缩小，但短边不小于 14px。 */
const RIVER_MIN_SCALE = 0.55;
const RIVER_MIN_SHORT_EDGE = 14;

/** 根据牌河区域和牌槽尺寸，计算最多能放下的弃牌张数。 */
export function riverCapacityFor({
  width,
  height,
  slotWidth,
  slotHeight,
  rowGap,
  columnGap,
}: RiverCapacityInput): number {
  if (slotWidth <= 0 || slotHeight <= 0) return 1;
  const columns = Math.floor((width + columnGap) / (slotWidth + columnGap));
  const rows = Math.floor((height + rowGap) / (slotHeight + rowGap));
  return Math.max(1, columns * rows);
}

/** 只保留牌河最近能放下的弃牌，最早打出的先被挤掉。 */
export function latestRiverTiles<T>(tiles: readonly T[], capacity: number): T[] {
  if (capacity >= tiles.length) return [...tiles];
  return tiles.slice(-capacity);
}

export interface RiverFitInput extends RiverCapacityInput {
  tileCount: number;
  minScale: number;
}

/**
 * 在不改变牌河区域的前提下，尽量缩小牌槽以放下所有弃牌。
 * 返回最大可用缩放比例；缩到 minScale 仍放不下时返回 minScale，由调用方裁掉最早的牌。
 */
export function riverFitScaleFor({
  tileCount,
  minScale,
  ...capacity
}: RiverFitInput): number {
  if (tileCount <= 0) return 1;
  const floor = Math.min(1, Math.max(0, minScale));
  const fits = (scale: number) =>
    riverCapacityFor({
      ...capacity,
      slotWidth: capacity.slotWidth * scale,
      slotHeight: capacity.slotHeight * scale,
    }) >= tileCount;
  if (fits(1)) return 1;
  if (!fits(floor)) return floor;
  let low = floor;
  let high = 1;
  for (let index = 0; index < 28; index += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * 按牌河容器的实际边界和牌槽尺寸，计算最多能放下多少张牌。
 * 先缩小牌槽放下更多弃牌；缩到最小仍放不下的，只保留最近的弃牌。
 */
function useRiverLayout(
  ref: RefObject<HTMLDivElement | null>,
  tileCount: number,
): { capacity: number; scale: number } {
  const [layout, setLayout] = useState({ capacity: Number.MAX_SAFE_INTEGER, scale: 1 });
  const scaleRef = useRef(layout.scale);
  scaleRef.current = layout.scale;
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const rowGap = Number.parseFloat(style.rowGap) || 0;
      const columnGap = Number.parseFloat(style.columnGap) || 0;
      const slot = element.querySelector<HTMLElement>(".mj-river__slot");
      if (!slot) return;
      // 牌槽当前尺寸已经带有缩放，先还原成未缩放尺寸再计算。
      const currentScale = scaleRef.current || 1;
      const slotBox = slot.getBoundingClientRect();
      const slotWidth = slotBox.width / currentScale;
      const slotHeight = slotBox.height / currentScale;
      if (slotWidth <= 0 || slotHeight <= 0) return;
      // 取带小数的实际边界，并留出半像素余量，避免缩放后正好卡在整数像素上被折到下一行。
      const riverBox = element.getBoundingClientRect();
      const availableWidth = Math.max(0, riverBox.width - 0.5);
      const availableHeight = Math.max(0, riverBox.height - 0.5);
      const minScale = Math.min(
        1,
        Math.max(
          RIVER_MIN_SCALE,
          RIVER_MIN_SHORT_EDGE / Math.min(slotWidth, slotHeight),
        ),
      );
      const nextScale = riverFitScaleFor({
        width: availableWidth,
        height: availableHeight,
        slotWidth,
        slotHeight,
        rowGap,
        columnGap,
        tileCount,
        minScale,
      });
      const nextCapacity = riverCapacityFor({
        width: availableWidth,
        height: availableHeight,
        slotWidth: slotWidth * nextScale,
        slotHeight: slotHeight * nextScale,
        rowGap,
        columnGap,
      });
      setLayout((previous) =>
        previous.capacity === nextCapacity && previous.scale === nextScale
          ? previous
          : { capacity: nextCapacity, scale: nextScale },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref, tileCount]);
  return layout;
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

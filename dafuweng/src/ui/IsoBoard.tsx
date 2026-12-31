import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { PLAYABLE_CITIES, TILE_BY_INDEX, WARD_BY_ID } from "../core/board";
import type { Direction, GameState, Seat } from "../core/types";
import { activeFocusPoint, clampZoom, defaultLocalZoom, drawIsoScene, fitCamera, tileAtScreen, type IsoCamera, type TokenVisual } from "./isoRenderer";
import { Dice } from "./Dice";
import { assetUrl } from "./assetUrl";
import {
  CHANGAN_BASE_MAP,
  CHANGAN_CORNERS_PATH,
  CHANGAN_MAJOR_LANDMARKS_PATH,
  CHANGAN_PROPS_PATH,
} from "./artAssets";
import { SPRITE_DIRECTIONS, spriteUrl } from "./sprites";

export type { TokenVisual } from "./isoRenderer";

const spriteCache = new Map<string, HTMLImageElement>();
const buildingCache = new Map<string, HTMLImageElement>();
const changanArtCache = new Map<string, HTMLImageElement>();

function loadImage(
  cache: Map<string, HTMLImageElement>,
  key: string,
  url: string,
  onLoad: () => void,
): void {
  const existing = cache.get(key);
  if (existing) {
    if (!existing.complete) {
      existing.addEventListener("load", onLoad, { once: true });
      existing.addEventListener("error", onLoad, { once: true });
    }
    return;
  }
  const image = new Image();
  image.onload = onLoad;
  image.onerror = onLoad;
  image.src = url;
  cache.set(key, image);
}

type CameraMode = "follow" | "free" | "fit";

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
  camera: IsoCamera;
  panStart: { x: number; y: number };
}

export function IsoBoard({
  state,
  inspectTile,
  onInspect,
  visual,
  directions,
  diceRolling,
}: {
  state: GameState;
  inspectTile: number | null;
  onInspect: (tile: number) => void;
  visual: TokenVisual | null;
  directions: Record<Seat, Direction>;
  diceRolling: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [mode, setMode] = useState<CameraMode>("follow");
  const [zoom, setZoom] = useState(0.8);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [assetTick, setAssetTick] = useState(0);
  const [walkTick, setWalkTick] = useState(0);
  const [motionTick, setMotionTick] = useState(0);
  const activeKey = state.players.map((player) => player.characterId).join("|");
  const activeCharacters = useMemo(
    () => new Set(state.players.map((player) => player.characterId)),
    [activeKey],
  );

  useEffect(() => {
    if (!wrapRef.current) return;
    const element = wrapRef.current;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const onLoad = (): void => {
      if (!cancelled) setAssetTick((tick) => tick + 1);
    };
    for (const id of activeCharacters) {
      for (const direction of SPRITE_DIRECTIONS) {
        loadImage(spriteCache, `${id}-${direction}`, spriteUrl(id, direction), onLoad);
      }
    }
    for (const city of PLAYABLE_CITIES) {
      loadImage(buildingCache, city.id, assetUrl(`buildings/${city.id}.webp`), onLoad);
    }
    loadImage(changanArtCache, "base", assetUrl(CHANGAN_BASE_MAP.path), onLoad);
    loadImage(changanArtCache, "majorLandmarks", assetUrl(CHANGAN_MAJOR_LANDMARKS_PATH), onLoad);
    loadImage(changanArtCache, "corners", assetUrl(CHANGAN_CORNERS_PATH), onLoad);
    loadImage(changanArtCache, "props", assetUrl(CHANGAN_PROPS_PATH), onLoad);
    return () => {
      cancelled = true;
    };
  }, [activeCharacters]);

  useEffect(() => {
    if (!visual?.walking) {
      setWalkTick(0);
      return;
    }
    const timer = window.setInterval(() => setWalkTick((tick) => tick + 1), 110);
    return () => window.clearInterval(timer);
  }, [visual?.walking]);

  useEffect(() => {
    if (!visual?.walking) return;
    let frame = 0;
    const tick = (): void => {
      setMotionTick((value) => (value + 1) % 1_000_000);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [visual?.walking]);

  useEffect(() => {
    if (mode !== "follow") return;
    setZoom(defaultLocalZoom(size.width || 1, size.height || 1));
  }, [mode, size.width, size.height]);

  const motionProgress =
    visual?.walking &&
    visual.from !== undefined &&
    visual.from !== null &&
    visual.from !== visual.position &&
    typeof visual.startedAt === "number"
      ? Math.min(
          1,
          Math.max(0, (performance.now() - visual.startedAt) / (visual.durationMs ?? 500)),
        )
      : 1;
  const renderVisual = visual ? { ...visual, progress: motionProgress } : null;
  const focus = activeFocusPoint(state, renderVisual);
  const camera: IsoCamera = useMemo(() => {
    if (mode === "fit") return fitCamera(size.width || 1, size.height || 1);
    if (mode === "follow") return { x: focus.x, y: focus.y, zoom };
    return { x: pan.x, y: pan.y, zoom };
  }, [focus.x, focus.y, mode, pan.x, pan.y, size.height, size.width, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(size.width * dpr);
    const pixelHeight = Math.round(size.height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, size.width, size.height);
    drawIsoScene(context, {
      state,
      visual: renderVisual,
      directions,
      inspectTile,
      camera,
      width: size.width,
      height: size.height,
      images: {
        sprites: spriteCache,
        buildings: buildingCache,
        baseMap: changanArtCache.get("base"),
        majorLandmarks: changanArtCache.get("majorLandmarks"),
        corners: changanArtCache.get("corners"),
        props: changanArtCache.get("props"),
      },
      walkFrame: walkTick % 4,
    });
  }, [
    assetTick,
    camera,
    directions,
    inspectTile,
    motionTick,
    size.height,
    size.width,
    state,
    visual,
    walkTick,
  ]);

  const stopDrag = (): void => {
    dragRef.current = null;
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (mode === "fit" || event.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      camera,
      panStart: { x: camera.x, y: camera.y },
    };
    canvas.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      setMode("free");
    }
    setPan({
      x: drag.panStart.x - dx / drag.camera.zoom,
      y: drag.panStart.y - dy / drag.camera.zoom,
    });
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (!drag.moved) {
      const rect = canvas?.getBoundingClientRect();
      if (rect) {
        const tile = tileAtScreen(
          event.clientX - rect.left,
          event.clientY - rect.top,
          size.width,
          size.height,
          drag.camera,
        );
        if (tile !== null) onInspect(tile);
      }
    }
    stopDrag();
  };

  const zoomBy = (factor: number): void => {
    if (mode === "fit") {
      setMode("follow");
      setZoom(defaultLocalZoom(size.width || 1, size.height || 1));
      return;
    }
    setZoom((current) => clampZoom(current * factor));
  };

  const followCurrent = (): void => {
    setMode("follow");
    setZoom(defaultLocalZoom(size.width || 1, size.height || 1));
  };

  const lastRoll = state.lastRoll;
  const inspected = inspectTile !== null ? TILE_BY_INDEX[inspectTile] : null;

  return (
    <div className="dw-board dw-iso" ref={wrapRef} data-testid="board">
      <canvas
        ref={canvasRef}
        className={`dw-iso__canvas dw-iso__canvas--${mode}`}
        role="application"
        aria-label="45 度等距长安棋盘，拖动可查看，点击道路或路边地块查看街坊信息"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={stopDrag}
      />
      <div className="dw-iso__hud">
        <p className="dw-iso__tile" aria-live="polite">
          {inspected ? (
            <>
              <strong>{inspected.name}</strong>
              <span>
                {inspected.kind === "property" && inspected.wardId
                  ? (WARD_BY_ID[inspected.wardId]?.name ?? "长安")
                  : "四角节点"}
              </span>
            </>
          ) : (
            <span>第 {state.round} 轮</span>
          )}
        </p>
        <div className="dw-iso__dice" aria-label="骰子">
          <Dice
            value={lastRoll?.dice[0] ?? null}
            rolling={diceRolling}
            label="第一枚骰子"
          />
          <Dice
            value={lastRoll?.dice[1] ?? null}
            rolling={diceRolling}
            label="第二枚骰子"
          />
        </div>
        <div className="dw-iso__controls" role="group" aria-label="棋盘镜头">
          <button
            type="button"
            className="dw-iso__btn"
            onClick={() => zoomBy(1.18)}
            aria-label="放大棋盘"
            data-action="zoom-in"
          >
            ＋
          </button>
          <button
            type="button"
            className="dw-iso__btn"
            onClick={() => zoomBy(1 / 1.18)}
            aria-label="缩小棋盘"
            data-action="zoom-out"
          >
            －
          </button>
          <button
            type="button"
            className={`dw-iso__btn dw-iso__btn--text ${mode === "follow" ? "is-active" : ""}`}
            aria-pressed={mode === "follow"}
            onClick={followCurrent}
            data-action="follow"
          >
            跟随
          </button>
          <button
            type="button"
            className={`dw-iso__btn dw-iso__btn--text ${mode === "fit" ? "is-active" : ""}`}
            aria-pressed={mode === "fit"}
            onClick={() => setMode("fit")}
            data-action="fit"
          >
            全图
          </button>
        </div>
      </div>
      <p className="dw-iso__hint">拖动查看 · 点击道路或地块</p>
    </div>
  );
}

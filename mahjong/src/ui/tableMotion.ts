import type { MotionEvent } from "../core/motion";
import type { TileId } from "../core/tiles";
import type { Seat } from "../core/types";

export type BoardPosition = "top" | "right" | "bottom" | "left";

export interface MotionAnchor {
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotate: number;
}

export type MotionSources =
  | { kind: "discard"; hand: MotionAnchor[] }
  | { kind: "claim"; river: MotionAnchor; hand: MotionAnchor[] }
  | { kind: "kong"; hand: MotionAnchor[] }
  | { kind: "kong-attempt" }
  | { kind: "draw"; wall: MotionAnchor }
  | { kind: "flower"; wall: MotionAnchor; clone: HTMLElement | null }
  | { kind: "win" }
  | { kind: "draw-end" }
  | { kind: "pending" };

export interface MotionPlayback {
  done: Promise<void>;
  /** 中断动画并恢复被隐藏的目标。 */
  cancel: () => void;
}

/** 停在屏幕中央、等待鸣牌/和牌或飞回牌河的大号弃牌。 */
export interface CenterDiscard {
  element: HTMLElement;
  /** 中央大牌当前的位置与尺寸（普通牌的两倍）。 */
  anchor: MotionAnchor;
  /** 牌河里的原牌，保持隐藏直到飞回。 */
  target: HTMLElement | null;
  targetVisibility: string;
  seat: Seat;
  tile: TileId;
  normalWidth: number;
  normalHeight: number;
  /** 取消中央展示并恢复牌河里的牌。 */
  cancel: () => void;
}

/** 根据人类座位换算四个屏幕方向。 */
export function seatPosition(seat: Seat, humanSeat: Seat | null): BoardPosition {
  const relative = (seat - (humanSeat ?? 0) + 4) % 4;
  return (["bottom", "right", "top", "left"] as const)[relative as 0 | 1 | 2 | 3];
}

/** 每一步动画停留的毫秒数；界面在动画结束前不会推进下一步。 */
export function motionDurationFor(event: MotionEvent): number {
  switch (event.kind) {
    case "discard":
      return 340;
    case "claim":
      return 420;
    case "kong":
      return 380;
    case "kong-attempt":
      return 260;
    case "draw":
      return 300;
    case "flower":
      return 220;
    case "win":
      return 520;
    case "draw-end":
      return 460;
    case "pending":
      return 90;
  }
}

function parseRotate(value: string): number {
  if (!value || value === "none") return 0;
  const match = /(-?[\d.]+)(deg|rad|grad|turn)/.exec(value);
  if (!match) return 0;
  const amount = Number(match[1]);
  switch (match[2]) {
    case "rad":
      return (amount * 180) / Math.PI;
    case "grad":
      return amount * 0.9;
    case "turn":
      return amount * 360;
    default:
      return amount;
  }
}

function all(selector: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(selector));
}

function first(selector: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector);
}

function anchorOfElement(element: Element | null): MotionAnchor | null {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const width = Number.parseFloat(style.width) || rect.width;
  const height = Number.parseFloat(style.height) || rect.height;
  return {
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
    width,
    height,
    rotate: parseRotate(style.getPropertyValue("rotate")),
  };
}

function fallbackAnchor(selector: string): MotionAnchor {
  const direct = anchorOfElement(first(selector)) ?? anchorOfElement(first(".mj-table"));
  if (direct) return direct;
  return {
    cx: window.innerWidth / 2,
    cy: window.innerHeight / 2,
    width: 24,
    height: 32,
    rotate: 0,
  };
}

function handContainerSelector(position: BoardPosition): string {
  return position === "bottom" ? ".mj-own .mj-hand" : `.mj-standing-hands--${position}`;
}

function riverSelector(position: BoardPosition): string {
  return position === "bottom"
    ? ".mj-own__river .mj-river"
    : `.mj-zone--${position} .mj-river`;
}

function chipSelector(position: BoardPosition): string {
  return `.mj-player-chip--${position}`;
}

function captureHandAnchors(
  seat: Seat,
  tiles: TileId[],
  humanSeat: Seat | null,
): MotionAnchor[] {
  if (tiles.length === 0) return [];
  const position = seatPosition(seat, humanSeat);
  if (position === "bottom") {
    const buttons = all(".mj-own .mj-hand .mj-tile");
    const used = new Set<Element>();
    return tiles.map((tile) => {
      const candidates = buttons.filter(
        (element) => !used.has(element) && element.getAttribute("data-tile") === tile,
      );
      const chosen = candidates[candidates.length - 1] ?? null;
      if (chosen) used.add(chosen);
      return anchorOfElement(chosen) ?? fallbackAnchor(".mj-own .mj-hand");
    });
  }
  const cards = all(`.mj-standing-hands--${position} .mj-standing`);
  const fallback = fallbackAnchor(`.mj-standing-hands--${position}`);
  return tiles.map((_, index) => {
    const card = cards[cards.length - 1 - index] ?? null;
    return anchorOfElement(card) ?? fallback;
  });
}

function captureRiverAnchor(seat: Seat, humanSeat: Seat | null): MotionAnchor {
  const position = seatPosition(seat, humanSeat);
  const tiles = all(`${riverSelector(position)} .mj-river__slot .mj-tile`);
  return (
    anchorOfElement(tiles[tiles.length - 1] ?? null) ??
    fallbackAnchor(riverSelector(position))
  );
}

function lastWallStack(): HTMLElement | null {
  const groupA = all(".mj-wall-group--a .mj-wall-stack");
  const groupB = all(".mj-wall-group--b .mj-wall-stack");
  return groupA[groupA.length - 1] ?? groupB[groupB.length - 1] ?? null;
}

function captureWallAnchor(): MotionAnchor {
  const stack = lastWallStack();
  const direct = anchorOfElement(stack);
  if (direct) return direct;
  return (
    anchorOfElement(first(".mj-wall-group--a")) ??
    anchorOfElement(first(".mj-wall-group--b")) ??
    fallbackAnchor(".mj-table")
  );
}

/** 在应用新状态前，抓取动作起点。 */
export function captureMotionSources(
  event: MotionEvent,
  humanSeat: Seat | null,
): MotionSources {
  switch (event.kind) {
    case "discard":
      return {
        kind: "discard",
        hand: captureHandAnchors(event.seat, [event.tile], humanSeat),
      };
    case "claim":
      return {
        kind: "claim",
        river: captureRiverAnchor(event.fromSeat, humanSeat),
        hand: captureHandAnchors(event.seat, event.handTiles, humanSeat),
      };
    case "kong":
      return {
        kind: "kong",
        hand: captureHandAnchors(event.seat, event.handTiles, humanSeat),
      };
    case "draw":
      return { kind: "draw", wall: captureWallAnchor() };
    case "flower": {
      const stack = lastWallStack();
      return {
        kind: "flower",
        wall: captureWallAnchor(),
        clone: stack ? prepareClone(stack, "flower") : null,
      };
    }
    case "kong-attempt":
      return { kind: "kong-attempt" };
    case "win":
      return { kind: "win" };
    case "draw-end":
      return { kind: "draw-end" };
    case "pending":
      return { kind: "pending" };
  }
}

function copyVisualStyle(from: HTMLElement, to: HTMLElement): void {
  const style = getComputedStyle(from);
  const properties = [
    "backgroundImage",
    "backgroundColor",
    "backgroundSize",
    "backgroundPosition",
    "backgroundRepeat",
    "backgroundClip",
    "borderTopWidth",
    "borderRightWidth",
    "borderBottomWidth",
    "borderLeftWidth",
    "borderStyle",
    "borderColor",
    "borderRadius",
    "boxShadow",
    "padding",
    "color",
    "opacity",
    "filter",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "lineHeight",
    "letterSpacing",
  ] as const;
  for (const property of properties) {
    const value = style.getPropertyValue(
      property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
    );
    if (value) to.style.setProperty(
      property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
      value,
    );
  }
}

/** 克隆一个可见元素的外观，脱离原来的裁切和旋转上下文。 */
function prepareClone(element: HTMLElement, motionKind: string): HTMLElement {
  const clone = document.createElement("span");
  clone.className = element.className;
  clone.innerHTML = element.innerHTML;
  clone.classList.remove("mj-tile--button", "is-selected", "is-dragging");
  clone.setAttribute("aria-hidden", "true");
  clone.setAttribute("data-motion-clone", motionKind);
  clone.style.position = "absolute";
  clone.style.margin = "0";
  clone.style.flex = "0 0 auto";
  clone.style.pointerEvents = "none";
  clone.style.transition = "none";
  clone.style.animation = "none";
  clone.style.transformOrigin = "center center";
  clone.style.visibility = "visible";
  clone.style.zIndex = "1";
  copyVisualStyle(element, clone);
  return clone;
}

function landingPulse(element: HTMLElement): void {
  try {
    element.animate(
      [{ transform: "scale(1.06)" }, { transform: "scale(1)" }],
      { duration: 160, easing: "ease-out" },
    );
  } catch {
    /* WebView 不支持 WAAPI 时保持静止 */
  }
}

function emphasisPulse(element: HTMLElement, duration: number): void {
  try {
    element.animate(
      [
        { transform: "scale(1)", filter: "brightness(1)" },
        { transform: "scale(1.16)", filter: "brightness(1.45)" },
        { transform: "scale(1)", filter: "brightness(1)" },
      ],
      { duration, easing: "ease-out" },
    );
  } catch {
    /* WebView 不支持 WAAPI 时保持静止 */
  }
}

function findWinningTile(
  event: Extract<MotionEvent, { kind: "win" }>,
  humanSeat: Seat | null,
): HTMLElement | null {
  if (event.winKind === "self-draw") {
    const position = seatPosition(event.winner, humanSeat);
    if (position === "bottom") {
      const buttons = all(".mj-own .mj-hand .mj-tile").filter(
        (element) => element.getAttribute("data-tile") === event.tile,
      );
      return buttons[buttons.length - 1] ?? null;
    }
    const cards = all(`.mj-standing-hands--${position} .mj-standing`);
    return cards[cards.length - 1] ?? null;
  }
  if (event.fromSeat === null) return null;
  const position = seatPosition(event.fromSeat, humanSeat);
  if (event.winKind === "ron") {
    const tiles = all(`${riverSelector(position)} .mj-river__slot .mj-tile`);
    return tiles[tiles.length - 1] ?? null;
  }
  if (position === "bottom") {
    const buttons = all(".mj-own .mj-hand .mj-tile").filter(
      (element) => element.getAttribute("data-tile") === event.tile,
    );
    return buttons[buttons.length - 1] ?? null;
  }
  const cards = all(`.mj-standing-hands--${position} .mj-standing`);
  return cards[cards.length - 1] ?? null;
}

/** 弃牌点和时，把中央大牌送到和牌玩家手牌区的落点。 */
function winnerHandAnchor(
  winner: Seat,
  humanSeat: Seat | null,
  width: number,
  height: number,
): MotionAnchor | null {
  const position = seatPosition(winner, humanSeat);
  const selector =
    position === "bottom" ? ".mj-own .mj-hand" : `.mj-standing-hands--${position}`;
  const container = first(selector);
  if (!container) return null;
  const rect = container.getBoundingClientRect();
  return {
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
    width,
    height,
    rotate: 0,
  };
}

/**
 * 在已经应用新状态之后播放一个步骤的动画，并在完成后恢复被隐藏的目标。
 * 返回中断函数，供新局、续玩或组件卸载时立即清理。
 */
export function playMotionStep(
  event: MotionEvent,
  sources: MotionSources,
  humanSeat: Seat | null,
  layer: HTMLElement,
  centerDiscard: CenterDiscard | null = null,
): MotionPlayback {
  const duration = motionDurationFor(event);
  const hidden = new Map<HTMLElement, string>();
  const clones: HTMLElement[] = [];
  let timer = 0;
  let finished = false;
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  const hide = (element: HTMLElement): void => {
    if (hidden.has(element)) return;
    hidden.set(element, element.style.visibility);
    element.style.visibility = "hidden";
  };

  const addFlight = (
    clone: HTMLElement,
    source: MotionAnchor,
    destination: MotionAnchor,
    target?: HTMLElement,
  ): void => {
    clone.style.left = `${destination.cx - destination.width / 2}px`;
    clone.style.top = `${destination.cy - destination.height / 2}px`;
    clone.style.width = `${destination.width}px`;
    clone.style.height = `${destination.height}px`;
    const dx = source.cx - destination.cx;
    const dy = source.cy - destination.cy;
    const sx = destination.width === 0 ? 1 : source.width / destination.width;
    const sy = destination.height === 0 ? 1 : source.height / destination.height;
    const delta = ((destination.rotate - source.rotate + 540) % 360) - 180;
    const endRotate = source.rotate + delta;
    const start = `translate(${dx}px, ${dy}px) rotate(${source.rotate}deg) scale(${sx}, ${sy})`;
    const end = `translate(0px, 0px) rotate(${endRotate}deg) scale(1, 1)`;
    clone.style.transform = start;
    layer.appendChild(clone);
    clones.push(clone);
    if (target) hide(target);
    try {
      clone.animate(
        [{ transform: start }, { transform: end }],
        {
          duration,
          easing: "cubic-bezier(0.2, 0.72, 0.2, 1)",
          fill: "both",
        },
      );
    } catch {
      clone.style.transform = end;
    }
  };

  const addTargetFlight = (
    target: HTMLElement | null,
    source: MotionAnchor | undefined,
    fallbackSource?: MotionAnchor,
  ): void => {
    if (!target) return;
    const destination = anchorOfElement(target);
    if (!destination) return;
    const clone = prepareClone(target, event.kind);
    addFlight(clone, source ?? fallbackSource ?? destination, destination, target);
  };

  const meldTargets = (meldId: number): HTMLElement[] => {
    const meld = first(`.mj-meld[data-meld-id="${meldId}"]`);
    if (!meld) return [];
    return Array.from(meld.querySelectorAll<HTMLElement>(".mj-meld__tiles .mj-tile"));
  };

  const addCenterToElement = (kind: "claim", target: HTMLElement | null): void => {
    if (!centerDiscard || !target) return;
    const destination = anchorOfElement(target);
    if (!destination) return;
    centerDiscard.element.setAttribute("data-motion-clone", kind);
    addFlight(centerDiscard.element, centerDiscard.anchor, destination, target);
  };

  const addCenterToAnchor = (kind: "win", destination: MotionAnchor): void => {
    if (!centerDiscard) return;
    centerDiscard.element.setAttribute("data-motion-clone", kind);
    addFlight(centerDiscard.element, centerDiscard.anchor, destination);
  };

  const returnCenterToRiver = (): void => {
    if (!centerDiscard) return;
    const position = seatPosition(centerDiscard.seat, humanSeat);
    const tiles = all(`${riverSelector(position)} .mj-river__slot .mj-tile`);
    const target =
      tiles[tiles.length - 1] ??
      (centerDiscard.target?.isConnected ? centerDiscard.target : null);
    if (!target) return;
    const destination = anchorOfElement(target);
    if (!destination) return;
    centerDiscard.element.setAttribute("data-motion-clone", "discard");
    addFlight(centerDiscard.element, centerDiscard.anchor, destination, target);
    // 牌河里的原牌在中央展示期间已被隐藏，飞回时保持隐藏并在本步结束时恢复。
    hidden.set(target, centerDiscard.targetVisibility);
  };

  const runFlights = (): void => {
    if (
      centerDiscard &&
      event.kind !== "claim" &&
      event.kind !== "win" &&
      event.kind !== "pending"
    ) {
      returnCenterToRiver();
    }
    switch (event.kind) {
      case "discard": {
        if (sources.kind !== "discard") return;
        const position = seatPosition(event.seat, humanSeat);
        const tiles = all(`${riverSelector(position)} .mj-river__slot .mj-tile`);
        addTargetFlight(
          tiles[tiles.length - 1] ?? null,
          sources.hand[0],
          fallbackAnchor(handContainerSelector(position)),
        );
        return;
      }
      case "claim": {
        if (sources.kind !== "claim") return;
        const targets = meldTargets(event.meldId);
        let handIndex = 0;
        targets.forEach((target, index) => {
          if (index === event.claimedIndex) {
            if (centerDiscard) {
              addCenterToElement("claim", target);
            } else {
              addTargetFlight(target, sources.river);
            }
          } else {
            addTargetFlight(target, sources.hand[handIndex]);
            handIndex += 1;
          }
        });
        return;
      }
      case "kong": {
        if (sources.kind !== "kong") return;
        const targets = meldTargets(event.meldId);
        if (event.kongKind === "added") {
          const index = event.addedIndex ?? targets.length - 1;
          addTargetFlight(targets[index] ?? null, sources.hand[0]);
        } else {
          targets.forEach((target, index) => {
            addTargetFlight(target, sources.hand[index]);
          });
        }
        return;
      }
      case "draw": {
        if (sources.kind !== "draw") return;
        const position = seatPosition(event.seat, humanSeat);
        if (position === "bottom") {
          const drawn = first(".mj-own .mj-hand .mj-tile.is-drawn");
          const fallback = first(".mj-own .mj-hand .mj-tile:last-child");
          addTargetFlight(
            (drawn ?? fallback) as HTMLElement | null,
            sources.wall,
            fallbackAnchor(".mj-own .mj-hand"),
          );
        } else {
          const cards = all(`.mj-standing-hands--${position} .mj-standing`);
          addTargetFlight(
            cards[cards.length - 1] ?? null,
            sources.wall,
            fallbackAnchor(`.mj-standing-hands--${position}`),
          );
        }
        return;
      }
      case "flower": {
        if (sources.kind !== "flower" || !sources.clone) return;
        const position = seatPosition(event.seat, humanSeat);
        const chip = anchorOfElement(first(chipSelector(position)));
        if (!chip) return;
        const destination = {
          cx: chip.cx,
          cy: chip.cy,
          width: sources.wall.width,
          height: sources.wall.height,
          rotate: 0,
        };
        addFlight(sources.clone, sources.wall, destination);
        const chipElement = first(chipSelector(position));
        if (chipElement) emphasisPulse(chipElement, duration);
        return;
      }
      case "kong-attempt": {
        const meld = first(`.mj-meld[data-meld-id="${event.meldId}"]`);
        if (meld) emphasisPulse(meld, duration);
        return;
      }
      case "win": {
        if (centerDiscard && event.winKind !== "self-draw") {
          const destination = winnerHandAnchor(
            event.winner,
            humanSeat,
            centerDiscard.normalWidth,
            centerDiscard.normalHeight,
          );
          if (destination) {
            addCenterToAnchor("win", destination);
            const chip = first(chipSelector(seatPosition(event.winner, humanSeat)));
            if (chip) emphasisPulse(chip, duration);
          }
          return;
        }
        if (centerDiscard) returnCenterToRiver();
        const winning = findWinningTile(event, humanSeat);
        if (winning) emphasisPulse(winning, duration);
        return;
      }
      case "draw-end":
      case "pending":
        return;
    }
  };

  layer.setAttribute("data-motion-kind", event.kind);
  try {
    runFlights();
  } catch {
    /* 动画失败不影响规则推进 */
  }

  const finish = (normal: boolean): void => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    if (layer.getAttribute("data-motion-kind") === event.kind) {
      layer.removeAttribute("data-motion-kind");
    }
    for (const clone of clones) clone.remove();
    clones.length = 0;
    for (const [element, visibility] of hidden) {
      element.style.visibility = visibility;
      if (normal) landingPulse(element);
    }
    hidden.clear();
    resolveDone();
  };

  timer = window.setTimeout(() => finish(true), duration);
  return {
    done,
    cancel: () => finish(false),
  };
}

/**
 * 打出的牌先放大到两倍飞到屏幕正中央；牌河里的原牌暂时隐藏，
 * 等下一步决定是飞向鸣牌/和牌玩家，还是飞回牌河。
 */
export function playDiscardToCenter(
  event: Extract<MotionEvent, { kind: "discard" }>,
  sources: MotionSources,
  humanSeat: Seat | null,
  layer: HTMLElement,
): { playback: MotionPlayback; center: CenterDiscard | null } {
  const duration = motionDurationFor(event);
  const position = seatPosition(event.seat, humanSeat);
  const riverTiles = all(`${riverSelector(position)} .mj-river__slot .mj-tile`);
  const target = riverTiles[riverTiles.length - 1] ?? null;
  if (!target) {
    return {
      playback: { done: Promise.resolve(), cancel: () => {} },
      center: null,
    };
  }
  const targetRect = target.getBoundingClientRect();
  const river = target.closest(".mj-river");
  const fitScale = river
    ? Number.parseFloat(getComputedStyle(river).getPropertyValue("--river-fit-scale"))
    : 1;
  const scale = Number.isFinite(fitScale) && fitScale > 0 ? fitScale : 1;
  const targetRotate = parseRotate(getComputedStyle(target).rotate);
  const sideways = Math.abs(Math.round(targetRotate)) % 180 === 90;
  const normalWidth = Math.max(
    1,
    (sideways ? targetRect.height : targetRect.width) / scale,
  );
  const normalHeight = Math.max(
    1,
    (sideways ? targetRect.width : targetRect.height) / scale,
  );
  const layerRect = layer.getBoundingClientRect();
  const centerWidth = normalWidth * 2;
  const centerHeight = normalHeight * 2;
  const centerAnchor: MotionAnchor = {
    cx: layerRect.left + layerRect.width / 2,
    cy: layerRect.top + layerRect.height / 2,
    width: centerWidth,
    height: centerHeight,
    rotate: 0,
  };
  const source = sources.kind === "discard" ? sources.hand[0] : undefined;
  const from = source ?? fallbackAnchor(handContainerSelector(position));
  const element = prepareClone(target, "discard");
  element.style.left = `${centerAnchor.cx - centerWidth / 2}px`;
  element.style.top = `${centerAnchor.cy - centerHeight / 2}px`;
  element.style.width = `${centerWidth}px`;
  element.style.height = `${centerHeight}px`;
  element.style.transformOrigin = "center center";
  const targetVisibility = target.style.visibility;
  target.style.visibility = "hidden";
  const dx = from.cx - centerAnchor.cx;
  const dy = from.cy - centerAnchor.cy;
  const sx = centerWidth === 0 ? 1 : from.width / centerWidth;
  const sy = centerHeight === 0 ? 1 : from.height / centerHeight;
  const start = `translate(${dx}px, ${dy}px) rotate(${from.rotate}deg) scale(${sx}, ${sy})`;
  const end = "translate(0px, 0px) rotate(0deg) scale(1, 1)";
  element.style.transform = start;
  layer.setAttribute("data-motion-kind", event.kind);
  layer.appendChild(element);
  let animation: Animation | null = null;
  try {
    animation = element.animate([{ transform: start }, { transform: end }], {
      duration,
      easing: "cubic-bezier(0.2, 0.72, 0.2, 1)",
      fill: "both",
    });
  } catch {
    element.style.transform = "";
  }
  let timer = 0;
  let removed = false;
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const clearFlight = (): void => {
    if (animation) {
      animation.cancel();
      animation = null;
    }
    element.style.transform = "";
  };
  const cleanupCenter = (): void => {
    if (removed) return;
    removed = true;
    window.clearTimeout(timer);
    clearFlight();
    element.remove();
    if (target.isConnected) target.style.visibility = targetVisibility;
    if (layer.getAttribute("data-motion-kind") === event.kind) {
      layer.removeAttribute("data-motion-kind");
    }
    resolveDone();
  };
  timer = window.setTimeout(() => {
    if (removed) return;
    clearFlight();
    if (layer.getAttribute("data-motion-kind") === event.kind) {
      layer.removeAttribute("data-motion-kind");
    }
    resolveDone();
  }, duration);
  return {
    center: {
      element,
      anchor: centerAnchor,
      target,
      targetVisibility,
      seat: event.seat,
      tile: event.tile,
      normalWidth,
      normalHeight,
      cancel: cleanupCenter,
    },
    playback: { done, cancel: cleanupCenter },
  };
}

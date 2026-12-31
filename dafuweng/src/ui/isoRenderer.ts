import {
  TILE_BY_INDEX,
  WARD_BY_ID,
  type BuildingType,
  type TileDef,
} from "../core/board";
import {
  MAP_CELLS,
  MAJOR_ZONES,
  SITE_CELLS,
  majorZone,
  mapGridBounds,
  siteMapPosition,
  tileMapPosition,
} from "../core/map";
import { GOD_GLYPHS, GOD_COLORS, activeGods } from "../core/gods";
import type { Direction, GameState, Seat } from "../core/types";
import {
  CHANGAN_BASE_MAP,
  cornerFrameIndex,
  majorLandmarkFrameIndex,
  propFrameIndex,
} from "./artAssets";
import { CHANGAN_ZONE_PROPS } from "./scenery";
import { seatColor } from "./theme";

export interface IsoCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface TokenVisual {
  seat: Seat;
  position: number;
  /** 当前一步的起点格；为空表示静止在 position。 */
  from?: number | null;
  direction: Direction;
  walking: boolean;
  /** 本步开始时间（performance.now），由 App 提供。 */
  startedAt?: number;
  /** 本步时长（毫秒），默认 500。 */
  durationMs?: number;
  /** 0–1 的步内进度，由 IsoBoard 在渲染时注入。 */
  progress?: number;
}

export interface IsoRenderImages {
  sprites: Map<string, HTMLImageElement>;
  buildings: Map<string, HTMLImageElement>;
  baseMap?: HTMLImageElement;
  majorLandmarks?: HTMLImageElement;
  corners?: HTMLImageElement;
  props?: HTMLImageElement;
}

export interface IsoRenderInput {
  state: GameState;
  visual: TokenVisual | null;
  directions: Record<Seat, Direction>;
  inspectTile: number | null;
  camera: IsoCamera;
  width: number;
  height: number;
  images: IsoRenderImages;
  walkFrame: number;
}

export const ISO_TILE_W = 160;
export const ISO_TILE_H = 80;
export const ISO_TILE_DEPTH = 15;
export const ISO_BUILDING_FRAME_W = 192;
export const ISO_BUILDING_FRAME_H = 224;
export const ISO_BUILDING_ANCHOR_X = 96;
export const ISO_BUILDING_ANCHOR_Y = 206;
export const ISO_TOKEN_FRAME_W = 128;
export const ISO_TOKEN_FRAME_H = 192;
export const ISO_TOKEN_W = 84;
export const ISO_TOKEN_H = 126;
export const ISO_TOKEN_FEET_Y = (177 / ISO_TOKEN_FRAME_H) * ISO_TOKEN_H;

const HALF_W = ISO_TILE_W / 2;
const HALF_H = ISO_TILE_H / 2;
const TOKEN_CLUSTER: Array<Array<{ x: number; y: number }>> = [
  [{ x: 0, y: 0 }],
  [
    { x: -38, y: -8 },
    { x: 38, y: 8 },
  ],
  [
    { x: -40, y: -9 },
    { x: 40, y: -9 },
    { x: 0, y: 13 },
  ],
  [
    { x: -40, y: -12 },
    { x: 40, y: -12 },
    { x: -40, y: 13 },
    { x: 40, y: 13 },
  ],
];

// 不规则的岛岸，按格子坐标给出；渲染时投影成等距多边形。
const ISLAND_GRID: readonly [number, number][] = [
  [-4, -5],
  [13, -5],
  [17, 0],
  [17, 9],
  [13, 13],
  [-1, 13],
  [-6, 8],
  [-6, 1],
];

const ISLAND_WORLD = ISLAND_GRID.map(([x, y]) => worldFromGrid(x, y));
const ISLAND_BORDER: readonly [number, number][] = [
  [-1, -3],
  [11, -3],
  [14, 0],
  [14, 7],
  [11, 10],
  [1, 10],
  [-3, 7],
  [-3, 2],
];

const BUILDING_TYPE_ORDER: Record<BuildingType, number> = {
  house: 0,
  shop: 1,
  tower: 2,
  temple: 3,
  major: 4,
};
const BORDER_WORLD = ISLAND_BORDER.map(([x, y]) => worldFromGrid(x, y));

export function worldFromGrid(x: number, y: number): { x: number; y: number } {
  return { x: (x - y) * HALF_W, y: (x + y) * HALF_H };
}

export function tileWorld(tile: number): { x: number; y: number } {
  const { x, y } = tileMapPosition(tile);
  return worldFromGrid(x, y);
}

export function siteWorld(tile: number): { x: number; y: number } {
  const { x, y } = siteMapPosition(tile);
  return worldFromGrid(x, y);
}

export function gridWorldTile(x: number, y: number): { x: number; y: number } {
  return worldFromGrid(x, y);
}

export function screenToWorld(
  screenX: number,
  screenY: number,
  width: number,
  height: number,
  camera: IsoCamera,
): { x: number; y: number } {
  return {
    x: camera.x + (screenX - width / 2) / camera.zoom,
    y: camera.y + (screenY - height / 2) / camera.zoom,
  };
}

export function worldToScreen(
  x: number,
  y: number,
  width: number,
  height: number,
  camera: IsoCamera,
): { x: number; y: number } {
  return {
    x: (x - camera.x) * camera.zoom + width / 2,
    y: (y - camera.y) * camera.zoom + height / 2,
  };
}

export function tileAtWorld(wx: number, wy: number): number | null {
  for (const cell of SITE_CELLS) {
    const center = worldFromGrid(cell.x, cell.y);
    const manhattan = Math.abs(wx - center.x) / HALF_W + Math.abs(wy - center.y) / HALF_H;
    if (manhattan <= 1) return cell.tile;
  }
  for (const cell of MAP_CELLS) {
    const center = worldFromGrid(cell.x, cell.y);
    const manhattan = Math.abs(wx - center.x) / HALF_W + Math.abs(wy - center.y) / HALF_H;
    if (manhattan <= 1) return cell.tile;
  }
  return null;
}

export function tileAtScreen(
  screenX: number,
  screenY: number,
  width: number,
  height: number,
  camera: IsoCamera,
): number | null {
  const world = screenToWorld(screenX, screenY, width, height, camera);
  return tileAtWorld(world.x, world.y);
}

export const ISO_FIT_BOUNDS = (() => {
  const bounds = mapGridBounds();
  return {
    xMin: (bounds.minX - bounds.maxY) * HALF_W - 130,
    xMax: (bounds.maxX - bounds.minY) * HALF_W + 130,
    yMin: (bounds.minX + bounds.minY) * HALF_H - 360,
    yMax: (bounds.maxX + bounds.maxY) * HALF_H + 110,
  };
})();

export const ISO_WORLD_CENTER = {
  x: (ISO_FIT_BOUNDS.xMin + ISO_FIT_BOUNDS.xMax) / 2,
  y: (ISO_FIT_BOUNDS.yMin + ISO_FIT_BOUNDS.yMax) / 2,
};

export function fitCamera(width: number, height: number): IsoCamera {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const zoom = Math.min(
    w / (ISO_FIT_BOUNDS.xMax - ISO_FIT_BOUNDS.xMin),
    h / (ISO_FIT_BOUNDS.yMax - ISO_FIT_BOUNDS.yMin),
  );
  return { x: ISO_WORLD_CENTER.x, y: ISO_WORLD_CENTER.y, zoom: Math.max(0.08, zoom * 0.94) };
}

export function defaultLocalZoom(width: number, height: number): number {
  return clampZoom(Math.min(width / 690, height / 420));
}

export function clampZoom(zoom: number): number {
  return Math.max(0.42, Math.min(1.25, zoom));
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function activeFocusPoint(state: GameState, visual: TokenVisual | null): { x: number; y: number } {
  const current = state.players[state.current];
  if (
    visual &&
    visual.seat === state.current &&
    visual.from !== undefined &&
    visual.from !== null &&
    visual.from !== visual.position
  ) {
    const from = tileWorld(visual.from);
    const to = tileWorld(visual.position);
    const progress = clamp01(visual.progress ?? 1);
    // 镜头与人物同步插值，避免每格瞬移。
    return {
      x: from.x + (to.x - from.x) * progress,
      y: from.y + (to.y - from.y) * progress - 28,
    };
  }
  const position = visual && visual.seat === state.current ? visual.position : current.position;
  const world = tileWorld(position);
  // 镜头略向下看，让当前角色落在骰子下方的画面中心。
  return { x: world.x, y: world.y - 28 };
}

function mix(a: string, b: string, amount: number): string {
  const parse = (color: string) => {
    if (color.startsWith("rgb(")) {
      return color
        .slice(4, -1)
        .split(",")
        .map((part) => Number(part.trim()));
    }
    const value = color.replace("#", "");
    return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
  };
  const left = parse(a);
  const right = parse(b);
  return `rgb(${Math.round(left[0] + (right[0] - left[0]) * amount)}, ${Math.round(
    left[1] + (right[1] - left[1]) * amount,
  )}, ${Math.round(left[2] + (right[2] - left[2]) * amount)})`;
}

function alpha(color: string, opacity: number): string {
  if (color.startsWith("#")) {
    return `${color}${Math.round(opacity * 255).toString(16).padStart(2, "0")}`;
  }
  const rgb = color.match(/^rgb\(([^)]+)\)$/);
  return rgb ? `rgba(${rgb[1]}, ${opacity})` : color;
}

function isImageReady(image: HTMLImageElement | undefined): image is HTMLImageElement {
  return Boolean(image && image.complete && image.naturalWidth > 0);
}

function diamondPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function tileDiamond(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  diamondPath(ctx, x, y, ISO_TILE_W, ISO_TILE_H);
}

function drawRoad(ctx: CanvasRenderingContext2D): void {
  const centers = MAP_CELLS.map((cell) => tileWorld(cell.tile));
  const trace = (): void => {
    ctx.beginPath();
    centers.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.save();
  ctx.translate(0, 13);
  trace();
  ctx.strokeStyle = "rgba(3, 8, 8, 0.34)";
  ctx.lineWidth = 110;
  ctx.stroke();
  ctx.restore();
  trace();
  ctx.strokeStyle = "#392b20";
  ctx.lineWidth = 96;
  ctx.stroke();
  trace();
  ctx.strokeStyle = "#8b7b61";
  ctx.lineWidth = 78;
  ctx.stroke();
  trace();
  ctx.strokeStyle = "rgba(54, 43, 31, 0.28)";
  ctx.lineWidth = 62;
  ctx.stroke();
  ctx.setLineDash([15, 19]);
  trace();
  ctx.strokeStyle = "rgba(246, 229, 189, 0.34)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawRoadNodes(ctx);
}

function drawRoadNodes(ctx: CanvasRenderingContext2D): void {
  // 道路节点：给每个行走格一个石质驿站标记，方便对应到路边地块。
  for (const cell of MAP_CELLS) {
    const tile = TILE_BY_INDEX[cell.tile];
    if (!tile) continue;
    const center = tileWorld(cell.tile);
    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, 19, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(86, 73, 54, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(238, 213, 158, 0.42)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#dfcda2";
    ctx.font = '600 13px "Noto Serif CJK SC", "Songti SC", "STSong", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tile.glyph, center.x, center.y + 1);
    ctx.restore();
  }
}

function siteGroundFill(
  tile: TileDef,
  property: { owner: Seat; level: number } | undefined,
): string {
  if (tile.kind === "property" && tile.cityId) {
    const ward = tile.wardId ? WARD_BY_ID[tile.wardId] : null;
    const base = mix(ward?.color ?? "#c64b39", "#efdfba", property ? 0.7 : 0.78);
    return property ? mix(base, seatColor(property.owner), 0.16) : base;
  }
  if (tile.kind === "jail") return "#59615d";
  if (tile.kind === "tax") return "#9a5a48";
  if (tile.kind === "event") return "#a97a45";
  return "#b28c55";
}

function drawSiteGround(
  ctx: CanvasRenderingContext2D,
  tile: TileDef,
  fill: string,
): void {
  const world = siteWorld(tile.index);
  const top = fill;
  const left = mix(fill, "#14110c", 0.48);
  const right = mix(fill, "#14110c", 0.32);
  // 前侧壁：等距视角只露出左下与右下两面。
  ctx.beginPath();
  ctx.moveTo(world.x - HALF_W, world.y);
  ctx.lineTo(world.x, world.y + HALF_H);
  ctx.lineTo(world.x, world.y + HALF_H + ISO_TILE_DEPTH);
  ctx.lineTo(world.x - HALF_W, world.y + ISO_TILE_DEPTH);
  ctx.closePath();
  ctx.fillStyle = left;
  ctx.fill();
  ctx.strokeStyle = "rgba(25, 14, 8, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(world.x, world.y + HALF_H);
  ctx.lineTo(world.x + HALF_W, world.y);
  ctx.lineTo(world.x + HALF_W, world.y + ISO_TILE_DEPTH);
  ctx.lineTo(world.x, world.y + HALF_H + ISO_TILE_DEPTH);
  ctx.closePath();
  ctx.fillStyle = right;
  ctx.fill();
  ctx.stroke();

  tileDiamond(ctx, world.x, world.y);
  ctx.fillStyle = top;
  ctx.fill();
  ctx.strokeStyle = "rgba(81, 51, 29, 0.68)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 街坊色带
  if (tile.wardId) {
    const ward = WARD_BY_ID[tile.wardId];
    ctx.beginPath();
    ctx.moveTo(world.x - HALF_W * 0.78, world.y + HALF_H * 0.91);
    ctx.lineTo(world.x, world.y + HALF_H + ISO_TILE_DEPTH - 2);
    ctx.lineTo(world.x + HALF_W * 0.78, world.y + HALF_H * 0.91);
    ctx.strokeStyle = alpha(ward?.color ?? "#c64b39", 0.9);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

/** 底图已有台基本体时，只在顶面叠一层半透明归属/街坊色，保留 v3 的砖石与台阶。 */
function drawSiteTint(ctx: CanvasRenderingContext2D, tile: TileDef, fill: string): void {
  const world = siteWorld(tile.index);
  tileDiamond(ctx, world.x, world.y);
  ctx.save();
  ctx.fillStyle = alpha(fill, 0.32);
  ctx.fill();
  ctx.restore();
}

function drawIsland(ctx: CanvasRenderingContext2D): void {
  const drawPolygon = (
    offsetY: number,
    fill: string | CanvasGradient,
    stroke = "rgba(20, 13, 9, 0.55)",
  ) => {
    ctx.beginPath();
    ISLAND_WORLD.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y + offsetY);
      else ctx.lineTo(point.x, point.y + offsetY);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  ctx.save();
  ctx.globalAlpha = 0.32;
  drawPolygon(92, "#020706", "rgba(0,0,0,0)");
  ctx.restore();
  drawPolygon(44, "#563e2c");
  const gradient = ctx.createLinearGradient(0, -360, 0, 700);
  gradient.addColorStop(0, "#7c8c58");
  gradient.addColorStop(0.48, "#607648");
  gradient.addColorStop(1, "#3f5538");
  drawPolygon(0, gradient, "rgba(41, 54, 29, 0.85)");

  // 浅色山径与草坡
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  BORDER_WORLD.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = "#879866";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  BORDER_WORLD.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y + 8);
    else ctx.lineTo(point.x, point.y + 8);
  });
  ctx.closePath();
  ctx.strokeStyle = "#e8d19a";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#102526");
  gradient.addColorStop(0.55, "#0b191b");
  gradient.addColorStop(1, "#071214");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width * 0.52, height * 0.5, 10, width * 0.52, height * 0.5, width * 0.78);
  glow.addColorStop(0, "rgba(124, 148, 92, 0.29)");
  glow.addColorStop(1, "rgba(9, 18, 19, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  // 水纹
  ctx.save();
  ctx.strokeStyle = "rgba(174, 200, 172, 0.1)";
  ctx.lineWidth = 1.3;
  for (let index = 0; index < 7; index += 1) {
    ctx.beginPath();
    ctx.ellipse(width * 0.16, height * (0.25 + index * 0.1), width * (0.12 + index * 0.014), 16, -0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let index = 0; index < 5; index += 1) {
    ctx.beginPath();
    ctx.ellipse(width * 0.84, height * (0.32 + index * 0.12), width * (0.1 + index * 0.02), 12, 0.15, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawZone(ctx: CanvasRenderingContext2D, tile: number): void {
  const zone = majorZone(tile);
  if (!zone) return;
  const [bx, by] = zone;
  const center = worldFromGrid(bx + 0.5, by + 0.5);
  // 2×2 的景区块，等距下是一块 320×160 的大菱形。
  diamondPath(ctx, center.x, center.y, ISO_TILE_W * 2, ISO_TILE_H * 2);
  const gradient = ctx.createLinearGradient(center.x - 160, center.y - 80, center.x + 160, center.y + 80);
  gradient.addColorStop(0, "#7e9564");
  gradient.addColorStop(1, "#536b46");
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = "rgba(229, 194, 120, 0.34)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 水景
  ctx.save();
  ctx.globalAlpha = 0.8;
  const pond = ctx.createRadialGradient(center.x - 40, center.y - 14, 4, center.x, center.y, 74);
  pond.addColorStop(0, "rgba(104, 172, 166, 0.86)");
  pond.addColorStop(0.7, "rgba(47, 109, 111, 0.77)");
  pond.addColorStop(1, "rgba(31, 73, 78, 0.1)");
  ctx.fillStyle = pond;
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 4, 82, 34, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

}

function drawSign(
  ctx: CanvasRenderingContext2D,
  tile: TileDef,
  property: { owner: Seat; level: number } | undefined,
  active: boolean,
): void {
  if (!tile.cityId) {
    // 四角：深色牌 + 金边
    const center = siteWorld(tile.index);
    const style =
      tile.kind === "jail"
        ? { bg: "#29343b", edge: "#a7b7c1" }
        : tile.kind === "event"
          ? { bg: "#6e3c1e", edge: "#f0c878" }
          : tile.kind === "tax"
            ? { bg: "#4c2c28", edge: "#d9b36a" }
            : { bg: "#54301f", edge: "#f0d08a" };
    drawPlaque(ctx, center.x, center.y + 18, 42, 38, style.bg, style.edge, tile.glyph, "#fff2cf", 22);
    return;
  }
  const ward = tile.wardId ? WARD_BY_ID[tile.wardId] : null;
  const edgeColor = ward?.color ?? "#c64b39";
  const center = siteWorld(tile.index);
  const fill = property ? seatColor(property.owner) : "#f0dfbb";
  const edge = property ? "#f2d798" : edgeColor;
  const glyphColor = property ? "#fff7e2" : mix(edgeColor, "#2a1610", 0.35);
  drawPlaque(
    ctx,
    center.x,
    center.y + 22,
    44,
    36,
    fill,
    active ? "#ffe5a3" : edge,
    tile.glyph,
    glyphColor,
    21,
  );
  if (property) {
    // 等级点
    for (let index = 0; index < 4; index += 1) {
      ctx.beginPath();
      ctx.arc(center.x - 15 + index * 10, center.y + 16, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = index < property.level ? "#ffe6a6" : "rgba(40, 22, 14, 0.35)";
      ctx.fill();
    }
  } else {
    ctx.fillStyle = "#7e3c26";
    ctx.font = '700 10px "Noto Sans CJK SC", "PingFang SC", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("售", center.x, center.y + 15);
  }
}

function drawPlaque(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  edge: string,
  glyph: string,
  glyphColor: string,
  glyphSize: number,
): void {
  const roundedRect = (rx: number, ry: number, rw: number, rh: number, radius: number): void => {
    const r = Math.min(radius, rw / 2, rh / 2);
    ctx.beginPath();
    ctx.moveTo(rx + r, ry);
    ctx.lineTo(rx + rw - r, ry);
    ctx.arcTo(rx + rw, ry, rx + rw, ry + r, r);
    ctx.lineTo(rx + rw, ry + rh - r);
    ctx.arcTo(rx + rw, ry + rh, rx + rw - r, ry + rh, r);
    ctx.lineTo(rx + r, ry + rh);
    ctx.arcTo(rx, ry + rh, rx, ry + rh - r, r);
    ctx.lineTo(rx, ry + r);
    ctx.arcTo(rx, ry, rx + r, ry, r);
    ctx.closePath();
  };
  ctx.save();
  ctx.fillStyle = "rgba(4, 9, 9, 0.28)";
  roundedRect(x - width / 2 + 2, y - height - 1, width, height, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  roundedRect(x - width / 2, y - height, width, height, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glyphColor;
  ctx.font = `700 ${glyphSize}px "Noto Serif CJK SC", "Songti SC", "STSong", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, x, y - height / 2 - 2);
  ctx.restore();
}

function drawBuildingFrame(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  frame: number,
  center: { x: number; y: number },
  scale: number,
): void {
  if (!isImageReady(image)) return;
  const width = ISO_BUILDING_FRAME_W * scale;
  const height = ISO_BUILDING_FRAME_H * scale;
  ctx.save();
  ctx.globalAlpha = 0.23;
  ctx.fillStyle = "#040908";
  ctx.beginPath();
  ctx.ellipse(center.x + 8, center.y + 14, 62 * scale, 20 * scale, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.drawImage(
    image,
    frame * ISO_BUILDING_FRAME_W,
    0,
    ISO_BUILDING_FRAME_W,
    ISO_BUILDING_FRAME_H,
    center.x - ISO_BUILDING_ANCHOR_X * scale,
    center.y - ISO_BUILDING_ANCHOR_Y * scale + 4,
    width,
    height,
  );
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  tile: TileDef,
  level: number,
  images: IsoRenderImages,
  major: boolean,
): void {
  if (level <= 0 || !tile.cityId) return;
  const center = siteWorld(tile.index);
  const scale = major ? 1.12 : 1;
  if (major) {
    const landmarkFrame = majorLandmarkFrameIndex(tile.landmarkId, level);
    if (landmarkFrame !== null && isImageReady(images.majorLandmarks)) {
      drawBuildingFrame(ctx, images.majorLandmarks, landmarkFrame, center, scale);
      return;
    }
  }
  const frame = (BUILDING_TYPE_ORDER[tile.buildingType ?? "house"] ?? 0) * 4 + (level - 1);
  drawBuildingFrame(ctx, images.buildings.get(tile.cityId), frame, center, scale);
}

function drawCorner(
  ctx: CanvasRenderingContext2D,
  tile: TileDef,
  image: HTMLImageElement | undefined,
): void {
  const frame = cornerFrameIndex(tile.kind);
  if (frame === null) return;
  drawBuildingFrame(ctx, image, frame, siteWorld(tile.index), 1);
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  frame: number,
  x: number,
  y: number,
  scale: number,
): void {
  if (!isImageReady(image)) return;
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = "#040908";
  ctx.beginPath();
  ctx.ellipse(x + 3 * scale, y + 12 * scale, 38 * scale, 12 * scale, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.drawImage(
    image,
    frame * ISO_BUILDING_FRAME_W,
    0,
    ISO_BUILDING_FRAME_W,
    ISO_BUILDING_FRAME_H,
    x - ISO_BUILDING_ANCHOR_X * scale,
    y - ISO_BUILDING_ANCHOR_Y * scale + 4,
    ISO_BUILDING_FRAME_W * scale,
    ISO_BUILDING_FRAME_H * scale,
  );
}

function drawToken(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  seat: Seat,
  frame: number,
  scale = 1,
): void {
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = "#020606";
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 31 * scale, 10.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = seatColor(seat);
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 21 * scale, 8 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (image && image.complete) {
    const width = ISO_TOKEN_W * scale;
    const height = ISO_TOKEN_H * scale;
    ctx.drawImage(
      image,
      frame * ISO_TOKEN_FRAME_W,
      0,
      ISO_TOKEN_FRAME_W,
      ISO_TOKEN_FRAME_H,
      x - width / 2,
      y - ISO_TOKEN_FEET_Y * scale + 8,
      width,
      height,
    );
  } else {
    ctx.save();
    ctx.fillStyle = "rgba(12, 24, 25, 0.9)";
    ctx.strokeStyle = seatColor(seat);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 20, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

interface TokenLayoutPoint {
  /** 格中心（不含同格多人错位）。 */
  centerX: number;
  centerY: number;
  /** 实际绘制中心（含同格多人错位）。 */
  x: number;
  y: number;
}

/** 按每个座位所在格计算同格错位后的棋子绘制位置。 */
function buildTokenLayout(
  state: GameState,
  positions: Map<Seat, number>,
): Map<Seat, TokenLayoutPoint> {
  const occupants = new Map<number, Seat[]>();
  for (const player of state.players) {
    if (player.bankrupt) continue;
    const position = positions.get(player.seat);
    if (position === undefined) continue;
    const seats = occupants.get(position) ?? [];
    seats.push(player.seat);
    occupants.set(position, seats);
  }

  const layout = new Map<Seat, TokenLayoutPoint>();
  for (const player of state.players) {
    if (player.bankrupt) continue;
    const position = positions.get(player.seat);
    if (position === undefined) continue;
    const seats = occupants.get(position) ?? [player.seat];
    const clusterIndex = seats.indexOf(player.seat);
    const count = Math.min(4, seats.length);
    const cluster = TOKEN_CLUSTER[Math.max(0, count - 1)] ?? TOKEN_CLUSTER[0];
    const offset = cluster[clusterIndex % cluster.length] ?? { x: 0, y: 0 };
    const center = tileWorld(position);
    layout.set(player.seat, {
      centerX: center.x,
      centerY: center.y,
      x: center.x + offset.x,
      y: center.y + offset.y,
    });
  }
  return layout;
}

/**
 * 把整个场景画到 canvas。坐标为 2:1 等距投影；建筑与角色保持直立立牌，
 * 镜头平移/缩放由外部传入。
 */
export function drawIsoScene(
  ctx: CanvasRenderingContext2D,
  input: IsoRenderInput,
): void {
  const { state, visual, directions, inspectTile, camera, width, height, images, walkFrame } = input;
  drawBackground(ctx, width, height);

  ctx.save();
  ctx.translate(width / 2 - camera.x * camera.zoom, height / 2 - camera.y * camera.zoom);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const baseMap = isImageReady(images.baseMap) ? images.baseMap : undefined;
  if (baseMap) {
    // v3 空棋盘底图已包含岛岸、水面、石路、48 块台基和 8 处景区地面。
    ctx.drawImage(
      baseMap,
      CHANGAN_BASE_MAP.x,
      CHANGAN_BASE_MAP.y,
      CHANGAN_BASE_MAP.width,
      CHANGAN_BASE_MAP.height,
    );
    drawRoadNodes(ctx);
  } else {
    drawIsland(ctx);

    // 景区块
    for (const [tileKey] of Object.entries(MAJOR_ZONES)) {
      drawZone(ctx, Number(tileKey));
    }

    // 道路：只走棋子的单独石路
    drawRoad(ctx);
  }

  const current = state.players[state.current];
  const currentPosition = visual && visual.seat === state.current ? visual.position : current.position;

  // 路边地块：建筑、招牌和落脚点都在这里
  for (const cell of SITE_CELLS) {
    const tile = TILE_BY_INDEX[cell.tile];
    if (!tile) continue;
    const property = state.ownership[String(tile.index)];
    const fill = siteGroundFill(tile, property);
    if (baseMap) drawSiteTint(ctx, tile, fill);
    else drawSiteGround(ctx, tile, fill);
  }

  // 选中/待决策高亮：落在地块上，道路只保留棋子。
  for (const cell of SITE_CELLS) {
    const world = siteWorld(cell.tile);
    if (cell.tile === currentPosition) {
      tileDiamond(ctx, world.x, world.y);
      ctx.strokeStyle = "rgba(247, 218, 151, 0.55)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (cell.tile === inspectTile) {
      tileDiamond(ctx, world.x, world.y);
      ctx.fillStyle = "rgba(255, 222, 145, 0.17)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 228, 161, 0.98)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (cell.tile === state.pendingTile) {
      tileDiamond(ctx, world.x, world.y);
      ctx.strokeStyle = "rgba(255, 231, 174, 0.95)";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  type ObjectDraw = { sortY: number; draw: () => void };
  const objects: ObjectDraw[] = [];

  // 景区透明高件（按 sortY 与建筑、地名牌、棋子一起排序遮挡）
  for (const [tileKey, zone] of Object.entries(MAJOR_ZONES)) {
    const [bx, by] = zone;
    for (const placement of CHANGAN_ZONE_PROPS[Number(tileKey)] ?? []) {
      const frame = propFrameIndex(placement.prop);
      if (frame === null) continue;
      const point = worldFromGrid(bx + placement.dx, by + placement.dy);
      objects.push({
        sortY: point.y + 4,
        draw: () =>
          drawProp(ctx, images.props, frame, point.x, point.y, placement.scale),
      });
    }
  }

  // 建筑、地名牌与棋子
  const effectivePositions = new Map<Seat, number>();
  for (const player of state.players) {
    if (player.bankrupt) continue;
    effectivePositions.set(
      player.seat,
      visual && visual.seat === player.seat ? visual.position : player.position,
    );
  }
  const movingVisual =
    visual &&
    visual.walking &&
    visual.from !== undefined &&
    visual.from !== null &&
    visual.from !== visual.position
      ? visual
      : null;
  const tokenProgress = movingVisual ? clamp01(movingVisual.progress ?? 1) : 1;
  const afterLayout = buildTokenLayout(state, effectivePositions);
  let beforeLayout: Map<Seat, TokenLayoutPoint> | null = null;
  if (movingVisual && tokenProgress < 1) {
    const from = movingVisual.from;
    if (from !== undefined && from !== null) {
      const beforePositions = new Map(effectivePositions);
      beforePositions.set(movingVisual.seat, from);
      beforeLayout = buildTokenLayout(state, beforePositions);
    }
  }
  const layoutFor = (seat: Seat): TokenLayoutPoint | undefined => {
    const after = afterLayout.get(seat);
    if (!after || !beforeLayout) return after;
    const before = beforeLayout.get(seat);
    if (!before) return after;
    return {
      centerX: before.centerX + (after.centerX - before.centerX) * tokenProgress,
      centerY: before.centerY + (after.centerY - before.centerY) * tokenProgress,
      x: before.x + (after.x - before.x) * tokenProgress,
      y: before.y + (after.y - before.y) * tokenProgress,
    };
  }

  for (const cell of SITE_CELLS) {
    const tile = TILE_BY_INDEX[cell.tile];
    if (!tile) continue;
    const center = siteWorld(tile.index);
    const property = state.ownership[String(tile.index)];
    const isMajor = tile.kind === "property" && Boolean(tile.major);
    if (tile.kind === "property" && (property || isMajor)) {
      objects.push({
        sortY: center.y + 1,
        draw: () => drawBuilding(ctx, tile, property?.level ?? 1, images, isMajor),
      });
    } else if (tile.kind !== "property") {
      objects.push({
        sortY: center.y + 1,
        draw: () => drawCorner(ctx, tile, images.corners),
      });
    }
    objects.push({
      sortY: center.y + 19,
      draw: () => drawSign(ctx, tile, property, tile.index === inspectTile),
    });
  }

  for (const player of state.players) {
    if (player.bankrupt) continue;
    const layout = layoutFor(player.seat);
    if (!layout) continue;
    const visualForPlayer = visual && visual.seat === player.seat ? visual : null;
    const direction = visualForPlayer?.direction ?? directions[player.seat];
    const walking = Boolean(visualForPlayer?.walking);
    const frame = walking ? 1 + (walkFrame % 4) : 0;
    objects.push({
      sortY: layout.y + 28,
      draw: () =>
        drawToken(
          ctx,
          images.sprites.get(`${player.characterId}-${direction}`),
          layout.x,
          layout.y,
          player.seat,
          frame,
        ),
    });
  }

  objects.sort((a, b) => a.sortY - b.sortY);
  for (const object of objects) object.draw();

  // 角色头顶的神明状态
  for (const player of state.players) {
    if (player.bankrupt) continue;
    const gods = activeGods(player.gods);
    if (gods.length === 0) continue;
    const layout = layoutFor(player.seat);
    if (!layout) continue;
    const center = { x: layout.centerX, y: layout.centerY };
    ctx.save();
    ctx.font = '700 13px "Noto Serif CJK SC", "Songti SC", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    gods.forEach((entry, index) => {
      const x = center.x - (gods.length - 1) * 15 + index * 30;
      const y = center.y - 126;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = GOD_COLORS[entry.god];
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 242, 207, 0.7)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = "#fff8e7";
      ctx.fillText(GOD_GLYPHS[entry.god], x, y + 1);
    });
    ctx.restore();
  }

  ctx.restore();
}

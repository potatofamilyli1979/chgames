import type { Direction, GameState } from "../core/types";
import type { Seat } from "../core/types";
import { TILE_COUNT } from "../core/board";
import { tileMapPosition } from "../core/map";
import { assetUrl } from "./assetUrl";

export const SPRITE_DIRECTIONS: readonly Direction[] = [
  "down",
  "down-right",
  "right",
  "up-right",
  "up",
  "up-left",
  "left",
  "down-left",
];

export function spriteUrl(characterId: string, direction: Direction): string {
  return assetUrl(`sprites/${characterId}-${direction}.webp`);
}

function directionBetween(from: { x: number; y: number }, to: { x: number; y: number }): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx > 0) return "down-right";
  if (dx < 0) return "up-left";
  if (dy > 0) return "down-left";
  return "up-right";
}

/** 静止时面朝下一格；等距地图上这一步对应一个斜向。 */
export function directionForPosition(position: number): Direction {
  return directionForStep(position, (position + 1) % TILE_COUNT);
}

/** 从一个行进格走向下一格时的等距朝向。 */
export function directionForStep(from: number, to: number): Direction {
  return directionBetween(tileMapPosition(from), tileMapPosition(to));
}

export function initialDirections(state: GameState): Record<Seat, Direction> {
  return {
    0: directionForPosition(state.players[0].position),
    1: directionForPosition(state.players[1].position),
    2: directionForPosition(state.players[2].position),
    3: directionForPosition(state.players[3].position),
  };
}

/** 只预加载上场 4 人的 8 个方向（32 张），不加载其余 11 人的精灵。 */
export function preloadActiveSprites(state: GameState): void {
  if (typeof Image === "undefined") return;
  for (const player of state.players) {
    for (const direction of SPRITE_DIRECTIONS) {
      const image = new Image();
      image.src = spriteUrl(player.characterId, direction);
    }
  }
}

import type { TileId } from "./tiles";
import type { GameState, Seat } from "./types";

/**
 * 一次对局操作可以被拆成的可见步骤。
 *
 * 状态机本身仍以最终状态为准；界面传入 trace 时，会记录每个原子动作之后的
 * 完整状态快照，用来按顺序播放动画。没有传 trace 时不会增加任何开销。
 */
export type MotionEvent =
  | { kind: "discard"; seat: Seat; tile: TileId }
  | {
      kind: "claim";
      seat: Seat;
      fromSeat: Seat;
      tile: TileId;
      claim: "chi" | "peng" | "gang";
      meldId: number;
      /** 鸣牌玩家从手牌中拿出的牌，按副露中非被鸣牌的张顺序排列。 */
      handTiles: TileId[];
      /** 被鸣走的牌在新副露中的位置。 */
      claimedIndex: number;
    }
  | {
      kind: "kong";
      seat: Seat;
      tile: TileId;
      kongKind: "concealed" | "added";
      meldId: number;
      /** 从手牌移入副露的牌；暗杠为四张，补杠为一张。 */
      handTiles: TileId[];
      /** 补杠时新加入的牌在副露中的位置。 */
      addedIndex?: number;
    }
  | { kind: "kong-attempt"; seat: Seat; tile: TileId; meldId: number }
  | {
      kind: "draw";
      seat: Seat;
      tile: TileId;
      source: "normal" | "kong";
      /** 是否从牌墙末端取牌（杠后补牌、补花后的补牌）。 */
      fromEnd: boolean;
    }
  | {
      kind: "flower";
      seat: Seat;
      tile: TileId;
      source: "normal" | "kong";
      fromEnd: boolean;
    }
  | {
      kind: "win";
      winner: Seat;
      fromSeat: Seat | null;
      winKind: "self-draw" | "ron" | "robbed-kong";
      tile: TileId | null;
    }
  | { kind: "draw-end"; reason: string }
  | { kind: "pending"; reason: "discard" | "robbed-kong" };

export interface MotionStep {
  event: MotionEvent;
  /** 执行该原子动作之后的完整对局状态。 */
  state: GameState;
}

export interface MotionTrace {
  steps: MotionStep[];
}

export function createMotionTrace(): MotionTrace {
  return { steps: [] };
}

/** 记录一个原子动作；必须先完成该步的全部状态修改和日志，再调用。 */
export function recordMotion(
  trace: MotionTrace | undefined,
  event: MotionEvent,
  state: GameState,
): void {
  if (!trace) return;
  trace.steps.push({ event, state: structuredClone(state) });
}

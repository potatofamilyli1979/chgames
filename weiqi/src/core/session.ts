import { undoMove } from "./game";
import type { GameState } from "./types";
import { BLACK, WHITE } from "./types";
import type { Mode } from "../mode";

/**
 * 按模式悔棋：
 * - 本地双人撤回一手；
 * - 人机模式撤回“电脑应手 + 玩家上一手”两手，回到玩家（执黑）落子前；
 * - 电脑思考中（轮到白方）只撤回玩家刚落的一手；
 * - 双方停一手后的数目阶段同样撤回到玩家上一手之前。
 * 已结束的对局不在界面提供悔棋。
 */
export function undoForMode(state: GameState, mode: Mode): GameState {
  if (mode === "local") return undoMove(state);
  if (state.phase === "ended") return state;
  if (state.turn === WHITE) return undoMove(state);
  const last = state.moves[state.moves.length - 1];
  if (last && last.color === WHITE) {
    return undoMove(undoMove(state));
  }
  return undoMove(state);
}

export function humanTurn(state: GameState, mode: Mode): boolean {
  return state.phase === "playing" && (mode === "local" || state.turn === BLACK);
}

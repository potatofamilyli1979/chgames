import {
  declareSelfKong,
  declareWin,
  discardTile,
  getSelfKongOptions,
  getSelfWin,
} from "../core/game";
import { nextRandom } from "../core/rng";
import type { MotionTrace } from "../core/motion";
import type { GameState } from "../core/types";
import { chooseAiDiscard } from "./decision";

/**
 * 执行一步电脑操作。纯函数，输入状态不会被修改。
 * UI 通过 useEffect + setTimeout 逐拍调用；整局模拟测试直接循环调用。
 */
export function aiStep(state: GameState, trace?: MotionTrace): GameState {
  if (state.phase !== "discard" || state.pending || state.result) return state;
  const player = state.players[state.current];
  if (!player || player.isHuman) return state;

  // 能和先和；国标 8 番起和由 getSelfWin 判定。
  if (getSelfWin(state, state.current)) {
    return declareWin(state, state.current, trace);
  }
  const kongs = getSelfKongOptions(state, state.current);
  if (kongs.length > 0) {
    return declareSelfKong(state, kongs[0], trace);
  }

  const random = nextRandom(state.rngState);
  const withRng: GameState = { ...state, rngState: random.state };
  const tile = chooseAiDiscard(withRng, state.current, state.difficulty, random.value);
  return discardTile(withRng, tile, trace);
}

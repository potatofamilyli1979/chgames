import { isCharacterId, type CharacterId } from "../characters";
import { getHumanSeat } from "../core/game";
import type { GameState } from "../core/types";

/**
 * 开场白按牌桌座位顺序播放：从人类“你”开始，依次是你、下家、对家、上家。
 * 如果当前是观察模式（没有人类座位），则按 0、1、2、3 号座位。
 */
export function introVoiceSeatOrder(state: GameState): number[] {
  const start = getHumanSeat(state) ?? 0;
  return [0, 1, 2, 3].map((offset) => (start + offset) % 4);
}

/**
 * 每场第 1 局开局需要播放的四位角色开场白。
 *
 * 开场白复用斗地主项目中的同一套角色音频，不需要文字或重新合成；
 * 后续手牌不再重复播放。返回空数组表示这一局不需要开场白。
 */
export function introVoiceCharacterIds(state: GameState): CharacterId[] {
  if (state.handNumber !== 1) return [];
  return introVoiceSeatOrder(state)
    .map((seat) => state.players[seat]?.characterId)
    .filter((id): id is CharacterId => isCharacterId(id));
}

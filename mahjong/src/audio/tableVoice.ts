import { isCharacterId, type CharacterId } from "../characters";
import type { MotionEvent } from "../core/motion";
import { tileSuit, type TileId } from "../core/tiles";
import type { GameState, Seat } from "../core/types";

export interface TableVoiceLine {
  voiceId: CharacterId;
  clipId: string;
}

const HONOR_CLIPS: Record<string, string> = {
  "1z": "honor_east",
  "2z": "honor_south",
  "3z": "honor_west",
  "4z": "honor_north",
  "5z": "honor_white",
  "6z": "honor_green",
  "7z": "honor_red",
};

/**
 * 把一张牌对应到角色语音片段 id。
 * 数牌使用整词录音，例如五万 = tile_5m、一条（幺鸡）= tile_1s；字牌使用完整读音。
 */
export function tileVoiceClips(tile: TileId): string[] {
  const suit = tileSuit(tile);
  if (suit === "f") return [];
  if (suit === "z") {
    const clip = HONOR_CLIPS[tile];
    return clip ? [clip] : [];
  }
  if (suit === "m" || suit === "p" || suit === "s") {
    return [`tile_${tile}`];
  }
  return [];
}

/** 某个座位的角色说指定片段；旧存档没有角色时返回空。 */
export function tableVoiceForSeatClip(
  state: GameState,
  seat: Seat,
  clipId: string,
): TableVoiceLine[] {
  const voiceId = state.players[seat]?.characterId;
  if (!isCharacterId(voiceId)) return [];
  return [{ voiceId, clipId }];
}

/**
 * 一个动作步骤对应的牌桌播报。
 *
 * - 出牌：按角色报完整牌名（数牌直接播放整词）；
 * - 吃/碰/明杠：鸣牌者说动作词；
 * - 暗杠/补杠：杠牌者说“杠”，被抢杠的尝试不单独发声；
 * - 和牌：自摸说“自摸”，点和说“胡”再让点炮者说“点炮”；
 *   抢杠和说“抢杠”再让被抢者说“点炮”；
 * - 流局：庄家说“流局”；
 * - 抓牌、补花与待响应不发声。
 */
export function tableVoiceForStep(
  event: MotionEvent,
  state: GameState,
): TableVoiceLine[] {
  switch (event.kind) {
    case "discard":
      return tileVoiceClips(event.tile).flatMap((clipId) =>
        tableVoiceForSeatClip(state, event.seat, clipId),
      );
    case "claim":
      return tableVoiceForSeatClip(state, event.seat, `action_${event.claim}`);
    case "kong":
      return tableVoiceForSeatClip(state, event.seat, "action_gang");
    case "win": {
      const clipId =
        event.winKind === "self-draw"
          ? "action_zimo"
          : event.winKind === "robbed-kong"
            ? "action_qianggang"
            : "action_hu";
      const lines = tableVoiceForSeatClip(state, event.winner, clipId);
      if (event.winKind !== "self-draw" && event.fromSeat !== null) {
        lines.push(
          ...tableVoiceForSeatClip(state, event.fromSeat, "action_dianpao"),
        );
      }
      return lines;
    }
    case "draw-end":
      return tableVoiceForSeatClip(state, state.dealer, "action_liuju");
    case "kong-attempt":
    case "draw":
    case "flower":
    case "pending":
      return [];
  }
}

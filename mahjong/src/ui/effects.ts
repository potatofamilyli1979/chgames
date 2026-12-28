import type { LogEntry, Seat } from "../core/types";

export type EffectKind = "chi" | "peng" | "gang" | "hu" | "ting" | "liuju";

export interface EffectSignal {
  kind: EffectKind;
  /** 特效中央的大字，例如“吃”“碰”“杠”“胡”“听”“流局”。 */
  word: string;
  /** 大字下方的说明，例如“明杠”“自摸”“抢杠和”“听牌”。 */
  sub: string;
  actor: string;
  seat: Seat | null;
}

interface NamedSeat {
  name: string;
  seat: Seat;
}

function findActor(text: string, players: readonly NamedSeat[]): NamedSeat | null {
  return players.find((player) => text.startsWith(`${player.name} `)) ?? null;
}

/**
 * 把最新一条牌谱解析成动作特效。只处理吃、碰、杠、和牌和荒牌流局；
 * “听”在国标麻将里不是可宣告动作，由界面根据人类听牌状态单独产生提示。
 */
export function effectFromLog(
  entry: LogEntry,
  players: readonly NamedSeat[],
): EffectSignal | null {
  const text = entry.text;
  if (entry.tone === "win") {
    if (text.startsWith("荒牌流局")) {
      const reason = text.replace(/^荒牌流局[：:]?/, "").trim();
      return {
        kind: "liuju",
        word: "流局",
        sub: reason || "荒牌",
        actor: "",
        seat: null,
      };
    }
    const actor = findActor(text, players);
    if (!actor) return null;
    if (text.includes("抢杠和")) {
      return { kind: "hu", word: "胡", sub: "抢杠和", actor: actor.name, seat: actor.seat };
    }
    if (text.includes("自摸")) {
      return { kind: "hu", word: "胡", sub: "自摸", actor: actor.name, seat: actor.seat };
    }
    if (text.includes(" 和 ")) {
      return { kind: "hu", word: "胡", sub: "点和", actor: actor.name, seat: actor.seat };
    }
    return null;
  }
  if (entry.tone !== "action") return null;
  const actor = findActor(text, players);
  if (!actor) return null;
  const rest = text.slice(actor.name.length + 1);
  if (rest.startsWith("吃 ")) {
    return { kind: "chi", word: "吃", sub: "吃牌", actor: actor.name, seat: actor.seat };
  }
  if (rest.startsWith("碰 ")) {
    return { kind: "peng", word: "碰", sub: "碰牌", actor: actor.name, seat: actor.seat };
  }
  for (const label of ["明杠", "暗杠", "补杠"]) {
    if (rest.startsWith(`${label} `)) {
      return { kind: "gang", word: "杠", sub: label, actor: actor.name, seat: actor.seat };
    }
  }
  return null;
}

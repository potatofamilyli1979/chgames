import { CITY_BY_ID, type CityId } from "./board";
import type { GodId } from "./types";

export type EventEffect =
  | { kind: "gain"; amount: number }
  | { kind: "pay"; amount: number }
  | { kind: "collect"; amount: number }
  | { kind: "perProperty"; amount: number }
  | { kind: "perCity"; cityId: CityId; amount: number; fallback: number }
  | { kind: "jail"; turns: number }
  | { kind: "moveToStart" }
  | { kind: "freeUpgrade" }
  | { kind: "god"; god: GodId; turns: number }
  | { kind: "disaster"; disaster: "fire" | "flood" | "quake" | "locust" };

export interface EventCard {
  id: string;
  cityId: CityId | null;
  title: string;
  text: string;
  effect: EventEffect;
}

/**
 * 长安城的 16 张事件卡：丝路、雁塔、曲江、东西两市、皇城与大内。
 * 金额按“两”计；另有 3 张神明、4 张天灾，全牌堆共 23 张。
 * 其他城市以后开放时各自补事件卡；本版牌堆只服务长安。
 */
export const EVENT_CARDS: readonly EventCard[] = [
  {
    id: "changan-silk",
    cityId: "changan",
    title: "丝路驼铃",
    text: "丝路驼队自西市带来分红，驼铃刚过城门。",
    effect: { kind: "gain", amount: 1_800 },
  },
  {
    id: "changan-exam",
    cityId: "changan",
    title: "雁塔题名",
    text: "雁塔题名，名下每处地产都收到贺仪 80 两。",
    effect: { kind: "perProperty", amount: 80 },
  },
  {
    id: "changan-qujiang",
    cityId: "changan",
    title: "曲江画舫",
    text: "曲江画舫开宴，各家送来茶资 300 两。",
    effect: { kind: "collect", amount: 300 },
  },
  {
    id: "changan-daming",
    cityId: "changan",
    title: "大明宫修缮",
    text: "大明宫修缮，按例捐输 500 两。",
    effect: { kind: "pay", amount: 500 },
  },
  {
    id: "changan-xingyuan",
    cityId: "changan",
    title: "杏园探花",
    text: "杏园探花宴开，名下每处地产得赏 70 两。",
    effect: { kind: "perProperty", amount: 70 },
  },
  {
    id: "changan-relay",
    cityId: "changan",
    title: "驿路捷报",
    text: "驿路捷报直传，你策马回到驿站，领取俸禄与落脚赏银。",
    effect: { kind: "moveToStart" },
  },
  {
    id: "changan-dongshi",
    cityId: "changan",
    title: "东市开市",
    text: "东市开市，百肆云集，得银 1,000 两。",
    effect: { kind: "gain", amount: 1_000 },
  },
  {
    id: "changan-curfew",
    cityId: "changan",
    title: "长安宵禁",
    text: "夜游长安误了宵禁，被巡夜衙役请进监牢，停一回合。",
    effect: { kind: "jail", turns: 1 },
  },
  {
    id: "changan-liuyin",
    cityId: "changan",
    title: "曲江流饮",
    text: "曲江流饮开宴，各家随喜茶资 400 两。",
    effect: { kind: "collect", amount: 400 },
  },
  {
    id: "changan-bell",
    cityId: "changan",
    title: "大慈恩寺钟声",
    text: "大慈恩寺钟声里，香客布施 700 两。",
    effect: { kind: "gain", amount: 700 },
  },
  {
    id: "changan-westmarket",
    cityId: "changan",
    title: "西市胡商大单",
    text: "西市胡商大单上门：若持有长安地产得 1,800 两，否则得 600 两。",
    effect: { kind: "perCity", cityId: "changan", amount: 1_800, fallback: 600 },
  },
  {
    id: "changan-canal",
    cityId: "changan",
    title: "漕渠岁修",
    text: "漕渠岁修，按例捐输 400 两。",
    effect: { kind: "pay", amount: 400 },
  },
  {
    id: "changan-lantern",
    cityId: "changan",
    title: "上元灯会",
    text: "上元灯会开张，灯市分红 1,000 两。",
    effect: { kind: "gain", amount: 1_000 },
  },
  {
    id: "changan-tea",
    cityId: "changan",
    title: "终南雪茶",
    text: "终南雪茶新采，茶商收走一批，得银 800 两。",
    effect: { kind: "gain", amount: 800 },
  },
  {
    id: "changan-nuoxi",
    cityId: "changan",
    title: "除夕傩戏",
    text: "除夕傩戏开锣，信众随喜 1,200 两。",
    effect: { kind: "gain", amount: 1_200 },
  },
  {
    id: "changan-kora",
    cityId: "changan",
    title: "雁塔绕塔",
    text: "大慈恩寺绕塔结善缘，名下一处地产免费升一级。",
    effect: { kind: "freeUpgrade" },
  },
  {
    id: "god-caishen",
    cityId: null,
    title: "财神到",
    text: "财神巡游，赐福于你：接下来 3 个自己的回合，收取的过路费 ×1.5。",
    effect: { kind: "god", god: "caishen", turns: 3 },
  },
  {
    id: "god-shuaishen",
    cityId: null,
    title: "衰神到",
    text: "衰神跟上了你：接下来 3 个自己的回合，支付的过路费 ×1.5。",
    effect: { kind: "god", god: "shuaishen", turns: 3 },
  },
  {
    id: "god-lucky",
    cityId: null,
    title: "幸运星",
    text: "幸运星高照：接下来 3 个自己的回合，自己的产业免疫天灾，事件收益 ×1.5。",
    effect: { kind: "god", god: "lucky", turns: 3 },
  },
  {
    id: "disaster-fire",
    cityId: null,
    title: "祝融之灾",
    text: "一场大火突袭随机一处街坊：该坊所有建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "fire" },
  },
  {
    id: "disaster-flood",
    cityId: null,
    title: "洪水之灾",
    text: "洪水漫过随机一处街坊：该坊所有建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "flood" },
  },
  {
    id: "disaster-quake",
    cityId: null,
    title: "地动之灾",
    text: "大地震动，随机一处街坊的建筑受损：建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "quake" },
  },
  {
    id: "disaster-locust",
    cityId: null,
    title: "蝗蝻之灾",
    text: "蝗群过境，随机一处街坊的建筑受损：建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "locust" },
  },
] as const;

export const EVENT_CARD_IDS = EVENT_CARDS.map((card) => card.id);

const EVENT_CARD_BY_ID = new Map(EVENT_CARDS.map((card) => [card.id, card]));

export function eventCard(id: string): EventCard | null {
  return EVENT_CARD_BY_ID.get(id) ?? null;
}

export function eventCityName(card: EventCard): string {
  return card.cityId ? CITY_BY_ID[card.cityId].name : "庙会";
}

export function isEventCardId(value: unknown): value is string {
  return typeof value === "string" && EVENT_CARD_BY_ID.has(value);
}

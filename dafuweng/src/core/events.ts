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
 * 八座名城各两张事件卡：有赏银、抽税、邻里随喜、免费升级与牢狱等。
 * 金额都按“两”计，写进城市卡与弹窗时不需要再做单位换算。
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
    text: "雁塔题名，名下每处地产都收到贺仪 300 两。",
    effect: { kind: "perProperty", amount: 300 },
  },
  {
    id: "luoyang-peony",
    cityId: "luoyang",
    title: "牡丹花会",
    text: "牡丹花会开市，各家送来茶资 300 两。",
    effect: { kind: "collect", amount: 300 },
  },
  {
    id: "luoyang-grotto",
    cityId: "luoyang",
    title: "伊阙修葺",
    text: "龙门石窟修葺，捐输香火钱 500 两。",
    effect: { kind: "pay", amount: 500 },
  },
  {
    id: "yanjing-gongyuan",
    cityId: "yanjing",
    title: "贡院放榜",
    text: "贡院放榜，名下每处地产得赏 250 两。",
    effect: { kind: "perProperty", amount: 250 },
  },
  {
    id: "yanjing-relay",
    cityId: "yanjing",
    title: "驿路捷报",
    text: "驿路捷报直传，你策马回到驿站，领取俸禄与落脚赏银。",
    effect: { kind: "moveToStart" },
  },
  {
    id: "bianliang-qingming",
    cityId: "bianliang",
    title: "清明上河",
    text: "清明上河园开园，虹桥市井分红 1,000 两。",
    effect: { kind: "gain", amount: 1_000 },
  },
  {
    id: "bianliang-curfew",
    cityId: "bianliang",
    title: "东京夜禁",
    text: "夜游汴河误了宵禁，被巡夜衙役请进监牢，停一回合。",
    effect: { kind: "jail", turns: 1 },
  },
  {
    id: "linan-xihu",
    cityId: "linan",
    title: "西湖画舫",
    text: "西湖画舫开宴，各家随喜茶资 400 两。",
    effect: { kind: "collect", amount: 400 },
  },
  {
    id: "linan-lingyin",
    cityId: "linan",
    title: "灵隐钟声",
    text: "灵隐钟声里，香客布施 700 两。",
    effect: { kind: "gain", amount: 700 },
  },
  {
    id: "jinguan-shujin",
    cityId: "jinguan",
    title: "蜀锦大单",
    text: "蜀锦大单上门：若持有锦官城地产得 1,800 两，否则得 600 两。",
    effect: { kind: "perCity", cityId: "jinguan", amount: 1_800, fallback: 600 },
  },
  {
    id: "jinguan-weir",
    cityId: "jinguan",
    title: "都江堰岁修",
    text: "都江堰岁修，按例捐输 400 两。",
    effect: { kind: "pay", amount: 400 },
  },
  {
    id: "dali-sanyue",
    cityId: "dali",
    title: "三月街",
    text: "三月街集市上土产售罄，得银 1,000 两。",
    effect: { kind: "gain", amount: 1_000 },
  },
  {
    id: "dali-tea",
    cityId: "dali",
    title: "苍山雪茶",
    text: "苍山雪茶新采，茶商收走一批，得银 800 两。",
    effect: { kind: "gain", amount: 800 },
  },
  {
    id: "luoxie-shoton",
    cityId: "luoxie",
    title: "雪顿节",
    text: "雪顿节展佛，信众随喜布施 1,200 两。",
    effect: { kind: "gain", amount: 1_200 },
  },
  {
    id: "luoxie-kora",
    cityId: "luoxie",
    title: "八廓转经",
    text: "八廓街转经结善缘，名下一处地产免费升一级。",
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
    text: "一场大火突袭随机一座名城：该城所有建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "fire" },
  },
  {
    id: "disaster-flood",
    cityId: null,
    title: "洪水之灾",
    text: "洪水漫过随机一座名城：该城所有建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "flood" },
  },
  {
    id: "disaster-quake",
    cityId: null,
    title: "地动之灾",
    text: "大地震动，随机一座名城的建筑受损：建筑降低一级，一级建筑化为废墟。",
    effect: { kind: "disaster", disaster: "quake" },
  },
  {
    id: "disaster-locust",
    cityId: null,
    title: "蝗蝻之灾",
    text: "蝗群过境，随机一座名城的建筑受损：建筑降低一级，一级建筑化为废墟。",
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

import { shuffleWithState } from "./core/rng";

/**
 * 复用斗地主项目的 15 位水浒人物头像与角色 id。
 * 每桌随机抽 4 位（男女各 2 位），其中 0 号座位是“你”，其余三位是电脑。
 */
export const WATER_MARGIN_NAMES = [
  "宋江",
  "李逵",
  "武松",
  "林冲",
  "鲁智深",
  "时迁",
  "吴用",
  "武大郎",
  "孙二娘",
  "扈三娘",
  "潘金莲",
  "王婆",
  "顾大嫂",
  "阎婆惜",
  "李师师",
] as const;

export const WATER_MARGIN_ASSET_IDS = {
  宋江: "songjiang",
  李逵: "likui",
  武松: "wusong",
  林冲: "linchong",
  鲁智深: "luzhishen",
  时迁: "shiqian",
  吴用: "wuyong",
  武大郎: "wudalang",
  孙二娘: "sunerniang",
  扈三娘: "husanniang",
  潘金莲: "panjinlian",
  王婆: "wangpo",
  顾大嫂: "gudasao",
  阎婆惜: "yanpoxi",
  李师师: "lishishi",
} as const satisfies Record<(typeof WATER_MARGIN_NAMES)[number], string>;

export type CharacterId = (typeof WATER_MARGIN_ASSET_IDS)[keyof typeof WATER_MARGIN_ASSET_IDS];

const FEMALE_NAMES = new Set([
  "孙二娘",
  "扈三娘",
  "潘金莲",
  "王婆",
  "顾大嫂",
  "阎婆惜",
  "李师师",
]);

export const CHARACTER_IDS = Object.values(WATER_MARGIN_ASSET_IDS) as CharacterId[];

const NAME_BY_ID = new Map<CharacterId, string>(
  (Object.entries(WATER_MARGIN_ASSET_IDS) as Array<[string, CharacterId]>).map(
    ([name, id]) => [id, name],
  ),
);

export const MALE_CHARACTER_IDS = CHARACTER_IDS.filter(
  (id) => !FEMALE_NAMES.has(NAME_BY_ID.get(id) ?? ""),
);
export const FEMALE_CHARACTER_IDS = CHARACTER_IDS.filter((id) =>
  FEMALE_NAMES.has(NAME_BY_ID.get(id) ?? ""),
);

export function characterName(id: string | null | undefined): string {
  return NAME_BY_ID.get(id as CharacterId) ?? "水浒人物";
}

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === "string" && NAME_BY_ID.has(value as CharacterId);
}

export function isFemaleCharacter(id: string | null | undefined): boolean {
  return FEMALE_NAMES.has(characterName(id));
}

/** 给一桌四位玩家抽角色：优先男女各两位，顺序打乱后分到四个座位。 */
export function pickWaterMarginCharacters(seed: number): CharacterId[] {
  const mixed = seed >>> 0;
  const males = shuffleWithState(MALE_CHARACTER_IDS, (mixed ^ 0x85ebca6b) >>> 0).items.slice(0, 2);
  const females = shuffleWithState(
    FEMALE_CHARACTER_IDS,
    (mixed ^ 0xc2b2ae35) >>> 0,
  ).items.slice(0, 2);
  return shuffleWithState([...males, ...females], (mixed ^ 0x27d4eb2f) >>> 0).items;
}

export function validCharacterSet(ids: unknown): ids is CharacterId[] {
  return (
    Array.isArray(ids) &&
    ids.length === 4 &&
    ids.every(isCharacterId) &&
    new Set(ids).size === 4
  );
}

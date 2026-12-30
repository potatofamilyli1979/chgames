import { shuffleWithState } from "./core/rng";

/**
 * 复用斗地主/麻将项目的 15 位水浒人物头像与角色 id。
 * 大富翁每局从 15 人中选 4 位上场：玩家选 1 位，其余 3 位由电脑随机抽取。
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

export interface WaterMarginCharacter {
  id: CharacterId;
  name: string;
  nickname: string;
  motto: string;
  gender: "male" | "female";
}

const CHARACTER_DETAILS: Record<CharacterId, Omit<WaterMarginCharacter, "id" | "name" | "gender">> = {
  songjiang: { nickname: "及时雨", motto: "仗义疏财，四海之内皆兄弟。" },
  likui: { nickname: "黑旋风", motto: "两柄板斧，最恨人间不平事。" },
  wusong: { nickname: "行者", motto: "景阳冈上打虎，快意恩仇。" },
  linchong: { nickname: "豹子头", motto: "风雪夜奔，一杆长枪挑旧冤。" },
  luzhishen: { nickname: "花和尚", motto: "酒肉穿肠，禅杖下护得弱人。" },
  shiqian: { nickname: "鼓上蚤", motto: "飞檐走壁，取不义之财济急。" },
  wuyong: { nickname: "智多星", motto: "羽扇轻摇，算尽机关。" },
  wudalang: { nickname: "三寸丁", motto: "炊饼热卖，老实本分也养家。" },
  sunerniang: { nickname: "母夜叉", motto: "十字坡前酒旗展，迎来送往有主张。" },
  husanniang: { nickname: "一丈青", motto: "双刀出阵，不让须眉。" },
  panjinlian: { nickname: "金莲", motto: "巧手裁衣，偏爱楼头看市声。" },
  wangpo: { nickname: "王干娘", motto: "茶坊说合，人情练达。" },
  gudasao: { nickname: "母大虫", motto: "登州酒店，最讲义气。" },
  yanpoxi: { nickname: "阎惜娇", motto: "唱得一支好曲，也识得几分人心。" },
  lishishi: { nickname: "汴京清音", motto: "琴棋书画皆通，一曲动满城。" },
};

export const CHARACTER_IDS = Object.values(WATER_MARGIN_ASSET_IDS) as CharacterId[];

const NAME_BY_ID = new Map<CharacterId, string>(
  (Object.entries(WATER_MARGIN_ASSET_IDS) as Array<[string, CharacterId]>).map(
    ([name, id]) => [id, name],
  ),
);

export const CHARACTERS: readonly WaterMarginCharacter[] = CHARACTER_IDS.map((id) => {
  const name = NAME_BY_ID.get(id) ?? "水浒人物";
  return {
    id,
    name,
    gender: FEMALE_NAMES.has(name) ? "female" : "male",
    ...CHARACTER_DETAILS[id],
  };
});

const CHARACTER_BY_ID = new Map<CharacterId, WaterMarginCharacter>(
  CHARACTERS.map((character) => [character.id, character]),
);

export const MALE_CHARACTER_IDS = CHARACTER_IDS.filter(
  (id) => CHARACTER_BY_ID.get(id)?.gender === "male",
);
export const FEMALE_CHARACTER_IDS = CHARACTER_IDS.filter(
  (id) => CHARACTER_BY_ID.get(id)?.gender === "female",
);

export function characterName(id: string | null | undefined): string {
  return NAME_BY_ID.get(id as CharacterId) ?? "水浒人物";
}

export function getCharacter(id: string | null | undefined): WaterMarginCharacter | null {
  return CHARACTER_BY_ID.get(id as CharacterId) ?? null;
}

export function isCharacterId(value: unknown): value is CharacterId {
  return typeof value === "string" && CHARACTER_BY_ID.has(value as CharacterId);
}

export function isFemaleCharacter(id: string | null | undefined): boolean {
  return CHARACTER_BY_ID.get(id as CharacterId)?.gender === "female";
}

function seedFor(seed: number, salt: number): number {
  return ((seed >>> 0) ^ salt) >>> 0;
}

/** 给四种座位抽 4 位不重复角色；同一 seed 可复现。 */
export function pickWaterMarginCharacters(seed: number): CharacterId[] {
  return shuffleWithState(CHARACTER_IDS, seedFor(seed, 0x85ebca6b)).items.slice(0, 4);
}

/** 玩家选定角色后，从其余 14 人中抽 3 位电脑对手。 */
export function pickOpponents(humanCharacterId: CharacterId, seed: number): CharacterId[] {
  const remaining = CHARACTER_IDS.filter((id) => id !== humanCharacterId);
  return shuffleWithState(remaining, seedFor(seed, 0xc2b2ae35)).items.slice(0, 3);
}

export function validCharacterSet(ids: unknown): ids is CharacterId[] {
  return (
    Array.isArray(ids) &&
    ids.length === 4 &&
    ids.every(isCharacterId) &&
    new Set(ids).size === 4
  );
}

export type HeroGender = "male" | "female";

export interface WaterMarginHero {
  name: string;
  gender: HeroGender;
}

/** 《水浒传》里大众比较耳熟能详的 15 位人物（男女兼顾）。 */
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

/** 角色对应的资源文件 id，头像、出场白和牌桌语音目录共用。 */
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

export type CharacterAssetId =
  (typeof WATER_MARGIN_ASSET_IDS)[keyof typeof WATER_MARGIN_ASSET_IDS];

export function characterAssetId(name: string): CharacterAssetId | null {
  return (WATER_MARGIN_ASSET_IDS as Record<string, CharacterAssetId>)[name] ?? null;
}

const FEMALE_HEROES = new Set([
  "孙二娘",
  "扈三娘",
  "潘金莲",
  "王婆",
  "顾大嫂",
  "阎婆惜",
  "李师师",
]);

export function isFemaleHero(name: string): boolean {
  return FEMALE_HEROES.has(name);
}

export function heroGender(name: string): HeroGender {
  return isFemaleHero(name) ? "female" : "male";
}

/**
 * 从 15 位人物里不重复地随机抽 count 个角色。返回顺序就是抽到的顺序。
 * rng 可注入，测试时用固定序列。
 */
export function pickWaterMarginHeroes(
  count = 2,
  rng: () => number = Math.random,
): WaterMarginHero[] {
  if (!Number.isInteger(count) || count < 0 || count > WATER_MARGIN_NAMES.length) {
    throw new Error("抽取人数不合法");
  }
  const picked = new Set<number>();
  while (picked.size < count) {
    const value = rng();
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new Error("随机数必须在 [0, 1) 内");
    }
    const index = Math.min(
      WATER_MARGIN_NAMES.length - 1,
      Math.floor(value * WATER_MARGIN_NAMES.length),
    );
    picked.add(index);
  }
  return [...picked].map((index) => {
    const name = WATER_MARGIN_NAMES[index]!;
    return { name, gender: heroGender(name) };
  });
}

export type HeroGender = "male" | "female";

export interface WaterMarginHero {
  name: string;
  gender: HeroGender;
}

/** 水浒传一百单八将姓名（按原著座次顺序）。 */
export const WATER_MARGIN_NAMES = [
  "宋江",
  "卢俊义",
  "吴用",
  "公孙胜",
  "关胜",
  "林冲",
  "秦明",
  "呼延灼",
  "花荣",
  "柴进",
  "李应",
  "朱仝",
  "鲁智深",
  "武松",
  "董平",
  "张清",
  "杨志",
  "徐宁",
  "索超",
  "戴宗",
  "刘唐",
  "李逵",
  "史进",
  "穆弘",
  "雷横",
  "李俊",
  "阮小二",
  "张横",
  "阮小五",
  "张顺",
  "阮小七",
  "杨雄",
  "石秀",
  "解珍",
  "解宝",
  "燕青",
  "朱武",
  "黄信",
  "孙立",
  "宣赞",
  "郝思文",
  "韩滔",
  "彭玘",
  "单廷珪",
  "魏定国",
  "萧让",
  "裴宣",
  "欧鹏",
  "邓飞",
  "燕顺",
  "杨林",
  "凌振",
  "蒋敬",
  "吕方",
  "郭盛",
  "安道全",
  "皇甫端",
  "王英",
  "扈三娘",
  "鲍旭",
  "樊瑞",
  "孔明",
  "孔亮",
  "项充",
  "李衮",
  "金大坚",
  "马麟",
  "童威",
  "童猛",
  "孟康",
  "侯健",
  "陈达",
  "杨春",
  "郑天寿",
  "陶宗旺",
  "宋清",
  "乐和",
  "龚旺",
  "丁得孙",
  "穆春",
  "曹正",
  "宋万",
  "杜迁",
  "薛永",
  "施恩",
  "李忠",
  "周通",
  "汤隆",
  "杜兴",
  "邹渊",
  "邹润",
  "朱贵",
  "朱富",
  "蔡福",
  "蔡庆",
  "李立",
  "李云",
  "焦挺",
  "石勇",
  "孙新",
  "顾大嫂",
  "张青",
  "孙二娘",
  "王定六",
  "郁保四",
  "白胜",
  "时迁",
  "段景住",
] as const;

const FEMALE_HEROES = new Set(["扈三娘", "顾大嫂", "孙二娘"]);

export function isFemaleHero(name: string): boolean {
  return FEMALE_HEROES.has(name);
}

export function heroGender(name: string): HeroGender {
  return isFemaleHero(name) ? "female" : "male";
}

/**
 * 从 108 将里不重复地随机抽 count 个角色。返回顺序就是抽到的顺序。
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

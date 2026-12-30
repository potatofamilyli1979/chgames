import type { GameState, PropertyState, Seat } from "./types";

export const TILE_COUNT = 48;
export const PROPERTY_TILE_COUNT = 44;
export const WARD_COUNT = 11;
export const WARD_SIZE = 4;
/** 四个特殊格：驿站、税关、监牢、庙会。 */
export const CORNER_TILE_INDICES = [0, 13, 26, 39] as const;
export const STARTING_CASH = 30_000;
export const START_SALARY = 3_000;
export const START_LANDING_BONUS = 1_500;
export const TAX_MIN = 500;
export const TAX_MAX = 5_000;
export const JAIL_SKIP_TURNS = 1;
export const MAX_LEVEL = 4;
export const MAX_ROUNDS = 24;
export const RENT_MULTIPLIERS = [1, 3, 7, 14] as const;
export const LEVEL_NAMES = ["初置", "修缮", "楼阁", "名楼"] as const;
export const MAJOR_PRICE_MULTIPLIER = 1.45;

export type CityId =
  | "changan"
  | "luoyang"
  | "yanjing"
  | "bianliang"
  | "linan"
  | "jinguan"
  | "dali"
  | "luoxie";

/** 建筑外观类型：四类普通建筑 + 一处名胜大盘专用外观。 */
export type BuildingType = "house" | "shop" | "tower" | "temple" | "major";

export interface LandmarkSeed {
  id: string;
  name: string;
  glyph: string;
  feature: string;
  description: string;
  major?: boolean;
  buildingType: BuildingType;
}

export interface WardSeed {
  id: string;
  name: string;
  color: string;
  blurb: string;
  landmarks: LandmarkSeed[];
}

export interface WardDef extends Omit<WardSeed, "landmarks"> {
  landmarks: LandmarkDef[];
}

export interface LandmarkDef extends LandmarkSeed {
  tile: number;
  cityId: CityId;
  wardId: string;
  price: number;
  baseRent: number;
  major: boolean;
}

export interface CityDef {
  id: CityId;
  name: string;
  modern: string;
  epithet: string;
  color: string;
  blurb: string;
  specialty: string;
  festival: string;
  /** 是否已开放为可玩城市；其他城市先保留风物条目，等后续补齐 48 格棋盘。 */
  playable: boolean;
  wards: WardDef[];
  landmarks: LandmarkDef[];
}

const CITY_METADATA: ReadonlyArray<Omit<CityDef, "playable" | "wards" | "landmarks">> = [
  {
    id: "changan",
    name: "长安",
    modern: "今西安",
    epithet: "十三朝古都",
    color: "#c64b39",
    blurb: "大雁塔的钟声、唐城墙的残垣与西市的驼铃，共同记着盛唐气象。",
    specialty: "唐三彩 · 胡饼 · 葡萄酒",
    festival: "上元灯会",
  },
  {
    id: "luoyang",
    name: "洛阳",
    modern: "今洛阳",
    epithet: "神都",
    color: "#b77a32",
    blurb: "伊阙佛龛、洛邑坊巷与谷雨牡丹，把神都的旧梦一层层铺开。",
    specialty: "洛阳牡丹 · 水席 · 唐三彩",
    festival: "牡丹花会",
  },
  {
    id: "yanjing",
    name: "燕京",
    modern: "今北京",
    epithet: "燕都",
    color: "#9d3f48",
    blurb: "红墙金瓦沿中轴铺展，燕山关隘与燕京八景守着古都气脉。",
    specialty: "折扇 · 景泰蓝 · 京韵大鼓",
    festival: "厂甸庙会",
  },
  {
    id: "bianliang",
    name: "汴梁",
    modern: "今开封",
    epithet: "北宋东京",
    color: "#c08a3e",
    blurb: "汴河穿城，虹桥漕船、府衙青石与州桥灯火照见北宋东京。",
    specialty: "汴绣 · 灌汤包 · 夜市",
    festival: "上元灯会 · 菊花文化节",
  },
  {
    id: "linan",
    name: "临安",
    modern: "今杭州",
    epithet: "东南形胜",
    color: "#3c7d78",
    blurb: "西湖十景、灵隐钟声与御街瓦舍，把宋韵江南写进水光山色。",
    specialty: "西湖龙井 · 宋锦 · 藕粉",
    festival: "西湖荷花会",
  },
  {
    id: "jinguan",
    name: "锦官城",
    modern: "今成都",
    epithet: "天府之国",
    color: "#407a53",
    blurb: "都江堰润泽沃野，青城山藏道观，锦里织机声中是蜀锦与三国旧事。",
    specialty: "蜀锦 · 蜀绣 · 盖碗茶",
    festival: "成都灯会",
  },
  {
    id: "dali",
    name: "大理",
    modern: "今大理",
    epithet: "叶榆",
    color: "#4b7596",
    blurb: "苍山十九峰临着洱海，白族村落、三塔倒影与三月街集市相映。",
    specialty: "白族扎染 · 乳扇 · 沱茶",
    festival: "三月街 · 绕三灵",
  },
  {
    id: "luoxie",
    name: "逻些",
    modern: "今拉萨",
    epithet: "雪域圣城",
    color: "#75609a",
    blurb: "布达拉宫依红山而起，大昭寺的转经道通向八廓街的烟火与雪域晨光。",
    specialty: "藏毯 · 酥油茶 · 唐卡",
    festival: "雪顿节 · 藏历新年",
  },
];

export const ACTIVE_CITY_ID: CityId = "changan";

/**
 * 长安 44 处地标按 11 个街坊排列，每坊 4 处。
 * 棋盘环线每坊恰好连续 4 格；集齐一坊 4 处后该坊租金 ×2。
 */
const CHANGAN_WARD_SEEDS: readonly WardSeed[] = [
  {
    id: "qujiang",
    name: "曲江坊",
    color: "#c2553f",
    blurb: "曲江池畔，杏园探花，长安春日宴游之地。",
    landmarks: [
      {
        id: "dayanta",
        name: "大雁塔",
        glyph: "雁",
        feature: "玄奘译经 · 雁塔题名",
        description: "玄奘法师为存经像而建，塔下雁塔题名，是唐代士子登科的荣光。",
        major: true,
        buildingType: "major",
      },
      {
        id: "daciensi",
        name: "大慈恩寺",
        glyph: "慈",
        feature: "慈恩梵音 · 玄奘道场",
        description: "唐高宗为追福母后所建，玄奘在此主持译经，慈恩宗由此发端。",
        buildingType: "temple",
      },
      {
        id: "qujiangchi",
        name: "曲江池",
        glyph: "曲",
        feature: "曲江流饮 · 杏园探花",
        description: "曲江池畔水光潋滟，新科进士在此宴饮，杏园探花、曲江流饮传为佳话。",
        major: true,
        buildingType: "major",
      },
      {
        id: "furongyuan",
        name: "芙蓉园",
        glyph: "芙",
        feature: "芙蓉水殿 · 上巳游春",
        description: "曲江池南的皇家园林，芙蓉苑中水殿回廊，上巳佳节仕女游春。",
        buildingType: "house",
      },
    ],
  },
  {
    id: "yanta",
    name: "雁塔坊",
    color: "#b78236",
    blurb: "荐福寺塔影之下，译经声与晨钟相和。",
    landmarks: [
      {
        id: "xiaoyanta",
        name: "小雁塔",
        glyph: "小",
        feature: "荐福晨钟 · 义净译经",
        description: "荐福寺内的小雁塔，塔身秀丽，唐代高僧义净自海路求法归来在此译经。",
        major: true,
        buildingType: "major",
      },
      {
        id: "dajianfusi",
        name: "大荐福寺",
        glyph: "荐",
        feature: "翻经院 · 七祖禅院",
        description: "唐中宗为追福父皇而建，寺中设翻经院，义净曾在此译经。",
        buildingType: "temple",
      },
      {
        id: "daxingshansi",
        name: "大兴善寺",
        glyph: "善",
        feature: "密宗祖庭 · 译场重地",
        description: "隋唐皇家寺院，开元年间善无畏、金刚智、不空在此译经，开唐密一脉。",
        buildingType: "temple",
      },
      {
        id: "xiangjisi",
        name: "香积寺",
        glyph: "香",
        feature: "净土祖庭 · 樊川塔影",
        description: "终南山麓的净土宗祖庭，善导法师曾在此弘法，寺塔映着樊川流水。",
        buildingType: "temple",
      },
    ],
  },
  {
    id: "huangcheng",
    name: "皇城坊",
    color: "#9c4a52",
    blurb: "皇城之门与京县衙署，长安政务所出。",
    landmarks: [
      {
        id: "chengtianmen",
        name: "承天门",
        glyph: "承",
        feature: "宫城正门 · 元日大朝",
        description: "太极宫正南门，元日早朝与改元大赦多在门前举行。",
        buildingType: "tower",
      },
      {
        id: "zhuquemen",
        name: "朱雀门",
        glyph: "雀",
        feature: "皇城南门 · 朱雀门街",
        description: "皇城正南门，出朱雀门便是贯通全城的天街。",
        buildingType: "tower",
      },
      {
        id: "changanxianya",
        name: "长安县衙",
        glyph: "县",
        feature: "京县治所 · 长安西境",
        description: "长安县治理皇城以西的坊里，衙署临街，案牍往来不绝。",
        buildingType: "house",
      },
      {
        id: "wannianxianya",
        name: "万年县衙",
        glyph: "万",
        feature: "京县治所 · 万年东境",
        description: "万年县治理皇城以东的坊里，与长安县分理京城东西。",
        buildingType: "house",
      },
    ],
  },
  {
    id: "xishi",
    name: "西市坊",
    color: "#c2953f",
    blurb: "丝路东端的胡商市肆，驼铃与香料铺满街巷。",
    landmarks: [
      {
        id: "daxishi",
        name: "大唐西市",
        glyph: "市",
        feature: "丝路东端 · 胡商云集",
        description: "丝绸之路东端的大市场，胡商云集，驼铃与香料铺满长街。",
        major: true,
        buildingType: "major",
      },
      {
        id: "xishihushang",
        name: "西市胡商",
        glyph: "胡",
        feature: "驼铃胡店 · 香料琉璃",
        description: "西市北来南往的胡商，贩运香料、琉璃与宝石，酒肆里胡姬劝酒。",
        buildingType: "shop",
      },
      {
        id: "jinguangmen",
        name: "金光门",
        glyph: "金",
        feature: "西出金光 · 驿路花雨",
        description: "外郭城西面的中门，门外便是送客与商旅往来的官道。",
        buildingType: "tower",
      },
      {
        id: "kaiyuanmen",
        name: "开远门",
        glyph: "远",
        feature: "开远通西域 · 丝路第一门",
        description: "外郭城西面北门，唐人西行多由此门出城，是丝绸之路的起点。",
        buildingType: "tower",
      },
    ],
  },
  {
    id: "dongshi",
    name: "东市坊",
    color: "#4d7899",
    blurb: "皇城之东的百货市肆，书肆、乐行与笔行云集。",
    landmarks: [
      {
        id: "dongshi",
        name: "东市",
        glyph: "东",
        feature: "百肆云集 · 东市笔行",
        description: "东市是长安城东的大市场，百肆林立，皇亲贵戚也常来采买。",
        major: true,
        buildingType: "major",
      },
      {
        id: "dongshishusi",
        name: "东市书肆",
        glyph: "书",
        feature: "雕版书肆 · 纸墨笔砚",
        description: "东市书肆出售经卷、纸墨与笔砚，举子们常来搜求典籍。",
        buildingType: "shop",
      },
      {
        id: "chunmingmen",
        name: "春明门",
        glyph: "春",
        feature: "东出春明 · 灞柳送客",
        description: "外郭城东面的中门，出门东行可到灞桥，折柳送别多在此处。",
        buildingType: "tower",
      },
      {
        id: "tonghuamen",
        name: "通化门",
        glyph: "通",
        feature: "东通洛阳 · 官道第一门",
        description: "外郭城东面北门，向东通往洛阳的官道经此而去。",
        buildingType: "tower",
      },
    ],
  },
  {
    id: "zhuque",
    name: "朱雀坊",
    color: "#3f807a",
    blurb: "朱雀天街纵贯南北，坊门与唐城墙守着旧都肌理。",
    landmarks: [
      {
        id: "zhuquedajie",
        name: "朱雀大街",
        glyph: "街",
        feature: "百步天街 · 御道朱雀",
        description: "朱雀门至明德门的南北天街，宽逾百步，东西两市百余坊分列两旁。",
        buildingType: "shop",
      },
      {
        id: "mingdemen",
        name: "明德门",
        glyph: "明",
        feature: "外郭正南 · 五门并立",
        description: "外郭城正南门，五条门道并列，是长安城最大的城门。",
        buildingType: "tower",
      },
      {
        id: "tangcitywall",
        name: "唐城墙",
        glyph: "垣",
        feature: "坊墙遗迹 · 东西两市",
        description: "长安城坊墙遗迹，墙内曾是东西两市与百万人口的盛唐都城。",
        buildingType: "tower",
      },
      {
        id: "hanguangmen",
        name: "含光门",
        glyph: "含",
        feature: "皇城西南 · 含光遗址",
        description: "皇城西南门，门外水渠绕城，考古发现的门道遗址仍可寻访。",
        buildingType: "tower",
      },
    ],
  },
  {
    id: "daming",
    name: "大明坊",
    color: "#a4513f",
    blurb: "大明宫千宫之宫，含元殿与麟德殿撑起盛唐气象。",
    landmarks: [
      {
        id: "daminggong",
        name: "大明宫",
        glyph: "宫",
        feature: "千宫之宫 · 丹凤含元",
        description: "唐长安城北的宫殿群，始建于贞观年间，是大唐皇帝听政与居住之所。",
        major: true,
        buildingType: "major",
      },
      {
        id: "hanyuandian",
        name: "含元殿",
        glyph: "元",
        feature: "丹凤朝阳 · 元日大朝",
        description: "大明宫正殿，殿前有翔鸾、栖凤二阁，元日大朝与阅兵多在此举行。",
        buildingType: "tower",
      },
      {
        id: "lindedian",
        name: "麟德殿",
        glyph: "麟",
        feature: "三殿相连 · 宴飨外宾",
        description: "大明宫内规模最大的宴会殿宇，前、中、后三殿相连，常在此宴飨外宾。",
        buildingType: "tower",
      },
      {
        id: "xuanwumen",
        name: "玄武门",
        glyph: "玄",
        feature: "宫城北门 · 禁苑玄武",
        description: "大明宫北面的宫门，门外是禁苑林木与池沼。",
        buildingType: "tower",
      },
    ],
  },
  {
    id: "xingqing",
    name: "兴庆坊",
    color: "#785f9e",
    blurb: "兴庆宫龙池柳色，沉香亭畔花萼相辉。",
    landmarks: [
      {
        id: "xingqinggong",
        name: "兴庆宫",
        glyph: "兴",
        feature: "沉香亭北 · 花萼相辉",
        description: "唐玄宗即位前的藩邸，后扩建为兴庆宫，宫内龙池、沉香亭与花萼楼相映。",
        major: true,
        buildingType: "major",
      },
      {
        id: "chenxiangting",
        name: "沉香亭",
        glyph: "沉",
        feature: "名花倾国 · 沉香亭北",
        description: "兴庆宫中的沉香亭，亭前遍植牡丹，李白曾奉诏在此作清平调。",
        buildingType: "tower",
      },
      {
        id: "huaelou",
        name: "花萼楼",
        glyph: "萼",
        feature: "花萼相辉 · 兄弟同宴",
        description: "兴庆宫的楼阁，玄宗与兄弟诸王宴饮于此，楼名取兄弟和睦之意。",
        buildingType: "tower",
      },
      {
        id: "longchi",
        name: "龙池",
        glyph: "龙",
        feature: "龙池烟柳 · 兴庆池",
        description: "兴庆宫中的池沼，烟柳拂水，宫人画舫游宴其中。",
        buildingType: "house",
      },
    ],
  },
  {
    id: "bashui",
    name: "灞水坊",
    color: "#5b8a8d",
    blurb: "灞水桥边折柳送别，终南山下茶香与钟声。",
    landmarks: [
      {
        id: "baqiao",
        name: "灞桥",
        glyph: "灞",
        feature: "灞柳风雪 · 折柳送别",
        description: "长安东郊灞水上的石桥，桥边柳色依依，唐人送客至此折柳为别。",
        buildingType: "tower",
      },
      {
        id: "weiqiao",
        name: "渭桥",
        glyph: "渭",
        feature: "渭水桥影 · 西去长安",
        description: "渭水之上的桥道，西来东往的车马由此渡渭。",
        buildingType: "tower",
      },
      {
        id: "zhongnanbieye",
        name: "终南别业",
        glyph: "南",
        feature: "终南归隐 · 山居清趣",
        description: "终南山麓的别业，唐代士人常在此营建山居，听泉看云。",
        buildingType: "house",
      },
      {
        id: "caotangsi",
        name: "草堂寺",
        glyph: "草",
        feature: "鸠摩罗什 · 草堂译经",
        description: "后秦时鸠摩罗什在终南山草堂寺译经，三论宗由此传承。",
        buildingType: "temple",
      },
    ],
  },
  {
    id: "qinglong",
    name: "青龙坊",
    color: "#4b7f5a",
    blurb: "乐游原上夕阳，青龙寺中密法，曲江畔杏园探花。",
    landmarks: [
      {
        id: "qinglongsi",
        name: "青龙寺",
        glyph: "青",
        feature: "唐密祖庭 · 惠果道场",
        description: "唐长安东郊的青龙寺，惠果和尚在此传密法，日本空海法师曾来求法。",
        major: true,
        buildingType: "major",
      },
      {
        id: "leyuan",
        name: "乐游原",
        glyph: "乐",
        feature: "乐游原上 · 夕阳无限",
        description: "长安城东南的高地，登原可俯瞰曲江与京城，是唐人登高游赏的胜地。",
        buildingType: "tower",
      },
      {
        id: "qujiangliuyin",
        name: "曲江流饮",
        glyph: "饮",
        feature: "曲水流觞 · 进士宴集",
        description: "新科进士在曲江池畔曲水流觞，宴饮题诗，是长安春日盛事。",
        buildingType: "tower",
      },
      {
        id: "xingyuan",
        name: "杏园",
        glyph: "杏",
        feature: "杏园探花 · 春风得意",
        description: "曲江池畔的杏园，新科进士在此探花宴饮，春风得意马蹄疾。",
        buildingType: "house",
      },
    ],
  },
  {
    id: "liren",
    name: "里仁坊",
    color: "#8a7a4f",
    blurb: "京城的坊里人家，青槐夹道，宅第与歌楼相望。",
    landmarks: [
      {
        id: "pingkangfang",
        name: "平康坊",
        glyph: "平",
        feature: "平康坊里 · 歌楼灯影",
        description: "皇城东侧的坊里，唐代歌楼与旅馆云集，灯火通宵不歇。",
        buildingType: "house",
      },
      {
        id: "chongrenfang",
        name: "崇仁坊",
        glyph: "崇",
        feature: "旅馆乐器 · 崇仁坊中",
        description: "紧邻皇城与东市，坊中旅馆、乐器铺林立，是举子与商人落脚之处。",
        buildingType: "shop",
      },
      {
        id: "xuanyangfang",
        name: "宣阳坊",
        glyph: "宣",
        feature: "朱门宅第 · 宣阳亲仁",
        description: "皇城东面的坊里，官宦宅第相连，门前车马络绎。",
        buildingType: "house",
      },
      {
        id: "qinrenfang",
        name: "亲仁坊",
        glyph: "亲",
        feature: "亲仁坊南 · 汾阳王宅",
        description: "长安城东的坊里，郭子仪等功臣宅第所在，坊内树木深秀。",
        buildingType: "house",
      },
    ],
  },
];

/** 沿环线从左到右的顺序就是 11 个街坊；每坊 4 格。 */
export const CHANGAN_WARD_IDS = CHANGAN_WARD_SEEDS.map((ward) => ward.id);

const PROPERTY_TILE_INDICES: number[] = [];
for (let index = 0; index < TILE_COUNT; index += 1) {
  if (!(CORNER_TILE_INDICES as readonly number[]).includes(index)) PROPERTY_TILE_INDICES.push(index);
}

function priceFor(wardIndex: number, landmarkIndex: number, major: boolean): number {
  const raw = (700 + wardIndex * 70 + landmarkIndex * 25) * (major ? MAJOR_PRICE_MULTIPLIER : 1);
  return Math.round(raw / 10) * 10;
}

function baseRentFor(price: number): number {
  return Math.round((price * 0.4) / 10) * 10;
}

const CHANGAN_WARDS: WardDef[] = CHANGAN_WARD_SEEDS.map((ward, wardIndex) => ({
  ...ward,
  landmarks: ward.landmarks.map((landmark, landmarkIndex) => {
    const major = Boolean(landmark.major);
    const price = priceFor(wardIndex, landmarkIndex, major);
    return {
      ...landmark,
      major,
      tile: PROPERTY_TILE_INDICES[wardIndex * WARD_SIZE + landmarkIndex],
      cityId: "changan",
      wardId: ward.id,
      price,
      baseRent: baseRentFor(price),
    };
  }),
}));

const CHANGAN_LANDMARKS: LandmarkDef[] = CHANGAN_WARDS.flatMap((ward) => ward.landmarks);

/** 八处高价名胜大盘；均在大雁塔、曲江池等 8 处标志性名胜上。 */
export const MAJOR_LANDMARK_IDS: ReadonlySet<string> = new Set(
  CHANGAN_LANDMARKS.filter((landmark) => landmark.major).map((landmark) => landmark.id),
);

/** 八座名城的风物资料都保留，但目前只有长安开放为 48 格可玩棋盘。 */
export const CITIES: readonly CityDef[] = CITY_METADATA.map((city) => ({
  ...city,
  playable: city.id === ACTIVE_CITY_ID,
  wards: city.id === ACTIVE_CITY_ID ? CHANGAN_WARDS : [],
  landmarks: city.id === ACTIVE_CITY_ID ? CHANGAN_LANDMARKS : [],
}));

export const CITY_BY_ID = Object.fromEntries(
  CITIES.map((city) => [city.id, city]),
) as Record<CityId, CityDef>;

export const PLAYABLE_CITIES: readonly CityDef[] = CITIES.filter((city) => city.playable);
export const ACTIVE_CITY: CityDef = CITY_BY_ID[ACTIVE_CITY_ID];

export const WARD_BY_ID: Readonly<Record<string, WardDef>> = Object.fromEntries(
  CITIES.flatMap((city) => city.wards).map((ward) => [ward.id, ward]),
);

export type TileKind = "start" | "tax" | "jail" | "event" | "property";

export interface TileDef {
  index: number;
  kind: TileKind;
  name: string;
  glyph: string;
  description: string;
  cityId?: CityId;
  wardId?: string;
  landmarkId?: string;
  buildingType?: BuildingType;
  major?: boolean;
  price?: number;
  baseRent?: number;
}

const CORNER_TILES: Record<number, Omit<TileDef, "index">> = {
  0: {
    kind: "start",
    name: "驿站",
    glyph: "驿",
    description: "长安驿路起点。经过可领俸禄 3,000 两，停留再得落脚赏银 1,500 两。",
  },
  13: {
    kind: "tax",
    name: "税关",
    glyph: "税",
    description: "按现银一成缴纳商税，最低 500 两，最高 5,000 两。",
  },
  26: {
    kind: "jail",
    name: "监牢",
    glyph: "狱",
    description: "被事件押入者停一回合；寻常路过只是探监，不碍行程。",
  },
  39: {
    kind: "event",
    name: "庙会",
    glyph: "会",
    description: "抽一张长安城事件卡。十一街坊各藏机缘，吉凶由缘。",
  },
};

function buildTiles(): TileDef[] {
  const tiles: TileDef[] = [];
  for (let index = 0; index < TILE_COUNT; index += 1) {
    const corner = CORNER_TILES[index];
    if (corner) {
      tiles.push({ index, ...corner });
      continue;
    }
    const landmark = ACTIVE_CITY.landmarks.find((item) => item.tile === index);
    if (!landmark) {
      throw new Error(`第 ${index} 格没有对应地标`);
    }
    tiles.push({
      index,
      kind: "property",
      name: landmark.name,
      glyph: landmark.glyph,
      description: landmark.description,
      cityId: ACTIVE_CITY_ID,
      wardId: landmark.wardId,
      landmarkId: landmark.id,
      buildingType: landmark.buildingType,
      major: landmark.major,
      price: landmark.price,
      baseRent: landmark.baseRent,
    });
  }
  return tiles;
}

export const TILES: readonly TileDef[] = buildTiles();

export const TILE_BY_INDEX = Object.fromEntries(
  TILES.map((tile) => [tile.index, tile]),
) as Record<number, TileDef>;

export const PROPERTY_TILES: readonly TileDef[] = TILES.filter((tile) => tile.kind === "property");

export function tileOfCity(cityId: CityId): LandmarkDef[] {
  return CITY_BY_ID[cityId].landmarks;
}

export function wardOfTile(tileIndex: number): WardDef | null {
  const tile = TILE_BY_INDEX[tileIndex];
  if (!tile?.wardId) return null;
  return WARD_BY_ID[tile.wardId] ?? null;
}

export function wardOwnedGroup(
  ownership: Record<string, PropertyState>,
  wardId: string,
  owner: Seat,
): boolean {
  const ward = WARD_BY_ID[wardId];
  if (!ward) return false;
  return ward.landmarks.every(
    (landmark) => ownership[String(landmark.tile)]?.owner === owner,
  );
}

export function ownedCountInWard(
  ownership: Record<string, PropertyState>,
  wardId: string,
  owner: Seat,
): number {
  const ward = WARD_BY_ID[wardId];
  if (!ward) return 0;
  return ward.landmarks.filter(
    (landmark) => ownership[String(landmark.tile)]?.owner === owner,
  ).length;
}

export function ownedCount(ownership: Record<string, PropertyState>, owner: Seat): number {
  return PROPERTY_TILES.filter((tile) => ownership[String(tile.index)]?.owner === owner).length;
}

export function ownedCountInCity(
  ownership: Record<string, PropertyState>,
  cityId: CityId,
  owner: Seat,
): number {
  return CITY_BY_ID[cityId].landmarks.filter(
    (landmark) => ownership[String(landmark.tile)]?.owner === owner,
  ).length;
}

export function upgradeCostFor(tileIndex: number, currentLevel: number): number {
  const tile = TILE_BY_INDEX[tileIndex];
  if (!tile || tile.kind !== "property" || !tile.price) return 0;
  if (currentLevel >= MAX_LEVEL) return 0;
  const factor = 0.6 + (currentLevel - 1) * 0.1;
  return Math.round((tile.price * factor) / 10) * 10;
}

export function propertyInvested(tileIndex: number, level: number): number {
  const tile = TILE_BY_INDEX[tileIndex];
  if (!tile || tile.kind !== "property" || !tile.price) return 0;
  let total = tile.price;
  for (let current = 1; current < level; current += 1) {
    total += upgradeCostFor(tileIndex, current);
  }
  return total;
}

export function rentAtLevel(
  tileIndex: number,
  level: number,
  groupOwned: boolean,
): number {
  const tile = TILE_BY_INDEX[tileIndex];
  if (!tile || tile.kind !== "property" || !tile.baseRent) return 0;
  const safeLevel = Math.max(1, Math.min(MAX_LEVEL, level));
  const multiplier = RENT_MULTIPLIERS[safeLevel - 1];
  return Math.round((tile.baseRent * multiplier * (groupOwned ? 2 : 1)) / 10) * 10;
}

export function rentForTile(
  ownership: Record<string, PropertyState>,
  tileIndex: number,
): number {
  const property = ownership[String(tileIndex)];
  const tile = TILE_BY_INDEX[tileIndex];
  if (!property || !tile?.wardId) return 0;
  return rentAtLevel(
    tileIndex,
    property.level,
    wardOwnedGroup(ownership, tile.wardId, property.owner),
  );
}

export function taxForCash(cash: number): number {
  return Math.max(TAX_MIN, Math.min(TAX_MAX, Math.round(cash * 0.1)));
}

export function netWorth(state: GameState, seat: Seat): number {
  const player = state.players[seat];
  if (!player) return 0;
  let total = player.cash;
  for (const tile of PROPERTY_TILES) {
    const property = state.ownership[String(tile.index)];
    if (property?.owner === seat) total += propertyInvested(tile.index, property.level);
  }
  return total;
}

export function solventSeats(state: GameState): Seat[] {
  return state.players.filter((player) => !player.bankrupt).map((player) => player.seat);
}

export function nextSeat(seat: Seat): Seat {
  return (((seat + 1) % 4) + 4) % 4 as Seat;
}

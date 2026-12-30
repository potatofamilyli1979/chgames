import type { GameState, PropertyState, Seat } from "./types";

export const TILE_COUNT = 28;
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

const CITY_SEEDS = [
  {
    id: "changan",
    name: "长安",
    modern: "今西安",
    epithet: "十三朝古都",
    color: "#c64b39",
    blurb: "大雁塔的钟声、唐城墙的残垣与西市的驼铃，共同记着盛唐气象。",
    specialty: "唐三彩 · 胡饼 · 葡萄酒",
    festival: "上元灯会",
    landmarks: [
      {
        id: "dayanta",
        name: "大雁塔",
        glyph: "塔",
        feature: "玄奘译经 · 雁塔题名",
        description: "玄奘法师为存经像而建，塔下雁塔题名，是唐代士子登科的荣光。",
      },
      {
        id: "tangcitywall",
        name: "唐城墙",
        glyph: "垣",
        feature: "坊墙遗迹 · 东西两市",
        description: "长安城坊墙遗迹，墙内曾是东西两市与百万人口的盛唐都城。",
      },
      {
        id: "daxishi",
        name: "大唐西市",
        glyph: "市",
        feature: "丝路东端 · 胡商云集",
        description: "丝绸之路东端的大市场，胡商云集，驼铃与香料铺满长街。",
      },
    ],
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
    landmarks: [
      {
        id: "longmenshiku",
        name: "龙门石窟",
        glyph: "窟",
        feature: "伊阙佛龛 · 卢舍那",
        description: "伊水两岸的崖壁佛龛，卢舍那大佛静看千年，石刻题记遍布山崖。",
      },
      {
        id: "luoyigucheng",
        name: "洛邑古城",
        glyph: "邑",
        feature: "洛水坊巷 · 文峰塔",
        description: "洛水之北的坊巷，文峰塔与护城河映着神都旧影。",
      },
      {
        id: "mudanyuan",
        name: "国色牡丹",
        glyph: "花",
        feature: "谷雨花会 · 洛阳红",
        description: "谷雨时节牡丹倾城，洛阳红开遍宫苑与街巷，花会鼓乐彻夜不歇。",
      },
    ],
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
    landmarks: [
      {
        id: "gugong",
        name: "故宫",
        glyph: "宫",
        feature: "中轴宫城 · 红墙金瓦",
        description: "明清宫城，红墙金瓦沿中轴铺展，角楼倒影落在护城河上。",
      },
      {
        id: "changcheng",
        name: "万里长城",
        glyph: "关",
        feature: "燕山隘口 · 居庸叠翠",
        description: "燕山隘口上的关城，烽燧与垛口守望北疆，居庸关下松柏成行。",
      },
      {
        id: "yanjingbajing",
        name: "燕京八景",
        glyph: "景",
        feature: "太液秋风 · 琼岛春阴",
        description: "太液秋风、琼岛春阴、卢沟晓月……八处景致被题咏成册，传唱京城。",
      },
    ],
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
    landmarks: [
      {
        id: "qingmingshangheyuan",
        name: "清明上河园",
        glyph: "河",
        feature: "虹桥漕船 · 汴河市井",
        description: "依《清明上河图》复原的汴河两岸市井，虹桥漕船往来如画。",
      },
      {
        id: "kaifengfu",
        name: "开封府",
        glyph: "府",
        feature: "北宋首府 · 包公青天",
        description: "北宋东京的首府衙门，包公传说在照壁与青石板上代代流传。",
      },
      {
        id: "dongjingcheng",
        name: "北宋东京城",
        glyph: "京",
        feature: "州桥明月 · 御街灯火",
        description: "汴河穿城而过，州桥明月与御街灯火照见北宋东京的繁华夜市。",
      },
    ],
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
    landmarks: [
      {
        id: "xihu",
        name: "西湖",
        glyph: "湖",
        feature: "西湖十景 · 画舫荷风",
        description: "苏堤春晓、断桥残雪，十景沿湖铺开，画舫入荷风，山影落水中。",
      },
      {
        id: "lingyinsi",
        name: "灵隐寺",
        glyph: "寺",
        feature: "飞来峰 · 千年钟声",
        description: "飞来峰下的千年古刹，钟声与石刻造像相映，香客沿冷泉古道而来。",
      },
      {
        id: "songyunyujie",
        name: "宋韵御街",
        glyph: "街",
        feature: "南宋中轴 · 瓦舍勾栏",
        description: "南宋皇城前的中轴长街，瓦舍勾栏与茶坊酒肆相连，百戏昼夜不绝。",
      },
    ],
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
    landmarks: [
      {
        id: "dujiangyan",
        name: "都江堰",
        glyph: "堰",
        feature: "鱼嘴分水 · 天府沃野",
        description: "李冰父子开凿的水利工程，分水鱼嘴与飞沙堰润泽成都平原。",
      },
      {
        id: "qingchengshan",
        name: "青城山",
        glyph: "山",
        feature: "青城天下幽 · 道观",
        description: "青城天下幽，道观藏在层层叠叠的林木间，石阶与溪声相伴。",
      },
      {
        id: "jinli",
        name: "锦里",
        glyph: "锦",
        feature: "蜀锦织机 · 三国旧事",
        description: "蜀锦织机与茶馆变脸声里的老街，三国故事在灯影里说不完。",
      },
    ],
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
    landmarks: [
      {
        id: "cangshanerhai",
        name: "苍山洱海",
        glyph: "海",
        feature: "十九峰 · 洱海田园",
        description: "苍山十九峰临着洱海，白族村落与田园铺在水岸，晨雾从湖面升起。",
      },
      {
        id: "chongshengsi",
        name: "崇圣寺三塔",
        glyph: "塔",
        feature: "三塔倒影 · 千年古刹",
        description: "三塔倒影立于洱海西岸，是大理的千年地标，砖塔细节历久弥新。",
      },
      {
        id: "sanyuejie",
        name: "三月街",
        glyph: "街",
        feature: "白族赶街 · 赛马对歌",
        description: "每年农历三月，白族与各族群众赶街交易，赛马、对歌与土产集市连成一片。",
      },
    ],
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
    landmarks: [
      {
        id: "budalagong",
        name: "布达拉宫",
        glyph: "宫",
        feature: "红山宫堡 · 白宫红宫",
        description: "依红山而建，白宫红宫层层叠起，金顶俯瞰拉萨河谷与雪域晨光。",
      },
      {
        id: "dazhaosi",
        name: "大昭寺",
        glyph: "寺",
        feature: "释迦等身像 · 转经道",
        description: "供奉释迦牟尼十二岁等身像，是藏地信众心中的圣地，寺前酥油灯长明。",
      },
      {
        id: "bajiaojie",
        name: "八廓街",
        glyph: "廓",
        feature: "转经道 · 唐卡藏毯",
        description: "环绕大昭寺的转经道，唐卡、藏毯与甜茶馆挤满街巷，转经筒声不绝。",
      },
    ],
  },
] as const;

export type CityId = (typeof CITY_SEEDS)[number]["id"];

export interface LandmarkDef {
  id: string;
  name: string;
  glyph: string;
  feature: string;
  description: string;
  tile: number;
  cityId: CityId;
  price: number;
  baseRent: number;
  /** 每城一处「名胜大盘」：地价更高，棋盘旁另有 2×2 景区块。 */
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
  landmarks: LandmarkDef[];
}

export type TileKind = "start" | "tax" | "jail" | "event" | "property";

export interface TileDef {
  index: number;
  kind: TileKind;
  name: string;
  glyph: string;
  description: string;
  cityId?: CityId;
  landmarkId?: string;
  price?: number;
  baseRent?: number;
}

/** 沿外环顺时针：0 为左下角驿站，格号即行走顺序。 */
const CITY_TILE_LAYOUT: Record<CityId, readonly [number, number, number]> = {
  changan: [1, 2, 3],
  luoyang: [4, 5, 6],
  yanjing: [8, 9, 10],
  bianliang: [11, 12, 13],
  linan: [15, 16, 17],
  jinguan: [18, 19, 20],
  dali: [22, 23, 24],
  luoxie: [25, 26, 27],
};

/** 八处高价名胜：大雁塔、龙门石窟、故宫、清明上河园、西湖、都江堰、崇圣寺三塔、布达拉宫。 */
export const MAJOR_LANDMARK_IDS: ReadonlySet<string> = new Set([
  "dayanta",
  "longmenshiku",
  "gugong",
  "qingmingshangheyuan",
  "xihu",
  "dujiangyan",
  "chongshengsi",
  "budalagong",
]);

export const MAJOR_PRICE_MULTIPLIER = 1.45;

function priceFor(cityIndex: number, landmarkIndex: number, major: boolean): number {
  const raw = (1_000 + cityIndex * 220 + landmarkIndex * 140) * (major ? MAJOR_PRICE_MULTIPLIER : 1);
  return Math.round(raw / 10) * 10;
}

function baseRentFor(price: number): number {
  return Math.round((price * 0.4) / 10) * 10;
}

export const CITIES: readonly CityDef[] = CITY_SEEDS.map((seed, cityIndex) => ({
  ...seed,
  landmarks: seed.landmarks.map((landmark, landmarkIndex) => {
    const major = MAJOR_LANDMARK_IDS.has(landmark.id);
    const price = priceFor(cityIndex, landmarkIndex, major);
    return {
      ...landmark,
      tile: CITY_TILE_LAYOUT[seed.id][landmarkIndex],
      cityId: seed.id,
      price,
      baseRent: baseRentFor(price),
      major,
    };
  }),
}));

export const CITY_BY_ID = Object.fromEntries(
  CITIES.map((city) => [city.id, city]),
) as Record<CityId, CityDef>;

const CORNER_TILES: Record<number, Omit<TileDef, "index">> = {
  0: {
    kind: "start",
    name: "驿站",
    glyph: "驿",
    description: "驿路起点。经过可领俸禄 3,000 两，停留再得落脚赏银 1,500 两。",
  },
  7: {
    kind: "tax",
    name: "税关",
    glyph: "税",
    description: "按现银一成缴纳商税，最低 500 两，最高 5,000 两。",
  },
  14: {
    kind: "jail",
    name: "监牢",
    glyph: "狱",
    description: "被事件押入者停一回合；寻常路过只是探监，不碍行程。",
  },
  21: {
    kind: "event",
    name: "庙会",
    glyph: "会",
    description: "抽一张名城事件卡。八座名城各藏两段机缘，吉凶由缘。",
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
    const city = CITIES.find((item) => item.landmarks.some((landmark) => landmark.tile === index));
    const landmark = city?.landmarks.find((item) => item.tile === index);
    if (!city || !landmark) {
      throw new Error(`第 ${index} 格没有对应城市地标`);
    }
    tiles.push({
      index,
      kind: "property",
      name: landmark.name,
      glyph: landmark.glyph,
      description: landmark.description,
      cityId: city.id,
      landmarkId: landmark.id,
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

export function cityOwnedGroup(
  ownership: Record<string, PropertyState>,
  cityId: CityId,
  owner: Seat,
): boolean {
  return CITY_BY_ID[cityId].landmarks.every(
    (landmark) => ownership[String(landmark.tile)]?.owner === owner,
  );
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
  if (!property || !tile?.cityId) return 0;
  return rentAtLevel(
    tileIndex,
    property.level,
    cityOwnedGroup(ownership, tile.cityId, property.owner),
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

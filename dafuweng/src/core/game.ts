import {
  CHARACTER_IDS,
  characterName,
  pickOpponents,
  pickWaterMarginCharacters,
  validCharacterSet,
  type CharacterId,
} from "../characters";
import {
  ACTIVE_CITY,
  ACTIVE_CITY_ID,
  CITY_BY_ID,
  WARD_BY_ID,
  type CityId,
  MAX_LEVEL,
  MAX_ROUNDS,
  PROPERTY_TILES,
  STARTING_CASH,
  START_LANDING_BONUS,
  START_SALARY,
  TILE_BY_INDEX,
  TILE_COUNT,
  ownedCount,
  ownedCountInCity,
  wardOwnedGroup,
  netWorth,
  propertyInvested,
  rentForTile,
  solventSeats,
  taxForCash,
  upgradeCostFor,
} from "./board";
import { GOD_IDS, GOD_NAMES, emptyGods, hasGod } from "./gods";
import { EVENT_CARD_IDS, eventCard, type EventCard } from "./events";
import { nextRandom, shuffleWithState } from "./rng";
import type {
  Difficulty,
  GameResult,
  GameState,
  LogEntry,
  PlayerState,
  PropertyState,
  Seat,
  SoundName,
} from "./types";

export interface CreateGameOptions {
  seed?: number;
  difficulty?: Difficulty;
  humanSeat?: Seat | null;
  humanCharacterId?: CharacterId;
  /** 按座位顺序给出完整 4 人；未给出时按种子抽 4 人。 */
  characters?: CharacterId[];
}

export function formatMoney(value: number): string {
  return `${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export function randomSeed(): number {
  return (Math.floor(Math.random() * 0xffffffff) || 1) >>> 0;
}

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function appendLog(
  state: GameState,
  text: string,
  tone: LogEntry["tone"] = "normal",
  sound?: SoundName,
): void {
  const entry: LogEntry = { id: state.nextLogId, text, tone };
  state.nextLogId += 1;
  if (sound) entry.sound = sound;
  state.log.push(entry);
  if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
}

function playerLabel(state: GameState, seat: Seat): string {
  const player = state.players[seat];
  return player.isHuman ? `你（${player.name}）` : player.name;
}

function currentPlayer(state: GameState): PlayerState {
  return state.players[state.current];
}

function assignCharacters(
  seed: number,
  humanSeat: Seat | null,
  humanCharacterId?: CharacterId,
  characters?: CharacterId[],
): CharacterId[] {
  if (characters) {
    if (!validCharacterSet(characters)) throw new Error("四人角色必须互不重复且来自水浒 15 人池");
    return characters;
  }
  if (humanSeat !== null && humanCharacterId) {
    const opponents = pickOpponents(humanCharacterId, seed);
    const ordered = [...opponents];
    ordered.splice(humanSeat, 0, humanCharacterId);
    return ordered;
  }
  return pickWaterMarginCharacters(seed);
}

/**
 * 新建一局四人游戏。当前座位从人类座位（或 0 号位）开始，骰子与牌堆状态完全可复现。
 */
export function createGame(options: CreateGameOptions = {}): GameState {
  const seed = (options.seed ?? randomSeed()) >>> 0 || 1;
  const humanSeat = options.humanSeat === undefined ? 0 : options.humanSeat;
  const characters = assignCharacters(
    seed,
    humanSeat,
    options.humanCharacterId,
    options.characters,
  );
  const shuffledDeck = shuffleWithState(EVENT_CARD_IDS, (seed ^ 0x27d4eb2f) >>> 0);

  const players: PlayerState[] = characters.map((characterId, index) => ({
    seat: index as Seat,
    name: characterName(characterId),
    characterId,
    isHuman: humanSeat === index,
    cash: STARTING_CASH,
    position: 0,
    jailTurns: 0,
    gods: emptyGods(),
    bankrupt: false,
  }));

  const state: GameState = {
    version: 2,
    seed,
    rngState: shuffledDeck.state || 0x9e3779b9,
    difficulty: options.difficulty ?? "normal",
    humanSeat,
    players,
    current: (humanSeat ?? 0) as Seat,
    round: 1,
    turn: 1,
    phase: "await-roll",
    pendingTile: null,
    pendingCard: null,
    eventDeck: shuffledDeck.items,
    eventDiscard: [],
    ownership: {},
    lastRoll: null,
    log: [],
    result: null,
    nextLogId: 1,
    nextRollId: 1,
  };

  const order = players.map((player) => player.name).join("、");
  appendLog(state, `四人入局：${order}。各持现银 ${formatMoney(STARTING_CASH)} 两。`);
  appendLog(
    state,
    `第 1 轮开始，${playerLabel(state, state.current)}先掷骰。`,
  );
  return state;
}

function rankingOf(state: GameState): GameResult["ranking"] {
  return state.players
    .map((player) => ({
      seat: player.seat,
      cash: player.cash,
      netWorth: player.bankrupt ? 0 : netWorth(state, player.seat),
      properties: PROPERTY_TILES.filter(
        (tile) => state.ownership[String(tile.index)]?.owner === player.seat,
      ).length,
    }))
    .sort((a, b) => {
      if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth;
      if (b.cash !== a.cash) return b.cash - a.cash;
      return a.seat - b.seat;
    });
}

function finish(state: GameState, result: Omit<GameResult, "ranking">): void {
  if (state.result) return;
  state.result = { ...result, ranking: rankingOf(state) };
  state.phase = "ended";
  state.pendingTile = null;
  state.pendingCard = null;
  appendLog(state, `${state.players[result.winner].name}赢得本局：${result.reason}`, "good", "win");
}

function finishByOneSolvent(state: GameState): void {
  if (state.result) return;
  const solvent = solventSeats(state);
  if (solvent.length === 1) {
    const winner = solvent[0];
    finish(state, {
      kind: "bankruptcy",
      winner,
      reason: "其余三家先后破产，成为唯一仍在场上的富翁。",
    });
  }
}

function finishByRounds(state: GameState): void {
  if (state.result) return;
  const ranking = rankingOf(state);
  const winner = ranking[0].seat;
  finish(state, {
    kind: "rounds",
    winner,
    reason: `第 ${MAX_ROUNDS} 轮结束，按现银与地产估值结算，${state.players[winner].name}居首。`,
  });
}

function findNextSolvent(state: GameState, start: Seat): Seat | null {
  for (let offset = 1; offset <= 4; offset += 1) {
    const seat = (((start + offset) % 4) + 4) % 4 as Seat;
    if (!state.players[seat].bankrupt) return seat;
  }
  return null;
}

function assetSaleValue(tileIndex: number, property: PropertyState): number {
  return Math.floor((propertyInvested(tileIndex, property.level) * 0.5) / 10) * 10;
}

/**
 * 向某位玩家收取银两。现银不足时按“先卖低估值地产”的顺序自动变卖（五成估值），
 * 仍不足则宣告破产并清空其地产。付费给银行且场上只剩一位未破产者时不得令其破产，
 * 以免出现“无人生还”的死局。返回实际支付金额。
 */
function chargePlayer(
  state: GameState,
  seat: Seat,
  amount: number,
  creditor: Seat | null,
  reason: string,
): number {
  const payer = state.players[seat];
  if (!payer || payer.bankrupt || amount <= 0) return 0;

  let due = amount;
  if (creditor === null && solventSeats(state).length <= 1) {
    due = Math.min(due, payer.cash);
  }

  if (payer.cash < due) {
    const owned = PROPERTY_TILES.filter(
      (tile) => state.ownership[String(tile.index)]?.owner === seat,
    ).sort((a, b) => {
      const aProperty = state.ownership[String(a.index)];
      const bProperty = state.ownership[String(b.index)];
      return (
        propertyInvested(a.index, aProperty?.level ?? 1) -
        propertyInvested(b.index, bProperty?.level ?? 1)
      );
    });
    for (const tile of owned) {
      if (payer.cash >= due) break;
      const property = state.ownership[String(tile.index)];
      if (!property) continue;
      const sale = assetSaleValue(tile.index, property);
      delete state.ownership[String(tile.index)];
      payer.cash += sale;
      appendLog(
        state,
        `${payer.name}现银不足，变卖${tile.name}（${property.level}级），收回 ${formatMoney(sale)} 两。`,
        "danger",
      );
    }
  }

  const paid = Math.min(payer.cash, due);
  payer.cash -= paid;
  if (creditor !== null && creditor !== seat) {
    state.players[creditor].cash += paid;
  }

  if (paid < due) {
    payer.bankrupt = true;
    payer.cash = 0;
    payer.jailTurns = 0;
    payer.gods = emptyGods();
    for (const tile of PROPERTY_TILES) {
      if (state.ownership[String(tile.index)]?.owner === seat) {
        delete state.ownership[String(tile.index)];
      }
    }
    appendLog(state, `${payer.name}无力支付${reason}，宣告破产，名下地产全部放出。`, "danger");
  }

  return paid;
}

export function canBuyTile(state: GameState): boolean {
  if (state.phase !== "await-buy" || state.pendingTile === null) return false;
  const tile = TILE_BY_INDEX[state.pendingTile];
  const player = currentPlayer(state);
  return Boolean(
    tile?.kind === "property" &&
      !state.ownership[String(tile.index)] &&
      !player.bankrupt &&
      tile.price &&
      player.cash >= tile.price,
  );
}

export function canUpgradeTile(state: GameState): boolean {
  if (state.phase !== "await-upgrade" || state.pendingTile === null) return false;
  const property = state.ownership[String(state.pendingTile)];
  const player = currentPlayer(state);
  return Boolean(
    property &&
      property.owner === state.current &&
      property.level < MAX_LEVEL &&
      !player.bankrupt &&
      player.cash >= upgradeCostFor(state.pendingTile, property.level),
  );
}

export function rollDice(state: GameState, forcedDice?: [number, number]): GameState {
  if (state.phase !== "await-roll" || state.result) return state;
  const next = cloneState(state);
  const player = currentPlayer(next);
  if (player.bankrupt) return state;

  let rngState = next.rngState;
  let first: number;
  let second: number;
  if (forcedDice) {
    [first, second] = forcedDice;
    if (
      !Number.isInteger(first) ||
      !Number.isInteger(second) ||
      first < 1 ||
      first > 6 ||
      second < 1 ||
      second > 6
    ) {
      throw new Error("骰子点数必须在 1–6 之间");
    }
  } else {
    const roll1 = nextRandom(rngState);
    const roll2 = nextRandom(roll1.state);
    first = 1 + Math.floor(roll1.value * 6);
    second = 1 + Math.floor(roll2.value * 6);
    rngState = roll2.state;
  }
  next.rngState = rngState;
  const total = first + second;
  const from = player.position;
  let passes = 0;
  const path: number[] = [];
  for (let step = 0; step < total; step += 1) {
    player.position = (player.position + 1) % TILE_COUNT;
    path.push(player.position);
    if (player.position === 0) passes += 1;
  }
  if (passes > 0) {
    player.cash += passes * START_SALARY;
    appendLog(
      next,
      `${player.name}经过驿站，领取俸禄 ${formatMoney(passes * START_SALARY)} 两。`,
      "good",
    );
  }

  next.lastRoll = {
    id: next.nextRollId,
    seat: player.seat,
    dice: [first, second],
    total,
    from,
    to: player.position,
    path,
  };
  next.nextRollId += 1;
  next.pendingTile = null;
  next.pendingCard = null;
  appendLog(next, `${player.name}掷出 ${first} + ${second} = ${total} 点。`, "normal", "dice");

  resolveLanding(next);
  return next;
}

function resolveLanding(state: GameState): void {
  const player = currentPlayer(state);
  const tile = TILE_BY_INDEX[player.position];
  if (!tile) return;
  state.pendingTile = null;
  state.pendingCard = null;

  if (tile.kind === "start") {
    player.cash += START_LANDING_BONUS;
    appendLog(
      state,
      `${player.name}停在驿站，领取落脚赏银 ${formatMoney(START_LANDING_BONUS)} 两。`,
      "good",
    );
    state.phase = "await-end";
    return;
  }

  if (tile.kind === "tax") {
    const tax = taxForCash(player.cash);
    const paid = chargePlayer(state, player.seat, tax, null, "商税");
    appendLog(
      state,
      `${player.name}在税关缴纳商税 ${formatMoney(paid)} 两。`,
      "money",
      "rent",
    );
    state.phase = "await-end";
    finishByOneSolvent(state);
    return;
  }

  if (tile.kind === "jail") {
    appendLog(state, `${player.name}路过监牢，探监片刻后继续赶路。`);
    state.phase = "await-end";
    return;
  }

  if (tile.kind === "event") {
    drawEventCard(state);
    return;
  }

  const property = state.ownership[String(tile.index)];
  if (!property) {
    if (tile.price && player.cash >= tile.price) {
      state.pendingTile = tile.index;
      state.phase = "await-buy";
      appendLog(
        state,
        `${player.name}来到${tile.name}，可花 ${formatMoney(tile.price)} 两置地。`,
      );
    } else {
      state.phase = "await-end";
      appendLog(
        state,
        `${player.name}来到${tile.name}，现银不足，无法置地。`,
        "danger",
      );
    }
    return;
  }

  if (property.owner === player.seat) {
    const cost = upgradeCostFor(tile.index, property.level);
    if (property.level < MAX_LEVEL && player.cash >= cost) {
      state.pendingTile = tile.index;
      state.phase = "await-upgrade";
      appendLog(
        state,
        `${player.name}回到自己的${tile.name}，可花 ${formatMoney(cost)} 两升级。`,
      );
    } else {
      state.phase = "await-end";
      appendLog(state, `${player.name}回到自己的${tile.name}，暂未扩建。`);
    }
    return;
  }

  const owner = state.players[property.owner];
  let rent = rentForTile(state.ownership, tile.index);
  const modifiers: string[] = [];
  if (hasGod(owner.gods, "caishen")) {
    rent = Math.round((rent * 1.5) / 10) * 10;
    modifiers.push("财神加成");
  }
  if (hasGod(player.gods, "shuaishen")) {
    rent = Math.round((rent * 1.5) / 10) * 10;
    modifiers.push("衰神加价");
  }
  const paid = chargePlayer(state, player.seat, rent, owner.seat, "过路费");
  if (paid > 0) {
    appendLog(
      state,
      `${player.name}在${tile.name}缴纳过路费 ${formatMoney(paid)} 两给${owner.name}${
        modifiers.length > 0 ? `（${modifiers.join("、")}）` : ""
      }。`,
      "money",
      "rent",
    );
  }
  state.phase = "await-end";
  finishByOneSolvent(state);
}

interface EventOutcome {
  result: string;
  cityId: CityId | null;
}

function applyEventCard(state: GameState, card: EventCard): EventOutcome {
  const player = currentPlayer(state);
  const effect = card.effect;
  const luckyBonus = hasGod(player.gods, "lucky") ? 1.5 : 1;
  const noCity = { cityId: null };
  if (effect.kind === "gain") {
    const amount = Math.round(effect.amount * luckyBonus);
    player.cash += amount;
    return { result: `获得 ${formatMoney(amount)} 两`, ...noCity };
  }
  if (effect.kind === "pay") {
    const paid = chargePlayer(state, player.seat, effect.amount, null, "城市捐输");
    finishByOneSolvent(state);
    if (player.bankrupt) return { result: `无力支付，宣告破产`, ...noCity };
    return { result: `支付 ${formatMoney(paid)} 两`, ...noCity };
  }
  if (effect.kind === "collect") {
    let total = 0;
    const amount = Math.round(effect.amount * luckyBonus);
    for (const other of state.players) {
      if (other.seat === player.seat || other.bankrupt) continue;
      const paid = chargePlayer(state, other.seat, amount, player.seat, "随喜");
      total += paid;
      if (paid > 0) {
        appendLog(
          state,
          `${other.name}向${player.name}随喜 ${formatMoney(paid)} 两。`,
          "money",
          "rent",
        );
      }
    }
    finishByOneSolvent(state);
    return { result: `共收 ${formatMoney(total)} 两`, ...noCity };
  }
  if (effect.kind === "perProperty") {
    const count = ownedCount(state.ownership, player.seat);
    const amount = Math.round(count * effect.amount * luckyBonus);
    player.cash += amount;
    return {
      result:
        count > 0
          ? `名下 ${count} 处地产，共收 ${formatMoney(amount)} 两`
          : "名下暂无地产，未收到贺仪",
      ...noCity,
    };
  }
  if (effect.kind === "perCity") {
    const count = ownedCountInCity(state.ownership, effect.cityId, player.seat);
    const amount = Math.round((count > 0 ? effect.amount : effect.fallback) * luckyBonus);
    player.cash += amount;
    return {
      result:
        count > 0
          ? `持有${CITY_BY_ID[effect.cityId].name}地产，获得 ${formatMoney(amount)} 两`
          : `未持有${CITY_BY_ID[effect.cityId].name}地产，获得 ${formatMoney(amount)} 两`,
      ...noCity,
    };
  }
  if (effect.kind === "jail") {
    player.jailTurns = Math.max(player.jailTurns, effect.turns);
    return { result: "被押入监牢，下一回合停骰", ...noCity };
  }
  if (effect.kind === "moveToStart") {
    player.position = 0;
    const amount = Math.round((START_SALARY + START_LANDING_BONUS) * luckyBonus);
    player.cash += amount;
    return {
      result: `回到驿站，领取俸禄与赏银共 ${formatMoney(amount)} 两`,
      ...noCity,
    };
  }
  if (effect.kind === "freeUpgrade") {
    const candidates = PROPERTY_TILES.filter((tile) => {
      const property = state.ownership[String(tile.index)];
      return property?.owner === player.seat && property.level < MAX_LEVEL;
    }).sort((a, b) => (b.baseRent ?? 0) - (a.baseRent ?? 0));
    const tile = candidates[0];
    if (!tile) return { result: "名下没有可升级的地产，善缘留待来日", ...noCity };
    const property = state.ownership[String(tile.index)];
    property.level += 1;
    return {
      result: `${tile.name}免费升至 ${property.level} 级（${
        ["初置", "修缮", "楼阁", "名楼"][property.level - 1]
      }）`,
      ...noCity,
    };
  }
  if (effect.kind === "god") {
    player.gods = {
      ...player.gods,
      [effect.god]: Math.max(player.gods[effect.god] ?? 0, effect.turns),
    };
    return {
      result: `${GOD_NAMES[effect.god]}庇佑，持续 ${effect.turns} 个自己的回合`,
      ...noCity,
    };
  }
  if (effect.kind === "disaster") {
    const candidates = ACTIVE_CITY.wards.filter((ward) =>
      ward.landmarks.some((landmark) => state.ownership[String(landmark.tile)]),
    );
    if (candidates.length === 0) {
      return { result: "天灾掠过空坊，暂无建筑可毁", ...noCity };
    }
    const roll = nextRandom(state.rngState);
    state.rngState = roll.state;
    const ward = candidates[Math.min(candidates.length - 1, Math.floor(roll.value * candidates.length))];
    let lowered = 0;
    let destroyed = 0;
    let protectedCount = 0;
    for (const landmark of ward.landmarks) {
      const property = state.ownership[String(landmark.tile)];
      if (!property) continue;
      const owner = state.players[property.owner];
      if (hasGod(owner.gods, "lucky")) {
        protectedCount += 1;
        continue;
      }
      if (property.level <= 1) {
        delete state.ownership[String(landmark.tile)];
        destroyed += 1;
        appendLog(state, `${owner.name}的${landmark.name}在${card.title}中化为废墟。`, "danger");
      } else {
        property.level -= 1;
        lowered += 1;
      }
    }
    const parts = [`${lowered} 处降级`, `${destroyed} 处化为废墟`];
    if (protectedCount > 0) parts.push(`${protectedCount} 处受幸运星庇护`);
    return {
      result: `${ward.name}遭${card.title}：${parts.join("，")}`,
      cityId: ACTIVE_CITY_ID,
    };
  }
  return { result: "平安无事", ...noCity };
}

function drawEventCard(state: GameState): void {
  if (state.eventDeck.length === 0) {
    if (state.eventDiscard.length === 0) {
      state.eventDeck = shuffleWithState(EVENT_CARD_IDS, state.rngState).items;
      state.rngState = (state.rngState ^ 0x6c8e9cf5) >>> 0 || 1;
    } else {
      const reshuffled = shuffleWithState(state.eventDiscard, state.rngState);
      state.eventDeck = reshuffled.items;
      state.rngState = reshuffled.state;
      state.eventDiscard = [];
    }
  }
  const cardId = state.eventDeck.pop();
  if (!cardId) {
    state.phase = "await-end";
    return;
  }
  state.eventDiscard.push(cardId);
  const card = eventCard(cardId);
  if (!card) {
    state.phase = "await-end";
    return;
  }
  const player = currentPlayer(state);
  const outcome = applyEventCard(state, card);
  const cityId = outcome.cityId ?? card.cityId;
  state.pendingCard = {
    cardId: card.id,
    cityId,
    cityName: cityId ? CITY_BY_ID[cityId].name : "庙会",
    title: card.title,
    text: card.text,
    result: outcome.result,
  };
  appendLog(
    state,
    `${player.name}在庙会抽到「${card.title}」：${outcome.result}。`,
    card.effect.kind === "disaster" ? "danger" : "normal",
    "card",
  );
  if (!state.result) state.phase = "await-card";
}

export function buyProperty(state: GameState): GameState {
  if (state.result || !canBuyTile(state) || state.pendingTile === null) return state;
  const next = cloneState(state);
  const tileIndex = state.pendingTile;
  const tile = TILE_BY_INDEX[tileIndex];
  const player = currentPlayer(next);
  const cityId = tile?.cityId;
  if (!tile?.price || !cityId) return state;
  player.cash -= tile.price;
  next.ownership[String(tile.index)] = { owner: next.current, level: 1 };
  appendLog(
    next,
    `${player.name}花 ${formatMoney(tile.price)} 两购得${tile.name}。`,
    "money",
    "buy",
  );
  const ward = tile.wardId ? WARD_BY_ID[tile.wardId] : null;
  if (ward && wardOwnedGroup(next.ownership, ward.id, next.current)) {
    appendLog(next, `${player.name}集齐${ward.name}四处地标，该坊租金翻倍！`, "good");
  }
  const upgradeCost = upgradeCostFor(tile.index, 1);
  if (player.cash >= upgradeCost && MAX_LEVEL > 1) {
    next.phase = "await-upgrade";
    next.pendingTile = tile.index;
  } else {
    next.phase = "await-end";
    next.pendingTile = null;
  }
  return next;
}

export function skipPurchase(state: GameState): GameState {
  if (state.result || state.phase !== "await-buy") return state;
  const next = cloneState(state);
  appendLog(next, `${currentPlayer(next).name}放弃置地，继续赶路。`);
  next.pendingTile = null;
  next.phase = "await-end";
  return next;
}

export function upgradeProperty(state: GameState): GameState {
  if (state.result || !canUpgradeTile(state) || state.pendingTile === null) return state;
  const next = cloneState(state);
  const tileIndex = state.pendingTile;
  const tile = TILE_BY_INDEX[tileIndex];
  const property = next.ownership[String(tileIndex)];
  if (!tile || !property) return state;
  const cost = upgradeCostFor(tile.index, property.level);
  const player = currentPlayer(next);
  player.cash -= cost;
  property.level += 1;
  appendLog(
    next,
    `${player.name}花 ${formatMoney(cost)} 两，将${tile.name}升至 ${property.level} 级（${
      ["初置", "修缮", "楼阁", "名楼"][property.level - 1]
    }）。`,
    "money",
    "buy",
  );
  if (property.level < MAX_LEVEL && player.cash >= upgradeCostFor(tile.index, property.level)) {
    next.phase = "await-upgrade";
    next.pendingTile = tile.index;
  } else {
    next.phase = "await-end";
    next.pendingTile = null;
  }
  return next;
}

export function dismissCard(state: GameState): GameState {
  if (state.result || state.phase !== "await-card") return state;
  const next = cloneState(state);
  next.pendingCard = null;
  next.phase = "await-end";
  return next;
}

export function endTurn(state: GameState): GameState {
  if (state.result || (state.phase !== "await-end" && state.phase !== "await-upgrade")) {
    return state;
  }
  const next = cloneState(state);
  next.pendingTile = null;
  next.pendingCard = null;
  finishByOneSolvent(next);
  if (next.result) return next;
  advanceTurn(next);
  return next;
}

function advanceTurn(state: GameState): void {
  let guard = 0;
  while (guard < 24) {
    guard += 1;
    const previous = state.current;
    const nextSeat = findNextSolvent(state, previous);
    if (nextSeat === null) {
      finishByRounds(state);
      return;
    }
    if (nextSeat <= previous) state.round += 1;
    state.current = nextSeat;
    state.pendingTile = null;
    state.pendingCard = null;
    if (state.round > MAX_ROUNDS) {
      state.round = MAX_ROUNDS;
      finishByRounds(state);
      return;
    }
    if (nextSeat <= previous) {
      appendLog(state, `第 ${state.round} 轮开始。`);
    }
    const player = state.players[nextSeat];
    if (player.bankrupt) continue;
    if (player.jailTurns > 0) {
      player.jailTurns -= 1;
      appendLog(state, `${player.name}在监牢中反省，本回合停骰。`, "danger", "card");
      if (player.jailTurns === 0) {
        appendLog(state, `${player.name}刑满释放，下一回合可正常掷骰。`);
      }
      continue;
    }
    tickGods(state, nextSeat);
    state.turn += 1;
    state.phase = "await-roll";
    return;
  }
  finishByRounds(state);
}

function tickGods(state: GameState, seat: Seat): void {
  const player = state.players[seat];
  for (const god of GOD_IDS) {
    const turns = player.gods[god] ?? 0;
    if (turns <= 0) continue;
    if (turns === 1) {
      player.gods[god] = 0;
      appendLog(state, `${GOD_NAMES[god]}离开了${player.name}。`);
    } else {
      player.gods[god] = turns - 1;
    }
  }
}

export function getHumanSeat(state: GameState): Seat | null {
  return state.humanSeat;
}

export function isPlayerTurn(state: GameState): boolean {
  return state.humanSeat === state.current;
}

export function canRoll(state: GameState): boolean {
  return (
    state.phase === "await-roll" &&
    !state.result &&
    !currentPlayer(state).bankrupt &&
    currentPlayer(state).jailTurns === 0
  );
}

export function isGameStateOver(state: GameState): boolean {
  return state.phase === "ended" || state.result !== null;
}

export interface GameSetupPreview {
  characters: CharacterId[];
  opponents: CharacterId[];
}

export function previewOpponents(humanCharacterId: CharacterId, seed: number): GameSetupPreview {
  return { characters: [humanCharacterId], opponents: pickOpponents(humanCharacterId, seed) };
}

export function characterRoster(): readonly CharacterId[] {
  return CHARACTER_IDS;
}

export function tileRentForState(state: GameState, tileIndex: number): number {
  return rentForTile(state.ownership, tileIndex);
}

export function levelUpgradeCost(state: GameState, tileIndex: number): number {
  const property = state.ownership[String(tileIndex)];
  return upgradeCostFor(tileIndex, property?.level ?? 1);
}

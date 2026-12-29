import { decideAiClaim } from "../ai/decision";
import {
  characterName,
  pickWaterMarginCharacters,
  validCharacterSet,
  type CharacterId,
} from "../characters";
import { claimPriority, rawClaimOptions } from "./claims";
import { getRuleSet } from "./rule-set";
import {
  recordMotion,
  type MotionTrace,
} from "./motion";
import { rollOpening } from "./opening";
import { nextRandom, shuffleWithState } from "./rng";
import type {
  AiClaim,
  ClaimOption,
  Difficulty,
  DrawInfo,
  FanEvaluation,
  GameResult,
  GameState,
  HumanAction,
  Meld,
  PendingHuman,
  PlayerState,
  ResultSnapshot,
  Seat,
  SelfKongOption,
  Wind,
  WinFlags,
} from "./types";
import {
  FLOWER_TILES,
  countTiles,
  isFlower,
  removeTiles,
  seatWind,
  sortTiles,
  tileName,
  turnDistance,
  windName,
} from "./tiles";
import type { TileId } from "./tiles";

export interface CreateGameOptions {
  seed?: number;
  dealer?: Seat;
  roundWind?: Wind;
  handNumber?: number;
  scores?: number[];
  difficulty?: Difficulty;
  /** 默认 0；传 null 可让四个座位都由 AI 控制（测试/演示）。 */
  humanSeat?: Seat | null;
  /** 下一局沿用同一桌角色；不传则按 seed 随机抽 4 位水浒人物。 */
  characterIds?: CharacterId[];
}

/** 每场（由多局组成）开始时四家的初始分数。 */
export const STARTING_SCORE = 1000;

function normalizeSeed(seed: number | undefined): number {
  const value = seed ?? Math.floor(Math.random() * 0xffffffff);
  return (value >>> 0) || 0x9e3779b9;
}

function asSeat(value: number): Seat {
  return (((value % 4) + 4) % 4) as Seat;
}

function asWind(value: number): Wind {
  return (((value % 4) + 4) % 4) as Wind;
}

export function getHumanSeat(state: GameState): Seat | null {
  return state.players.find((player) => player.isHuman)?.seat ?? null;
}

function playerName(state: GameState, seat: number): string {
  return state.players[seat]?.name ?? `${windName(seatWind(seat, state.dealer))}家`;
}

function addLog(
  state: GameState,
  text: string,
  tone: "normal" | "action" | "win" = "normal",
): void {
  state.log.push({ id: state.nextLogId, text, tone });
  state.nextLogId += 1;
  if (state.log.length > 160) state.log.splice(0, state.log.length - 160);
  state.lastAction = text;
}

function newPlayer(
  seat: Seat,
  name: string,
  isHuman: boolean,
  score: number,
  characterId: CharacterId,
): PlayerState {
  return {
    seat,
    name,
    isHuman,
    characterId,
    hand: [],
    melds: [],
    discards: [],
    flowers: [],
    score,
  };
}

function dealerLastTile(hands: TileId[][], dealer: Seat): TileId | null {
  const last = hands[dealer][hands[dealer].length - 1];
  return last && !isFlower(last) ? last : null;
}

export function createGame(options: CreateGameOptions = {}): GameState {
  const rules = getRuleSet("mcr");
  const seed = normalizeSeed(options.seed);
  const humanSeat = options.humanSeat === undefined ? 0 : options.humanSeat;
  const dealer = asSeat(options.dealer ?? 0);
  const roundWind = asWind(options.roundWind ?? 0);
  const opening = rollOpening(seed, dealer);
  const characterIds = validCharacterSet(options.characterIds)
    ? options.characterIds
    : pickWaterMarginCharacters(seed);
  const names = characterIds.map((characterId, seat) =>
    humanSeat === seat ? "你" : characterName(characterId),
  );
  const scores = [0, 1, 2, 3].map((seat) => options.scores?.[seat] ?? STARTING_SCORE);
  const players = [0, 1, 2, 3].map((seat) =>
    newPlayer(
      asSeat(seat),
      names[seat],
      humanSeat === seat,
      scores[seat],
      characterIds[seat],
    ),
  );

  const shuffled = shuffleWithState(rules.tiles, seed);
  const wall = shuffled.items.slice();
  let rngState = shuffled.state;
  const hands: TileId[][] = [[], [], [], []];
  const flowers: TileId[][] = [[], [], [], []];

  for (let round = 0; round < 13; round += 1) {
    for (let offset = 0; offset < 4; offset += 1) {
      const seat = asSeat(opening.startSeat + offset);
      hands[seat].push(wall.shift() as TileId);
    }
  }
  const extra = wall.shift() as TileId;
  hands[dealer].push(extra);
  let dealerTile: TileId = extra;
  let flowersReplaced = 0;

  // 国标由庄家先补花，再依南、西、北顺序补花；补牌从牌墙末端取。
  for (let order = 0; order < 4; order += 1) {
    const seat = asSeat(dealer + order);
    for (;;) {
      const flowerIndex = hands[seat].findIndex(isFlower);
      if (flowerIndex < 0) break;
      const [flower] = hands[seat].splice(flowerIndex, 1);
      flowers[seat].push(flower);
      flowersReplaced += 1;
      if (wall.length === 0) break;
      const replacement = wall.pop() as TileId;
      hands[seat].push(replacement);
      if (seat === dealer) dealerTile = replacement;
    }
  }

  for (let seat = 0; seat < 4; seat += 1) {
    players[seat].hand = sortTiles(hands[seat]);
    players[seat].flowers = sortTiles(flowers[seat]);
  }
  const lastDealTile = dealerLastTile(hands, dealer) ?? dealerTile;
  const drawInfo: DrawInfo = {
    source: "deal",
    kongReplacement: false,
    lastTile: wall.length === 0,
    flowersReplaced,
  };

  const state: GameState = {
    version: 1,
    ruleSetId: rules.id,
    seed,
    rngState,
    wall,
    players,
    dealer,
    roundWind,
    current: dealer,
    phase: "discard",
    drawnTile: lastDealTile,
    drawInfo,
    opening,
    pending: null,
    lastDiscard: null,
    handNumber: options.handNumber ?? 1,
    nextMeldId: 1,
    nextLogId: 1,
    log: [],
    lastAction: "",
    result: null,
    difficulty: options.difficulty ?? "normal",
  };
  addLog(
    state,
    `第 ${state.handNumber} 局开始：${windName(seatWind(state.dealer, state.dealer))}家坐庄，圈风${windName(state.roundWind)}`,
  );
  addLog(
    state,
    `掷骰：${opening.dice[0]} + ${opening.dice[1]} = ${opening.total}，从${playerName(state, opening.startSeat)}起牌`,
  );
  if (flowersReplaced > 0) {
    addLog(state, `开局补花 ${flowersReplaced} 张`);
  }
  return state;
}

function visibleCounts(state: GameState): Map<TileId, number> {
  const counts = new Map<TileId, number>();
  for (const player of state.players) {
    for (const tile of player.discards) {
      counts.set(tile, (counts.get(tile) ?? 0) + 1);
    }
    for (const meld of player.melds) {
      for (const tile of meld.tiles) {
        counts.set(tile, (counts.get(tile) ?? 0) + 1);
      }
    }
  }
  return counts;
}

function lastCopyFor(
  state: GameState,
  tile: TileId,
  mode: "self" | "ron" | "robbed",
): boolean {
  if (mode === "robbed") return false;
  const visible = visibleCounts(state).get(tile) ?? 0;
  return mode === "self" ? visible >= 3 : visible - 1 >= 3;
}

function evaluateWin(
  state: GameState,
  seat: Seat,
  concealed: TileId[],
  winningTile: TileId,
  flags: WinFlags,
): FanEvaluation {
  const rules = getRuleSet(state.ruleSetId);
  const player = state.players[seat];
  return rules.evaluateWin({
    concealed,
    winningTile,
    melds: player.melds,
    flowers: player.flowers,
    seatWind: asWind(seatWind(seat, state.dealer)),
    roundWind: state.roundWind,
    flags,
  });
}

function evaluateClaimWin(
  state: GameState,
  seat: Seat,
  tile: TileId,
  source: "discard" | "robbed-kong",
): FanEvaluation {
  const player = state.players[seat];
  const flags: WinFlags = {
    selfDraw: false,
    lastTile: source === "discard" && state.wall.length === 0,
    lastCopy: lastCopyFor(state, tile, source === "discard" ? "ron" : "robbed"),
    kongReplacement: false,
    robbedKong: source === "robbed-kong",
  };
  return evaluateWin(state, seat, [...player.hand, tile], tile, flags);
}

/** 返回自摸牌型的完整计番结果，即使未达到 8 番起和线。 */
export function getSelfWinEvaluation(
  state: GameState,
  seat: number = state.current,
): FanEvaluation | null {
  if (state.phase !== "discard" || state.current !== seat || !state.drawnTile) {
    return null;
  }
  const player = state.players[seat];
  if (!player.hand.includes(state.drawnTile)) return null;
  const flags: WinFlags = {
    selfDraw: true,
    lastTile: state.drawInfo?.lastTile ?? false,
    lastCopy: lastCopyFor(state, state.drawnTile, "self"),
    kongReplacement: state.drawInfo?.kongReplacement ?? false,
    robbedKong: false,
  };
  return evaluateWin(state, player.seat, player.hand, state.drawnTile, flags);
}

export function getSelfWin(
  state: GameState,
  seat: number = state.current,
): FanEvaluation | null {
  const evaluation = getSelfWinEvaluation(state, seat);
  return evaluation?.canWin ? evaluation : null;
}

export function getSelfKongOptions(
  state: GameState,
  seat: number = state.current,
): SelfKongOption[] {
  if (
    state.phase !== "discard" ||
    state.current !== seat ||
    !state.drawnTile ||
    state.wall.length === 0
  ) {
    return [];
  }
  const player = state.players[seat];
  const counts = countTiles(player.hand);
  const options: SelfKongOption[] = [];
  for (const [tile, count] of counts) {
    if (count === 4) {
      options.push({
        type: "concealed",
        tile,
        label: `暗杠 ${tileName(tile)}`,
      });
    }
  }
  for (const meld of player.melds) {
    if (meld.kind === "peng" && player.hand.includes(meld.tiles[0])) {
      options.push({
        type: "added",
        tile: meld.tiles[0],
        label: `补杠 ${tileName(meld.tiles[0])}`,
        meldId: meld.id,
      });
    }
  }
  return options;
}

function advanceAfterDiscard(
  state: GameState,
  fromSeat: Seat,
  trace?: MotionTrace,
): void {
  const next = asSeat(fromSeat + 1);
  if (state.wall.length === 0) {
    finishDraw(state, "牌墙已摸完，无人和牌", trace);
    return;
  }
  drawForSeat(state, next, false, trace);
}

function drawForSeat(
  state: GameState,
  seat: Seat,
  replacementFromKong: boolean,
  trace?: MotionTrace,
): void {
  state.current = seat;
  state.pending = null;
  state.drawnTile = null;
  state.drawInfo = null;
  let flowers = 0;
  let afterFlower = false;
  const player = state.players[seat];
  for (;;) {
    if (state.wall.length === 0) {
      finishDraw(
        state,
        replacementFromKong ? "杠后无牌可补，荒牌流局" : "牌墙已摸完，无人和牌",
        trace,
      );
      return;
    }
    const fromEnd = replacementFromKong || afterFlower;
    const tile = fromEnd ? (state.wall.pop() as TileId) : (state.wall.shift() as TileId);
    if (isFlower(tile)) {
      player.flowers.push(tile);
      player.flowers = sortTiles(player.flowers);
      flowers += 1;
      afterFlower = true;
      recordMotion(
        trace,
        {
          kind: "flower",
          seat,
          tile,
          source: replacementFromKong ? "kong" : "normal",
          fromEnd,
        },
        state,
      );
      continue;
    }
    player.hand.push(tile);
    player.hand = sortTiles(player.hand);
    state.phase = "discard";
    state.drawnTile = tile;
    state.drawInfo = {
      source: replacementFromKong ? "kong" : "normal",
      kongReplacement: replacementFromKong,
      lastTile: state.wall.length === 0,
      flowersReplaced: flowers,
    };
    if (flowers > 0) {
      addLog(state, `${player.name} 补花 ${flowers} 张`, "normal");
    }
    recordMotion(
      trace,
      {
        kind: "draw",
        seat,
        tile,
        source: replacementFromKong ? "kong" : "normal",
        fromEnd,
      },
      state,
    );
    return;
  }
}

function completeAddedKong(
  state: GameState,
  seat: Seat,
  tile: TileId,
  meldId: number,
  trace?: MotionTrace,
): void {
  const player = state.players[seat];
  const meld = player.melds.find((candidate) => candidate.id === meldId && candidate.kind === "peng");
  if (!meld) return;
  meld.kind = "gang";
  meld.gangKind = "added";
  meld.tiles = [tile, tile, tile, tile];
  player.hand = removeTiles(player.hand, [tile]);
  state.drawnTile = null;
  state.drawInfo = null;
  state.phase = "claim";
  recordMotion(
    trace,
    {
      kind: "kong",
      seat,
      tile,
      kongKind: "added",
      meldId,
      handTiles: [tile],
      addedIndex: meld.tiles.length - 1,
    },
    state,
  );
}

function applyClaimForSeat(
  state: GameState,
  seat: Seat,
  fromSeat: Seat,
  tile: TileId,
  action: "peng" | "gang" | "chi",
  chiTiles?: TileId[],
  trace?: MotionTrace,
): void {
  const player = state.players[seat];
  const discarder = state.players[fromSeat];

  // 被鸣走的牌从牌河中移除。
  for (let index = discarder.discards.length - 1; index >= 0; index -= 1) {
    if (discarder.discards[index] === tile) {
      discarder.discards.splice(index, 1);
      break;
    }
  }

  let meld: Meld;
  if (action === "peng") {
    player.hand = removeTiles(player.hand, [tile, tile]);
    meld = {
      id: state.nextMeldId,
      kind: "peng",
      tiles: [tile, tile, tile],
      from: fromSeat,
      claimedTile: tile,
    };
  } else if (action === "gang") {
    player.hand = removeTiles(player.hand, [tile, tile, tile]);
    meld = {
      id: state.nextMeldId,
      kind: "gang",
      tiles: [tile, tile, tile, tile],
      from: fromSeat,
      gangKind: "exposed",
      claimedTile: tile,
    };
  } else {
    if (!chiTiles) return;
    const consumed = chiTiles.filter((candidate) => candidate !== tile);
    player.hand = removeTiles(player.hand, consumed);
    meld = {
      id: state.nextMeldId,
      kind: "chi",
      tiles: sortTiles(chiTiles),
      from: fromSeat,
      claimedTile: tile,
    };
  }
  state.nextMeldId += 1;
  player.melds.push(meld);
  player.hand = sortTiles(player.hand);

  state.current = seat;
  state.phase = "discard";
  state.pending = null;
  state.lastDiscard = null;
  state.drawnTile = null;
  state.drawInfo = null;

  const claimedIndex = Math.max(meld.tiles.indexOf(tile), 0);
  const handTiles = meld.tiles.filter((_, index) => index !== claimedIndex);
  if (action === "peng") {
    addLog(state, `${player.name} 碰 ${tileName(tile)}`, "action");
    recordMotion(
      trace,
      { kind: "claim", seat, fromSeat, tile, claim: "peng", meldId: meld.id, handTiles, claimedIndex },
      state,
    );
  } else if (action === "gang") {
    addLog(state, `${player.name} 明杠 ${tileName(tile)}`, "action");
    recordMotion(
      trace,
      { kind: "claim", seat, fromSeat, tile, claim: "gang", meldId: meld.id, handTiles, claimedIndex },
      state,
    );
    drawForSeat(state, seat, true, trace);
  } else {
    addLog(state, `${player.name} 吃 ${tileName(tile)}`, "action");
    recordMotion(
      trace,
      { kind: "claim", seat, fromSeat, tile, claim: "chi", meldId: meld.id, handTiles, claimedIndex },
      state,
    );
  }
}

function finishWin(
  state: GameState,
  winner: Seat,
  fromSeat: Seat | null,
  winKind: GameResult["winKind"],
  evaluation: FanEvaluation,
  snapshot: ResultSnapshot,
): void {
  const deltas = [0, 0, 0, 0];
  const points = 8 + evaluation.totalFan;
  if (winKind === "self-draw" || fromSeat === null) {
    for (let seat = 0; seat < 4; seat += 1) {
      if (seat === winner) continue;
      deltas[seat] -= points;
      deltas[winner] += points;
    }
  } else {
    for (let seat = 0; seat < 4; seat += 1) {
      if (seat === winner) continue;
      if (seat === fromSeat) {
        deltas[seat] -= points;
        deltas[winner] += points;
      } else {
        deltas[seat] -= 8;
        deltas[winner] += 8;
      }
    }
  }

  const scores = state.players.map((player) => player.score + deltas[player.seat]);
  for (const player of state.players) player.score = scores[player.seat];
  state.phase = "ended";
  state.current = winner;
  state.pending = null;
  state.drawnTile = null;
  state.drawInfo = null;
  const reason = winKind === "self-draw" ? "自摸" : winKind === "robbed-kong" ? "抢杠和" : "点和";
  state.result = {
    kind: "win",
    winner,
    fromSeat,
    winKind,
    evaluation,
    deltas,
    scores,
    reason,
    snapshot,
  };
  const winningTile = snapshot.winningTile ?? "";
  if (winKind === "self-draw") {
    addLog(
      state,
      `${playerName(state, winner)} 自摸 ${tileName(winningTile)}，${evaluation.totalFan} 番`,
      "win",
    );
  } else if (winKind === "robbed-kong") {
    addLog(
      state,
      `${playerName(state, winner)} 抢杠和 ${tileName(winningTile)}，${evaluation.totalFan} 番`,
      "win",
    );
  } else {
    addLog(
      state,
      `${playerName(state, winner)} 和 ${playerName(state, fromSeat ?? winner)} 打出的 ${tileName(winningTile)}，${evaluation.totalFan} 番`,
      "win",
    );
  }
}

function finishDraw(state: GameState, reason: string, trace?: MotionTrace): void {
  state.phase = "ended";
  state.pending = null;
  state.drawnTile = null;
  state.drawInfo = null;
  const scores = state.players.map((player) => player.score);
  state.result = {
    kind: "draw",
    winner: null,
    fromSeat: null,
    winKind: null,
    evaluation: null,
    deltas: [0, 0, 0, 0],
    scores,
    reason,
    snapshot: null,
  };
  addLog(state, `荒牌流局：${reason}`, "win");
  recordMotion(trace, { kind: "draw-end", reason }, state);
}

function settleSelfWin(state: GameState, seat: Seat, trace?: MotionTrace): void {
  const evaluation = getSelfWin(state, seat);
  if (!evaluation) return;
  const player = state.players[seat];
  const snapshot: ResultSnapshot = {
    hand: player.hand.slice(),
    winningTile: state.drawnTile,
    melds: structuredClone(player.melds),
    flowers: player.flowers.slice(),
  };
  finishWin(state, seat, null, "self-draw", evaluation, snapshot);
  recordMotion(
    trace,
    {
      kind: "win",
      winner: seat,
      fromSeat: null,
      winKind: "self-draw",
      tile: snapshot.winningTile,
    },
    state,
  );
}

function settleClaimWin(
  state: GameState,
  winner: Seat,
  fromSeat: Seat,
  tile: TileId,
  source: "discard" | "robbed-kong",
  trace?: MotionTrace,
): void {
  const evaluation = evaluateClaimWin(state, winner, tile, source);
  if (!evaluation.canWin) return;
  const player = state.players[winner];
  const snapshot: ResultSnapshot = {
    hand: player.hand.slice(),
    winningTile: tile,
    melds: structuredClone(player.melds),
    flowers: player.flowers.slice(),
  };
  finishWin(state, winner, fromSeat, source === "robbed-kong" ? "robbed-kong" : "ron", evaluation, snapshot);
  recordMotion(
    trace,
    {
      kind: "win",
      winner,
      fromSeat,
      winKind: source === "robbed-kong" ? "robbed-kong" : "ron",
      tile,
    },
    state,
  );
}

function huEntries(
  state: GameState,
  fromSeat: Seat,
  tile: TileId,
  source: "discard" | "robbed-kong",
): Array<{ seat: Seat; evaluation: FanEvaluation; distance: number }> {
  const entries: Array<{ seat: Seat; evaluation: FanEvaluation; distance: number }> = [];
  for (let seat = 0; seat < 4; seat += 1) {
    if (seat === fromSeat) continue;
    const evaluation = evaluateClaimWin(state, asSeat(seat), tile, source);
    if (evaluation.canWin) {
      entries.push({
        seat: asSeat(seat),
        evaluation,
        distance: turnDistance(fromSeat, seat),
      });
    }
  }
  entries.sort((a, b) => a.distance - b.distance);
  return entries;
}

function buildHumanOptions(
  state: GameState,
  human: Seat,
  fromSeat: Seat,
  tile: TileId,
  aiClaim: AiClaim | null,
): ClaimOption[] {
  // 自己打出的牌不能被自己吃、碰、杠或和；只有其他座位能回应这张弃牌。
  if (human === fromSeat) return [];
  const player = state.players[human];
  const nextSeat = asSeat(fromSeat + 1);
  const raw = rawClaimOptions(player.hand, tile, human === nextSeat);
  const distance = turnDistance(fromSeat, human);
  const canBeatAi = (priority: number): boolean => {
    if (!aiClaim) return true;
    if (priority !== aiClaim.priority) return priority > aiClaim.priority;
    return distance < aiClaim.distance;
  };
  const options: ClaimOption[] = [];
  if (raw.peng && canBeatAi(2)) {
    options.push({ type: "peng", label: `碰 ${tileName(tile)}` });
  }
  if (raw.gang && canBeatAi(2)) {
    options.push({ type: "gang", label: `明杠 ${tileName(tile)}` });
  }
  for (const sequence of raw.chi) {
    if (canBeatAi(1)) {
      options.push({
        type: "chi",
        tiles: sequence,
        label: `吃 ${sequence.map(tileName).join("")}`,
      });
    }
  }
  return options;
}

function collectNonHuActions(
  state: GameState,
  fromSeat: Seat,
  tile: TileId,
  human: Seat | null,
): { humanOptions: ClaimOption[]; aiClaim: AiClaim | null } {
  const nextSeat = asSeat(fromSeat + 1);
  const aiClaims: AiClaim[] = [];

  for (let seat = 0; seat < 4; seat += 1) {
    if (seat === fromSeat || seat === human) continue;
    const player = state.players[seat];
    const raw = rawClaimOptions(player.hand, tile, seat === nextSeat);
    if (!raw.peng && !raw.gang && raw.chi.length === 0) continue;
    const random = nextRandom(state.rngState);
    state.rngState = random.state;
    const decision = decideAiClaim(state, asSeat(seat), tile, raw, state.difficulty, random.value);
    if (!decision) continue;
    aiClaims.push({
      seat: asSeat(seat),
      action: decision.action,
      tiles: decision.tiles,
      priority: claimPriority(decision.action),
      distance: turnDistance(fromSeat, seat),
    });
  }
  aiClaims.sort((a, b) => b.priority - a.priority || a.distance - b.distance);
  const aiClaim = aiClaims[0] ?? null;
  return {
    humanOptions: human === null ? [] : buildHumanOptions(state, human, fromSeat, tile, aiClaim),
    aiClaim,
  };
}

function findHumanClaim(
  pending: PendingHuman,
  action: HumanAction,
): { kind: "peng" | "gang" | "chi"; tiles?: TileId[] } | null {
  if (action.type === "peng") {
    return pending.options.some((option) => option.type === "peng") ? { kind: "peng" } : null;
  }
  if (action.type === "gang") {
    return pending.options.some((option) => option.type === "gang") ? { kind: "gang" } : null;
  }
  if (action.type === "chi") {
    const option = pending.options.find(
      (candidate) =>
        candidate.type === "chi" &&
        candidate.tiles.length === action.tiles.length &&
        candidate.tiles.every((tile, index) => tile === action.tiles[index]),
    );
    return option && option.type === "chi" ? { kind: "chi", tiles: option.tiles } : null;
  }
  return null;
}

function prepareDiscardClaims(state: GameState, trace?: MotionTrace): void {
  const last = state.lastDiscard;
  if (!last) return;
  const { seat: fromSeat, tile } = last;
  const human = getHumanSeat(state);
  const winners = huEntries(state, fromSeat, tile, "discard");

  if (winners.length > 0) {
    const closest = winners[0];
    if (human !== null && closest.seat === human) {
      const aiHuSeats = winners.filter((entry) => entry.seat !== human).map((entry) => entry.seat);
      if (aiHuSeats.length > 0) {
        state.phase = "claim";
        state.pending = {
          kind: "discard",
          fromSeat,
          tile,
          lastTile: state.wall.length === 0,
          canHu: true,
          options: [],
          aiHuSeats,
          aiClaim: null,
        };
        recordMotion(trace, { kind: "pending", reason: "discard" }, state);
        return;
      }
      const nonHu = collectNonHuActions(state, fromSeat, tile, human);
      state.phase = "claim";
      state.pending = {
        kind: "discard",
        fromSeat,
        tile,
        lastTile: state.wall.length === 0,
        canHu: true,
        options: nonHu.humanOptions,
        aiHuSeats: [],
        aiClaim: nonHu.aiClaim,
      };
      recordMotion(trace, { kind: "pending", reason: "discard" }, state);
      return;
    }
    settleClaimWin(state, closest.seat, fromSeat, tile, "discard", trace);
    return;
  }

  if (state.wall.length === 0) {
    finishDraw(state, "牌墙已摸完，无人和牌", trace);
    return;
  }
  const nonHu = collectNonHuActions(state, fromSeat, tile, human);
  if (human !== null && nonHu.humanOptions.length > 0) {
    state.phase = "claim";
    state.pending = {
      kind: "discard",
      fromSeat,
      tile,
      lastTile: false,
      canHu: false,
      options: nonHu.humanOptions,
      aiHuSeats: [],
      aiClaim: nonHu.aiClaim,
    };
    recordMotion(trace, { kind: "pending", reason: "discard" }, state);
    return;
  }
  if (nonHu.aiClaim) {
    applyAiClaim(state, nonHu.aiClaim, fromSeat, tile, trace);
    return;
  }
  advanceAfterDiscard(state, fromSeat, trace);
}

function applyAiClaim(
  state: GameState,
  claim: AiClaim,
  fromSeat: Seat,
  tile: TileId,
  trace?: MotionTrace,
): void {
  applyClaimForSeat(state, claim.seat, fromSeat, tile, claim.action, claim.tiles, trace);
}

export function discardTile(
  state: GameState,
  tile: TileId,
  trace?: MotionTrace,
): GameState {
  if (state.phase !== "discard" || state.result?.kind) return state;
  const player = state.players[state.current];
  if (!player.hand.includes(tile)) return state;
  const next = structuredClone(state);
  const actor = next.players[next.current];
  actor.hand = removeTiles(actor.hand, [tile]);
  actor.discards.push(tile);
  next.drawnTile = null;
  next.drawInfo = null;
  next.pending = null;
  next.phase = "claim";
  next.lastDiscard = { seat: actor.seat, tile };
  addLog(next, `${actor.name} 打出 ${tileName(tile)}`, "action");
  recordMotion(trace, { kind: "discard", seat: actor.seat, tile }, next);
  prepareDiscardClaims(next, trace);
  return next;
}

export function declareWin(
  state: GameState,
  seat: number = state.current,
  trace?: MotionTrace,
): GameState {
  if (state.phase !== "discard" || state.current !== seat) return state;
  const evaluation = getSelfWin(state, seat);
  if (!evaluation) return state;
  const next = structuredClone(state);
  settleSelfWin(next, asSeat(seat), trace);
  return next;
}

export function declareSelfKong(
  state: GameState,
  option: SelfKongOption,
  trace?: MotionTrace,
): GameState {
  if (state.phase !== "discard" || !state.drawnTile || state.wall.length === 0) return state;
  const seat = state.current;
  const player = state.players[seat];
  if (option.type === "concealed") {
    const count = player.hand.filter((tile) => tile === option.tile).length;
    if (count !== 4) return state;
    const next = structuredClone(state);
    const actor = next.players[seat];
    const meldId = next.nextMeldId;
    actor.hand = removeTiles(actor.hand, [option.tile, option.tile, option.tile, option.tile]);
    actor.melds.push({
      id: meldId,
      kind: "gang",
      tiles: [option.tile, option.tile, option.tile, option.tile],
      from: null,
      gangKind: "concealed",
    });
    next.nextMeldId += 1;
    addLog(next, `${actor.name} 暗杠 ${tileName(option.tile)}`, "action");
    next.drawnTile = null;
    next.drawInfo = null;
    next.phase = "claim";
    recordMotion(
      trace,
      {
        kind: "kong",
        seat,
        tile: option.tile,
        kongKind: "concealed",
        meldId,
        handTiles: [option.tile, option.tile, option.tile, option.tile],
      },
      next,
    );
    drawForSeat(next, seat, true, trace);
    return next;
  }

  const meld = player.melds.find(
    (candidate) => candidate.id === option.meldId && candidate.kind === "peng",
  );
  if (!meld || !player.hand.includes(option.tile)) return state;

  const next = structuredClone(state);
  const actor = next.players[seat];
  addLog(next, `${actor.name} 补杠 ${tileName(option.tile)}`, "action");
  const robbers = huEntries(next, seat, option.tile, "robbed-kong");
  if (robbers.length > 0) {
    recordMotion(
      trace,
      { kind: "kong-attempt", seat, tile: option.tile, meldId: meld.id },
      next,
    );
    const human = getHumanSeat(next);
    const closest = robbers[0];
    if (human !== null && closest.seat === human) {
      next.phase = "claim";
      next.pending = {
        kind: "robbed-kong",
        fromSeat: seat,
        tile: option.tile,
        lastTile: false,
        canHu: true,
        options: [],
        aiHuSeats: robbers.filter((entry) => entry.seat !== human).map((entry) => entry.seat),
        aiClaim: null,
        meldId: meld.id,
      };
      recordMotion(trace, { kind: "pending", reason: "robbed-kong" }, next);
      return next;
    }
    settleClaimWin(next, closest.seat, seat, option.tile, "robbed-kong", trace);
    return next;
  }

  completeAddedKong(next, seat, option.tile, meld.id, trace);
  drawForSeat(next, seat, true, trace);
  return next;
}

export function respondHuman(
  state: GameState,
  action: HumanAction,
  trace?: MotionTrace,
): GameState {
  const pending = state.pending;
  const human = getHumanSeat(state);
  if (!pending || human === null || state.phase !== "claim") return state;

  if (action.type === "hu") {
    if (!pending.canHu) return state;
    const next = structuredClone(state);
    if (pending.kind === "robbed-kong") {
      settleClaimWin(next, human, pending.fromSeat, pending.tile, "robbed-kong", trace);
    } else {
      settleClaimWin(next, human, pending.fromSeat, pending.tile, "discard", trace);
    }
    return next;
  }

  if (pending.kind === "robbed-kong") {
    if (action.type !== "pass") return state;
    const next = structuredClone(state);
    if (pending.aiHuSeats.length > 0) {
      settleClaimWin(next, pending.aiHuSeats[0], pending.fromSeat, pending.tile, "robbed-kong", trace);
      return next;
    }
    if (pending.meldId === undefined) return state;
    completeAddedKong(next, pending.fromSeat, pending.tile, pending.meldId, trace);
    drawForSeat(next, pending.fromSeat, true, trace);
    return next;
  }

  if (action.type === "pass") {
    const next = structuredClone(state);
    if (pending.aiHuSeats.length > 0) {
      settleClaimWin(next, pending.aiHuSeats[0], pending.fromSeat, pending.tile, "discard", trace);
      return next;
    }
    applyResolutionAfterPass(next, pending, trace);
    return next;
  }

  const claim = findHumanClaim(pending, action);
  if (!claim) return state;

  const next = structuredClone(state);
  if (pending.aiHuSeats.length > 0) {
    settleClaimWin(next, pending.aiHuSeats[0], pending.fromSeat, pending.tile, "discard", trace);
    return next;
  }
  const humanDistance = turnDistance(pending.fromSeat, human);
  const priority = claimPriority(claim.kind);
  const aiClaim = pending.aiClaim;
  const humanWinsPriority =
    !aiClaim ||
    priority > aiClaim.priority ||
    (priority === aiClaim.priority && humanDistance < aiClaim.distance);
  if (humanWinsPriority) {
    applyClaimForSeat(next, human, pending.fromSeat, pending.tile, claim.kind, claim.tiles, trace);
  } else if (aiClaim) {
    applyAiClaim(next, aiClaim, pending.fromSeat, pending.tile, trace);
  } else {
    applyResolutionAfterPass(next, pending, trace);
  }
  return next;
}

function applyResolutionAfterPass(
  state: GameState,
  pending: PendingHuman,
  trace?: MotionTrace,
): void {
  if (pending.aiClaim) {
    applyAiClaim(state, pending.aiClaim, pending.fromSeat, pending.tile, trace);
    return;
  }
  if (state.wall.length === 0) {
    finishDraw(state, "牌墙已摸完，无人和牌", trace);
    return;
  }
  advanceAfterDiscard(state, pending.fromSeat, trace);
}

/** 一局结束后进入下一局：庄家和牌连庄，否则轮庄；轮过一圈进一圈风。 */
export function createNextHand(
  state: GameState,
  options: { seed?: number } = {},
): GameState {
  const winner = state.result?.winner ?? null;
  const dealerStays = winner !== null && winner === state.dealer;
  const dealer = dealerStays ? state.dealer : asSeat(state.dealer + 1);
  const roundWind = asWind(
    state.roundWind + (dealer === 0 && state.dealer === 3 && !dealerStays ? 1 : 0),
  );
  const humanSeat = getHumanSeat(state);
  const characterIds = state.players.map((player) => player.characterId);
  return createGame({
    seed: options.seed,
    dealer,
    roundWind,
    handNumber: state.handNumber + 1,
    scores: state.result?.scores ?? state.players.map((player) => player.score),
    difficulty: state.difficulty,
    humanSeat,
    characterIds: validCharacterSet(characterIds) ? characterIds : undefined,
  });
}

export function resetToNewGame(state: GameState, seed?: number): GameState {
  return createGame({
    seed,
    dealer: 0,
    roundWind: 0,
    handNumber: 1,
    scores: [STARTING_SCORE, STARTING_SCORE, STARTING_SCORE, STARTING_SCORE],
    difficulty: state.difficulty,
    humanSeat: getHumanSeat(state),
  });
}

/**
 * 整场是否结束。每场起手每人 1000 分；只要有一家在最近一局结算后降到
 * 0 分或以下，就结束整场，不再开下一局。
 */
export function isMatchOver(state: GameState): boolean {
  return Boolean(state.result && state.result.scores.some((score) => score <= 0));
}

export function visibleTileCount(state: GameState, tile: TileId): number {
  return visibleCounts(state).get(tile) ?? 0;
}

export function allFlowers(): readonly TileId[] {
  return FLOWER_TILES;
}

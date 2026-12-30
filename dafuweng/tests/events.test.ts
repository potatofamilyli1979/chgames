import { describe, expect, it } from "vitest";
import { CITIES, STARTING_CASH, TILE_COUNT } from "../src/core/board";
import { createGame, dismissCard, endTurn, rollDice } from "../src/core/game";
import { EVENT_CARDS, eventCard } from "../src/core/events";
import { placeCurrent } from "./helpers";

function baseState() {
  return createGame({ seed: 20261231, humanSeat: 0, humanCharacterId: "wusong" });
}

/** 新棋盘的庙会在 39 号格；从 37 号格掷 1+1 正好落在庙会。 */
function landOnEvent(cardId: string) {
  const state = placeCurrent(baseState(), 37);
  state.eventDeck = [cardId];
  state.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== cardId);
  return rollDice(state, [1, 1]);
}

describe("长安城坊事件卡", () => {
  it("23 张事件卡：16 张长安城坊 + 3 张神明 + 4 张天灾，牌名与文案完整", () => {
    expect(EVENT_CARDS).toHaveLength(23);
    expect(new Set(EVENT_CARDS.map((card) => card.id)).size).toBe(23);
    expect(EVENT_CARDS.filter((card) => card.cityId === "changan")).toHaveLength(16);
    expect(EVENT_CARDS.filter((card) => card.cityId === null)).toHaveLength(7);
    for (const city of CITIES) {
      if (city.id === "changan") continue;
      expect(EVENT_CARDS.filter((card) => card.cityId === city.id)).toHaveLength(0);
    }
    for (const card of EVENT_CARDS) {
      expect(eventCard(card.id)?.title).toBe(card.title);
      expect(card.title.length).toBeGreaterThan(1);
      expect(card.text.length).toBeGreaterThan(10);
    }
    expect(EVENT_CARDS.filter((card) => card.effect.kind === "god")).toHaveLength(3);
    expect(EVENT_CARDS.filter((card) => card.effect.kind === "disaster")).toHaveLength(4);
  });

  it("落在庙会抽卡后进入事件弹窗，收下后才可结束回合", () => {
    const state = landOnEvent("changan-silk");
    expect(state.players[0].position).toBe(39);
    expect(state.phase).toBe("await-card");
    expect(state.pendingCard?.title).toBe("丝路驼铃");
    expect(state.pendingCard?.cityName).toBe("长安");
    expect(state.players[0].cash).toBe(STARTING_CASH + 1800);
    expect(state.eventDeck).toHaveLength(0);
    expect(state.eventDiscard).toContain("changan-silk");

    const dismissed = dismissCard(state);
    expect(dismissed.pendingCard).toBeNull();
    expect(dismissed.phase).toBe("await-end");
  });

  it("丝路分红、大明宫修缮、雁塔题名与西市胡商大单", () => {
    expect(landOnEvent("changan-daming").players[0].cash).toBe(STARTING_CASH - 500);
    expect(landOnEvent("changan-silk").players[0].cash).toBe(STARTING_CASH + 1800);

    const property = placeCurrent(baseState(), 37);
    property.ownership["1"] = { owner: 0, level: 1 };
    property.ownership["2"] = { owner: 0, level: 1 };
    property.eventDeck = ["changan-exam"];
    property.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "changan-exam");
    const exam = rollDice(property, [1, 1]);
    expect(exam.players[0].cash).toBe(STARTING_CASH + 160);
    expect(exam.pendingCard?.result).toContain("2 处地产");

    expect(landOnEvent("changan-westmarket").players[0].cash).toBe(STARTING_CASH + 600);
    const withLand = placeCurrent(baseState(), 37);
    withLand.ownership["1"] = { owner: 0, level: 1 };
    withLand.eventDeck = ["changan-westmarket"];
    withLand.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "changan-westmarket");
    expect(rollDice(withLand, [1, 1]).players[0].cash).toBe(STARTING_CASH + 1800);
  });

  it("曲江画舫向三家各收 300 两，曲江流饮各收 400 两", () => {
    const banquet = landOnEvent("changan-qujiang");
    expect(banquet.players.map((player) => player.cash)).toEqual([
      STARTING_CASH + 900,
      STARTING_CASH - 300,
      STARTING_CASH - 300,
      STARTING_CASH - 300,
    ]);
    const liuyin = landOnEvent("changan-liuyin");
    expect(liuyin.players[0].cash).toBe(STARTING_CASH + 1200);
  });

  it("长安宵禁押入监牢，下一回合停骰；驿路捷报回到驿站领赏", () => {
    const jailed = landOnEvent("changan-curfew");
    expect(jailed.players[0].jailTurns).toBe(1);
    let state = dismissCard(jailed);
    state = endTurn(state);
    expect(state.current).toBe(1);

    // 人为让 0 号位轮到回合，验证推进时会跳过服刑者。
    const skipState = placeCurrent(baseState(), 0);
    skipState.current = 3;
    skipState.phase = "await-end";
    skipState.players[0].jailTurns = 1;
    const skipped = endTurn(skipState);
    expect(skipped.current).toBe(1);
    expect(skipped.players[0].jailTurns).toBe(0);
    expect(skipped.phase).toBe("await-roll");
    expect(skipped.round).toBe(2);
    expect(skipped.log.some((entry) => entry.text.includes("停骰"))).toBe(true);

    const relay = landOnEvent("changan-relay");
    expect(relay.players[0].position).toBe(0);
    expect(relay.players[0].cash).toBe(STARTING_CASH + 3000 + 1500);
    expect(relay.phase).toBe("await-card");
  });

  it("雁塔绕塔免费升级一处地产；无地产时只给文案", () => {
    const upgraded = placeCurrent(baseState(), 37);
    upgraded.ownership["1"] = { owner: 0, level: 1 };
    upgraded.eventDeck = ["changan-kora"];
    upgraded.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "changan-kora");
    const next = rollDice(upgraded, [1, 1]);
    expect(next.ownership["1"].level).toBe(2);
    expect(next.pendingCard?.result).toContain("大雁塔");
    expect(next.players[0].cash).toBe(STARTING_CASH);

    const empty = landOnEvent("changan-kora");
    expect(empty.pendingCard?.result).toContain("没有可升级");
  });

  it("财神、衰神、幸运星三张神明卡会写入携带回合数", () => {
    const caishen = landOnEvent("god-caishen");
    expect(caishen.players[0].gods.caishen).toBe(3);
    expect(caishen.pendingCard?.cityId).toBeNull();
    expect(caishen.pendingCard?.cityName).toBe("庙会");
    expect(caishen.pendingCard?.title).toBe("财神到");

    const shuaishen = landOnEvent("god-shuaishen");
    expect(shuaishen.players[0].gods.shuaishen).toBe(3);
    expect(shuaishen.pendingCard?.result).toContain("衰神");

    const lucky = landOnEvent("god-lucky");
    expect(lucky.players[0].gods.lucky).toBe(3);
    expect(lucky.pendingCard?.text).toContain("免疫天灾");
  });

  it("幸运星让事件收益 ×1.5", () => {
    const state = placeCurrent(baseState(), 37);
    state.players[0].gods.lucky = 2;
    state.eventDeck = ["changan-silk"];
    state.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "changan-silk");
    const next = rollDice(state, [1, 1]);
    expect(next.players[0].cash).toBe(STARTING_CASH + 2700);
    expect(next.pendingCard?.result).toContain("2,700");
  });

  it("天灾随机摧毁有建筑的街坊：降级、化废墟并打断街坊组合", () => {
    const state = placeCurrent(baseState(), 37);
    state.ownership["1"] = { owner: 0, level: 2 };
    state.ownership["2"] = { owner: 2, level: 1 };
    state.eventDeck = ["disaster-fire"];
    state.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "disaster-fire");
    const next = rollDice(state, [1, 1]);
    expect(next.pendingCard?.cityId).toBe("changan");
    expect(next.pendingCard?.cityName).toBe("长安");
    expect(next.pendingCard?.title).toBe("祝融之灾");
    expect(next.ownership["1"]).toEqual({ owner: 0, level: 1 });
    expect(next.ownership["2"]).toBeUndefined();
    expect(next.pendingCard?.result).toContain("曲江坊");
    expect(next.pendingCard?.result).toContain("1 处降级");
    expect(next.pendingCard?.result).toContain("1 处化为废墟");
    expect(next.players[0].cash).toBe(STARTING_CASH);
  });

  it("幸运星只庇护自己的产业，其他玩家的建筑仍会被毁", () => {
    const state = placeCurrent(baseState(), 37);
    state.players[0].gods.lucky = 2;
    state.ownership["1"] = { owner: 0, level: 3 };
    state.ownership["2"] = { owner: 2, level: 2 };
    state.eventDeck = ["disaster-flood"];
    state.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "disaster-flood");
    const next = rollDice(state, [1, 1]);
    expect(next.ownership["1"]).toEqual({ owner: 0, level: 3 });
    expect(next.ownership["2"]).toEqual({ owner: 2, level: 1 });
    expect(next.pendingCard?.result).toContain("1 处受幸运星庇护");
  });

  it("神明在自己回合开始时递减，归零时离开", () => {
    const state = baseState();
    state.current = 3;
    state.phase = "await-end";
    state.players[0].gods.caishen = 2;
    state.players[0].gods.lucky = 1;
    const next = endTurn(state);
    expect(next.current).toBe(0);
    expect(next.players[0].gods.caishen).toBe(1);
    expect(next.players[0].gods.lucky).toBe(0);
    expect(next.log.some((entry) => entry.text.includes("幸运星离开了"))).toBe(true);
  });

  it("抽卡导致对手破产时，剩余未破产者继续", () => {
    const state = placeCurrent(baseState(), 37);
    state.players[1].cash = 100;
    state.eventDeck = ["changan-qujiang"];
    state.eventDiscard = EVENT_CARDS.map((card) => card.id).filter((id) => id !== "changan-qujiang");
    const next = rollDice(state, [1, 1]);
    expect(next.players[1].bankrupt).toBe(true);
    expect(next.players[1].cash).toBe(0);
    expect(next.players[0].cash).toBe(STARTING_CASH + 300 + 300 + 100);
    expect(next.result).toBeNull();
    expect(next.phase).toBe("await-card");
  });

  it("牌堆抽空后会把弃牌堆洗回；所有 23 张仍只在牌堆/弃牌堆各出现一次", () => {
    const state = placeCurrent(baseState(), 37);
    state.eventDeck = [];
    state.eventDiscard = EVENT_CARDS.map((card) => card.id);
    const next = rollDice(state, [1, 1]);
    expect(next.pendingCard).not.toBeNull();
    expect(next.eventDeck).toHaveLength(22);
    expect(next.eventDiscard).toHaveLength(1);
    expect(next.eventDeck.length + next.eventDiscard.length).toBe(23);
  });
});

describe("事件牌与棋盘一致性", () => {
  it("抽卡后位置、现金与事件文本都在 48 格内可回放", () => {
    const state = landOnEvent("changan-dongshi");
    expect(state.lastRoll?.to).toBe(39);
    expect(state.lastRoll?.path.every((tile) => tile >= 0 && tile < TILE_COUNT)).toBe(true);
    expect(state.players[0].position).toBe(39);
    expect(state.pendingCard).not.toBeNull();
    expect(state.players[0].cash).toBe(STARTING_CASH + 1000);
  });
});

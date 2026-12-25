import type { HumanVoiceId, VoiceId } from "./audio/settings";
import {
  characterAssetId,
  pickWaterMarginHeroes,
  type CharacterAssetId,
} from "./characters";
import { type GameState, createGame } from "./core/engine";
import { type SessionState, createSession, settleRound } from "./core/session";

export interface PlayerProfile {
  name: string;
  /**
   * AI 角色使用自己角色的专属声线；人类玩家的声音由设置里的“我的声音”决定，
   * 因此这里为 null。
   */
  voiceId: VoiceId | null;
}

export interface AppState {
  game: GameState;
  session: SessionState;
  players: [PlayerProfile, PlayerProfile, PlayerProfile];
  /** 每次「下一局」或「重新开局」递增，用来丢弃过期的机器人动作。 */
  dealId: number;
}

export type AppAction =
  | { type: "game"; dealId: number; game: GameState }
  | { type: "next-round" }
  | { type: "restart-session" };

export function createInitialAppState(): AppState {
  return {
    game: createGame(),
    session: createSession(),
    players: createPlayerProfiles(),
    dealId: 1,
  };
}

function heroVoiceId(hero: ReturnType<typeof pickWaterMarginHeroes>[number]): VoiceId {
  return characterAssetId(hero.name) ?? "tide";
}

/** 生成一桌的玩家档案：0 号是人类“你”，1、2 号是随机水浒角色。 */
export function createPlayerProfiles(rng: () => number = Math.random): [
  PlayerProfile,
  PlayerProfile,
  PlayerProfile,
] {
  const [first, second] = pickWaterMarginHeroes(2, rng);
  return [
    { name: "你", voiceId: null },
    { name: first!.name, voiceId: heroVoiceId(first!) },
    { name: second!.name, voiceId: heroVoiceId(second!) },
  ];
}

/** 每局开场的两个机器人角色出场白 id，按 1、2 号座位的顺序。 */
export function introIdsForPlayers(players: readonly PlayerProfile[]): CharacterAssetId[] {
  return players
    .slice(1)
    .map((player) => characterAssetId(player.name))
    .filter((id): id is CharacterAssetId => id !== null);
}

/** 取某位玩家播报时使用的声音：人类用设置，机器人用自己角色的专属声线。 */
export function voiceIdForPlayer(
  player: number,
  players: readonly PlayerProfile[],
  selfVoiceId: HumanVoiceId,
): VoiceId {
  if (player === 0) return selfVoiceId;
  // 按角色名取当前声线，读取旧存档时也能立刻启用新配音。
  const character = characterAssetId(players[player]?.name ?? "");
  if (character !== null) return character;
  return players[player]?.voiceId ?? "tide";
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "game": {
      if (action.dealId !== state.dealId) return state;
      const nextGame = action.game;
      if (
        state.game.phase !== "finished" &&
        nextGame.phase === "finished" &&
        nextGame.settlement
      ) {
        return {
          ...state,
          game: nextGame,
          session: settleRound(state.session, nextGame.settlement),
        };
      }
      return { ...state, game: nextGame };
    }
    case "next-round":
      if (state.session.ended) return state;
      return {
        game: createGame(),
        session: state.session,
        players: state.players,
        dealId: state.dealId + 1,
      };
    case "restart-session":
      return {
        game: createGame(),
        session: createSession(),
        players: createPlayerProfiles(),
        dealId: state.dealId + 1,
      };
    default:
      return state;
  }
}

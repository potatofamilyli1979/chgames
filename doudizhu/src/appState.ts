import { type GameState, createGame } from "./core/engine";
import { type SessionState, createSession, settleRound } from "./core/session";

export interface AppState {
  game: GameState;
  session: SessionState;
  /** 每次「下一局」或「重新开局」递增，用来丢弃过期的机器人动作。 */
  dealId: number;
}

export type AppAction =
  | { type: "game"; dealId: number; game: GameState }
  | { type: "next-round" }
  | { type: "restart-session" };

export function createInitialAppState(): AppState {
  return { game: createGame(), session: createSession(), dealId: 1 };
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
      return { game: createGame(), session: state.session, dealId: state.dealId + 1 };
    case "restart-session":
      return { game: createGame(), session: createSession(), dealId: state.dealId + 1 };
    default:
      return state;
  }
}

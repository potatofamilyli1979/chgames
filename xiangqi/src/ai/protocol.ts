import type { Side } from "../core/types";
import type { Difficulty, SearchResult } from "./search";

export interface AiRequest {
  id: number;
  board: Int8Array;
  turn: Side;
  difficulty: Difficulty;
}

export interface AiResponse {
  id: number;
  result?: SearchResult;
  error?: string;
}

import type { AiRequest, AiResponse } from "./protocol";
import { findBestMove, optionsForDifficulty } from "./search";

interface WorkerScope {
  onmessage: ((event: MessageEvent<AiRequest>) => void) | null;
  postMessage(message: AiResponse): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event: MessageEvent<AiRequest>) => {
  const { id, board, turn, difficulty } = event.data;
  try {
    const result = findBestMove(board, turn, optionsForDifficulty(difficulty));
    scope.postMessage({ id, result });
  } catch (error) {
    scope.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

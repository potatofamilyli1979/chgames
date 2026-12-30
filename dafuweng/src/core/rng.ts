/**
 * 32 位 xorshift 伪随机数。状态保存在 GameState 内，因此 AI 对局可复现、
 * 未完成对局恢复后也不会改变骰子与事件牌顺序。
 */
export function nextRandom(state: number): { value: number; state: number } {
  let x = state >>> 0;
  if (x === 0) x = 0x9e3779b9;
  x ^= x << 13;
  x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5;
  x >>>= 0;
  if (x === 0) x = 0x9e3779b9;
  return { value: x / 0x100000000, state: x };
}

export function shuffleWithState<T>(
  items: readonly T[],
  state: number,
): { items: T[]; state: number } {
  const result = items.slice();
  let rngState = state;
  for (let i = result.length - 1; i > 0; i -= 1) {
    const next = nextRandom(rngState);
    rngState = next.state;
    const j = Math.floor(next.value * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return { items: result, state: rngState };
}

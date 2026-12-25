# 斗地主 AI 策略设计

机器人只接收 `PlayerView`。它看不到对手手牌，也看不到叫分阶段尚未公开的底牌；所有推断都来自自己的手牌、公开出牌历史、公开底牌、每家的剩牌数和过牌记录。

## 1. 模块划分

| 文件 | 职责 |
| --- | --- |
| `src/core/pattern.ts` | 已有牌型解析 `parsePattern`、大小比较 `beats` |
| `src/core/generate.ts` | 已有合法动作生成 `generatePlays(hand, previousPattern)`，返回去重后的 `PlayOption[]` |
| `src/bot/memory.ts` | 公共信息记牌器、未知牌计数、2 张手牌的对子概率 |
| `src/bot/handPlan.ts` | 最少手数分解；可缓存、可预枚举模板、有状态上限与回退 |
| `src/bot/context.ts` | 一次出牌决策的角色、座位关系、对手/队友剩牌与残局等级 |
| `src/bot/strategy.ts` | 角色收益、送牌风险、过牌惩罚、炸弹门槛、农民接管例外 |
| `src/bot/evaluation.ts` | 对每个合法动作打分的特征、公式、权重和随机抖动 |
| `src/bot/search.ts` | 公共信息确定化、完整 rollout、快速模拟策略、轻量搜索 |
| `src/bot/endgame.ts` | 可选残局确定化 Min-Max/Alpha-Beta 原型（默认关闭） |
| `src/bot/bot.ts` | 叫分/加倍/出牌入口，候选生成、硬规则、搜索选择和结果封装 |
| `src/bot/heuristic.ts` | 旧的快速手数估计与手牌强度；仍用于叫分、加倍、搜索回退和 rollout |

调用链：

```text
PlayerView
  ├─ buildCardMemory(view)            只含公开信息
  ├─ HandPlanSolver.prime(手牌)        预枚举所有可能牌组
  ├─ buildContext(view, solver)        角色、位置、剩牌、残局等级
  ├─ generatePlays(view.hand, previous) 所有合法出牌（不带 Pass）
  ├─ + Pass（上一手存在时）
  ├─ evaluateCandidate(...)            对每个动作计算特征和基础分
  ├─ 硬规则筛选                        走完/不压队友/保留 2 王/炸弹门槛/残局封锁
  └─ 可选 searchCandidates(...)        关键残局时对前二候选 rollout
```

## 2. 牌型与合法动作接口

规则层接口保持独立，机器人不重写牌型逻辑：

```ts
export interface Pattern {
  type: PatternType;
  mainRank: number;
  length: number; // 牌的张数
}

export interface PlayOption {
  cards: number[];      // 具体牌 ID
  pattern: Pattern;     // 已解析的牌型
}

// previousPattern 为 null 表示首出；否则只返回能压过它的牌
generatePlays(hand: readonly number[], previousPattern: Pattern | null): PlayOption[];
```

`generatePlays` 按“点数选择”去重，因此同花色的等价出牌不会重复。机器人另外把 Pass 作为候选加入：

```ts
type Candidate =
  | { option: PlayOption; pass: false }
  | { option: null; pass: true };

const candidates = plays.map(option => ({ option, pass: false }));
if (previous !== null) candidates.push({ option: null, pass: true });
```

所有合法动作（包括 Pass）都会计算特征和基础分；走完牌型、农民不压队友、保留 2/王、炸弹门槛等硬规则在排序前或排序时作为最高优先约束。

## 3. 记牌器结构

```ts
interface CardMemory {
  played: number[];                 // 公开打出的牌，按 15 个点数计数
  playedByPlayer: number[][];       // 每位玩家公开打出的牌
  handCounts: [number, number, number];
  outstanding: number[];            // 自己以外仍未打出的所有牌
  hidden: number[];                 // outstanding 去掉公开底牌中已知归属地主的牌
  knownCardsByPlayer: number[][];   // 目前只有地主尚未打出的公开底牌
  bottomCards: number[];            // 已公开的三张底牌
  bottomRevealed: boolean;
  passesByPattern: Array<Partial<Record<PatternType, number>>>;
  lastPlay: PlayerView["lastPlay"];
  landlord: number | null;
  player: number;
  publicCards: Set<number>;
}
```

几个定义：

- `outstanding`：`54 张牌 − 自己手牌 − 已公开打出的牌`，包含队友和对手剩余牌，也包含公开底牌里仍在地主手里的牌。
- `hidden`：从 `outstanding` 再扣除“公开底牌中尚未打出、且确定属于地主”的牌。它才是确定化采样时的未知牌池。
- 已知底牌：叫地主后，底牌公开给所有玩家。它们只对地主是确定牌；如果己方是农民，它们会进入 `knownCardsByPlayer[landlord]`。
- `passesByPattern`：某玩家对某牌型过过几次。它是弱信号，不对应“确定没有”；只用于微调牌权估计，不用于硬性判定。
- `pairProbability(player)`：目标玩家恰剩 2 张时的对子概率。已知 0 张时用 `Σ C(hidden[r], 2) / C(H, 2)`；已知 1 张时用同点数未知牌比例；已知 2 张时直接判断。`hidden` 不包含真实对手手牌。

## 4. 最少手数分解

### 4.1 输入与输出

```ts
interface PlanGroup {
  type: PatternType;
  mainRank: number;
  length: number;
  counts: number[]; // 该组在每个点数上使用几张
}

interface HandPlan {
  turns: number;    // 最少手数
  groups: PlanGroup[]; // 一组达到最少手数的分解
}
```

### 4.2 算法

使用记忆化 DFS。因为每个完整分组必然有一个组包含“当前点数最小的那张牌”，所以每一步只需要枚举包含该点数的所有合法组：

```text
solve(counts):
  if counts 为空: return 0
  key = join(counts)
  if memo[key] exists: return memo[key]
  if states > 20_000: throw HandPlanBudgetError

  r = counts 中第一个大于 0 的点数
  groups = 所有包含点数 r、且不超过 counts 的合法组
  best = +∞
  for group in groups:
      rem = counts - group
      next = 1 + solve(rem)
      if next < best:
          best = next
          choice[key] = group
  memo[key] = best
  return best
```

`groups` 覆盖单张、对子、三张、三带一/三带二、顺子、连对、飞机（含带翅膀）、四带二/四带两对、炸弹、王炸。实现中直接使用 `generatePlays` 的牌型模板，避免机器人另写一套牌规则。

### 4.3 缓存与模板预枚举

一次出牌决策内，当前手牌以及打出候选后的剩余手牌都是同一副牌的子集。`HandPlanSolver.prime(fullCounts)` 先把完整手牌的所有可能牌组枚举一次；之后的子集只需要从中筛选“包含当前最小点数且不超过剩余计数”的组。由于任何子集中的合法组在完整手牌中必然合法，这一优化不改变结果，实测可大幅降低开局 100+ 候选的评估成本。

`plan(counts)` 根据 `choice` 表回溯出具体分组。`evaluateCandidate` 使用 `plan.groups` 计算拆牌惩罚。

### 4.4 回退

若极端手牌超过 20,000 个探索状态，抛出 `HandPlanBudgetError`；上下文和候选评估会退回旧的 `estimateTurns` 快速估计，保证机器人不会卡死。正常情况下，这个预算远高于实际需要。

## 5. 评分公式与参数

### 5.1 特征定义

```ts
interface ScoreFeatures {
  turnsReduction: number;    // beforeTurns - afterTurns
  finish: number;            // 剩余 0 张为 1
  lead: number;              // 0..1，估算对手还能接住的概率
  controlRetention: number;  // afterControl / beforeControl，0..1
  teammateBenefit: number;   // 送单/送对/让牌的配合收益
  suppression: number;       // 对手剩牌威胁 × 压制程度；Pass 通常为负
  splitPenalty: number;      // 拆炸弹/顺子/对子等惩罚
  bigCardCost: number;       // 已用牌价值 / 100
  feedRisk: number;          // 送牌给对手的风险
  bombRisk: number;          // 非关键炸弹使用风险
}
```

**减少手数**：`beforeTurns - afterTurns`。

**牌权**：根据当前未知牌中能压过该牌型的同型牌数量、炸弹/王炸数量估算：

```text
higher = 对应牌型能压过它的未知牌组数量
risk = higher × 牌型因子 + 0.35 × 未知炸弹数
lead = clamp(1 / (1 + risk), 0, 1)
```

对手曾对同一种牌型过牌时，`higher` 会乘一个很小的折扣（0.97 的 1~3 次方），体现“过牌可能说明没有该牌型”的弱信号。Pass 的 `lead` 为 0。

**控制牌保留**：

```text
handControlValue(counts) =
  (王炸 ? 100 : 小王 × 45 + 大王 × 50)
  + Σ(四张同点数 ? 80 : 数量 × 高牌价值)
  + 顺子/连对/飞机的潜在长度加成
controlRetention = min(1, after / max(1, before))
```

高牌价值表：`3~10 = 0, J = 6, Q = 6, K = 10, A = 20, 2 = 30, 小王 = 45, 大王 = 50`；炸弹 80，王炸 100。顺子/连对/飞机的长度加权用于出牌价值消耗和潜在控制力计算。

潜在控制力里的连续牌段加成：某连续段在 `≥1/≥2/≥3` 张/点上的长度为 `L` 时，分别加 `4×max(0,L-4)`、`5×max(0,L-2)`、`6×max(0,L-1)`。它奖励保留成串的顺子、连对和飞机。

**大牌消耗**：`usedCardsValue / 100`，并加上所出长牌型的长度加成（顺子 `2 × 张数`、连对 `3 × 对子数`、飞机 `4 × 三张数`、飞机带翅膀 5/6 倍机身长度）。

另外，在自己手牌还多、对手也尚未进入残局时（`endgameLevel === 0` 且手牌 > 5 张），**首出**单、对、三张或三带会追加“领出大牌溢价”：`2` 加 `2.0`，王加 `2.3/2.5`，A 加 `0.8`，K 加 `0.3`，10/J/Q 加 `0.15`。这个溢价直接进入大牌消耗特征，目的是避免拿 2/王或大对子当开局试探牌。残局另有一条硬规则：只要对手最少还剩 2 张牌、自己手里有安全低牌，首出就不会先把 2/王作为单牌、对子或三张领出，而是保留它们用于后续收回牌权；例如地主剩 `4、7、2、2`、农民剩两张，应先出 4 或 7，而不是先出对2。对手只剩 1 张时不强制这条规则。

**拆牌惩罚**：从当前手牌的最少手数分解出发。先尝试把动作完整覆盖的牌组标记为“用完”，再对没被完整覆盖的牌组按牌型计分裂权重：炸弹/王炸 1.0，四带二 0.8，顺子/连对/飞机 0.6，三张 0.35，对子 0.2。这个近似能识别“拆王炸/炸弹最伤，拆长牌型次之，拆对子/三张再次”。

**最后阶段拆牌惩罚衰减**：自己剩牌 ≤5 张时，`weights.split` 按 `0.25 + 0.75 × 剩牌/5` 线性衰减（5 张为 1.0，3 张约 0.7，1 张约 0.4）。原特征 `splitPenalty` 不变，只有乘在它前面的权重变小：越接近收官，越不应该为了保留三带、顺子、对子或飞机而放弃抢牌权。硬规则仍会拦掉拆炸弹/王炸和不符合安全条件的乱拆。

### 5.2 基础分

```text
score =
  + 40 × turnsReduction
  + 100 × finish
  + 20 × lead
  + 15 × controlRetention
  + 25 × teammateBenefit
  + 25 × suppression
  - 20 × splitPenalty × finalStageSplitDecay
  - 10 × bigCardCost
  - 20 × feedRisk
  - 15 × bombRisk
  - passRolePenalty
```

| 特征 | 权重 |
| --- | ---: |
| 减少手数 | 40 |
| 走完 | 100 |
| 牌权收益 | 20 |
| 控制牌保留 | 15 |
| 队友收益 | 25 |
| 对手压制 | 25 |
| 拆牌惩罚 | 20（最后阶段按剩牌线性衰减） |
| 大牌消耗 | 10 |
| 送牌风险 | 20 |
| 炸弹风险 | 15 |

角色/残局修正（代码中 `weightsFor`）：

| 条件 | 修正 |
| --- | --- |
| 农民 | 队友权重 ×1.25 |
| 农民上家（下一位是地主） | 牌权 ×1.1、送牌风险 ×1.1 |
| 农民下家（地主下一位是自己） | 队友权重 ×1.1 |
| 地主 | 对手压制 ×1.15 |
| 残局等级 1 | 对手压制 ×1.25、送牌风险 ×1.25、队友 ×1.2 |
| 残局等级 2 | 对手压制 ×1.6、送牌风险 ×1.6、队友 ×1.2 |

Pass 的角色分：地主 `−10`；地主上家农民在对手出牌后 `−4`。

**同分随机扰动**：最终选最高分时给每个候选基础分加 `rng() × 0.02`；搜索后的最终比较也加同样扰动。它只打破极小分数差，不改变合法性，也不会让明显更差的动作翻盘。

## 6. 角色策略

### 6.1 上下文

```text
if landlord == player:
  role = landlord
  opponents = 两个农民
  teammate = null
else:
  role = farmer
  opponents = [landlord]
  teammate = 另一个农民
  nextIsLandlord ? before-landlord : after-landlord

minOpponentCount = 对手最少剩牌数
endgameLevel =
  (minOpponentCount <= 1 || teammateCount == 1) ? 2 :
  (minOpponentCount <= 2 || teammateCount == 2) ? 1 : 0
```

农民上家（座位在地主之前）以顶为主：更高的牌权/送牌风险权重，且在地主出牌后 Pass 有额外惩罚。农民下家（座位在地主之后）以送和让为主：更高的队友权重，队友只剩 1/2 张且自己能让牌时有额外收益。

### 6.2 出牌伪代码

```text
choosePlay(view):
  plays = generatePlays(view.hand, view.lastPlay?.pattern)
  candidates = plays + (上一手存在 ? Pass : none)
  evaluated = 对所有 candidates 计算特征和基础分

  if 存在 finish:
      return 分数最高的 finish

  if 上一手为空 and 所有对手剩 <=3 张:
      top = 自己最高点数
      if top 外面没有更大牌 and top 不是炸弹/王炸 and
         有以 top 为单张/对子/三张且出后只剩一手的合法牌:
          return 这手牌
      // 最后阶段拿到牌权后先出当前最大的牌，留下最后一手；不能先出小牌送牌权

  if 上一手是队友出的:
      if 地主剩 1 张 and 极窄接管条件成立:
          return 能压过队友且点数 >= 2 的最高单牌
      if 地主剩 1 张:
          // 不因为队友剩 1~2 张就让牌；继续走到下面的单牌封堵规则
      else if 队友剩 1~2 张:
          return Pass
      if 自己在地主下家（地主已经过牌）:
          return Pass
      if 队友出的不是 <= 10 的小牌:
          return Pass
      // 自己在地主上家、队友还剩 3 张以上、队友出小牌：
      // 不直接放弃，继续评分，由 teammateBenefit 的“顶小牌”收益决定

  if 上一手是单牌，且对手有人剩 1 张:
      return 自己最高的单牌

  if 上一手是单牌 and 所有对手都只剩 <=3 张:
      safe = 自己合法单牌里，外面已经没有更大牌、且不是炸弹/王炸拆出来的牌
      if safe 非空:
          return 其中点数最小的一张
      // 对手 <=3 张就不可能有炸弹；最后阶段先抢回牌权，允许拆三张/对子/飞机

  if 上一手是单牌 and 三家都还有较多牌 and 自己有不必拆炸弹的更小单牌:
      if 自己是农民 and 上一手是地主出的:
          只保留这些小单牌（不 Pass，也不使用 2/王；允许拆三张/对子/飞机）
      else:
          去掉 2/王单牌（地主/其它场景仍可评估是否 Pass）

  pool = 所有 evaluated

  if 首出 and 对手最少剩牌 >= 2 and 自己有非炸弹的安全低牌:
      过滤掉主点数为 2/王的领出候选（保留低牌和炸弹类候选）
      // 2/王要留着收回牌权；对手只剩 1 张时不强制，避免把最后一张送走

  // 炸弹门槛：不是走完、不是阻止对手报单、不是夺权后一手走完、不是顶对手炸弹
  // 则删去所有炸弹/王炸/四带二候选
  pool = pool.filter(不使用炸弹 or 炸弹被允许)

  if 首出:
      if 农民下家、队友剩 1 张:
          pool = pool 中只保留单牌
      else if 农民下家、队友剩 2 张且对子概率 >= 0.6:
          pool = pool 中只保留对子
      if 对手有人剩 1 张且不是“送队友单牌”的情况:
          if pool 里有非单牌:
              pool = 只保留非单牌
          else:
              // 只剩单牌时，地主只有一张，必须用最大单牌封锁
              pool = 只保留主点数最大的单牌

  if 搜索条件成立:
      return 结果中 max(baseScore + 60 × rolloutWinRate)
  return max(baseScore + 微小随机)
```

### 6.3 地主

- 目标是尽快走完，同时压制两个农民。
- 首出优先考虑能用小牌处理的牌型：高单/高对/高三张/高三带会额外计入“领出大牌溢价”，2、王、A、K 等控制牌默认保留；进入残局后才放宽。
- 首出优先考虑长牌型/低牌型：减少手数权重最高，牌权/控制保留次之；不主动交炸弹。
- Pass 有角色扣分，除非确实没有值得出的牌。
- 农民报单/报双时，压制和送牌风险权重提升；地主需要主动拿回牌权。

### 6.4 农民

- 不盲目让队友：队友剩 1~2 张、自己在地主下家（地主已经过牌）、或队友出的不是小牌时，优先 Pass，让队友继续领跑。地主只剩 1 张时通常要封堵，但有一个例外：队友刚出的单牌已经高于自己接管后剩余的所有牌，且自己不能一手走完时，不要用 2/王硬拆队友牌权；例如队友出 J、自己剩 2、4、7，接管后只能出 4/7，都会给地主 J 接走，应该 Pass。
- 顶队友小牌：自己在地主上家、队友还剩 3 张以上、且队友出的是 10 及以下的小牌时，不再硬性 Pass。给“顶小牌”的队友收益：2/王为 `−0.2`，Q/K/A 为 `1.0`，10/J 为 `0.8`，更小的牌为 `0.6`；只有小牌可顺时也会低水平跟牌。若能用中等偏大的牌（Q~A）挡住地主，就优先挡住；用 2/王硬顶通常仍不如 Pass。
- 送牌只看“下一家队友”：队友不是下一家时，地主会先于队友行动，单牌/对子送牌容易被地主截走；此时 `teammateBenefit` 不再给送牌收益，农民优先顶地主。
- 队友报单：自己是下家且能让单牌时，优先送单张（取较低的点数，方便队友接）；手中其它牌型让位于这个配合。
- 队友报双：对子概率高且自己是下家时，优先送对；否则用评分中的队友收益区分。
- 对手报单：首出时有普通非单牌组合就先出组合；组合之间先出主点数最小的，把大对子和 2 留作后续收回牌权，例如手里有对4、对Q、对2 时先出对4；炸弹/王炸不当作普通组合强行先出。没有普通组合时，按炸弹门槛决定是否出炸弹；连炸弹也没有时，必须出最大的单牌。即使自己的队友也只剩一张，只要队友在地主后面（自己在地主上家），仍然优先最高的单牌顶地主；但若上一手是队友出的单牌，且自己接管后剩余牌都低于这手、又不能一手走完，则改为 Pass，保留队友已经建立的牌权。
- 对手报双：结合 `hidden` 牌池推断对子概率。对手更可能有两张单牌时，单牌送牌风险更高；更可能是一对时，对子送牌风险更高。
- 保留 2/王：三家都还有较多牌时，跟单牌若手里有更小且不必拆炸弹/王炸的单牌，不拿 2/王去顺小牌。农民面对地主的小单牌时，即使会拆三张/对子/飞机，也会从安全单牌里出一张顶住，不能直接 Pass：下家先顺小单牌出门，上家用 A/K 等略大的牌封堵。对手出 A/2 等只剩 2/王能管的牌，或进入残局、自己只剩少量牌时，这个限制解除。
- 最后阶段抢牌权：所有对手都只剩 3 张以内时，上一手若是对手出的单牌，而自己有一张外面已经没有更大牌的单牌，就用最小的这种单牌压住，不能为了保留三张/三带/对子/飞机而 Pass。对手剩 3 张以内保证其不可能藏炸弹；炸弹/王炸本身不拆。2 和大小王都出完时，三个 A 也按同样逻辑拆成单张抢牌权。
- 最后阶段先出最大牌：抢回牌权后，如果自己最高点数的单张/对子/三张已经是外面无人能压的牌，且打出后只剩一手，就先出这手最大牌，留下最后一手；例如 3、2、2 面对对手 5、5、2 时先出对 2 再出 3，不能先出 3 把牌权送回去。
- 送一张牌队友：队友只剩 1 张、自己拿到牌权时，不管手里有没有对子/顺子/三带，都先拆出最小的一张单牌，让队友下一手可以走；只有下一手是只剩 1 张的地主时才不能送单，避免直接放地主走完。
- 最后阶段封堵：队友出了单牌、下一手就是地主，且地主只剩 2～3 张、外面已经没有更大牌时，上家农民不能因为“不压队友”而放过；自己若有安全单牌（例如所有王都已出完时的 2）必须接管。典型例子是地主剩 J、2，下家出 7，王已出去，上家农民手里有 2，必须用 2 占住牌权，否则地主用 2 接走后会直接走完。
- 不拆队友已经压住的牌：地主只剩 1 张时，如果上一手是队友出的单牌，自己用 2/王接管后剩余牌全部低于这手且不能一手走完，就不要接管；例如地主剩 J，下家出 J、剩 K，上家剩 2、4、7，上家应该 Pass，让下家保住牌权，而不是用 2 管上后出 4/7 让地主 J 走完。

## 7. 残局规则表

| 局面 | 行为 |
| --- | --- |
| 自己能一手走完 | 立即走完；任何评分和搜索都让路 |
| 队友刚出牌、地主剩 1 张 | 通常用最大单牌封堵；但队友刚出的单牌已高于自己接管后剩余所有牌且不能一手走完时，改为 Pass |
| 队友出大单（如 J）、地主报单、自己用 2 后只剩比它小的多手牌 | 不接管；例如地主 J，下家出 J、剩 K，上家 2、4、7 应 Pass，避免用 2 拆掉队友牌权 |
| 队友刚出牌、队友剩 1~2 张（地主剩牌 > 1） | 默认 Pass；只有“地主剩 1 张、下一手是地主”的极窄接管例外才用最高单牌 |
| 队友刚出牌、自己在地主下家 | Pass，让队友继续保持牌权 |
| 队友刚出小牌（<=10 且剩 3 张以上）、自己在地主上家 | 正常评分；用中等偏大的同型牌顶住，避免下位地主顺小牌；2/王通常不硬顶 |
| 队友刚出大牌（>10） | Pass，不抢队友已经建立的控制牌 |
| 地主下家跟地主的小单牌，三家牌都多 | 有不必拆炸弹的小单牌时先顺小单牌，不用 2/王，也不为保组合而 Pass |
| 地主上家跟地主的小单牌，三家牌都多 | 同样不能直接 Pass；拆三张/对子/飞机也要用安全单牌顶住，尽量不用 2/王 |
| 最后阶段、对手都剩≤3张、上一手是对手单牌 | 有外面已无更大牌的单牌时，用最小安全单牌抢回牌权；允许拆三张/对子/飞机，不拆炸弹/王炸 |
| 最后阶段、自己刚拿到牌权、对手都剩≤3张 | 最高点数的单/对/三张外面无人能压且出后只剩一手时，先出这手最大牌再走最后一手；例如先出对2再出3 |
| 最后阶段、队友只剩1张、自己拿到牌权 | 拆组合出最小单牌送队友；下一手是只剩1张的地主时不送单 |
| 最后阶段、队友出单牌、下家是只剩2~3张的地主 | 自己有外面已无更大牌的安全单牌（如王出完后的2）时接管；不能因为压队友而让地主接走 |
| 首出、对手至少剩 2 张、自己还有安全低牌 | 不先领出 2/王（单/对/三张），先出低牌保留控制；对手剩 1 张时不强制 |
| 对手剩 1 张，自己跟单牌 | 直接出自己最高的单牌 |
| 对手剩 1 张，自己首出 | 优先出普通非单牌组合，并先出其中主点数最小的（如多个对子先出小对）；炸弹保留；没有普通组合时，按炸弹门槛出炸弹或最大单牌；队友在地主后面也照此处理 |
| 队友剩 1 张且下家是队友 | 首出只考虑单牌 |
| 队友剩 2 张且下家是队友 | 对子概率 ≥ 0.6 时首出只考虑对子；否则用队友收益评分 |
| 对手剩 2 张 | 对子概率进入送牌风险；小单/小对风险升高；优先封锁对手更可能接的牌型 |
| 对手刚出炸弹/王炸 | 炸弹门槛允许顶炸；但仍需保证有实际收益 |
| 炸弹/王炸/四带二 | 只有走完、阻止对手报单、夺权后一手走完、或对手炸后顶住时才允许；否则从候选中排除 |

## 8. 搜索流程

`generatePlays` 已经按点数选择去重。本实现不采用“只保留最小压/最大压”的硬剪枝，而是先给全部合法动作评分，再取基础分前二进入搜索；这样不会人为漏掉拆牌、送单、送对或保留控制牌的最优候选。

### 8.1 何时搜索

为了保持实际对局和整局模拟的响应速度，搜索按需启用：

- 触发：任意一家剩牌 ≤6 张，或全桌剩牌 ≤10 张；
- 关键残局（残局等级 2，或残局等级 1 且前两名基础分差 ≤4）：使用完整预算；
- 其它最后阶段：使用轻量预算；
- 其它中盘局面直接用规则与评分。

取基础分前二名候选。关键残局总 rollout 预算为 **50 次**、时间预算 **250ms**、节点预算 **5000**；其余最后阶段的轻量预算为 **30 次 rollout**、**120ms**、**2500 个 rollout 决策节点**。节点以 rollout 中一次实际出牌决策计数。时间/节点预算耗尽时停止搜索，只统计完整完成的 rollout；未完成的采样不计入胜率。

`shouldSearchEndgame` 只决定是否搜索；搜索仍在现有硬规则筛选后的候选池里进行，不绕过走完、报单封锁、炸弹门槛等规则。

### 8.2 确定化

```text
samples = []
for i in 0..24:
    world = sampleWorld(view, memory, rng)
    if world valid: samples.push(world)

sampleWorld:
  // 只看 PlayerView 和 CardMemory
  known = knownCardsByPlayer（目前是公开底牌中尚未打出、确定在地主手里的牌）
  从全副牌中删除自己手牌、所有历史出牌，以及 known
  把 known 固定放进对应玩家手牌
  剩余未知牌随机无放回地填满各家，使张数等于 view.handCounts
  校验所有牌唯一、玩家手牌张数正确、固定底牌在正确位置
```

采样不使用真实对手手牌；测试中互换真实隐藏手牌后，采样结果保持一致。

### 8.3 Rollout

```text
for candidate in 前二候选:
    wins = 0
    for sample in samples:
        after = applyAction(sample, candidate.action)
        wins += rollout(after, candidate)
    winRate = wins / samples.length

rollout(state):
    while state.phase != finished:
        view = getObservation(state, state.currentPlayer)
        action = fastChoosePlay(view)   // 只读 PlayerView 的轻量贪心
        state = applyAction(state, action)
    return state.winner 是否属于自己一方
```

`fastChoosePlay` 使用轻量手数估计 `estimateTurns`、高牌消耗、炸弹成本、队友送牌和残局顶牌规则，并带有“队友小牌时下家顶牌”的简化判断；不调用精确手数求解器，因此 rollout 比完整决策轻。它接受的同样只是 `PlayerView`。

### 8.4 合成

```text
finalScore(candidate) =
    baseScore(candidate) + 60 × winRate(candidate) + rng() × 0.02
```

只在前二候选里比较。若采样失败或候选只有一个，回退到基础评分。搜索不读取真实隐藏手牌，也不改变动作合法性；实际动作仍由 `generatePlays` 生成并在真实引擎中校验。

### 8.5 可选残局 Min-Max 原型（默认关闭）

`src/bot/endgame.ts` 实现了文档 `engine.md` 中的“确定化采样 + Min-Max/Alpha-Beta”原型，默认不启用，保留现有 rollout 线上行为：

- 触发：使用 `endgameSolver: "minimax"` 时，全桌剩余牌数 ≤ 15 才进入；广域最后阶段由默认 rollout 承担。把 MinMax 也放宽到同一广域后，实测 100 局交叉基准中 MinMax 模式从约 26 秒增至 124～173 秒，且这一轮的 MinMax 地主收益为负；因此广域触发改由轻量 rollout 承担，MinMax 仍保持总剩余 ≤15 的可选开关。
- 候选：只使用现有硬规则/评分筛选后的候选池，取基础分前 4 名；不会绕过硬规则。
- 搜索：每个采样世界内做 Alpha-Beta，3 个玩家分别按地主/农民阵营最大或最小化；地主胜 `+1`，农民胜 `-1`。
- 预算：默认 10 次采样、深度 12、每个根候选/采样 1,000 节点、整次决策 400ms；超时丢弃未完成采样。
- 截断：未到终局时用 `estimateTurns` 静态估计谁更接近出完，并加入极小先手修正。
- 决策：在 Min-Max 结果中选根视角平均价值最高者；价值相同时用基础分打破平局。
- 测试：`tests/endgame-search.test.ts` 验证采样只依赖公共信息、隐藏手牌互换结果不变，以及可通过 `choosePlay(..., { endgameSolver: "minimax" })` 接入决策。

可重复的 A/B 基准（默认不会在普通 `pnpm test` 中运行）：

```bash
pnpm bench:ai
BENCHMARK_GAMES=400 pnpm bench:ai
```

`pnpm bench:ai` 会在相同种子上比较 rollout 基线、Min-Max 地主和 Min-Max 农民三组交叉对局，并记录地主胜率、用时及配对胜负变化。

## 9. 不偷看约束

以下路径均不接受 `GameState` 或对手手牌：

- `buildCardMemory` 只接收 `PlayerView`；
- 评分上下文 `TacticalContext` 由 `PlayerView` 构建；
- `evaluateCandidate` 只使用上下文中的公开计数与自己的手牌；
- 搜索采样只从 `PlayerView` 推断公共信息；
- rollout 的每位玩家只接收 `getObservation(state, player)`，不直接读取 `state.hands`。

测试 `tests/memory.test.ts` 与 `tests/search.test.ts` 会验证：在公开信息相同、真实隐藏手牌不同的两个局面中，记牌器和确定化采样结果一致。

## 10. 测试与限制

- 最少手数：已知牌型、分解覆盖校验、普通搜索与预枚举模板结果一致。
- 记牌器：公开牌/已知底牌扣除、2 张对子概率、隐藏手牌互换不影响结果。
- 搜索：触发阈值、采样张数、无重复牌、固定底牌、节点/时间预算、rollout 统计与真实隐藏手牌无关。
- 可选残局 Min-Max：公共信息一致性、候选与时间预算、可通过选项启用；广域搜索默认使用轻量 rollout；最后阶段拆牌权重随剩牌衰减。
- 机器人：走完优先、不盲目压队友、队友小牌时下家顶牌、地主剩牌 > 1 时队友剩 1~2 张仍让牌、地主报单时即使队友剩 1~2 张也必须拆对子用最大单牌封锁、三家牌都多时两个农民面对地主小单牌都不会因保三张/对子/飞机而直接 Pass 且不拿 2/王、最后阶段对手剩≤3张时用外部无更大牌的安全单牌抢回牌权且拿到牌权后先出最大对子/三张留最后一手、最后阶段队友只剩1张时拆组合送最小单牌、队友出单牌而下家地主只剩2~3张时用安全牌接管、地主报单但队友单牌已够大时上家不会用 2/王硬拆队友牌权、对手报单时多个对子先出最小对子、残局地主有低牌和 2/王时不会先领 2/王（对手只剩 1 张例外）、地主首出不拿 2/王当单牌试探、队友不是下一家时不送牌、队友报单送单、农民接管例外、炸弹门槛、对手报双封锁。
- 整局模拟：200 局合法性、结束性与分数守恒。

已知限制：

- 默认搜索仍是确定化 rollout 采样，不是完整 UCT/MCTS 树；它在任意一家剩 ≤6 张或全桌 ≤10 张时启用，并受 50/30 次 rollout、节点与时间预算约束；MinMax 原型仍只在总剩余 ≤15 时可选启用。
- Min-Max 原型按文档保留在 `src/bot/endgame.ts`，默认关闭；当前采用深度/节点/时间三重预算，截断时依靠手数静态评估，并非无预算的完全终端搜索。
- `estimateTurns` 仍是快速贪心估计；精确最少手数在极端手牌超过 20,000 状态时也会回退。
- 对子概率只按随机未知牌池计算；过牌信号只做很小的牌权折扣，没有做完整的贝叶斯玩家建模。
- 叫分与加倍仍使用原有 `handStrength` 阈值，本次重点在出牌决策。

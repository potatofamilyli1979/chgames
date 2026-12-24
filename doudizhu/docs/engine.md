# 斗地主单机 AI：轻量规则引擎 + 残局 Min-Max 实现规范

## 0. 使用说明
请按本规范实现斗地主单机 AI。不要只生成合法动作，也不要穷举所有局势。
实现三层决策：
1. 条件触发：硬规则处理必走完、报单、报双、队友送牌、不压队友、炸弹门槛等。
2. 动作优先级：对合法动作过滤、排序，优先选择安全且收益高的动作。
3. 评分兜底：没有硬规则触发时，用评分函数选动作。
4. 残局搜索：全场剩余牌数 <= 15 时，切换到确定化采样 + Min-Max/Alpha-Beta 搜索。

AI 不得偷看对手暗牌。若单机模式允许看牌，可把采样数设为 1 做完全信息搜索。
所有规则、权重、阈值必须可配置，不得硬编码具体牌局。

## 1. 模块划分
- Card/Hand：牌、手牌、点数、花色、排序。
- PlayType：牌型识别与比较。
- MoveGenerator：生成合法动作，含 Pass。
- HandEstimator：估计剩余手牌最少手数。
- CardCounter：记牌器，记录已出牌和剩余关键牌。
- RuleEngine：条件触发规则。
- Evaluator：评分兜底。
- EndgameSolver：残局确定化采样 + Min-Max/Alpha-Beta。
- AIController：总入口 chooseAction(state)。

## 2. 数据模型
Card: { rank: 3..17, suit: 0..3 }，rank 17=大王，16=小王，15=2，14=A，13=K，12=Q，11=J，10..3 正常。
Hand: Card 列表，按 rank 升序，同 rank 按 suit。
Play: { type, mainRank, length, cards, isBomb, isRocket }
GameState:
  myRole: landlord | farmerUp | farmerDown
  myHand: Card[]
  teammateHandCount: int
  opponentHandCounts: int[]  // 地主视角为两个农民；农民视角为地主
  lastPlay: Play | null
  lastPlayer: playerId
  currentPlayer: playerId
  passCount: int
  playedCards: Card[]
  totalRemaining: int
  landlordRemaining: int
  teammateRemaining: int
  opponentsRemaining: int[]
  controlCardsRemaining: { bigJoker, smallJoker, two, ace }
  bombStatus: { playedBombs, myBombs, possibleOutsideBombs }
  publicHistory: Play[]

## 3. 牌型与合法动作
支持牌型：
单张、对子、三张、三带一、三带二、顺子>=5、连对>=3、飞机>=2连三、飞机带单、飞机带对、四带二单、四带二对、炸弹、王炸。
规则：
1. 跟牌只能出同类型同长度且主牌更大的牌，或炸弹/王炸。
2. 炸弹压非炸弹；王炸最大；四带二不是炸弹。
3. 首出可出任意合法牌型。
4. Pass 始终是合法动作，但首出不能 Pass。
5. 动作生成后去重：同一组牌只保留一个最优牌型解释。
6. 带牌类动作默认生成最小带牌且不拆关键组合；搜索模式可生成更多候选，但需限制数量。
7. 每个决策点候选动作最多 80 个；残局搜索最多 120 个。
8. 生成动作必须包含所有能一手走完的动作。

## 4. 手数估计 HandEstimator
目的：估计剩余手牌最少需要几手出完，用于评分和搜索剪枝。
实现贪心分解，顺序：
1. 王炸、炸弹单独成手。
2. 飞机带翅膀、飞机、连对、顺子优先提取最长组合。
3. 三带一/三带二、三张、对子、单张。
4. 返回组合数量。
要求：
- minHands(empty)=0。
- 出牌后 reduce = minHands(before) - minHands(after)。
- 拆炸弹/王炸/长顺子/连对/飞机/对子要计算 breakPenalty。
- 手牌 <= 20 张时可用递归记忆化提高准确度。

## 5. 记牌器 CardCounter
只维护关键牌：
- 大王、小王、2、A、K 的剩余数量。
- 10 和 7 是否出光：用于判断场上是否可能还有顺子。
- 断张：某点数已出数量接近 4。
- 炸弹可能：某点数已出 0~1 张且自己无该点数。
- 每个玩家已出牌型和 Pass 历史。
记牌器只提供特征，不直接决定动作。

## 6. 决策主流程
function chooseAction(state):
  legal = generateLegalMoves(state.myHand, state.lastPlay, state)
  if legal is empty: return Pass
  finishMoves = legal where isAllHand(move.cards, state.myHand)
  if finishMoves not empty: return bestFinishMove(finishMoves)
  if state.totalRemaining <= 15:
      return endgameChoose(state, legal)
  candidates = applyHardRules(state, legal)
  if candidates empty: candidates = legal
  return argmax(candidates, move => evaluate(move, state))

## 7. 条件触发规则表
按优先级从高到低执行。硬规则输出“候选集合”，不是必须直接返回；只有“能一手走完”直接返回。
P0 能一手走完：直接出。
P1 对手剩 1 张，报单封锁：
  - 优先过滤掉单张动作，保留对子、三张、三带、顺子、连对、飞机等非单张。
  - 如果只有单张可选，按点数从大到小排序，优先最大单张。
  - 农民视角：队友出单时不压队友；若必须封，用自己最大单张封。
  - 地主视角：用最大单张或 2/王封顶，封完转非单牌型。
P2 对手剩 2 张，报双封锁：
  - 若记牌推断对手可能是一对：优先出对子封锁，不出小单。
  - 若推断对手是两张单：出单时出大单，不出小对子送拆。
  - 手中有 2/王时，必要时用 2 封单；但外面可能有炸弹时降低优先级。
P3 队友剩 1 张：
  - 农民优先送最小单张。
  - 不压队友；除非队友牌明显会被地主压且你能接管牌权。
  - 没有单张可送时，出地主不要的牌型或能收回牌权的牌型。
P4 队友剩 2 张：
  - 推断队友是一对：送对子。
  - 推断队友是两张单：送较小单张。
  - 地主即将走完时，可提高炸弹帮队友抢牌权的优先级。
P5 农民不压队友：
  - 队友出牌时默认 Pass。
  - 例外：队友剩牌多且明显会被地主压，你能接管关键牌权；或你能一手走完。
P6 自己剩 2 张：
  - 两张是对子：优先出对子走完。
  - 两张是单牌：若自己持有当前最大单牌且外面无炸弹风险，先出最大单，再出另一张。
  - 若最大单牌在对手手中或炸弹风险高，先出较大单迫使对手消耗，或转出其他可走牌型。
P7 炸弹门槛：
  - 默认不炸。
  - 值得炸：能一手走完；对手/地主剩 1~2 张且不炸就走完；地主剩 4~5 张需断节奏；农民搭档剩 1 张需抢牌权；炸后能确定走完。
  - 不值得炸：开局/中局炸小牌；炸后无后续路线；农民重复炸同一手；外面可能有更大炸弹且无法判断。
P8 角色配合：
  - 农民上家：地主出小单/小对时用较大牌顶，阻止地主过小牌。
  - 农民下家：队友出牌默认让；保留控制牌。
  - 地主：农民出小牌能压则压，不让农民轻松过牌；保留王、2、炸弹作控制。
P9 控制牌保留：
  - 王炸 > 炸弹 > 大王 > 小王 > 2 > A > K。
  - 控制牌只用于买牌权、走完、封锁报单、帮队友抢权。
  - 压牌后没有连续走牌路线时，降低压牌优先级。
P10 首出/中局：
  - 首出优先小单/小对/长牌型试探，保留控制牌。
  - 中局抢到牌权后优先出最长牌型，减少手数。
  - 不轻易拆炸弹/王炸/顺子/连对/飞机/对子。
P11 残局切换：
  - totalRemaining <= 15 时直接进入 EndgameSolver，不再走评分兜底。
规则过滤后若候选为空，回退到上一层候选，最终回退到 legal。

## 8. 评分兜底 Evaluator
对每个候选动作计算：
score =
  w_finish * finish
+ w_reduce * reduce
+ w_control * controlRetain
+ w_team * teamBenefit
+ w_block * blockOpponent
- w_break * breakPenalty
- w_big * bigCost
- w_bomb * bombCost
- w_passRisk * passRisk
+ w_small * smallCardPreference
+ w_length * lengthBonus

参数建议：
w_finish=1000
w_reduce=40
w_control=25
w_team=30
w_block=30
w_break=25
w_big=10
w_bomb=40
w_passRisk=50
w_small=5
w_length=8

各项定义：
finish：出完手牌=1，否则0。
reduce：minHands(before)-minHands(after)。
controlRetain：出牌后保留的控制牌价值比例，0~1。
teamBenefit：送队友牌型、不压队友、帮队友抢权加分。
blockOpponent：对手剩牌少时封锁其可能牌型加分。
breakPenalty：拆炸弹/王炸=100，拆顺子/连对/飞机=40，拆对子/三张=15，拆单=5。
bigCost：使用王/2/A 的消耗，王=30，2=20，A=10，K=5。
bombCost：使用炸弹/王炸的代价，炸弹=50，王炸=80。
passRisk：对手剩 1~2 张时 Pass 的风险；队友出牌时 Pass 可加分。
smallCardPreference：同条件出小牌加分。
lengthBonus：长牌型减少手数加分。
Pass 也要评分：保留控制、让队友、避免拆牌可加分；对手报单/报双时 Pass 减分。

## 9. 残局搜索 EndgameSolver
触发条件：state.totalRemaining <= 15。
目标：在残局阶段减少低级错误，不要求穷举所有隐藏牌局。
方法：确定化采样 + 完全信息 Min-Max/Alpha-Beta。
说明：
- 斗地主是隐藏信息游戏，不能直接对未知手牌做“精确”搜索。
- 每次随机把未知牌池分配给对手，得到一个完全信息牌局；在该牌局内做精确 Min-Max/Alpha-Beta。
- 采样 K=20~50 次，选平均价值最高的动作。
- 如果单机允许 AI 看真实手牌，则 K=1，直接完全信息精确搜索。

未知牌池计算：
unknownPool = 全副牌 - 我的已知手牌 - 已出牌 - 公共已知牌。
按对手剩余张数随机分配，保证张数一致、不重复、不违反已出牌记录。

搜索状态：
SearchState = {
  hands: 每个玩家手牌,
  currentPlayer,
  lastPlay,
  lastPlayer,
  passCount,
  landlordPlayer,
  farmerPlayers,
  totalRemaining
}
行动顺序：
- 当前玩家出合法动作或 Pass。
- 连续两家 Pass 后，lastPlayer 重新领出，lastPlay=null，passCount=0。
- 任一农民手牌为空：农民胜。
- 地主手牌为空：地主胜。

价值定义：
- 地主胜 = +1，农民胜 = -1。
- 地主节点取最大值；农民节点取最小值。
- 根节点选择动作时，若根是地主选平均价值最大；若根是农民选平均价值最小。
- 可使用根视角转换：根视角价值 = 地主视角价值 * (根是地主 ? 1 : -1)，统一取最大。

Alpha-Beta 伪代码：
function minimax(state, alpha, beta):
  if terminal(state): return value(state)
  key = hash(state)
  if memo[key] exists: return memo[key]
  moves = generateLegalMoves(state.currentHand, state.lastPlay, state)
  if moves empty: moves = [Pass]
  if currentPlayer is landlord:
      best = -INF
      for move in orderMoves(moves):
          child = applyMove(state, move)
          best = max(best, minimax(child, alpha, beta))
          alpha = max(alpha, best)
          if alpha >= beta: break
  else:
      best = +INF
      for move in orderMoves(moves):
          child = applyMove(state, move)
          best = min(best, minimax(child, alpha, beta))
          beta = min(beta, best)
          if alpha >= beta: break
  memo[key] = best
  return best

根决策：
function endgameChoose(state, legal):
  samples = makeDeterminizations(state, K=20)
  for action in legal:
      total = 0
      for sample in samples:
          child = applyAction(sample, action)
          v = minimax(child, -INF, +INF)
          total += rootPerspective(v, state.myRole)
      avg[action] = total / K
  return argmax(avg)

搜索限制：
- 每次决策总节点上限 5000~20000，按性能配置。
- 单次搜索时间上限 300ms~1000ms。
- 超时返回当前最佳动作。
- 缓存 key 必须包含：各玩家手牌排序、lastPlay、lastPlayer、passCount、currentPlayer、地主身份。
- 动作排序：能走完优先；炸弹后置；减少手数多优先；大牌消耗小优先。

## 10. 参数配置
{
  "endgameThreshold": 15,
  "sampleCount": 20,
  "maxSearchNodes": 10000,
  "timeLimitMs": 800,
  "maxCandidates": 80,
  "maxSearchCandidates": 120,
  "bombDefault": false,
  "singleOpponentPreferNonSingle": true,
  "teammateOneCardSendSingle": true,
  "farmerDoNotPressureTeammate": true,
  "weights": {
    "finish": 1000,
    "reduce": 40,
    "control": 25,
    "team": 30,
    "block": 30,
    "break": 25,
    "big": 10,
    "bomb": 40,
    "passRisk": 50,
    "small": 5,
    "length": 8
  }
}

## 11. 测试用例
1. 对手剩 1 张，我手中有对子和单张：优先出对子，不出单张。
2. 对手剩 1 张，我只有单张：从大到小出。
3. 对手剩 2 张且记牌显示对子可能：优先出对子封锁。
4. 队友剩 1 张，我是农民：送最小单张，不压队友。
5. 队友出牌，我是农民下家：默认 Pass，除非能走完或能接管关键牌权。
6. 自己剩两张单牌，王已出完，我持有 2，外面无炸弹：先出 2，再出另一张。
7. 外面炸弹未出且对手可能炸：先出 2 的优先级降低。
8. 炸弹默认不出；只有能走完、对手报单报双、地主剩 4~5 张、队友剩 1 张时提高炸弹优先级。
9. 全场剩余 <= 15 张：进入 EndgameSolver，能搜索到先出 2 的保险路线。
10. 农民不压队友：队友出小单，农民下家 Pass，不抢牌权。
11. 地主视角：农民出小牌能压则压，保留王/2/炸弹作控制。
12. 记牌：10 和 7 出光后，降低顺子封锁/顺子送牌权重。

## 12. 给 AI 的输出要求
请输出完整可运行代码，包含：
1. 牌型识别与比较。
2. 合法动作生成与去重。
3. 手数估计。
4. 记牌器。
5. 条件触发规则表实现。
6. 评分函数与可配置权重。
7. 残局确定化采样 + Min-Max/Alpha-Beta。
8. 总入口 chooseAction。
9. 单元测试，覆盖第 11 节用例。
10. 日志开关：输出候选动作、触发规则、评分、搜索采样数、最终选择。

代码要求：
- 不要硬编码具体牌局。
- 不要偷看暗牌。
- 所有阈值和权重集中配置。
- 规则过滤后候选为空必须回退。
- 残局搜索超时必须返回当前最佳动作。
- 农民两个玩家视为同一阵营，搜索时联合目标为“任一农民先走完”。
# 斗地主桌面版：鼠标悬停预选与智能出牌规则

## 1. 目标
把“鼠标逐个点牌”改为“悬停预选 + 点击锁定 + 出牌确认”。
鼠标悬停某张牌时，系统自动展示包含该牌的所有合法出牌候选，并把默认候选预选上移。
玩家可用滚轮/右键/Tab/数字键/候选条切换候选，左键锁定，再点“出牌”执行。
本规则只负责“预选哪组牌、如何切换、如何锁定”，不改变斗地主合法牌型判定。

## 2. 核心原则
1. 锚点牌：鼠标当前悬停的那张牌。
2. 候选集：所有“包含锚点牌、当前合法、且能压过上一手（若跟牌）”的牌型组合。
3. 默认候选：按本规则排序后的第一项，只做预选展示，不直接出牌。
4. 点击锁定：左键点击 = 锁定当前候选；再点“出牌” = 真正出牌。
5. 锁定后鼠标移动不改变选择；Esc 或再点同一候选可取消锁定。
6. 悬停预选必须始终保留“简单牌型”候选，例如单张3；不能因为顺子更优就删掉单3。
7. 炸弹/王炸默认不预选，除非唯一能压、能一手走完、或玩家手动切换。
8. 农民不压队友、对手报单封单等AI策略只影响“推荐标记”，不强制改变玩家悬停候选。

## 3. 同点数牌位规则
手牌中同点数牌从左到右编号 1..n。
鼠标悬停第 i 张，定义：
    n = 手牌中与锚点同点数的张数
    i = 锚点在同点数牌中的从左到右序号
    k = n - i + 1
含义：越靠左越倾向整组出；越靠右越倾向拆单参与顺子/连对等长牌型。

## 4. 默认候选规则（关键修正）
### 4.1 锚点同点数只有1张时
如果 n == 1：
    默认优先简单牌型：单张 > 对子 > 三张 > 炸弹 > 长牌型。
    即：手牌 34566789，悬停单张3，默认预选“单3”，顺子3456789作为第二候选。
    不允许默认直接跳到顺子导致玩家不知道如何出单3。

### 4.2 锚点同点数有多张时
如果 n > 1：
    k == n：优先整组牌型，如三张3、对子33。
    k == 1：优先拆单参与长牌型，如顺子3456789；同时保留单3候选。
    1 < k < n：优先对子/三张等中间组合。
示例：手牌 3334566789
    悬停第1张3：n=3,i=1,k=3，默认三张3。
    悬停第2张3：n=3,i=2,k=2，默认对子33。
    悬停第3张3：n=3,i=3,k=1，默认顺子3456789；候选仍包含单3、对子33、三张333等。

### 4.3 候选排序键
对每个候选计算：
    finish = 是否一手出完
    anchorUse = 候选使用锚点点数的张数
    match = abs(anchorUse - k)
    isBomb = 是否炸弹/王炸
    isAttachment = 是否三带/飞机带牌/四带二
    reduce = 出牌后剩余最少手数减少量
    length = 牌型长度
    breakPenalty = 拆牌惩罚
    bigCost = 大牌消耗
    rank = 主牌点数

排序优先级从高到低：
    1. finish 为真优先。
    2. 若 n == 1：简单牌型优先，长牌型后置。
       若 n > 1：match 越小越优先。
    3. 非炸弹优先，炸弹/王炸后置。
    4. 非带牌优先，带牌后置。
    5. reduce 降序，减少手数越多越好。
    6. length 降序，长牌型优先。
    7. breakPenalty 升序，拆牌代价越小越好。
    8. bigCost 升序，大牌消耗越小越好。
    9. rank 升序，同条件先小牌。
    10. 同分按固定顺序，避免鼠标悬停时闪烁。

## 5. 候选生成规则
对锚点牌生成候选：
1. 枚举所有包含锚点牌的合法牌型：单、对、三、三带一、三带二、顺子、连对、飞机、飞机带单/对、四带二、炸弹、王炸。
2. 若当前是跟牌，过滤掉压不过上一手的候选。
3. 同一组牌只保留一个最优牌型解释，去重。
4. 每个锚点最多保留 8~12 个候选，按排序截断。
5. 带牌类牌型不枚举所有带牌组合：
   默认带最小单/最小对，且不拆关键组合；
   额外生成 2~3 个替代带牌候选；
   其余通过“切换带牌”展开。
6. 王炸：悬停任一张王时，候选包含单王和王炸；王炸默认不选，除非唯一能压或能走完。
7. 候选集必须包含锚点可组成的简单牌型；若该简单牌型不合法或压不过上一手，才可移除。

## 6. 交互状态机
IDLE
    鼠标移入牌面，延迟120ms -> HOVER_PREVIEW
HOVER_PREVIEW
    移动仍在本牌 -> 保持
    移动到另一张牌 -> 重新计算候选
    滚轮/右键/Tab -> 切换候选，仍为预览
    数字键 1..9 -> 直接选第N个候选
    点击候选条 -> 锁定该候选
    左键点击牌面 -> LOCKED，锁定当前候选
    移出牌区 -> IDLE，取消预选
LOCKED
    鼠标移动 -> 不改变选择
    滚轮/右键/Tab/数字键 -> 可切换锁定候选
    点“出牌” -> 执行当前锁定候选并清空
    Esc 或再点同一候选 -> 取消锁定
    点其他候选 -> 切换锁定

修饰键：
    Alt + 悬停：强制简单牌型，如强制单3。
    Shift + 悬停：强制长牌型，如强制顺子。
    松开修饰键后恢复普通规则。

## 7. 视觉反馈
1. 预选牌整体上移 8~12px。
2. 锚点牌加亮边框；其他预选牌普通高亮。
3. 牌上方显示候选标签：当前 1/N：单3；其他候选：顺子3456789。
4. 炸弹/王炸候选标签用红色，默认不选。
5. 未锁定时移出牌区立即恢复；锁定后保持到出牌或取消。
6. 出牌后重置为 IDLE。
7. 悬停延迟120ms，候选不变不重绘，避免鼠标扫过时闪烁。

## 8. 示例：34566789 如何出单3
手牌：34566789
悬停3：
    n=1，默认候选 = 单3。
    候选条显示：1/2 单3；2/2 顺子3456789。
操作：
    A. 默认就是单3：左键点击锁定单3，再点“出牌”。
    B. 若当前默认被其他规则切到顺子：滚轮/右键/Tab 切到“单3”，或按数字键1，或按住Alt悬停3，再左键锁定并出牌。
    C. 点击候选条中的“单3”直接锁定。
结论：单3永远在候选集中；默认规则保证单张锚点默认单3，不会只能出顺子。

## 9. 示例：3334566789 三张3
悬停第1张3：默认三张333。
悬停第2张3：默认对子33。
悬停第3张3：默认顺子3456789；候选含单3、对子33、三张333。
玩家可滚轮切换，左键锁定，再点出牌。

## 10. 边界规则
1. 无合法候选：显示“要不起/无合法牌型”，不预选。
2. 已锁定后悬停其他牌：不切换，避免误触。
3. 跟牌时单3压不过上一手：单3不出现在候选条，只显示能压的牌型。
4. 三带/飞机带牌：默认带最小且不拆组合；玩家可切换带牌。
5. 顺子同点数多张：悬停靠右优先进入顺子；悬停靠左优先整组。
6. 炸弹：默认不预选；唯一能压、能走完、或玩家手动切换时才选。
7. 王炸：悬停王时作为候选，默认不选；标签红色。
8. 玩家可设置偏好：默认优先单张 / 默认优先长牌型。默认推荐“单张锚点优先单张，多张锚点按牌位拆单”。

## 11. 伪代码
onHover(anchor):
    if state == LOCKED: return
    candidates = generateLegalPlaysContaining(anchor, hand, lastPlay)
    candidates = filterCanBeat(candidates, lastPlay)
    candidates = deduplicate(candidates)
    candidates = limit(candidates, 12)

    n = countSameRank(hand, anchor.rank)
    i = indexWithinSameRank(anchor)
    k = n - i + 1

    for c in candidates:
        c.anchorUse = countRank(c.cards, anchor.rank)
        c.match = abs(c.anchorUse - k)
        c.finish = isAllHand(c.cards, hand)
        c.isSimple = isSinglePairTripleBomb(c)
        c.isLong = isStraightOrChainOrPlane(c)
        c.isBomb = isBombOrRocket(c)
        c.isAttachment = isAttachmentPlay(c)
        c.reduce = handCount(hand) - minHands(hand - c.cards)
        c.length = cardTypeLength(c)
        c.breakPenalty = breakPenalty(hand, c.cards)
        c.bigCost = bigCardCost(c.cards)
        c.rank = mainRank(c)

    sort candidates by:
        c.finish desc,
        if n == 1: c.isSimple desc, c.isLong asc
        else: c.match asc,
        c.isBomb asc,
        c.isAttachment asc,
        c.reduce desc,
        c.length desc,
        c.breakPenalty asc,
        c.bigCost asc,
        c.rank asc

    preview = candidates[0]
    showCandidateBar(preview, candidates)

onClick(anchor):
    if state == HOVER_PREVIEW:
        lock(preview)
        state = LOCKED
    else if state == LOCKED and sameCandidate(preview, locked):
        unlock()
        state = HOVER_PREVIEW

onPlayButton():
    if state == LOCKED and isLegal(locked, hand, lastPlay):
        play(locked)
        resetState()

pickSameRank(rank, k, anchorIndex):
    selected = [anchor]
    for j = anchorIndex-1 downto 1:
        if selected.size < k: selected.add(rankCard[j])
    for j = anchorIndex+1 to n:
        if selected.size < k: selected.add(rankCard[j])
    return selected

## 12. 参数建议
hoverDelayMs = 120
previewLiftPx = 8~12
maxCandidatesPerAnchor = 12
bombDefaultSelected = false
singleAnchorPreferSimple = true
lockBeforePlay = true

## 13. 当前实现调整

以下是在“悬停预选、点击锁定”的基础上，按实际使用反馈做的简化；与前面条款冲突时以本节为准。

1. 同点数多张按鼠标在组内的位置预选：第一张选整组，第二张减一张，第三张再减一张（例如三张 10 依次预选三张 10、对 10、单 10；两张 8 依次预选对 8、单 8）。悬停时候选条只列其他牌型，不重复当前已选中的简单牌型；当前简单牌型仍会高亮预选。炸弹/王炸仍默认不预选。
2. 顺子最多保留两套最长组合（例如 3445566778899 提示 3456789 与 456789）；连对/飞机只保留最长一套。更短序列通过锁定后逐张删减得到。
3. 三带/四带/飞机带：候选条不列出带牌组合，只提供主体。三张主体、四张主体或飞机机身选中后，玩家再点击手牌决定带什么。跟牌时如果主体单独还压不过上一手，会标记为“待带牌”，补足带牌后才允许出牌。
4. 锁定后继续点击任意手牌可逐张增减；点击候选条当前项或按 Esc 取消锁定。Ctrl/⌘+点击可从当前预览/选择开始逐张调整。
5. 候选条最多 12 项，并必留当前主体、炸弹/王炸等需要的牌型。

# 第三方开源组件与许可

本项目在运行时和测试中使用以下 MIT 许可的开源组件。麻将的对局状态机、144 张牌/花牌流程、
吃碰杠胡、截和、抢杠、AI 启发式、UI 和存档为本项目自行实现；计番与向听计算复用下表组件。

## gb-mahjong-js 2.2.1

- 项目：https://github.com/tziakcha-stats/gb-mahjong-js
- 作者：Choimoe
- 许可：MIT
- 使用方式：`lib/solver/fan-rules`（81 番种、排除规则、特殊和型、花牌）和
  `lib/solver/shanten` 的纯 JS 子函数。
- 番种图鉴的 81 个示例牌型取自本包的 MIT 测试用例（每个番种选用一个能实际计出该番的牌型），
  图鉴说明文字由本项目自行整理。
- 本项目没有调用它的 C++ 原生 bridge。

```text
The MIT License (MIT)

Copyright (c) 2026 Choimoe <qwq.shq@gmail.com> (https://github.com/Choimoe)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## GB-Mahjong（zheng-fan）

- 项目：https://github.com/zheng-fan/GB-Mahjong
- 作者：Zheng Fan
- 许可：MIT
- 关系：gb-mahjong-js 的算番规则上游；它的 130 个番种用例也被本项目用于交叉校验。

```text
MIT License

Copyright (c) 2019-2020 Zheng Fan <i@fanzheng.org>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 开源国标麻将项目调研结论

开发时实际访问并比较过以下项目，最终选择 gb-mahjong-js 作为计番/向听核心：

| 项目 | 许可 | 结论 |
| --- | --- | --- |
| [tziakcha-stats/gb-mahjong-js](https://github.com/tziakcha-stats/gb-mahjong-js) | MIT | 采用。纯 JS 番种规则带 130 个用例，另有向听子函数。 |
| [zheng-fan/GB-Mahjong](https://github.com/zheng-fan/GB-Mahjong) | MIT | 上游参考与用例来源；C++，不直接嵌入网页。 |
| [guming-learning/guobiao-majiang](https://github.com/guming-learning/guobiao-majiang) | 未声明 | 仅研究，不复制代码。 |
| [mask09233/phone-mahjong](https://github.com/mask09233/phone-mahjong) | MIT | 81 番表与排除规则不够完整，未采用。 |
| [metalboyrick/mahjong-trainer](https://github.com/metalboyrick/mahjong-trainer) | 其他/未明确 | 仅参考，不复制代码。 |
